// All arithmetic, animation endpoints and choices are derived from confirmed quantities.
const number = (x) => Number(x.toFixed(6))
function scene(title, line, equation, ask, answer, unit, hint, from, to, distractors) {
  const values = new Set([answer, ...distractors.map(number).filter((x) => x >= 0)])
  for (let i = 1; values.size < 3; i++) values.add(number(answer + i))
  return {
    title,
    line,
    equation,
    ask,
    value: String(answer),
    unit,
    hint,
    from,
    to,
    choices: [...values].slice(0, 3).map(String),
  }
}

export function workshop(diagram) {
  const [, id, a, b, c] = diagram || []
  if (id === 26) {
    const speed = a + b,
      distance = speed * c
    return [
      scene(
        '１分だけ歩こう',
        'ふたりを１分だけ動かすよ。緑とオレンジの線を合わせると、その分だけ間が縮むね。',
        a + ' ＋ ' + b,
        '１分で何m縮まる？',
        speed,
        'm',
        '同じ方向なら差を考えるけれど、今は向かい合っているよ。両方の道のりを足そう。',
        0,
        1,
        [Math.abs(a - b), b],
      ),
      scene(
        '出会うまで',
        'ふたりの間がゼロになるところで止めるよ。はじめの距離は、１分で縮まる長さの何個分かな？',
        distance + ' ÷ ' + speed,
        '何分後に出会う？',
        c,
        '分',
        '１分ごとに ' + speed + 'm ずつ縮まるね。' + distance + 'm をその長さで区切ろう。',
        0,
        c,
        [c + 1, c * 2],
      ),
      scene(
        '帰り道のチャレンジ',
        'こんどは公園の反対側から歩いてくるよ。ふたりの速さは同じまま、距離だけを変えたらどうなるかな？',
        distance + 2 * speed + ' ÷ (' + a + ' ＋ ' + b + ')',
        '分速' +
          a +
          'm と分速' +
          b +
          'm で、' +
          (distance + 2 * speed) +
          'm 離れて向かい合うと何分？',
        c + 2,
        '分',
        '１分で縮まる長さは前と同じ。距離は２分歩く分だけ長くなったよ。',
        0,
        1,
        [c, c + 1],
      ),
    ]
  }
  if (id === 25) {
    const salt = number((a * b) / 100)
    return [
      scene(
        '食塩を見つけよう',
        'まず、水を入れる前の食塩を調べよう。パーセントは、全体を百としたときの割合だよ。',
        a + ' × ' + b + ' ÷ 100',
        'はじめの食塩は何g？',
        salt,
        'g',
        '全体の重さに、百分の' + b + ' をかけよう。',
        0,
        0,
        [a, salt * 10],
      ),
      scene(
        '水だけを足そう',
        '水を注ぐよ。色がうすくなっても、食塩はそのまま。増えたのは水だけだね。',
        a + ' ＋ ' + a,
        '水を加えたあとの全体は何g？',
        a * 2,
        'g',
        'もとの食塩水には、すでに食塩が入っているよ。食塩を二度足さないでね。',
        0,
        a,
        [a, a * 2 + salt],
      ),
      scene(
        '濃さを比べよう',
        '食塩の重さは同じで、全体の重さは２倍になったね。食塩の割合はどうなるかな？',
        salt + ' ÷ ' + a * 2 + ' × 100',
        '水を加えたあとの濃度は？',
        b / 2,
        '％',
        '食塩の重さを、新しい全体の重さでわってから、100 をかけよう。',
        0,
        a,
        [b, b * 2],
      ),
      scene(
        'もう一杯つくろう',
        '別のコップで考えよう。はじめの濃さを変えても、同じ重さの水を加えるとどうなるかな？',
        b + 2 + ' ÷ 2',
        b + 2 + '％の食塩水' + a + 'g に水を' + a + 'g 加えると何％？',
        (b + 2) / 2,
        '％',
        '食塩の重さは変わらず、全体が２倍になるね。',
        0,
        a,
        [b / 2, b + 2],
      ),
    ]
  }
  if (id === 28)
    return [
      scene(
        '底の１段を見よう',
        '箱を回して、底に注目しよう。１平方センチメートルのますが、横とたてにいくつ並ぶかな？',
        a + ' × ' + b,
        '底面積は何平方cm？',
        a * b,
        'cm²',
        '底は長方形。高さはまだ使わないよ。',
        15,
        65,
        [a + b, a * b * c],
      ),
      scene(
        '同じ段を重ねよう',
        '１段の高さは１センチメートル。同じ段を上まで重ねるよ。底面積に何をかければいいかな？',
        a * b + ' × ' + c,
        '箱の体積は何立方cm？',
        a * b * c,
        'cm³',
        '１段に ' + a * b + ' 個。' + c + ' 段の分をかけ算しよう。',
        25,
        70,
        [a * b, a * b + c],
      ),
      scene(
        '箱を高くしよう',
        '底はそのまま、箱を１段高くするよ。増えるのは、底全体の１段分だね。',
        a * b + ' × ' + (c + 1),
        '横' + a + 'cm、たて' + b + 'cm、高さ' + (c + 1) + 'cm の体積は何立方cm？',
        a * b * (c + 1),
        'cm³',
        '１段分の体積をもとの体積に足す方法でも確かめられるよ。',
        25,
        70,
        [a * b * c, a * b * c + 1],
      ),
    ]
  return null
}

export function classroomPlan(l, lab) {
  const diagram = lab?.diagram || l?.steps[0].diagram
  const special = workshop(diagram)
  const steps = special || l?.steps
  if (!steps) return []
  return steps.map((s, i) => {
    const transfer = !!special && i === steps.length - 1
    const d = [...(special ? diagram : s.diagram)]
    if (transfer) {
      if (d[1] === 25) d[3] += 2
      else d[4] += d[1] === 26 ? 2 : 1
    }
    return {
      title: s.title || l.skill,
      line: s.line || s.hint,
      ask: s.ask,
      hint: s.hint,
      equation: s.equation,
      value: s.value,
      unit: s.unit || '',
      choices: s.choices,
      diagram: d,
      transfer,
      from: s.from,
      to: s.to,
    }
  })
}
