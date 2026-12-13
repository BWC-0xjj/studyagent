import entrance from './entrance.js'
import challenge from './challenges.js'
import grade1 from './grade1.js'
import grade2 from './grade2.js'
import grade3 from './grade3.js'
import grade4 from './grade4.js'
import grade5 from './grade5.js'
import grade6 from './grade6.js'
import { catalog, variants } from './catalog.js'
export { catalog, variants }
const gcd = (a, b) => (b ? gcd(b, a % b) : a)
const frac = (a, b) => {
  const d = gcd(a, b)
  return b === d ? String(a / d) : a / d + '/' + b / d
}
export function lesson(id, v = 0) {
  const s = [],
    base = catalog[id],
    pick = (...values) => values[v],
    u = pick('こ', 'まい', 'こ', 'ほん', 'こ', 'こ'),
    fruit = pick('りんご', 'シール', 'みかん', 'えんぴつ', 'クッキー', 'いちご')
  let question,
    answer,
    unit = '',
    formula
  // Diagrams: transfer, groups, grid, strip, split, and sectors.
  function step(ask, correct, hint, diagram, other = [], caption = '') {
    const value = String(correct),
      list = [value, ...other.map(String)]
    for (let k = 1; new Set(list).size < 3; k++) {
      if (!Number.isFinite(+correct)) throw Error('Missing choices: ' + ask)
      const candidate = Number(correct) + k * (k % 2 ? 1 : -1)
      list.push(String(Number((candidate >= 0 ? candidate : Number(correct) + k).toFixed(2))))
    }
    s.push({ ask, value, hint, diagram, caption, choices: [...new Set(list)].slice(0, 3) })
  }
  function story(text, val, suffix, exp) {
    question = text
    answer = String(val)
    unit = suffix
    formula = exp
    return { formula, answer }
  }
  function op(a, b, sign, diagram) {
    step(
      'どの しきに なるかな？',
      a + sign + b,
      sign === '−' ? 'あげると、じぶんの ぶんは へるね。' : 'ふたつを あわせると、かずが ふえるね。',
      diagram,
      [Math.max(a, b) + (sign === '−' ? '＋' : '−') + Math.min(a, b), a + sign + (b - 1)],
    )
  }
  const strip = (total, part, txt) => ['strip', total, part, txt]
  const grid = (a, b) => ['grid', a, b]
  const build =
    id >= 24
      ? entrance
      : base.challenge
        ? challenge
        : [grade1, grade2, grade3, grade4, grade5, grade6][base.grade - 1]
  build({ id, v, step, op, story, strip, grid, frac, gcd, pick, fruit, u })
  if (v >= 2) {
    const substitutions = {
      3: ['バスの いす', 'きょうしつの いす'],
      4: ['バス', 'でんしゃ'],
      5: ['ブロック', 'ビー玉'],
      6: ['クッキー', 'カード'],
      7: ['車', 'ボート'],
      8: ['りんご', 'みかん'],
      9: ['花だん', '畑'],
      10: ['ジュース', '水'],
      11: ['ノート', '絵本'],
      12: ['バッグ', '帽子'],
      13: ['リボン', 'ひも'],
      14: ['バス', '電車'],
      15: ['原液', '果汁'],
      16: ['花だん', '池'],
      17: ['リボン', 'ロープ'],
    }[id]
    if (substitutions) {
      const [old, next] = substitutions
      question = question.replaceAll(old, next)
      for (const step of s) {
        for (const key of ['ask', 'hint', 'caption']) step[key] = step[key].replaceAll(old, next)
        step.diagram = step.diagram.map((x) => (typeof x === 'string' ? x.replaceAll(old, next) : x))
      }
    }
  }
  return { ...base, v, question, answer, unit, formula, steps: s }
}
