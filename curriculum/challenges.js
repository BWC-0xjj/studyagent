// Stable IDs 18–23. Each lesson has at least three reasoning checkpoints.
export default function challenge({ id, v, step, story, strip, grid, pick }) {
  if (id === 18) {
    const a = 7 + v,
      b = 3 + (v % 2),
      c = 2 + (v % 3),
      d = 1 + (v % 2)
    const thing = v < 2 ? 'おりがみ' : 'シール'
    story(
      thing +
        'が ' +
        a +
        'まい。' +
        b +
        'まい もらって、' +
        c +
        'まい つかいました。のこりから ' +
        d +
        'まい あげると、なんまい のこる？',
      a + b - c - d,
      'まい',
      a + '＋' + b + '−' + c + '−' + d,
    )
    step('もらった あとは？', a + b, 'もらった ぶんを たそう。', strip(a + b, b, 'もらった ぶん'))
    step('つかった あとは？', a + b - c, 'つかった ぶんを ひこう。', strip(a + b, c, 'つかった ぶん'))
    step(
      'さいごに のこるのは？',
      a + b - c - d,
      'あげた ぶんも ひこう。',
      strip(a + b - c, d, 'あげた ぶん'),
    )
  } else if (id === 19) {
    const a = 4 + (v % 3),
      b = 3 + v,
      c = 2 + v,
      d = 3 + (v % 2)
    story(
      (v < 2 ? '赤い 花' : '赤い 星') +
        'の シールが １まいの 紙に ' +
        a +
        'こずつ、紙は ' +
        b +
        'まい。青い シールも ' +
        c +
        'こ あります。ぜんぶから ' +
        d +
        'こ つかうと、のこりは 何こ？',
      a * b + c - d,
      'こ',
      a + '×' + b + '＋' + c + '−' + d,
    )
    step('赤い シールは 何こ？', a * b, '１まいの 数に 紙の 数を かけよう。', grid(a, b))
    step('青も あわせると？', a * b + c, '青は いちどだけ たすよ。', strip(a * b + c, c, '青'))
    step('のこりは？', a * b + c - d, 'つかった 数を ひこう。', strip(a * b + c, d, 'つかった 数'))
  } else if (id === 20) {
    const a = 6 + (v % 4),
      b = 4 + v,
      c = 3 + v,
      n = a * b - c
    const item = v < 2 ? 'クッキー' : 'カード'
    story(
      item +
        'が １箱に ' +
        a +
        'まいずつ、' +
        b +
        '箱あります。' +
        c +
        'まいを見本にして、のこりを４まいずつ袋に入れます。いっぱいになる袋は何袋？',
      Math.floor(n / 4),
      '袋',
      '（' + a + '×' + b + '−' + c + '）÷4 の商',
    )
    step('全部で何まい？', a * b, '箱の数をかけよう。', grid(a, b))
    step('袋に入れるのは何まい？', n, '見本はのぞこう。', strip(a * b, c, '見本'))
    step(
      '４まい入りが何袋？',
      Math.floor(n / 4),
      '４つそろった段だけ数えよう。',
      ['grid', 4, Math.ceil(n / 4), n],
      [Math.ceil(n / 4), n % 4],
    )
  } else if (id === 21) {
    const a = 10 + 2 * v,
      b = 8 + v,
      c = 4 + (v % 2) * 2,
      d = 2 + (v % 3),
      g = a * b - c * d
    story(
      '横' +
        a +
        'm、たて' +
        b +
        'mの長方形の' +
        (v < 2 ? '庭' : '畑') +
        'のすみに、横' +
        c +
        'm、たて' +
        d +
        'mの池があります。池以外を２つの同じ面積に分けると、１つ分は何㎡？',
      g / 2,
      '㎡',
      '（' + a + '×' + b + '−' + c + '×' + d + '）÷2',
    )
    step('全体の面積は？', a * b, '横とたてをかけよう。', grid(a, b))
    step('池の面積は？', c * d, '池だけの長方形を見よう。', grid(c, d))
    step('池以外の面積は？', g, '全体から池を引こう。', ['cut', a, b, c, d])
    step(
      '１つ分は何㎡？',
      g / 2,
      '残った面積を２等分しよう。',
      strip(2, 1, '１つ分'),
      [g, (a * b) / 2],
      g + ' ÷ 2',
    )
  } else if (id === 22) {
    const price = 1500 + v * 500,
      discount = pick(2, 3, 4, 2, 3, 4),
      sale = (price * (10 - discount)) / 10,
      off = sale / 10,
      fee = 200 + v * 10
    story(
      '定価' +
        price +
        '円の' +
        (v < 2 ? 'かばん' : '上着') +
        'を' +
        discount * 10 +
        '％引きで買います。さらに割引後の金額から10％引きになるクーポンを使い、送料' +
        fee +
        '円を加えます。合計は何円？',
      sale - off + fee,
      '円',
      price + '×0.' + (10 - discount) + '×0.9＋' + fee,
    )
    step(
      '最初の値引き後はいくら？',
      sale,
      '定価のうち、値引きされない割合を考えよう。',
      strip(10, 10 - discount, '支払う割合'),
      [price - sale, price],
    )
    step(
      'クーポンで引かれるのは？',
      off,
      '今度の100％は値引き後の金額だよ。',
      strip(10, 1, 'クーポン分'),
      [price / 10, sale - off],
      sale + '円 × 0.1',
    )
    step(
      '送料を含めた金額は？',
      sale - off + fee,
      '送料は割引しないよ。',
      strip(10, 9, '２回目の割引後'),
      [sale - off, price - (price * (discount + 1)) / 10 + fee],
      sale + ' − ' + off + ' ＋ ' + fee,
    )
  } else if (id === 23) {
    const a = pick(2, 3, 2, 4, 3, 5),
      b = pick(3, 2, 5, 3, 4, 2),
      u = 60 + v * 10,
      removed = 2,
      total = (a + b) * (u + 20),
      remaining = (a + b) * u
    const name = v < 2 ? '原液' : '果汁'
    story(
      name +
        'と水を ' +
        a +
        '：' +
        b +
        ' の比で混ぜたジュースが ' +
        total +
        'mL あります。よく混ぜて ' +
        (total - remaining) +
        'mL を飲み、残りに水を加えて ' +
        name +
        'と水の比を ' +
        a +
        '：' +
        (b + removed) +
        ' にします。加える水は何mL？',
      removed * u,
      'mL',
      '（' + total + '−' + (total - remaining) + '）÷（' + a + '＋' + b + '）×' + removed,
    )
    step(
      '残ったジュースは何mL？',
      remaining,
      '飲んだ量を全体から引こう。',
      strip(u / 10 + 2, 2, '飲んだ分'),
    )
    step(
      '混ぜたあとの１目盛りは何mL？',
      u,
      '同じ濃さのジュースを飲んでも、残りの比は変わらない。',
      strip(a + b, 1, '１目盛り'),
      [u + 20, remaining],
      remaining + ' ÷ ' + (a + b),
    )
    step(
      '残った' + name + 'は何mL？',
      a * u,
      '水を加えても、この量は変わらない。',
      strip(a + b, a, name),
      [b * u, a * (u + 20)],
    )
    step(
      '追加する水は何mL？',
      removed * u,
      '元の比と新しい比を比べて、増えた目盛りだけを数えよう。',
      ['mix', a, b, removed, u],
      [(b + removed) * u, b * u],
      u + ' ×（' + (b + removed) + ' − ' + b + '）',
    )
  }
}
