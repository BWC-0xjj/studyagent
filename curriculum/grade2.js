export default function grade2({ id, v, step, story, strip, grid, pick }) {
  if (id === 3) {
    const a = pick(3, 4, 2, 5, 3, 4),
      b = pick(4, 5, 3, 3, 6, 6)
    const { formula, answer } = story(
      'バスの いすは １れつに ' + a + 'こ。' + b + 'れつ あると、ぜんぶで 何こ？',
      a * b,
      'こ',
      a + '×' + b,
    )
    step('１れつに 何こ ある？', a, '１れつだけ みてみよう。', grid(a, b))
    step(
      'ぜんぶで 何こ？',
      a * b,
      '１れつの 数を れつの 数だけ たそう。',
      grid(a, b),
      [a + b, a * (b - 1)],
      formula,
    )
  } else if (id === 4) {
    const a = 8 + v,
      b = 3 + v,
      c = pick(2, 5, 4, 3, 7, 6)
    const { formula, answer } = story(
      'バスに ' + a + '人。' + b + '人 のって、つぎに ' + c + '人 おりました。のこりは？',
      a + b - c,
      '人',
      a + '＋' + b + '−' + c,
    )
    step('のった あとは 何人？', a + b, 'はじめの 人数に たそう。', strip(a + b, b, 'のった人'))
    step(
      'おりた あとは 何人？',
      a + b - c,
      'いまの 人数から ひこう。',
      strip(a + b, c, 'おりた人'),
      [],
      a + b + '−' + c,
    )
  } else if (id === 5) {
    const a = pick(17, 19, 22, 23, 25, 27),
      b = pick(6, 7, 9, 8, 6, 7)
    const { formula, answer } = story(
      'ブロックが ' + a + 'こ。さらに ' + b + 'こ たすと、ぜんぶで 何こ？',
      a + b,
      'こ',
      a + '＋' + b,
    )
    const add = 10 - (a % 10)
    step(
      '１のくらいを 10に するには あと 何こ？',
      add,
      '10の まとまりを つくろう。',
      strip(10, 10 - (a % 10), 'あいている ところ'),
    )
    step(
      'あわせて 何こ？',
      a + b,
      '10の まとまりと のこりを あわせよう。',
      strip(a + b, b, 'たした分'),
      [],
      formula,
    )
  }
}
