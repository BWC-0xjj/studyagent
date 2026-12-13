export default function grade4({ id, v, step, story, strip, grid }) {
  if (id === 9) {
    const a = 3 + v,
      b = 5 + v
    const { formula, answer } = story(
      'たて' + a + 'm、横' + b + 'mの長方形の花だん。面積は？',
      a * b,
      '㎡',
      a + '×' + b,
    )
    step('１段に１㎡のマスは何個？', b, '横の長さを見よう。', grid(b, a))
    step(
      '全部で何㎡？',
      a * b,
      '同じ数のマスがたてに何段あるかな？',
      grid(b, a),
      [2 * (a + b), a + b],
      formula,
    )
  } else if (id === 10) {
    const a = 7 + v,
      b = 5 + v
    const { formula, answer } = story(
      'ジュースが ' + a / 10 + 'L と ' + b / 10 + 'L あります。合わせて何L？',
      (a + b) / 10,
      'L',
      a / 10 + '＋' + b / 10,
    )
    step('0.1L が合わせて何個分？', a + b, '0.1L を１つのマスで表そう。', [
      'grid',
      10,
      Math.ceil((a + b) / 10),
      a + b,
    ])
    step(
      '何Lになるかな？',
      +answer,
      '10マスで 1L だよ。',
      ['grid', 10, Math.ceil((a + b) / 10), a + b],
      [a + b, (a + b - 1) / 10],
      formula,
    )
  } else if (id === 11) {
    const a = 120 + v * 10,
      b = 3 + (v % 3),
      c = 1000
    const { formula, answer } = story(
      '１冊' + a + '円のノートを' + b + '冊買い、' + c + '円出しました。おつりは？',
      c - a * b,
      '円',
      c + '−' + a + '×' + b,
    )
    step('代金は何円？', a * b, '１冊分に冊数をかけよう。', strip(b, b, '１冊 ' + a + '円'))
    step(
      'おつりは何円？',
      c - a * b,
      '出した金額から代金をひこう。',
      strip(100, (a * b) / 10, '代金（１目盛り10円）'),
      [],
      c + '−' + a * b,
    )
  }
}
