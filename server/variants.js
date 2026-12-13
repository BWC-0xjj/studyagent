const { one, all } = require('./database')
const { interpret, info, insert } = require('./worksheet')
const { check } = require('./model')
const { same, solve } = require('./arithmetic')
// Generate from confirmed quantities, never reuse the student's photo or written solution.
function candidate(base, n) {
  const { kind, values = [], unit = '' } = base
  const [a, b, c] = values
  let x = a,
    y = b,
    z = c,
    question
  switch (kind) {
    case 'salt':
      x = a + 10 * n
      y = b + n
      question = y + '%の食塩水' + x + 'gに同じ重さの水を加えます。濃度は何%ですか。'
      break
    case 'meeting':
      x = a + n * 5
      z = (x + b) * (c / (a + b) + n)
      question =
        z +
        'm離れた２人が同時に向かい合って分速' +
        x +
        'mと分速' +
        b +
        'mで歩きます。何分後に出会いますか。'
      break
    case 'fold':
      x = a + 2 * n
      question =
        '一辺' +
        x +
        'cmの正方形の紙を右から左に半分に折り、上から下に半分に折ります。上から見た面積は何平方cmですか。'
      break
    case 'box':
      x = a + n
      question = '横' + x + 'cm、たて' + b + 'cm、高さ' + c + 'cmの直方体の体積は何立方cmですか。'
      break
    case 'river':
      z = c * (n + 1)
      question =
        '静水で時速' +
        a +
        'kmの船で、時速' +
        b +
        'kmの川を片道' +
        z +
        'km往復します。何時間かかりますか。'
      break
    case 'choices':
      x = 2 + ((a + n - 2) % 4)
      y = 2 + ((b + Math.floor(n / 4) - 2) % 4)
      question =
        'パンが' + x + '種類、飲み物が' + y + '種類あります。それぞれ1種類ずつ選ぶと何通りですか。'
      break
    case 'calculation': {
      const d = base.lab?.diagram?.[1] === 24 ? base.lab.diagram[2] + 2 * n : null
      if (d) question = '(1/2+1/' + d + ')÷1/' + 2 * d
      else {
        const count = base.expression.match(/\d+(?:\.\d+)?(?:\/\d+)?/g).length
        let i = 0
        question = base.expression.replace(/\d+(?:\.\d+)?(?:\/\d+)?/g, (t) => {
          if (i++ !== (n - 1) % count) return t
          const inc = Math.ceil(n / count)
          return t.replace(/^\d+/, (v) => String(Number(v) + inc))
        })
      }
      break
    }
    default:
      return null
  }
  return {
    kind,
    values: [x, y, z].slice(0, values.length),
    unit,
    question,
    work: [],
    uncertain: false,
    label: 'やり直しドリル',
  }
}
function create(k, source, now) {
  const row = one("SELECT * FROM notebook WHERE id=? AND kid=? AND status='ready'", source, k.id)
  check(row, 'この問題は選べません。')
  const attempts = JSON.parse(row.attempts),
    last = attempts.at(-1)
  check(last && !last.held && last.correct === false, '答えを確認したまちがいだけを選べます。')
  const meta = info(source)
  check(!meta?.parent, '元の問題から作ってね。')
  const base = meta || { kind: 'calculation', expression: row.question }
  const original = interpret({ ...base, question: row.question })
  check(original && same(original.answer, row.answer), 'この問題の変形はまだできません。')
  const previous = all('SELECT question FROM notebook WHERE kid=?', k.id)
  check(previous.length < 50, '問題帳は50問までです。')
  check(one('SELECT COUNT(*) n FROM insights WHERE parent=?', source).n < 3, '１問につき３問までです。')
  for (let n = 1; n <= 36; n++) {
    const item = candidate({ ...base, expression: original.expression }, n)
    const proof = item && interpret(item)
    if (
      !proof ||
      same(proof.answer, original.answer) ||
      !same(solve(proof.expression).answer, proof.answer) ||
      previous.some((x) => x.question === item.question)
    )
      continue
    if (!original.answer.includes('/') && proof.answer.includes('/')) continue
    return insert(k, item, now, null, source)
  }
  throw Error('同じ難しさで作れる問題がありません。')
}
module.exports = { create, candidate }
