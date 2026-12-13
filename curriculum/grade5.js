export default function grade5({ id, v, step, story, strip, frac, gcd, pick }) {
  if (id === 12) {
    const a = 800 + v * 100,
      b = pick(2, 3, 4, 1, 3, 2),
      d = (a * b) / 10
    const { formula, answer } = story(
      '定価' + a + '円のバッグが' + b * 10 + '%引きです。支払う金額は？',
      a - d,
      '円',
      a + '−' + a + '×' + b / 10,
    )
    step(
      '値引きされる金額は何円？',
      d,
      '10%分を求めてから、色のついた数だけかけよう。',
      strip(10, b, '割引分'),
      [a - d, a / 10 + 5],
      a + '円 × ' + b / 10,
    )
    step(
      '実際に支払う金額は？',
      a - d,
      '定価から値引き分を引こう。',
      strip(10, b, '割引 ' + d + '円'),
      [d, a + d],
      a + '−' + d,
    )
  } else if (id === 13) {
    const a = pick(2, 3, 4, 3, 5, 4),
      b = pick(3, 4, 6, 5, 2, 5),
      m = (a * b) / gcd(a, b),
      sum = m / a + m / b
    const { formula, answer } = story(
      '1/' + a + 'm と 1/' + b + 'm のリボンをつなぎます。合わせて何m？',
      frac(sum, m),
      'm',
      '1/' + a + '＋1/' + b,
    )
    step(
      '分母の最小公倍数は？',
      m,
      '両方の分母の倍数を書き出そう。',
      ['fraction', a, b, m, 0],
      [m * 2, m + 1],
    )
    step(
      '合わせた長さは何m？',
      answer,
      '同じ幅のマスを数えて、分子を足そう。',
      ['fraction', a, b, m, 1],
      ['2/' + (a + b), frac(sum - 1, m)],
      m / a + '/' + m + ' ＋ ' + m / b + '/' + m,
    )
  } else if (id === 14) {
    const a = 45 + v * 5,
      b = 2 + (v % 4)
    const { formula, answer } = story(
      'バスが ' + b + '時間で ' + a * b + 'km 進みました。平均の時速は？',
      a,
      'km/h',
      a * b + '÷' + b,
    )
    step('道のりをいくつに等分する？', b, '１時間ずつに区切ろう。', strip(b, 1, '１時間分'))
    step(
      '時速何km？',
      a,
      '道のりをかかった時間で割ろう。',
      strip(b, 1, '１時間分'),
      [a * b, a + b],
      formula,
    )
  }
}
