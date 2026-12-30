const accounts = require('./accounts')
const family = require('./family')
const vault = require('./vault')
const providers = require('./providers')
const chatgpt = require('./chatgpt')
const book = require('./notebook')
const processLearning = require('./learning')
const { run, one, all } = require('./database')
const { createHmac, randomBytes, scryptSync, timingSafeEqual } = require('node:crypto')
const { catalog, lesson, variants } = require('../curriculum/lessons')
// A single disposable classroom per authenticated parent session.
const previews = new Map()
function endPreview(s) {
  const preview = previews.get(s)
  if (preview) clearTimeout(preview.timer)
  previews.delete(s)
}
const token = (len = 16) => randomBytes(len).toString('hex')
const day = 86400000
function check(ok, msg = '操作できません') {
  if (!ok) throw new Error(msg)
}
const records = (id) =>
  all(
    `SELECT e.data, json_extract(d.data,'$.checks') AS checks, json_extract(d.data,'$.coach.results') AS coaching FROM events e
       LEFT JOIN discussions d ON d.kid=e.kid AND d.target='l.' || e.id
       WHERE e.kid=? ORDER BY e.rowid`,
    id,
  ).map((r) => {
    const event = JSON.parse(r.data)
    if (r.checks && !event.held) {
      const attempts = Object.values(JSON.parse(r.checks))
      event.classroom = {
        answered: attempts.length,
        correct: attempts.filter((a) => a.correct).length,
        revisit: attempts.filter((a) => !a.correct || a.tries > 1).length,
      }
    }
    if (r.coaching && !event.held) {
      const checks = Object.values(JSON.parse(r.coaching))
      if (checks.length)
        event.coaching = {
          matches: checks.reduce((n, x) => n + x.matches, 0),
          revisit: checks.filter((x) => x.misses > 0).length,
        }
    }
    return event
  })
function view(k, adult = false) {
  const data = {
    id: k.id,
    grade: k.grade,
    room: k.room,
    hasFamily: !!accounts.forKid(k.id),
    log: records(k.id),
    plan: JSON.parse(k.plan),
    draft: JSON.parse(k.draft),
    decision: k.decision,
  }
  data.sources = book.list(k, adult)
  const { provider, enabled, adultOnly, textOnly } = require('./model').policy(k.id, adult)
  data.ai = {
    provider,
    enabled,
    adultOnly,
    textOnly,
    classroom: require('./model').classroom(k.id).enabled,
  }
  const permission = require('./model').permissions(k.id)
  Object.assign(data.ai, {
    photo: permission.photo,
    voice: permission.voice,
    memory: permission.memory,
    remaining: require('./model').quota(k.id).remaining,
  })
  const prefs = one('SELECT * FROM preferences WHERE kid=?', k.id)
  data.schoolGrade = prefs?.schoolGrade || null
  data.camera = !!prefs?.camera
  if (adult) data.pages = all('SELECT slot,data FROM pages WHERE kid=? ORDER BY slot', k.id)
  return data
}
function pinHash(pin, id) {
  check(typeof pin === 'string' && /^\d{6}$/.test(pin), '暗証番号は数字６桁です')
  return scryptSync(pin, id, 32).toString('hex')
}
const failures = new Map()
function verify(pin, id, key) {
  if (failures.size > 1000)
    for (const [key, times] of failures) {
      if (Date.now() - times.at(-1) >= 60000) failures.delete(key)
    }
  const f = failures.get(id) || []
  const fresh = f.filter((t) => Date.now() - t < 60000)
  check(fresh.length < 5, '１分後にお試しください')
  failures.set(id, [...fresh, Date.now()])
  check(
    key && timingSafeEqual(Buffer.from(pinHash(pin, id)), Buffer.from(key)),
    'ID または暗証番号が違います',
  )
  failures.delete(id)
}
function api(req, res, p, completion) {
  const now = Date.now(),
    op = p.op
  run('DELETE FROM worksheets WHERE expiry<=?', now)
  run('DELETE FROM pages WHERE expires<=?', now)
  run('DELETE FROM readings WHERE expiry<=?', now)
  run('DELETE FROM supplements WHERE expiry<=?', now)
  run('UPDATE notebook SET photo=NULL WHERE expiry<=? AND photo IS NOT NULL', now)
  run('DELETE FROM invites WHERE expires<=?', now)
  run('DELETE FROM family_codes WHERE expires<=?', now)
  run('DELETE FROM sessions WHERE expires<=?', now)
  const cookie = req.headers.cookie?.match(/(?:^|; )mori=([a-f0-9]+)/)?.[1] || ''
  let session = one('SELECT * FROM sessions WHERE s=?', cookie)
  function login(kid, role, room = null) {
    const s = token()
    endPreview(session?.s)
    run('DELETE FROM sessions WHERE s=?', session?.s || cookie)
    run(
      'INSERT INTO sessions(s,kid,role,room,expires,parent) VALUES(?,?,?,?,?,?)',
      s,
      kid,
      role,
      room,
      now + (role === 'child' ? 90 * day : 30 * 60000),
      role === 'parent' ? accounts.forKid(kid).id : null,
    )
    res.setHeader(
      'Set-Cookie',
      'mori=' +
        s +
        '; HttpOnly; SameSite=Strict; Path=/; Max-Age=7776000' +
        (req.external ? '; Secure' : ''),
    )
    session = { s, kid, role, room, parent: role === 'parent' ? accounts.forKid(kid).id : null }
  }
  if (!session) {
    const id = token(5)
    run('INSERT INTO kids(id,grade) VALUES(?,1)', id)
    login(id, 'child')
  }
  const kid = (id) => one('SELECT * FROM kids WHERE id=?', id)
  let k = kid(session.kid)
  check(k, 'セッションが切れました')
  const adult = session.role === 'parent',
    teacher = session.role === 'teacher'
  const model = require('./model')
  const parent = accounts.forKid(k.id)
  const home = parent?.home || k.id
  if (adult) check(parent && parent.id === session.parent)
  const resetAI = (root = home) => {
    family.revoke(root)
    run('DELETE FROM ai_access WHERE kid=?', root)
    run(
      'DELETE FROM worksheets WHERE kid IN (SELECT kid FROM family_members WHERE owner=?) AND preview IS NOT NULL',
      accounts.byHome(root).id,
    )
  }
  if (
    vault.hosted &&
    (Object.hasOwn(p, 'secret') ||
      [
        'saveConnection',
        'testConnection',
        'listModels',
        'childClassroom',
        'chooseGPT',
        'testTeacher',
        'disconnectAI',
        'platformAI',
      ].includes(op))
  )
    check(false, 'オンライン版は個人の API キーを受け付けません。')
  const expired = 'ログインの期限が切れました。保護者として入り直してください。'
  if (completion?.job?.session) check(completion.job.session === session.s, expired)
  if (op === 'recoveryCode') {
    check(adult, expired)
    verify(p.pin, parent.salt, parent.pass)
    return { code: accounts.recovery(parent) }
  }
  if (op === 'recoverParent') {
    check(typeof p.id === 'string' && /^[a-f0-9]{10}$/.test(p.id))
    const account = accounts.byId(p.id)
    accounts.recover(account, p, pinHash)
    login(account.home, 'parent')
    return outputState()
  }
  if (typeof op === 'string' && op.startsWith('family')) {
    const result = family.handle({
      p,
      k,
      adult,
      now,
      login,
      pinHash,
      verify,
      view,
      kid,
      origin: process.env.STUDY_FAMILY_ORIGIN || 'http://' + req.headers.host,
    })
    if (result) return result
    return outputState()
  }
  if (op === 'unlinkIdentity') {
    check(adult && vault.hosted, expired)
    run('DELETE FROM parent_logins WHERE parent=?', parent.id)
    return outputState()
  }
  if (op === 'enterStudy') {
    const { answer } = chatgpt.staged(session.s, p.ticket)
    check(
      answer.picks && answer.picks.includes(p.id) && family.owner(p.id) === answer.owner,
      expired,
    )
    chatgpt.finish(session.s)
    login(p.id, 'child')
    return outputState()
  }
  if (op === 'beginChatGPT') {
    const study = p.entry === 'study'
    if (vault.hosted) {
      check(
        req.external && !teacher && (adult || study || p.entry === 'login'),
        'サイトのログイン設定を確認してください。',
      )
      const mode = study ? 'study' : p.entry === 'login' ? 'login' : 'link'
      return chatgpt.begin(session.s, home, req.headers.host, false, false, mode)
    }
    check(!req.external)
    if (study) {
      check(
        !teacher && typeof p.id === 'string' && /^[a-f0-9]{10}$/.test(p.id),
        '保護者 ID を入力してください。',
      )
      const account = accounts.byId(p.id)
      check(account, '保護者 ID と ChatGPT 連携を確認してください。')
      return chatgpt.begin(session.s, account.home, req.headers.host, true, false, 'study')
    }
    const loginFlow = p.entry === 'login' || typeof p.id === 'string'
    if (!loginFlow) {
      check(adult, expired)
      check(
        !vault.read(home).active || vault.read(home).active.kind === 'chatgpt',
        '先に現在の接続を解除してください。',
      )
      return chatgpt.begin(session.s, home, req.headers.host)
    }
    check(!teacher, '先生用アカウントからログアウトしてください。')
    const id = typeof p.id === 'string' ? p.id.trim().toLowerCase() : ''
    if (id) {
      check(
        /^[a-f0-9]{10}$/.test(id) && accounts.byId(id),
        '保護者 ID は10文字です。入力内容を確認してください。初めての方はIDを空欄にしてChatGPTで続けてください。',
      )
      return chatgpt.begin(session.s, accounts.byId(id).home, req.headers.host, true)
    }
    const linked = vault.linked().filter((x) => accounts.byHome(x))
    const ref = (x) => createHmac('sha256', session.s).update(x).digest('hex').slice(0, 24)
    if (p.choice !== 'new' && linked.length) {
      if (!p.choice && linked.length > 1)
        return {
          profiles: linked.map((x) => ({ suffix: accounts.byHome(x).id.slice(-4), ref: ref(x) })),
        }
      const match = p.choice ? linked.find((x) => ref(x) === p.choice) : linked[0]
      check(match, '連携する保護者 ID を選び直してください。')
      return chatgpt.begin(session.s, match, req.headers.host, true)
    }
    check(!p.choice || p.choice === 'new', '保護者 ID を選び直してください。')
    const fresh = parent ? token(5) : k.id
    return chatgpt.begin(session.s, fresh, req.headers.host, false, true)
  }
  if (op === 'completeChatGPT' || op === 'finishChatGPT') {
    if (op === 'completeChatGPT' && !completion) {
      const pending = chatgpt.consume(p, session.s)
      check(
        pending.web || pending.signup || pending.restore || (adult && pending.profile === home),
        expired,
      )
      return {
        task: 'exchange',
        session: session.s,
        kid: pending.profile,
        pending,
        entry: vault.read(pending.profile),
      }
    }
    const { job, answer } =
      op === 'finishChatGPT' ? chatgpt.staged(session.s, p.ticket) : completion
    check(
      job.entry === vault.read(job.kid),
      '連携の設定が変更されました。もう一度ログインしてください。',
    )
    if (job.pending.identityOnly) {
      const { sub, client } = answer.registration
      const linked = one(
        'SELECT parent FROM parent_logins WHERE client=? AND subject=?',
        client,
        sub,
      )
      if (job.pending.mode === 'link') {
        check(adult && job.pending.web && home === job.kid, expired)
        check(!linked || linked.parent === parent.id, 'このアカウントは別の家庭に連携済みです。')
        check(
          !one('SELECT 1 FROM parent_logins WHERE parent=?', parent.id),
          '先に連携を解除してください。',
        )
        run('INSERT INTO parent_logins VALUES(?,?,?)', parent.id, client, sub)
        return outputState()
      }
      if (job.pending.web && job.pending.mode === 'login' && !linked) {
        if (op === 'completeChatGPT') return chatgpt.stage(session.s, job, answer)
        const fresh = parent ? token(5) : k.id
        const salt = token()
        if (fresh !== k.id) run('INSERT INTO kids(id,grade) VALUES(?,1)', fresh)
        const created = accounts.create(fresh, pinHash(p.pin, salt), salt)
        run('INSERT INTO parent_logins VALUES(?,?,?)', created.id, client, sub)
        chatgpt.finish(session.s)
        login(fresh, 'parent')
        return outputState()
      }
      const account = job.pending.web
        ? linked && accounts.byId(linked.parent)
        : accounts.byHome(job.kid)
      check(account, '保護者 ID でログインし、先に ChatGPT を連携してください。')
      if (job.pending.mode === 'study') {
        const children = all(
          'SELECT kid AS id,name,substr(kid,-4) AS suffix FROM family_members WHERE owner=? ORDER BY rowid',
          account.id,
        )
        const { ticket } = chatgpt.stage(
          session.s,
          {},
          { owner: account.id, picks: children.map((c) => c.id) },
        )
        return { studyTicket: ticket, children }
      }
      login(account.home, 'parent')
      return outputState()
    }
    if (job.pending.signup) {
      check(
        !accounts.forKid(job.kid) && !job.entry.registration && !job.entry.active,
        'すでに登録されています。保護者ログインをお試しください。',
      )
      if (op === 'completeChatGPT') return chatgpt.stage(session.s, job, answer)
      const salt = token()
      if (job.kid !== k.id) run('INSERT INTO kids(id,grade) VALUES(?,1)', job.kid)
      accounts.create(job.kid, pinHash(p.pin, salt), salt)
      chatgpt.finish(session.s)
    } else {
      check(
        accounts.byHome(job.kid) && (job.pending.restore || (adult && job.kid === home)),
        expired,
      )
      if (job.pending.restore)
        check(
          job.entry.registration?.sub === answer.registration.sub,
          '連携済みのChatGPTアカウントを選んでください。',
        )
    }
    const previous = job.entry.active?.kind === 'chatgpt' ? job.entry.active.model : null
    const selected = answer.models.find((m) => m.id === previous) || answer.models[0]
    vault.write(job.kid, {
      ...answer,
      child: job.entry.child,
      active: { kind: 'chatgpt', model: selected.id },
    })
    login(job.kid, 'parent')
    k = kid(job.kid)
    run('DELETE FROM ai_access WHERE kid=?', job.kid)
    return outputState()
  }
  // A parent can exercise the teacher contract without sending a child's data or changing consent.
  if (op === 'testTeacher') {
    check(adult, expired)
    const config = vault.read(home).active
    check(config?.kind === 'chatgpt')
    const coach = require('./coach')
    const l = require('../curriculum/lessons').lesson(26, 0)
    const kit = coach.lessonTools({ l })
    if (completion) {
      check(completion.kid === k.id && completion.job.config === config)
      return coach.validate(completion.answer, kit)
    }
    model.reserve(k.id, adult)
    return {
      task: 'coach',
      session: session.s,
      kid: k.id,
      config,
      data: {
        grade: 6,
        question: l.question,
        tools: kit.tools,
        limits: kit.limits,
        checks: kit.checks,
        lastQuestion: kit.checks.step1,
        currentCheck: 'step1',
        answerComparison: 'different',
        text: '70ひく50で20メートルだと思う。どうして足すの？',
      },
    }
  }
  if (op === 'childClassroom') {
    check(adult, expired)
    const entry = vault.read(home)
    check(
      (entry.active?.kind === 'chatgpt' || (!p.enabled && entry.child)) &&
        typeof p.enabled === 'boolean',
    )
    let child
    if (p.enabled) {
      check(p.consent === true)
      const config = providers.setup(p)
      if (!completion) {
        model.reserve(k.id, adult)
        return { task: 'probe', session: session.s, kid: k.id, config, entry }
      }
      check(completion.job.entry === entry && completion.job.kid === k.id)
      child = { ...completion.job.config, epoch: token() }
    }
    family.revoke(home)
    if (child) {
      run(
        'UPDATE family_members SET grantId=?,epoch=? WHERE kid=?',
        providers.name(child),
        token(),
        k.id,
      )
      run('INSERT OR REPLACE INTO ai_scopes VALUES(?,0,0,1,1)', k.id)
    }
    vault.write(home, { ...entry, child })
    return outputState()
  }
  if (op === 'platformAI') {
    check(adult && model.platformFor(home))
    const entry = vault.read(home)
    const { child, ...rest } = entry
    if (rest.active?.kind !== 'chatgpt') delete rest.active
    vault.write(home, rest)
    resetAI()
    return outputState()
  }
  if (op === 'listModels') {
    check(adult, expired)
    if (completion) return { models: completion.answer }
    const active = vault.read(home).active
    const config = providers.setup({
      kind: p.kind,
      model: 'catalog',
      secret: p.secret || (p.kind === active?.kind ? active?.secret : undefined),
    })
    return { task: 'catalog', session: session.s, kid: k.id, config }
  }
  if (['saveConnection', 'testConnection', 'chooseGPT', 'disconnectAI'].includes(op)) {
    check(adult, expired)
    const entry = vault.read(home)
    if (op === 'disconnectAI') {
      if (!completion && entry.tokens)
        return { task: 'revoke', session: session.s, entry, kid: k.id }
      if (completion) check(entry === completion.job.entry)
      vault.write(home, null)
      resetAI()
      return { disconnected: true, revoked: completion?.answer ?? true }
    }
    if (op === 'chooseGPT') {
      check(entry.tokens && entry.models.some((m) => m.id === p.model))
      vault.write(home, { ...entry, active: { kind: 'chatgpt', model: p.model } })
    } else {
      const config =
        p.useCurrent === true
          ? entry.active
          : providers.setup({
              ...p,
              secret:
                p.secret || (entry.active?.kind === p.kind ? entry.active?.secret : undefined),
            })
      check(config)
      if (op === 'testConnection') {
        if (!completion) {
          model.reserve(k.id, adult)
          return { task: 'probe', session: session.s, kid: k.id, config }
        }
        return { ok: true }
      }
      check(!p.useCurrent && !entry.tokens, '先にChatGPTの連携を解除してください。')
      vault.write(home, { active: config })
    }
    if (op !== 'chooseGPT') resetAI()
    else run('DELETE FROM ai_access WHERE kid=?', home)
    return outputState()
  }
  if (op === 'consentAI') {
    check(adult && typeof p.enabled === 'boolean', expired)
    const { provider, adultOnly } = model.status(home)
    check(adultOnly || !vault.read(home).child, '家族の管理からお子さまの利用を設定してください。')
    check(!p.enabled || (provider && p.provider === provider))
    if (!adultOnly) {
      run(
        'UPDATE family_members SET grantId=?,epoch=? WHERE kid=?',
        p.enabled ? provider : '',
        token(),
        k.id,
      )
      run('INSERT OR REPLACE INTO ai_scopes VALUES(?,?,?,?,?)', k.id, 1, 1, 1, 1)
    }
    if (adultOnly || k.id === home)
      run(
        'INSERT OR REPLACE INTO ai_access VALUES(?,?,?)',
        home,
        p.enabled ? provider : '',
        token(),
      )
    run('DELETE FROM worksheets WHERE kid=? AND preview IS NOT NULL', k.id)
  }
  if (['scanSheet', 'saveSheet', 'aiChat'].includes(op)) {
    const { enabled, epoch, adultOnly, textOnly, photo } = model.policy(k.id, adult)
    model.check(
      (adultOnly ? adult : session.role === 'child') &&
        (!textOnly || op === 'aiChat') &&
        (adult || op === 'aiChat' ? enabled : photo) &&
        (op === 'aiChat' || one('SELECT camera FROM preferences WHERE kid=?', k.id)?.camera),
    )
    if (completion) check(completion.kid === k.id && completion.epoch === epoch)
    const sheet = require('./worksheet')
    if (op === 'saveSheet') {
      sheet.save(k, p, now)
      return outputState()
    }
    k.parentThread = adult
    const tutor = require('./tutor')
    if (completion)
      return op === 'scanSheet'
        ? sheet.preview(k, p, now, completion.answer)
        : tutor.turn(k, p, now, completion.answer)
    const data = op === 'scanSheet' ? sheet.image(p) : tutor.prompt(k, p)
    model.reserve(k.id, adult)
    return {
      session: session.s,
      classroom: !adult,
      task: op === 'scanSheet' ? 'page' : 'chat',
      kid: k.id,
      epoch,
      data,
    }
  }
  if (op === 'startPreview') {
    check(adult && !vault.hosted, expired)
    const { active, tokens } = vault.read(home)
    check(active?.kind === 'chatgpt' && tokens, 'ChatGPT を連携してから体験してください。')
    check(
      Number.isInteger(p.topic) &&
        catalog[p.topic] &&
        Number.isInteger(p.variant) &&
        p.variant >= 0 &&
        p.variant < variants,
    )
    check(model.quota(k.id, true).remaining, '本日の AI 利用上限に達しました。')
    const l = lesson(p.topic, p.variant)
    const c = { l, question: l.question, proof: require('./arithmetic').auditLesson(l) }
    const scenes = require('./coach').lessonTools(c).scenes
    endPreview(session.s)
    const id = token()
    const timer = setTimeout(() => endPreview(session.s), Math.max(1, session.expires - now))
    timer.unref()
    previews.set(session.s, { id, config: active, thread: {}, c, timer })
    return {
      id,
      model: active.model,
      topic: p.topic,
      variant: p.variant,
      question: l.question,
      scenes,
    }
  }
  if (op === 'endPreview') {
    check(adult, expired)
    if (previews.get(session.s)?.id === p.preview) endPreview(session.s)
    return { closed: true }
  }
  if (['coachOpen', 'coachTurn', 'coachVoice', 'coachHear'].includes(op)) {
    const preview = p.preview !== undefined ? previews.get(session.s) : null
    if (p.preview !== undefined) {
      check(
        adult && preview && preview.id === p.preview && preview.config === vault.read(home).active,
        '保護者の体験が終了しました。家族のホームから開き直してください。',
      )
      check(op !== 'coachTurn' || p.online === true)
    } else check(session.role === 'child')
    if (op === 'coachHear') {
      check(preview || model.permissions(k.id).voice)
      check(
        typeof p.pcm === 'string' &&
          p.pcm.length <= 640000 &&
          p.pcm.length >= 2400 &&
          /^[A-Za-z0-9+/]+=*$/.test(p.pcm),
      )
      return { pcm: p.pcm }
    }
    if (completion) check(completion.job.session === session.s)
    const turn = preview
      ? require('./coach').handle(k, preview.c, preview.thread, p, completion, () => {}, preview)
      : require('./tutor').turn(k, p, now, completion)
    if (turn.task) turn.session = session.s
    return turn
  }
  if (op === 'classVoice') {
    const ai = model.policy(k.id, adult)
    check(session.role === 'child' && ai.enabled && ai.voice && !ai.adultOnly)
    const record = require('./tutor').turn(k, { op: 'openTutor', target: p.target }, now)
    const last = record.messages.at(-1)
    check(last?.action === 'ai' && p.turn === record.messages.length && record.scenes.length)
    return { reply: last.reply }
  }
  if (op === 'openTutor' || op === 'tutor' || op === 'classCheck') {
    const ai = model.policy(k.id, adult)
    check(session.role === 'child' || (adult && op === 'openTutor' && ai.enabled && ai.adultOnly))
    k.parentThread = adult
    return require('./tutor').turn(k, p, now)
  }
  if (op === 'logout') {
    const entry = vault.read(home)
    if (entry.tokens && adult) {
      if (!completion) return { task: 'revoke', session: session.s, entry, kid: k.id }
      check(completion.job.entry === entry)
      vault.write(home, { registration: entry.registration, child: entry.child })
      run('DELETE FROM ai_access WHERE kid=?', home)
    }
    const id = token(5)
    run('INSERT INTO kids(id,grade) VALUES(?,1)', id)
    login(id, 'child')
  } else if (op === 'enrol') {
    check(!teacher && Number.isInteger(p.grade) && p.grade >= 1 && p.grade <= 6)
    run(
      'INSERT INTO preferences(kid,schoolGrade) VALUES(?,?) ON CONFLICT(kid) DO UPDATE SET schoolGrade=excluded.schoolGrade',
      k.id,
      p.grade,
    )
    run('UPDATE kids SET grade=? WHERE id=?', p.grade, k.id)
  } else if (op === 'registerParent') {
    check(!parent && session.role === 'child', '保護者 ID でログインしてください。')
    const salt = token()
    accounts.create(k.id, pinHash(p.pin, salt), salt)
    login(k.id, 'parent')
  } else if (op === 'parentLogin') {
    check(typeof p.id === 'string' && /^[a-f0-9]{10}$/.test(p.id))
    const dest = accounts.byId(p.id)
    verify(p.pin, dest?.salt || p.id, dest?.pass)
    login(dest.home, 'parent')
  } else if (op === 'child') login(k.id, 'child')
  else if (op === 'teacher') {
    const id = p.id || token(5)
    if (p.id) verify(p.pin, id, one('SELECT pass FROM rooms WHERE id=?', id)?.pass)
    else run('INSERT INTO rooms VALUES(?,?)', id, pinHash(p.pin, id))
    login(k.id, 'teacher', id)
  } else if (op === 'invite') {
    check(teacher)
    run('INSERT INTO invites VALUES(?,?,?)', token(5), session.room, now + 2 * day)
  } else if (op === 'join') {
    check(adult && p.consent === true && !k.room)
    const invite = one('SELECT * FROM invites WHERE code=?', p.code)
    check(invite, '招待コードが無効か期限切れです')
    // Separate school records from all earlier independent work.
    check(
      !records(k.id).length && !k.draft && !book.list(k, false).length,
      '記録のない新しいプロフィールで参加してください',
    )
    run('UPDATE kids SET room=? WHERE id=?', invite.room, k.id)
    run('DELETE FROM invites WHERE code=?', p.code)
  } else if (op === 'leave' || op === 'clear') {
    check(adult)
    run("UPDATE family_members SET grantId='',epoch=? WHERE kid=?", token(), k.id)
    run('DELETE FROM ai_scopes WHERE kid=?', k.id)
    for (const table of ['worksheets', 'ai_access', 'insights'])
      run('DELETE FROM ' + table + ' WHERE kid=?', k.id)
    run('DELETE FROM pages WHERE kid=?', k.id)
    run('DELETE FROM discussions WHERE kid=?', k.id)
    run('DELETE FROM readings WHERE source IN (SELECT id FROM notebook WHERE kid=?)', k.id)
    run('DELETE FROM supplements WHERE source IN (SELECT id FROM notebook WHERE kid=?)', k.id)
    run('DELETE FROM notebook WHERE kid=?', k.id)
    run('UPDATE preferences SET camera=0 WHERE kid=?', k.id)
    run('DELETE FROM events WHERE kid=?', k.id)
    run('UPDATE kids SET room=NULL,decision=NULL,plan=NULL,draft=NULL WHERE id=?', k.id)
  } else if (op === 'page') {
    check(adult && k.room && [1, 2].includes(p.slot))
    if (p.photo) {
      check(
        /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(p.photo) && p.photo.length < 600000,
        '画像が大きすぎます',
      )
      run('INSERT OR REPLACE INTO pages VALUES(?,?,?,?)', k.id, p.slot, p.photo, now + 7 * day)
    } else run('DELETE FROM pages WHERE kid=? AND slot=?', k.id, p.slot)
  } else if (op === 'plan' || op === 'decision') {
    check(teacher && kid(p.id)?.room === session.room)
    if (op === 'plan') {
      check(
        Array.isArray(p.ids) &&
          p.ids.length <= 3 &&
          p.ids.every((i) => Number.isInteger(i) && catalog[i]),
      )
      check(['確認済み', '未提出', '要確認', '空欄', '正解'].includes(p.status))
      const plan = {
        ids: p.status === '確認済み' ? p.ids : [],
        status: p.status,
        date: now,
        due: p.due,
        reason: String(p.reason || '').slice(0, 80),
      }
      run('UPDATE kids SET plan=?,decision=NULL WHERE id=?', JSON.stringify(plan), p.id)
    } else run('UPDATE kids SET decision=? WHERE id=?', String(p.value).slice(0, 100), p.id)
  } else if (op === 'grade') {
    check(!teacher && Number.isInteger(p.grade) && p.grade >= 1 && p.grade <= 6)
    run('UPDATE kids SET grade=? WHERE id=?', p.grade, k.id)
  } else if (op === 'draft' || op === 'finish') {
    check(!teacher)
    processLearning(p, k, now, records)
  } else if (
    [
      'camera',
      'scanSource',
      'autoMark',
      'variant',
      'supplement',
      'correctReference',
      'capture',
      'approveSource',
      'rejectSource',
      'sourceImage',
      'original',
      'removeSource',
    ].includes(op)
  ) {
    const response = book.handle(p, k, session, now)
    if (response) return response
  } else check(op === 'state' || op === 'consentAI')
  return outputState()
  function outputState() {
    const output = { role: session.role, kid: view(kid(session.kid), session.role === 'parent') }
    output.hosted = vault.hosted
    output.canGPT = vault.hosted
      ? !!(req.external && process.env.STUDY_CHATGPT_CLIENT_ID)
      : req.headers.host.startsWith('127.0.0.1:')
    if (completion?.job?.task === 'revoke' && !completion.answer) output.revokeWarning = true
    if (session.role === 'parent') {
      const account = accounts.byId(session.parent)
      check(account && family.owner(session.kid) === account.id)
      output.parent = {
        id: account.id,
        home: account.home,
        recovery: !!account.recovery,
        ...model.quota(session.kid, true),
      }
      output.connections = {
        ...providers.describe(account.home),
        identity: !!one('SELECT 1 FROM parent_logins WHERE parent=?', account.id),
        platform: model.platformFor(account.home),
      }
      output.family = family.list(account.id)
      output.familyModel = model.familySource(account.home)
    } else if (session.role === 'child') output.nickname = family.member(session.kid)?.name
    if (session.role === 'teacher') {
      output.room = session.room
      output.classList = all('SELECT * FROM kids WHERE room=?', session.room).map((k) =>
        view(k, true),
      )
      output.invites = all(
        'SELECT code,expires FROM invites WHERE room=? ORDER BY rowid DESC',
        session.room,
      )
    }
    return output
  }
}
module.exports = api
