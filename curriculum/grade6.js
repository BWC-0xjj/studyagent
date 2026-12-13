export default function grade6({ id, v, step, story, strip, frac, pick }) {
  if (id === 15) {
    const a = pick(2, 3, 2, 4, 3, 5),
      b = pick(3, 5, 5, 3, 4, 2),
      k = pick(60, 50, 30, 50, 80, 70),
      t = (a + b) * k
    const { formula, answer } = story(
      '原液と水を ' + a + '：' + b + ' の比で混ぜ、' + t + 'mL のジュースを作ります。原液は何mL？',
      a * k,
      'mL',
      t + '÷（' + a + '＋' + b + '）×' + a,
    )
    step('全体は比のいくつ分？', a + b, '原液と水の両方の長さを足そう。', strip(a + b, a, '原液'), [
      a * b,
      b,
    ])
    step(
      '１目盛りは何mL？',
      k,
      '全体を等しい幅に分けよう。',
      strip(a + b, 1, '１目盛り'),
      [t, k + 10],
      t + ' ÷ ' + (a + b),
    )
    step(
      '原液は何mL？',
      a * k,
      '原液の目盛りの数だけかけよう。',
      strip(a + b, a, '原液'),
      [k, b * k],
      k + ' × ' + a,
    )
  } else if (id === 16) {
    const r = 3 + v
    const { formula, answer } = story(
      '直径' + 2 * r + 'm の円形の花だん。円周率を3.14とすると面積は何㎡？',
      +(r * r * 3.14).toFixed(2),
      '㎡',
      r + '×' + r + '×3.14',
    )
    step('半径は何m？', r, '中心から円の端までが半径だよ。', ['circle', r, 0], [r * 2, r * 4])
    step(
      '面積は何㎡？',
      answer,
      '細かく分けて並べると、縦が半径、横が円周の半分の長方形に近づくよ。',
      ['circle', r, 1],
      [(2 * r * 3.14).toFixed(2), (r * r * 3.14 * 4).toFixed(2)],
      formula,
    )
  } else if (id === 17) {
    const d = pick(8, 9, 10, 12, 14, 15),
      k = pick(3, 4, 3, 5, 6, 5),
      num = 2 * k
    const { formula, answer } = story(
      frac(num, d) + 'm のリボンを ' + frac(2, d) + 'm ずつに切ります。何本できますか？',
      k,
      '本',
      frac(num, d) + '÷' + frac(2, d),
    )
    step(
      '1/' + d + 'm を単位にすると、全体には何個ある？',
      num,
      '１mを同じ幅で区切り直そう。',
      strip(d, num, 'リボンの長さ'),
      [k, d],
    )
    step(
      '２目盛りずつまとめると何本？',
      k,
      '１本分は小さいマス２つ分だよ。',
      ['pairs', d, num],
      [num, d],
      num + '÷2',
    )
  }
}
