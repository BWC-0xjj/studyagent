const { one, run } = require('./database')
const { lesson } = require('../curriculum/lessons')
const { classroomPlan } = require('../curriculum/classroom')
const { createHash } = require('node:crypto')
const { solve, same, validateWork, auditLesson, normalize, scalar } = require('./arithmetic')
const examples = {
  challenge: [
    'あってると思う',
    'まちがえてないよ',
    '採点がおかしい',
    '本当に違うの',
    '正解じゃないの',
    'もう一回確かめて',
    '合っているはず',
    '合ってると思う',
    'もう一度見て',
    'もう一度計算して',
    '判定が違う',
    '我觉得我是对的',
    '重新验算',
  ],
  why: [
    'どうして',
    'なぜ',
    '理由を教えて',
    'どこが違う',
    '解き方を教えて',
    'わからない',
    '説明してほしい',
    '为什么',
    '哪里错了',
  ],
  next: [
    '次はどうする',
    'つぎ',
    '続きが見たい',
    'そのあとは',
    'もう一つ',
    '次のステップ',
    '下一步',
  ],
  picture: ['図で説明して', '絵で見せて', '図で見たい', 'グラフ', '線分図', '画图'],
  alternative: [
    '別のやり方',
    'ちがう解き方',
    '別の方法で解いた',
    '他の式でもいい',
    'ほかの方法',
    '違う式',
    '其他解法',
  ],
  scan: [
    '読み取りミス',
    '写真を見て',
    '読み直して',
    'もう一度読んで',
    '数字が違う',
    '読み間違い',
    '识别错了',
  ],
  hint: ['ヒント', 'ひんとがほしい', '少しだけ教えて', '手がかり', '提示'],
  hold: [
    'まだ納得できない',
    '保留したい',
    '先生に聞きたい',
    '確認してほしい',
    'わからないまま',
    '仍有疑问',
  ],
}
// Nearest examples over Japanese character n-grams. Only the calculator can change a verdict.
function vector(s) {
  const text = s.normalize('NFKC').replace(/[！？!?。、\s]/g, '')
  const out = new Set()
  for (let i = 0; i < text.length; i++)
    for (let width = 1; width <= 3 && i + width <= text.length; width++)
      out.add(text.slice(i, i + width))
  return out
}
const samples = Object.entries(examples).flatMap(([name, phrases]) =>
  phrases.map((p) => [name, vector(p)]),
)
function intent(text) {
  const terms = vector(text)
  let max = 0.29,
    match = 'unknown'
  for (const [name, v] of samples) {
    const score = [...terms].filter((t) => v.has(t)).length / Math.sqrt(v.size * terms.size)
    if (score > max) {
      match = name
      max = score
    }
  }
  return match
}
function requireThat(ok, msg = 'この記録は開けません') {
  if (!ok) throw Error(msg)
}
function context(k, target) {
  const [kind, key, index] = target.split('.')
  if (kind === 'n') {
    const source = one('SELECT * FROM notebook WHERE kid=? AND id=?', k.id, key)
    requireThat(
      source && ['ready', 'pending'].includes(source.status) && /^(0|[1-9]\d*)$/.test(index),
    )
    const attempts = JSON.parse(source.attempts),
      a = attempts[+index]
    requireThat(a)
    let proof = null
    try {
      const info = require('./worksheet').info(key)
      if (source.status !== 'ready') throw Error()
      proof = solve(info?.expression || source.question)
      if (!proof.steps.length) proof = null
    } catch {}
    return {
      source,
      lab: source.status === 'ready' ? require('./worksheet').info(key)?.lab : null,
      a,
      attempts,
      question: source.question,
      first: a.value,
      correct: a.correct,
      proof,
      expected: source.answer,
      held: a.held,
    }
  }
  requireThat(kind === 'l')
  const event = one('SELECT data FROM events WHERE kid=? AND id=?', k.id, key)
  const item = JSON.parse(event?.data || k.draft)
  requireThat(item?.key === key && (item.first != null || (item.helped && item.phase !== 'solo')))
  const l = lesson(item.id, item.v)
  const expression = item.expression || item.actions.find((a) => a.q === '最初の式')?.a
  return {
    l,
    item,
    event,
    first: item.first,
    question: l.question,
    proof: auditLesson(l),
    expected: l.answer,
    expression,
    held: item.held,
  }
}
function persist(k, c, target, thread) {
  if (c.source) {
    run(
      'UPDATE notebook SET attempts=?,answer=? WHERE id=?',
      JSON.stringify(c.attempts),
      c.expected,
      c.source.id,
    )
  } else if (c.event)
    run('UPDATE events SET data=? WHERE kid=? AND id=?', JSON.stringify(c.item), k.id, c.item.key)
  else run('UPDATE kids SET draft=? WHERE id=?', JSON.stringify(c.item), k.id)
  const source = c.source?.id || c.item?.source || null
  run(
    'INSERT OR REPLACE INTO discussions(kid,target,source,data) VALUES(?,?,?,?)',
    k.id,
    target,
    source,
    JSON.stringify(thread),
  )
}
function turn(k, p, now, aiReply) {
  requireThat(
    typeof p.target === 'string' && /^(n\.[a-f0-9-]+\.\d{1,3}|l\.[\w-]{1,64})$/.test(p.target),
  )
  const c = context(k, p.target)
  if (k.parentThread) requireThat(c.source || c.event)
  const threadId = (k.parentThread ? 'parent.'+require('./accounts').forKid(k.id).id+'.' : '') + p.target
  const thread = JSON.parse(
    one('SELECT data FROM discussions WHERE kid=? AND target=?', k.id, threadId)?.data ||
      '{"messages":[],"cursor":0}',
  )
  if (['coachOpen','coachTurn','coachVoice'].includes(p.op)) {
    return require('./coach').handle(k,c,thread,p,aiReply,()=>persist(k,c,threadId,thread))
  }
  function board() {
    if (c.held || !c.proof || k.parentThread) return null
    const steps = c.l?.steps || c.proof.steps
    if (!steps.length) return null
    const i = Math.min(steps.length - 1, Math.max(0, thread.cursor - 1))
    const diagram = c.lab ? { lab: c.lab, step: Math.min(2, i) } : c.l ? { step: i } : steps[i]
    return { diagram, number: i + 1, total: steps.length, ask: c.l?.steps[i].ask }
  }
  function plan() {
    if (k.parentThread || c.held || !c.proof) return []
    return classroomPlan(c.l, c.lab)
  }
  if (p.op === 'classCheck') {
    const step = Number.isInteger(p.index) && plan()[p.index]
    requireThat(step && step.choices.includes(p.choice))
    const checks = (thread.checks ??= {})
    const previous = checks[p.index]
    requireThat(
      !previous?.correct && (previous?.tries || 0) === p.tries && p.turn === thread.messages.length,
      '記録が変わったよ。教室を開き直してね。',
    )
    checks[p.index] = {
      choice: p.choice,
      correct: p.choice === step.value,
      tries: p.tries + 1,
      date: now,
    }
    persist(k, c, threadId, thread)
    return checks[p.index]
  }
  const result = () => ({
    scenes: plan().map(({ value, ...s }, index) => {
      const narration = c.l ? s.line + ' ' + s.ask : s.line
      const clip = createHash('sha256').update(narration).digest('hex').slice(0, 16)
      const offset = (threadId.charCodeAt(threadId.length - 2) + index) % s.choices.length
      return {
        ...s,
        clip,
        choices: s.choices.slice(offset).concat(s.choices.slice(0, offset)),
        check: thread.checks?.[index],
      }
    }),
    board: board(),
    messages: thread.messages,
    question: c.question,
    first: c.first,
    canRead: !!c.source?.photo,
    canSupplement: !!c.source && !require('./worksheet').info(c.source.id),
    held: !!c.held,
    topic: c.l?.id,
    variant: c.l?.v,
  })
  if (p.op === 'openTutor') return result()
  const text = String(p.text || '').trim()
  requireThat(text.length > 0 && text.length <= 180, '180文字以内で質問してね。')
  requireThat(thread.messages.length < 40, 'この問題のやりとりは40回までです。')
  if (p.turn !== thread.messages.length) throw Error('記録が更新されました。開き直してね。')
  const work = normalize(text)
    .replace(/^[^\d(\-]*?(?=[\d(\-])/, '')
    .replace(/(です|だよ|だと思う|になる|かな|であってる|で合ってる)?[。?]?$/, '')
  const action = Object.hasOwn(examples, p.action)
    ? p.action
    : /[\d)]\s*[+*\-÷=/]/.test(work)
      ? 'work'
      : intent(text)
  const proof = c.proof,
    steps = proof?.steps || []
  const message = { text, date: now, action }
  const reference = proof?.answer
  const hold = () => {
    c.held = true
    const a = c.a || c.item
    a.held = true
    message.reply = 'いったん保留にしたよ。まちがいには数えないよ。ほかの問題に進めるよ。'
  }
  const equation = (s) => s.left + ' ' + s.op + ' ' + s.right + ' ＝ ' + s.value
  if (p.op === 'aiChat') {
    requireThat(typeof aiReply?.reply === 'string')
    message.action = 'ai'
    message.reply = aiReply.reply
    message.cue = aiReply.cue
    message.scene = Number.isInteger(p.scene) && plan()[p.scene] ? p.scene : 0
  } else if (action === 'hold') hold()
  else if (action === 'scan') {
    message.reply = c.source
      ? '写真の式と答えを見くらべよう。読み直した結果は、確認してから記録するよ。'
      : '画面で選んだ最初の答えは「' + c.first + '」だよ。入力と計算を別々に確かめよう。'
  } else if (action === 'challenge') {
    if (c.first == null) message.reply = 'まだ最初の答えがないよ。いっしょに考えよう。'
    else if (c.a && c.a.correct == null) {
      hold()
      message.reply = '読み取った答えや条件を確かめてね。' + message.reply
    } else if (
      c.lab &&
      c.lab.diagram[1] !== 24 &&
      c.source &&
      require('./worksheet').info(c.source.id)?.raw
    ) {
      hold()
      message.reply =
        '確認した式では ' +
        proof.expression +
        ' ＝ ' +
        reference +
        '。問題文と式の対応をもう一度見よう。' +
        message.reply
    } else if (!proof || (c.l && !same(reference, c.expected))) {
      hold()
      message.reply = '条件や図を式だけでは検証できないよ。' + message.reply
    } else {
      if (c.source && !same(reference, c.expected)) {
        message.revision = { from: c.expected, to: reference }
        c.expected = reference
        for (const a of c.attempts) {
          a.previousCorrect ??= a.correct
          a.correct = same(a.value, reference)
          a.held = false
          a.revisedAt = now
        }
      }
      const right = same(c.first, reference)
      const badExpression = c.l?.id < 3 && c.expression !== c.l.formula
      const a = c.a || c.item
      c.held = false
      a.held = false
      if (c.event) {
        a.correct = right && !badExpression
        a.independ = a.correct && !a.helped && a.adult === 'no' && a.fresh
      }
      message.reply =
        (message.revision
          ? 'こちらの採点に誤りがあったよ。ごめんね。記録を直したよ。'
          : 'もう一度、式から計算したよ。') +
        (right
          ? badExpression
            ? '答えの数は合っているよ。選んだ式「' + c.expression + '」と見くらべよう。'
            : '答えの数は合っているよ。'
          : '最初の答え「' + c.first + '」とは違うね。') +
        '\n' +
        (c.l?.formula || proof.expression) +
        ' ＝ ' +
        reference +
        (proof.note ? '\n' + proof.note : '') +
        '\n途中の考え方は、別の式を送ってくれたら確認できるよ。'
    }
  } else if (action === 'work') {
    try {
      const check = validateWork(work)
      if (!check.consistent)
        message.reply =
          '等号の左右がちがうよ。順番に計算すると ' +
          check.values.map((v) => v.answer).join('、') +
          ' だよ。記録は変えないよ。'
      else
        message.reply =
          'その式の値は ' +
          check.value +
          '。' +
          (!proof
            ? '問題の条件に合うかは、まだ確かめられないよ。'
            : same(check.value, reference)
              ? '答えの数は同じだね。どの数が何を表すかも確かめよう。'
              : 'お手本と値が違うよ。どの数から計算したかな？') +
          ' 最初の記録はそのままだよ。'
    } catch {
      message.reply = '式を１行で送ってね。かけ算は ×、わり算は ÷、分数は 1/2 の形だよ。'
    }
  } else if (action === 'alternative') {
    message.reply =
      'どんな式で考えたのかな？ 途中の式も「＝」でつないで送ってね。式の値と等号を確かめるよ。'
  } else if (action === 'picture') {
    const s = steps[Math.max(0, thread.cursor - 1)]
    if (c.lab) {
      message.diagram = { lab: c.lab, step: Math.max(0, Math.min(2, thread.cursor - 1)) }
      message.reply = c.lab.hint
    } else if (c.l) {
      message.diagram = { step: Math.min(c.l.steps.length - 1, Math.max(thread.cursor - 1, 0)) }
      message.reply = '図と見くらべよう。' + c.l.steps[message.diagram.step].hint
    } else if (s) {
      message.reply = '数のつながりを見てみよう。' + equation(s)
      message.diagram = s
    } else message.reply = '図の条件が足りないよ。元の写真を確認してみてね。'
  } else if (['why', 'hint', 'next'].includes(action)) {
    if (action === 'why') thread.cursor = 0
    const i = thread.cursor
    const s = steps[i],
      guide = c.l?.steps[i]
    if (!proof)
      message.reply =
        '問題の数や図の対応がはっきりしないよ。考えた式を送ってくれたら、その計算を確かめるよ。'
    else if (action === 'hint')
      message.reply =
        guide?.hint ||
        (s
          ? '「' + s.left + ' ' + s.op + ' ' + s.right + '」から考えてみよう。'
          : '最後の計算を逆から確かめよう。')
    else if (guide || (!c.l && s)) {
      message.reply =
        i +
        1 +
        'つめ。' +
        (guide ? guide.ask + '\n' + guide.hint + ' → ' + guide.value : equation(s))
      thread.cursor++
    } else
      message.reply =
        'ここまでをまとめると、' +
        (c.l?.formula || proof.expression) +
        ' ＝ ' +
        reference +
        '。' +
        (proof.note || '') +
        ' つぎは自分でもう一度やってみよう。'
  } else
    message.reply =
      'この問題の計算を一緒に考えよう。「ヒント」「次の一歩」を選ぶか、考えた式を書いてね。'
  thread.messages.push(message)
  persist(k, c, threadId, thread)
  return result()
}
function prompt(k, p) {
  const record = turn(k, { ...p, op: 'openTutor' })
  requireThat(
    record.messages.length === p.turn &&
      p.turn < 40 &&
      typeof p.text === 'string' &&
      p.text.trim() &&
      p.text.length <= 180,
    '質問または記録を確認してね。',
  )
  const c = context(k, p.target)
  const info = c.source && require('./worksheet').info(c.source.id)
  const index = Number.isInteger(p.scene) && record.scenes[p.scene] ? p.scene : 0
  const scene = record.scenes[index]
  const [type, topic, a, , time] = scene?.diagram || []
  const id = type === 'lab' ? topic : null
  const max = { 25: a, 26: time, 28: 360 }[id]
  const position =
    Number.isFinite(p.position) && p.position >= 0 && p.position <= max ? p.position : undefined
  return {
    grade: k.grade,
    board: scene
      ? {
          step: index + 1,
          total: record.scenes.length,
          transfer: scene.transfer,
          question: scene.ask,
          equation: scene.equation,
          guide: scene.line,
          lastChoice: scene.check?.choice,
          position,
          layers:
            id === 28 && Number.isInteger(p.layers) && p.layers >= 1 && p.layers <= time
              ? p.layers
              : undefined,
          control: { 25: '加えた水(g)', 26: '経過時間(分)', 28: '回転角度' }[id],
        }
      : record.board && {
          step: record.board.number,
          total: record.board.total,
          question: record.board.ask,
          calculation: c.l ? undefined : c.proof.steps[record.board.number - 1],
        },
    question: scene?.transfer ? scene.ask : record.question,
    first: scene?.transfer ? undefined : record.first,
    work: scene?.transfer ? undefined : info?.work,
    verified: record.held || scene?.transfer ? null : c.proof?.answer,
    formula: scene?.transfer ? scene.equation : c.proof?.expression,
    history: record.messages.slice(-5).map((m) => [m.text, m.reply]),
    text: p.text,
  }
}
module.exports = { turn, intent, prompt }
