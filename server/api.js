const vault = require('./vault')
const providers = require('./providers')
const chatgpt = require('./chatgpt')
const book = require('./notebook')
const processLearning = require('./learning')
const { run, one, all } = require('./database')
const { createHmac, randomBytes, scryptSync, timingSafeEqual } = require('node:crypto')
const { catalog } = require('../curriculum/lessons')
const token = (len = 16) => randomBytes(len).toString('hex')
const day = 86400000
function check(ok, msg = '操作できません') {
  if (!ok) throw new Error(msg)
}
const records = (id) =>
  all('SELECT data FROM events WHERE kid=? ORDER BY rowid', id).map((r) => JSON.parse(r.data))
function view(k, adult = false) {
  const data = {
    id: k.id,
    grade: k.grade,
    room: k.room,
    protected: !!k.pass,
    log: records(k.id),
    plan: JSON.parse(k.plan),
    draft: JSON.parse(k.draft),
    decision: k.decision,
  }
  data.sources = book.list(k, adult)
  const { provider, enabled, adultOnly, textOnly } = require('./model').status(k.id)
  data.ai = { provider, enabled, adultOnly, textOnly }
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
  run(
    "UPDATE sessions SET role='child',room=NULL,expires=? WHERE expires<=? AND role!='child'",
    now + 90 * day,
    now,
  )
  run('DELETE FROM sessions WHERE expires<=?', now)
  const cookie = req.headers.cookie?.match(/(?:^|; )mori=([a-f0-9]+)/)?.[1] || ''
  let session = one('SELECT * FROM sessions WHERE s=?', cookie)
  function login(kid, role, room = null) {
    const s = token()
    run('DELETE FROM sessions WHERE s=?', cookie)
    run(
      'INSERT INTO sessions VALUES(?,?,?,?,?)',
      s,
      kid,
      role,
      room,
      now + (role === 'child' ? 90 * day : 30 * 60000),
    )
    res.setHeader('Set-Cookie', 'mori=' + s + '; HttpOnly; SameSite=Strict; Path=/; Max-Age=7776000')
    session = { s, kid, role, room }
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
  const resetAI = () => {
    run('DELETE FROM ai_access WHERE kid=?', k.id)
    run('DELETE FROM worksheets WHERE kid=? AND preview IS NOT NULL', k.id)
  }
  const expired = 'ログインの期限が切れました。保護者として入り直してください。'
  if (completion?.job?.session) check(completion.job.session === session.s, expired)
  if (op === 'beginChatGPT') {
    const loginFlow = p.entry === 'login' || typeof p.id === 'string'
    if (!loginFlow) {
      check(adult, expired)
      check(
        !vault.read(k.id).active || vault.read(k.id).active.kind === 'chatgpt',
        '先に現在の接続を解除してください。',
      )
      return chatgpt.begin(session.s, k.id, req.headers.host)
    }
    check(!teacher, '先生用アカウントからログアウトしてください。')
    const id = typeof p.id === 'string' ? p.id.trim().toLowerCase() : ''
    if (id) {
      check(
        /^[a-f0-9]{10}$/.test(id) && kid(id)?.pass,
        'プロフィールIDは10文字です。初めての方はIDを空欄にしてChatGPTで続けてください。',
      )
      return chatgpt.begin(session.s, id, req.headers.host, true)
    }
    const linked = vault.linked().filter((x) => kid(x)?.pass)
    const ref = (x) => createHmac('sha256', session.s).update(x).digest('hex').slice(0, 24)
    if (p.choice !== 'new' && linked.length) {
      if (!p.choice && linked.length > 1)
        return { profiles: linked.map((x) => ({ suffix: x.slice(-4), ref: ref(x) })) }
      const match = p.choice ? linked.find((x) => ref(x) === p.choice) : linked[0]
      check(match, '連携するプロフィールを選び直してください。')
      return chatgpt.begin(session.s, match, req.headers.host, true)
    }
    check(!p.choice || p.choice === 'new', 'プロフィールを選び直してください。')
    const fresh = k.pass ? token(5) : k.id
    return chatgpt.begin(session.s, fresh, req.headers.host, false, true)
  }
  if (op === 'completeChatGPT' || op === 'finishChatGPT') {
    if (op === 'completeChatGPT' && !completion) {
      const pending = chatgpt.consume(p, session.s)
      check(pending.signup || pending.restore || (adult && pending.profile === k.id), expired)
      return {
        task: 'exchange',
        session: session.s,
        kid: pending.profile,
        pending,
        entry: vault.read(pending.profile),
      }
    }
    const { job, answer } = op === 'finishChatGPT' ? chatgpt.staged(session.s, p.ticket) : completion
    check(
      job.entry === vault.read(job.kid),
      '連携の設定が変更されました。もう一度ログインしてください。',
    )
    if (job.pending.signup) {
      check(
        !kid(job.kid)?.pass && !job.entry.registration && !job.entry.active,
        'すでに登録されています。家庭ログインをお試しください。',
      )
      if (op === 'completeChatGPT') return chatgpt.stage(session.s, job, answer)
      const hash = pinHash(p.pin, job.kid)
      if (job.kid === k.id) run('UPDATE kids SET pass=? WHERE id=?', hash, k.id)
      else {
        check(!kid(job.kid))
        run('INSERT INTO kids(id,grade,pass) VALUES(?,1,?)', job.kid, hash)
      }
      chatgpt.finish(session.s)
    } else {
      check(kid(job.kid)?.pass && (job.pending.restore || (adult && job.kid === k.id)), expired)
      if (job.pending.restore)
        check(
          job.entry.registration?.sub === answer.registration.sub,
          '連携済みのChatGPTアカウントを選んでください。',
        )
    }
    const previous = job.entry.active?.kind === 'chatgpt' ? job.entry.active.model : null
    const selected = answer.models.find((m) => m.id === previous) || answer.models[0]
    vault.write(job.kid, { ...answer, active: { kind: 'chatgpt', model: selected.id } })
    login(job.kid, 'parent')
    k = kid(job.kid)
    resetAI()
    return { role: 'parent', kid: view(k, true), connections: providers.describe(k.id) }
  }
  if (op === 'listModels') {
    check(adult, expired)
    if (completion) return { models: completion.answer }
    const active = vault.read(k.id).active
    const config = providers.setup({
      kind: p.kind,
      model: 'catalog',
      secret: p.secret || (p.kind === active?.kind ? active?.secret : undefined),
    })
    return { task: 'catalog', session: session.s, kid: k.id, config }
  }
  if (['saveConnection', 'testConnection', 'chooseGPT', 'disconnectAI'].includes(op)) {
    check(adult, expired)
    const entry = vault.read(k.id)
    if (op === 'disconnectAI') {
      if (!completion && entry.tokens) return { task: 'revoke', session: session.s, entry, kid: k.id }
      if (completion) check(entry === completion.job.entry)
      vault.write(k.id, null)
      resetAI()
      return { disconnected: true, revoked: completion?.answer ?? true }
    }
    if (op === 'chooseGPT') {
      check(entry.tokens && entry.models.some((m) => m.id === p.model))
      vault.write(k.id, { ...entry, active: { kind: 'chatgpt', model: p.model } })
    } else {
      const config =
        p.useCurrent === true
          ? entry.active
          : providers.setup({
              ...p,
              secret: p.secret || (entry.active?.kind === p.kind ? entry.active?.secret : undefined),
            })
      check(config)
      if (op === 'testConnection') {
        if (!completion) {
          model.reserve(k.id)
          return { task: 'probe', session: session.s, kid: k.id, config }
        }
        return { ok: true }
      }
      check(!p.useCurrent && !entry.tokens, '先にChatGPTの連携を解除してください。')
      vault.write(k.id, { active: config })
    }
    resetAI()
    return { role: 'parent', kid: view(k, true), connections: providers.describe(k.id) }
  }
  if (op === 'consentAI') {
    check(adult && typeof p.enabled === 'boolean', expired)
    const { provider } = model.status(k.id)
    check(!p.enabled || (provider && p.provider === provider))
    run('INSERT OR REPLACE INTO ai_access VALUES(?,?,?)', k.id, p.enabled ? provider : '', token())
    run('DELETE FROM worksheets WHERE kid=? AND preview IS NOT NULL', k.id)
  }
  if (['scanSheet', 'saveSheet', 'aiChat'].includes(op)) {
    const { enabled, epoch, adultOnly, textOnly } = model.status(k.id)
    model.check(
      (adultOnly ? adult : session.role === 'child') &&
        (!textOnly || op === 'aiChat') &&
        enabled &&
        (op === 'aiChat' || one('SELECT camera FROM preferences WHERE kid=?', k.id)?.camera),
    )
    if (completion) check(completion.kid === k.id && completion.epoch === epoch)
    const sheet = require('./worksheet')
    if (op === 'saveSheet') {
      sheet.save(k, p, now)
      return {
        role: session.role,
        kid: view(kid(k.id), adult),
        ...(adult ? { connections: providers.describe(k.id) } : {}),
      }
    }
    k.parentThread = adult
    const tutor = require('./tutor')
    if (completion)
      return op === 'scanSheet'
        ? sheet.preview(k, p, now, completion.answer)
        : tutor.turn(k, p, now, completion.answer)
    const data = op === 'scanSheet' ? sheet.image(p) : tutor.prompt(k, p)
    model.reserve(k.id)
    return { task: op === 'scanSheet' ? 'page' : 'chat', kid: k.id, epoch, data }
  }
  if (op === 'openTutor' || op === 'tutor') {
    const ai = model.status(k.id)
    check(session.role === 'child' || (adult && op === 'openTutor' && ai.enabled && ai.adultOnly))
    k.parentThread = adult
    return require('./tutor').turn(k, p, now)
  }
  if (op === 'logout') {
    const entry = vault.read(k.id)
    if (entry.tokens && !teacher) {
      if (!completion) return { task: 'revoke', session: session.s, entry, kid: k.id }
      check(completion.job.entry === entry)
      vault.write(k.id, { registration: entry.registration })
      resetAI()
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
  } else if (op === 'parent') {
    if (k.pass) verify(p.pin, k.id, k.pass)
    else run('UPDATE kids SET pass=? WHERE id=?', pinHash(p.pin, k.id), k.id)
    login(k.id, 'parent')
  } else if (op === 'restore') {
    const dest = kid(p.id)
    verify(p.pin, p.id, dest?.pass)
    login(dest.id, 'parent')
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
  } else if (op === 'newKid') {
    check(adult)
    const id = token(5)
    run('INSERT INTO kids(id,grade,pass) VALUES(?,?,?)', id, k.grade, pinHash(p.pin, id))
    login(id, 'parent')
  } else if (op === 'leave' || op === 'clear') {
    check(adult)
    vault.write(k.id, null)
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
  const output = { role: session.role, kid: view(kid(session.kid), session.role === 'parent') }
  if (completion?.job?.task === 'revoke' && !completion.answer) output.revokeWarning = true
  if (session.role === 'parent') output.connections = providers.describe(session.kid)
  if (session.role === 'teacher') {
    output.room = session.room
    output.classList = all('SELECT * FROM kids WHERE room=?', session.room).map((k) => view(k, true))
    output.invites = all(
      'SELECT code,expires FROM invites WHERE room=? ORDER BY rowid DESC',
      session.room,
    )
  }
  return output
}
module.exports = api
