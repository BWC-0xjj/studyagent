const { one, run } = require('./database')
const { randomUUID } = require('node:crypto')
const { check } = require('./model')
const { scalar, normalize, solve, same, inferTopic, validateWork } = require('./arithmetic')
const day = 86400000
function image(p) {
  check(
    typeof p.photo === 'string' &&
      p.photo.length <= 2700000 &&
      /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/=]+$/.test(p.photo),
    '画像を小さくしてください。',
  )
  return p.photo
}
function field(s, n) {
  check(typeof s === 'string' && s.length <= n, '読み取った内容を確認してください。')
  return s.trim()
}
function preview(k, p, now, items) {
  check(items.length, '問題が見つかりません。明るい場所でもう一度撮ってね。')
  const rows = items.map((item) => {
    check(
      item &&
        Array.isArray(item.work) &&
        item.work.length <= 20 &&
        Array.isArray(item.values) &&
        item.values.length <= 4 &&
        item.values.every(Number.isSafeInteger),
      'ページを分けてください。',
    )
    const row = {
      label: field(item.label, 40),
      question: field(item.question, 600),
      answer: field(item.answer, 60),
      unit: field(item.unit, 20),
      work: item.work.map((x) => field(x, 160)),
      uncertain: item.uncertain !== false,
      kind: field(item.kind, 25),
      values: item.values,
    }
    return { ...row, relation: interpret(row)?.expression || '' }
  })
  const id = randomUUID()
  run('DELETE FROM worksheets WHERE kid=? AND preview IS NOT NULL', k.id)
  run(
    'INSERT INTO worksheets VALUES(?,?,?,?,?)',
    id,
    k.id,
    image(p),
    now + 1800000,
    JSON.stringify(rows),
  )
  return { sheet: id, items: rows }
}
function audit(lines) {
  return lines.map((line) => {
    try {
      if (!normalize(line).includes('=')) return { line, note: '式のメモ・等号なし' }
      const check = validateWork(line)
      return {
        line,
        note: check.consistent
          ? '左右の値は同じ'
          : '左右の値が違う：' + check.values.map((s) => s.answer).join(' と '),
        mismatch: !check.consistent,
      }
    } catch {
      return { line, note: '読み方を確認してね' }
    }
  })
}
function interpret(row) {
  if (row.uncertain) return null
  try {
    if (row.kind !== 'calculation') return require('./relations')(row)
    const proof = solve(row.question)
    if (!proof.steps.length || !/^\d{1,8}(?:\/[1-9]\d{0,5})?$/.test(proof.answer)) return null
    const match = proof.expression.replaceAll(' ', '').match(/^\(1\/2\+1\/(\d+)\)÷1\/(\d+)$/)
    const d = Number(match?.[1])
    const lab =
      d >= 4 && d <= 100 && d % 2 === 0 && +match[2] === 2 * d
        ? { diagram: ['lab', 24, d], hint: 'かっこの中の分母をそろえてから、逆数をかけよう。' }
        : null
    return { ...proof, topic: inferTopic(proof), lab }
  } catch {
    return null
  }
}
function insert(k, item, now, sheet = null, parent = null) {
  const id = randomUUID()
  const proof = interpret(item)
  const value = normalize(item.answer)
  let valid = false
  try {
    scalar(value)
    valid = true
  } catch {}
  const graded = !!proof && valid
  const attempts = parent
    ? []
    : [
        {
          value: value || '未記入',
          date: now,
          method: 'worksheet',
          correct: graded ? same(value, proof.answer) : null,
          held: !graded,
        },
      ]
  const expiry = now + 7 * day
  run(
    'INSERT INTO notebook VALUES(?,?,?,?,?,?,?,?,?,?,?)',
    id,
    k.id,
    k.room,
    null,
    expiry,
    proof ? 'ready' : 'pending',
    proof?.topic ?? null,
    item.question,
    proof?.answer ?? null,
    JSON.stringify(attempts),
    now,
  )
  const info = {
    label: item.label,
    unit: item.unit,
    work: audit(item.work),
    raw: item.raw,
    kind: item.kind,
    values: item.values,
    expression: proof?.expression,
    lab: proof?.lab,
    parent,
    uncertain: item.uncertain,
  }
  run('INSERT INTO insights VALUES(?,?,?,?,?)', id, sheet, k.id, JSON.stringify(info), parent)
  return id
}
function save(k, p, now) {
  const row = one('SELECT * FROM worksheets WHERE kid=? AND id=? AND preview IS NOT NULL', k.id, p.sheet)
  check(row, '読み取りの期限が切れました。撮り直してください。')
  const rows = JSON.parse(row.preview)
  check(
    Array.isArray(p.items) &&
      p.items.length > 0 &&
      p.items.length <= rows.length &&
      p.confirmed === true,
    '確認した問題を選んでね。',
  )
  check(
    one('SELECT count(*) n FROM notebook WHERE kid=?', k.id).n + p.items.length <= 50,
    '問題帳は50問までです。',
  )
  const seen = new Set()
  for (const item of p.items) {
    const raw = rows[item.index]
    check(Number.isInteger(item.index) && raw && !seen.has(item.index))
    seen.add(item.index)
    const question = field(item.question, 600)
    check(question, '問題文を確認してね。')
    const work = field(item.work, 3200).split('\n').filter(Boolean)
    check(work.length <= 20 && work.every((s) => s.length <= 160), '途中式は１行160字、20行以内です。')
    const changed = question !== raw.question
    const kind = changed ? 'calculation' : raw.kind
    const uncertain = raw.uncertain || item.hold === true || (changed && raw.kind !== 'calculation')
    insert(
      k,
      { ...raw, raw, question, answer: field(item.answer, 60), work, kind, uncertain },
      now,
      p.sheet,
    )
  }
  run('UPDATE worksheets SET preview=NULL,expiry=? WHERE id=?', now + 7 * day, p.sheet)
}
function info(source) {
  return JSON.parse(one('SELECT data FROM insights WHERE source=?', source)?.data || 'null')
}
function remove(source) {
  const row = one('SELECT sheet FROM insights WHERE source=?', source)
  run('DELETE FROM insights WHERE source=?', source)
  if (row?.sheet)
    run(
      'DELETE FROM worksheets WHERE id=? AND NOT EXISTS (SELECT 1 FROM insights WHERE sheet=?)',
      row.sheet,
      row.sheet,
    )
}
module.exports = { image, preview, interpret, save, info, remove, insert, audit }
