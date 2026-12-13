export default function grade1({ id, v, step, op, story, pick, fruit, u }) {
  if (id < 3) {
    const a = id ? pick(4, 6, 3, 6, 2, 5) : pick(8, 6, 9, 7, 10, 8),
      b = id ? pick(3, 2, 5, 3, 4, 5) : pick(3, 2, 2, 4, 4, 6)
    const noun = id === 1 ? pick('あひる', 'ねこ', 'いぬ', 'うさぎ', 'ひよこ', 'りす') : fruit
    const count = (n) => n + (id === 1 ? (v === 0 || v === 3 || v === 4 ? 'わ' : 'ひき') : u)
    const sign = id ? '＋' : '−',
      val = id ? a + b : a - b
    const text =
      id === 0
        ? noun +
          'が ' +
          count(a) +
          ' あります。ともだちに ' +
          count(b) +
          ' あげました。のこりは いくつ？'
        : id === 1
          ? noun +
            'が ' +
            count(a) +
            ' います。あとから ' +
            count(b) +
            ' きました。ぜんぶで ' +
            (v === 0 || v === 3 || v === 4 ? 'なんわ？' : 'なんびき？')
          : 'かごに ' + noun + 'が ' + count(a) + ' と ' + count(b) + '。あわせて いくつ？'
    const { formula, answer } = story(
      text,
      val,
      id === 1 ? (v === 0 || v === 3 || v === 4 ? 'わ' : 'ひき') : u,
      a + sign + b,
    )
    step(
      id ? 'ふえる？ へる？' : 'じぶんの ぶんは どうなる？',
      id ? 'ふえる' : 'へる',
      id ? 'いっしょに するよ。' : 'ともだちに わたすよ。',
      ['move', a, b, id],
      ['かわらない', id ? 'へる' : 'ふえる'],
    )
    op(a, b, sign, ['dots', a, b, id])
    step(
      'こたえは いくつ？',
      val,
      id ? 'ぜんぶの まるを かぞえよう。' : 'わたした ぶんを のぞいて かぞえよう。',
      ['dots', a, b, id],
      [],
      formula + ' ＝ □',
    )
  }
}
