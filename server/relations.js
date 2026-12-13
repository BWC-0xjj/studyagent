// Model-selected shapes are hints. Only allow a small set of confirmed physical relations.
const { solve } = require('./arithmetic')
function relation({ kind, values, question, unit }) {
  if (!values?.every((x) => Number.isInteger(x) && x > 0 && x <= 10000)) return null
  const text = question.normalize('NFKC').replace(/\s/g, '')
  const tokens = (text.match(/\d+(?:\.\d+)?/g) || []).map(Number)
  const pool = tokens.slice()
  for (const n of values) {
    const pos = pool.indexOf(n)
    if (pos === -1) return null
    pool.splice(pos, 1)
  }
  if (
    pool.some(
      (n) =>
        !(
          { choices: [1], salt: [values[0]], meeting: [2], fold: [2], box: [], river: [] }[kind] || []
        ).includes(n),
    )
  )
    return null
  if (
    !values.every((n) => tokens.includes(n)) ||
    /ただし|途中|休み|休憩|追い|遅れ|遅く|後に出発|求めない|[①-⑳]|[0-9]\.[0-9]/.test(text)
  )
    return null
  const [a, b, c] = values
  function build(topic, params, expression, hint) {
    const result = solve(expression)
    return { ...result, topic, lab: { diagram: ['lab', topic, ...params], hint } }
  }
  const u = unit.normalize('NFKC')
  switch (kind) {
    case 'salt':
      if (
        values.length === 2 &&
        a <= 3000 &&
        b <= 30 &&
        u === '%' &&
        /食塩水/.test(text) &&
        /水/.test(text) &&
        /加え|入れ|足し/.test(text) &&
        /何%|濃度/.test(text) &&
        (/同じ重さ|同量/.test(text) || tokens.filter((x) => x === a).length === 2) &&
        text.includes(a + 'g') &&
        text.includes(b + '%')
      )
        return build(
          25,
          [a, b],
          a + '×' + b + '÷100÷(' + a + '+' + a + ')×100',
          '水を足しても食塩の重さは同じ。全体の重さを動かしてみよう。',
        )
      break
    case 'meeting':
      if (
        values.length === 3 &&
        a <= 300 &&
        b <= 300 &&
        u === '分' &&
        /同時/.test(text) &&
        /向かい|向かって/.test(text) &&
        /出会|会い/.test(text) &&
        text.includes(c + 'm') &&
        text.includes('分速' + a + 'm') &&
        text.includes('分速' + b + 'm') &&
        c % (a + b) === 0
      )
        return build(
          26,
          [a, b, c / (a + b)],
          c + '÷(' + a + '+' + b + ')',
          '１分で２人の距離はどれだけ縮まるかな？ 時計を動かそう。',
        )
      break
    case 'fold':
      if (
        values.length === 1 &&
        ['cm2', '平方cm', '平方センチメートル'].includes(u) &&
        /正方形/.test(text) &&
        /半分/.test(text) &&
        /折/.test(text) &&
        /横|左/.test(text) &&
        /縦|たて|下/.test(text) &&
        /見た|見える|重なった/.test(text) &&
        text.includes(a + 'cm') &&
        a <= 100
      )
        return build(27, [a], a + '×' + a + '÷2÷2', '１回目で横、２回目でたての長さが半分になるよ。')
      break
    case 'box':
      if (
        values.length === 3 &&
        ['cm3', '立方cm', '立方センチメートル'].includes(u) &&
        /直方体/.test(text) &&
        /体積/.test(text) &&
        !/切|取り|くり|穴|水/.test(text) &&
        values.every((n) => n <= 100 && text.includes(n + 'cm')) &&
        tokens.length === 3 &&
        tokens.sort().join() === values.slice().sort().join()
      )
        return build(
          28,
          values,
          a + '×' + b + '×' + c,
          '底面積を求めたら、高さをかけよう。立体を回して確かめてね。',
        )
      break
    case 'river':
      if (
        values.length === 3 &&
        u === '時間' &&
        a > b &&
        a <= 99 &&
        /往復/.test(text) &&
        /静水/.test(text) &&
        /片道/.test(text) &&
        text.includes('静水で時速' + a + 'km') &&
        text.includes('時速' + b + 'kmの川') &&
        text.includes('片道' + c + 'km') &&
        c % (a + b) === 0 &&
        c % (a - b) === 0
      )
        return build(
          29,
          values,
          c + '÷(' + a + '+' + b + ')+' + c + '÷(' + a + '−' + b + ')',
          '下りは川の流れを足して、上りは引こう。往復の時間を比べてね。',
        )
      break
    case 'choices':
      if (
        values.length === 2 &&
        a <= 5 &&
        b <= 5 &&
        u === '通り' &&
        /パン/.test(text) &&
        /飲み物/.test(text) &&
        /1種類ずつ|1つずつ/.test(text) &&
        text.includes('パンが' + a + '種類') &&
        text.includes('飲み物が' + b + '種類') &&
        !/除|以外|同じ|できない/.test(text)
      )
        return build(30, values, a + '×' + b, '１つのパンから何本の枝が伸びるかな？')
  }
  return null
}
module.exports = relation
