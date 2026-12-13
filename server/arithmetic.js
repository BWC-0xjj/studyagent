// Small exact calculator. No eval, implicit products, symbols or executable input.
const normalize = (input) =>
  String(input ?? '')
    .normalize('NFKC')
    .trim()
    .replace(/[−–]/g, '-')
    .replace(/[×xX]/g, '*')
const format = (value) => value.replaceAll('*', '×').replaceAll('-', '−')
function gcd(a, b) {
  return b ? gcd(b, a % b) : a < 0n ? -a : a
}
function rational(n, d = 1n) {
  if (!d) throw Error('0では割れません')
  const g = gcd(n, d) * (d < 0n ? -1n : 1n)
  n /= g
  d /= g
  return { n, d, text: d === 1n ? String(n) : n + '/' + d }
}
function scalar(text) {
  if (!/^-?\d{1,10}(?:\.\d{1,8}|\/\d{1,10})?$/.test(text)) throw Error('数字か分数で答えてね')
  if (text.includes('/')) return rational(...text.split('/').map(BigInt))
  const [a, b = ''] = text.split('.')
  return rational(BigInt(a + b), 10n ** BigInt(b.length))
}
function same(a, b) {
  try {
    return scalar(normalize(a)).text === scalar(normalize(b)).text
  } catch {
    return false
  }
}
function solve(input) {
  const expr = normalize(input)
    .replace(/\s*[=]\s*[?]?$/, '')
    .trim()
  if (!expr || expr.length > 120 || /[^\d.\s()+*÷/\-]/.test(expr))
    throw Error('計算式だけを入力してください')
  const parts = expr.match(/\d+(?:\.\d+)?(?:\/\d+)?|[^\s]/g) || []
  if (parts.length > 50) throw Error('式を短くしてください')
  let i = 0
  const steps = []
  function atom() {
    const t = parts[i++]
    if (t === '(') {
      const value = parse(0)
      if (parts[i++] !== ')') throw Error('かっこを確認してください')
      return value
    }
    if (t === '-') {
      const r = atom()
      return rational(-r.n, r.d)
    }
    return scalar(t)
  }
  function parse(min) {
    let x = atom()
    while (i < parts.length) {
      const symbol = parts[i],
        priority = { '+': 1, '-': 1, '*': 2, '÷': 2 }[symbol] || 0
      if (priority <= min) break
      i++
      const y = parse(priority)
      const value =
        symbol === '+'
          ? rational(x.n * y.d + y.n * x.d, x.d * y.d)
          : symbol === '-'
            ? rational(x.n * y.d - y.n * x.d, x.d * y.d)
            : symbol === '*'
              ? rational(x.n * y.n, x.d * y.d)
              : rational(x.n * y.d, x.d * y.n)
      steps.push({ left: x.text, op: format(symbol), right: y.text, value: value.text })
      x = value
    }
    return x
  }
  const answer = parse(0)
  if (i !== parts.length || answer.text.length > 30) throw Error('数字と記号を確認してください')
  return { expression: format(expr), answer: answer.text, steps }
}
function validateWork(raw) {
  const sides = normalize(raw).split('=')
  if (sides.length > 5 || sides.some((x) => !x.trim())) throw Error('等号の前後に式を書いてね')
  const values = sides.map(solve)
  return {
    value: values[0].answer,
    consistent: values.every((x) => x.answer === values[0].answer),
    values,
  }
}
function auditLesson(l) {
  // Recalculate using the quantity expression rather than the supplied answer.
  if (l.id === 7) {
    const [n, d] = l.formula.match(/\d+/g).map(Number)
    const res = solve(n + '÷' + d)
    return { ...res, answer: String(Math.ceil(n / d)), note: 'あまりが出たら、もう１台必要だよ。' }
  }
  if (l.id === 20) {
    const result = solve(l.formula.split(' の商')[0])
    const [n, d = 1] = result.answer.split('/').map(Number)
    return { ...result, answer: String(Math.floor(n / d)), note: 'いっぱいになった袋だけを数えよう。' }
  }
  return solve(l.formula)
}
function inferTopic(proof) {
  const op = proof.steps.at(-1).op
  if (proof.expression.includes('/') && proof.steps.length > 1) return 24
  if (proof.expression.includes('/') && op === '+') return 13
  if (proof.expression.includes('.') && op === '+') return 10
  if (proof.expression.includes('/') && op === '÷') return 17
  if (proof.steps.length > 1) {
    const ops = proof.steps.map((s) => s.op).join('')
    if (ops === '×−') return 8
    if (ops === '+−') return 4
    if (ops === '+−−') return 18
    return null
  }
  return { '+': 1, '−': 0, '×': 3, '÷': 6 }[op] ?? null
}
module.exports = { solve, scalar, same, normalize, validateWork, auditLesson, inferTopic }
