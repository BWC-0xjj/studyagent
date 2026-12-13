export default function grade3({ id, v, step, story, strip, grid }) {
  if (id === 6) {
    const a = 3 + (v % 3),
      b = 3 + v
    const { formula, answer } = story(
      'クッキー ' + a * b + 'まいを ' + a + '人に 同じ数ずつ 分けます。１人分は？',
      b,
      'まい',
      a * b + '÷' + a,
    )
    step('いくつの グループに 分ける？', a, '１人ずつに お皿を おこう。', grid(a, 1))
    step('１人分は 何まい？', b, 'たて１列が １人分だよ。', grid(a, b), [], formula)
  } else if (id === 7) {
    const a = 4 + v,
      b = 3 + (v % 3),
      n = a * b + (v % 2) + 1
    const { formula, answer } = story(
      n + '人が ' + a + '人乗りの車で 出かけます。全員が乗るには 最低何台 必要？',
      b + 1,
      '台',
      n + '÷' + a + '＝' + b + ' あまり ' + (n % a) + ' → ' + b + '＋1',
    )
    step('満員にできるのは 何台？', b, '全員がそろった列を数えよう。', ['grid', a, b + 1, n])
    step('全員が乗るには 何台？', b + 1, 'あまった人も 車が１台いるね。', ['grid', a, b + 1, n])
  } else if (id === 8) {
    const a = 4 + v,
      b = 3 + (v % 3),
      c = 5 + v
    const { formula, answer } = story(
      '１箱に ' + a + 'この りんごが ' + b + '箱。' + c + 'こ 売れました。のこりは？',
      a * b - c,
      'こ',
      a + '×' + b + '−' + c,
    )
    step('はじめに 何こ？', a * b, '１箱分に箱数をかけよう。', grid(a, b))
    step(
      'のこりは 何こ？',
      a * b - c,
      '売れた数をひこう。',
      strip(a * b, c, '売れた分'),
      [],
      a * b + '−' + c,
    )
  }
}
