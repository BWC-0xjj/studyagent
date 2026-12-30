// Each frame is rebuilt from the mathematical quantities of this particular question.
const ink = '#22495a',
  mint = '#099875',
  orange = '#eb712e',
  blue = '#357fb5'
const label = (x, y, t, color = ink, size = 16) =>
  `<text x="${x}" y="${y}" fill="${color}" font-size="${size}" font-weight="700" text-anchor="middle">${t}</text>`
const line = (a, b, c, d, color = ink, width = 2) =>
  `<path d="M${a} ${b}L${c} ${d}" stroke="${color}" stroke-width="${width}" stroke-linecap="round"/>`
const poly = (ps, color) =>
  `<polygon points="${ps.map((p) => p.slice(0, 2).join(',')).join(' ')}" fill="${color}" stroke="#215368" stroke-width="1.6" stroke-linejoin="round"/>`
const scene = (s, h = 198) => `<svg viewBox="0 0 420 ${h}" aria-hidden="true">${s}</svg>`
const repeat = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('')
function box(a, b, c, yaw, layers = c, grid = false) {
  const r = (yaw * Math.PI) / 180,
    u = 0.45,
    k = 108 / Math.max(a, b, c)
  function project(u1, v, level) {
    const x = (u1 - a / 2) * k,
      z = (v - b / 2) * k,
      y = (c / 2 - level) * k
    const depth = x * Math.sin(r) + z * Math.cos(r)
    return [
      210 + x * Math.cos(r) - z * Math.sin(r),
      96 + y * Math.cos(u) + depth * Math.sin(u),
      depth * Math.cos(u) - y * Math.sin(u),
    ]
  }
  const points = Array.from({ length: 8 }, (_, i) =>
    project((i & 1) * a, ((i >> 1) & 1) * b, i & 4 ? 0 : layers),
  )
  const faces = [
    [0, 1, 3, 2],
    [4, 5, 7, 6],
    [0, 1, 5, 4],
    [2, 3, 7, 6],
    [0, 2, 6, 4],
    [1, 3, 7, 5],
  ]
  const surfaces = faces.map((ids, i) => ({
    ids,
    p: ids.map((j) => points[j]),
    color: ['#ffdc90', '#ffe8bf', '#83dec7', '#83dec7', '#65bad3', '#65bad3'][i],
  }))
  const depth = (f) => f.p.reduce((s, v) => s + v[2], 0)
  function marks(f) {
    if (!grid) return ''
    const [p, q, , s] = f.p
    const divide = (start, end, n) => start.map((x, i) => x + (end[i] - x) * n)
    function stripe(start, end, width, count) {
      return repeat(Math.min(99, count - 1), (j) => {
        const x = divide(start, end, (j + 1) / count)
        return line(
          x[0],
          x[1],
          x[0] + width[0] - start[0],
          x[1] + width[1] - start[1],
          '#28606b',
          0.85,
        )
      })
    }
    const face = faces.indexOf(f.ids)
    return stripe(p, q, s, face < 4 ? a : b) + stripe(p, s, q, face < 2 ? b : layers)
  }
  return scene(
    surfaces
      .sort((a, b) => depth(a) - depth(b))
      .map((f) => poly(f.p, f.color) + marks(f))
      .join('') +
      label(210, 202, '横 ' + a + ' × たて ' + b + ' × 高さ ' + c + ' cm') +
      (grid ? label(64, 30, layers + ' / ' + c + ' 段', mint) : ''),
    215,
  )
}
function person(x, y, color, dir, time) {
  const stride = 7 * Math.sin(time * Math.PI * 2)
  return `<g transform="translate(${x} ${y}) scale(${dir} 1)"><circle cy="-38" r="9" fill="#ffcb97"/><path d="M-10 -39 Q-7 -56 11 -42 L10 -38H-10" fill="${ink}"/>${line(0, -26, 0, -14, color, 12) + line(0, -15, stride, -2, ink, 5) + line(0, -15, -stride, -2, ink, 5) + line(0, -27, -stride, -19, color, 5)}</g>`
}
function fold(t) {
  const first = Math.min(1, t / 100) * Math.PI,
    second = Math.max(0, t / 100 - 1) * Math.PI
  const project = ([x, y, z = 0]) => [210 + x + 0.33 * z, 99 + y * 0.84 - 0.44 * z]
  const sheet = (p, c) => poly(p.map(project), c)
  let paper = ''
  if (t <= 100) {
    const x = 84 * Math.cos(first),
      z = 84 * Math.sin(first)
    paper =
      sheet(
        [
          [-84, -84],
          [0, -84],
          [0, 84],
          [-84, 84],
        ],
        '#97dfce',
      ) +
      sheet(
        [
          [0, -84],
          [x, -84, z],
          [x, 84, z],
          [0, 84],
        ],
        first < Math.PI / 2 ? '#97dfce' : '#ffc585',
      ) +
      line(210, 28, 210, 170, ink)
  } else {
    const y = -84 * Math.cos(second),
      z = 84 * Math.sin(second)
    paper =
      sheet(
        [
          [-84, 0],
          [0, 0],
          [0, 84],
          [-84, 84],
        ],
        '#ffc585',
      ) +
      sheet(
        [
          [-84, 0],
          [0, 0],
          [0, y, z],
          [-84, y, z],
        ],
        second < Math.PI / 2 ? '#ffc585' : '#82ceec',
      ) +
      line(126, 99, 210, 99)
  }
  return scene(
    '<rect x="126" y="28" width="168" height="142" fill="none" stroke="#799994" stroke-dasharray="5 5"/>' +
      paper +
      label(345, 64, t <= 100 ? '← 左へ' : '↓ 下へ', mint),
  )
}
export function frame(step, index, t, guided = null) {
  const [, id, a, b, c, d] = step.diagram
  if (id === 24) {
    const q = a * 2,
      n = a / 2 + 1
    const rows = [
      ['（', '1/2', ' ＋ 1/' + a + '）÷ 1/' + q],
      ['（', a / 2 + '/' + a + ' ＋ 1/' + a, '）÷ 1/' + q],
      ['', n + '/' + a + ' × ' + q, ''],
      ['', 2 * n, ''],
    ]
    return rows
      .slice(0, t + 1)
      .map(
        ([before, active, after], i) =>
          '<div class="transform">' +
          (i ? '＝ ' : '') +
          before +
          (i === t ? '<mark>' + active + '</mark>' : active) +
          after +
          '</div>',
      )
      .join('')
  }
  if (id === 25) {
    const weight = a + t,
      level = (140 * weight) / (2 * a),
      rate = ((a * b) / weight).toFixed(2)
    return scene(
      `<rect x="60" y="${172 - level}" width="126" height="${level}" rx="6" fill="#309dcc" opacity="${a / weight}"/><path d="M60 18V164Q60 172 68 172H178Q186 172 186 164V18" fill="none" stroke="${ink}" stroke-width="4"/>` +
        repeat(11, (i) => line(60, 172 - i * 14, i % 5 ? 69 : 80, 172 - i * 14)) +
        label(302, 54, '食塩 ' + (guided?.hide && !index ? '?' : (a * b) / 100) + ' g') +
        label(302, 90, '全体 ' + (guided?.hide && index === 1 ? '?' : weight) + ' g') +
        label(302, 139, (guided?.hide && index >= 2 ? '?' : rate) + ' %', blue, 30),
    )
  }
  if (id === 26) {
    const k = 344 / ((a + b) * c)
    return scene(
      label(99, 25, 'Ａ ・ 分速' + a + 'm', mint) +
        label(320, 25, 'Ｂ ・ 分速' + b + 'm', orange) +
        line(38, 121, 382, 121, '#b4d4c9', 6) +
        person(38 + k * t * a - 8, 119, mint, 1, t) +
        person(382 - k * t * b + 8, 119, orange, -1, t) +
        line(38, 135, 38 + k * t * a, 135, mint, 7) +
        line(382, 135, 382 - k * t * b, 135, orange, 7) +
        label(210, 172, '残り ' + Number(((a + b) * (c - t)).toFixed(2)) + ' m'),
    )
  }
  if (id === 27) return fold(t) + '<b>一辺 ' + a + ' cm</b>'
  if (id === 28) return box(a, b, c, t, guided?.layers, !!guided)
  if (id === 29) {
    const turn = c / (a + b),
      down = t <= turn,
      x = 38 + (344 * (down ? t * (a + b) : c - (t - turn) * (a - b))) / c
    const water = repeat(13, (i) =>
      label(((i * 36 + (t * b * 344) / c) % 468) - 20, 152, '→', blue, 24),
    )
    return scene(
      '<rect y="118" width="420" height="55" rx="10" fill="#d2f1ff"/>' +
        water +
        label(210, 27, '川の流れ → 時速' + b + 'km', blue) +
        label(
          210,
          57,
          (down ? '下り → ' : '上り ← ') + '時速' + (down ? a + b : a - b) + 'km',
          mint,
        ) +
        `<g transform="translate(${x} 117) scale(${down ? 1 : -1} 1)"><path d="M-27 -13H30L18 2H-18Z" fill="${ink}"/><path d="M-6 -16V-50L19 -16Z" fill="${orange}"/><path d="M-10 -17V-43L-25 -17Z" fill="${mint}"/></g>` +
        label(44, 192, '出発点') +
        label(370, 192, '折り返し'),
    )
  }
  if (id === 30) {
    const h = a * b * 20 + 20
    return scene(
      label(45, h / 2 + 5, 'セット') +
        repeat(a, (i) => {
          const y = 10 + (i + 0.5) * b * 20
          return (
            (t ? line(82, h / 2, 141, y, mint) + label(184, y + 5, 'パン ' + (i + 1), mint) : '') +
            (t >= 2
              ? repeat(b, (j) => {
                  const yy = 20 + (i * b + j) * 20
                  return (
                    line(224, y, 302, yy, orange) +
                    label(352, yy + 5, '飲み物 ' + String.fromCharCode(65 + j), ink, 15)
                  )
                })
              : '')
          )
        }),
      h,
    )
  }
  const total = a + b
  const route = [
    ['人数', a + ' ＋ ' + b + ' 人'],
    ['入場料', total + ' × ' + c + ' 円'],
    ['２割引き', total * c + ' × 0.8'],
    ['予約料を足す', Math.round(total * c * 0.8) + ' ＋ ' + d + ' 円'],
  ]
  return route
    .slice(0, t + 1)
    .map(
      ([title, expr], i) =>
        '<div class="route ' +
        (i === index ? 'current' : '') +
        '"><b>' +
        (i + 1) +
        '　' +
        title +
        '</b><span>' +
        expr +
        '</span></div>',
    )
    .join('')
}
function settings(step, index) {
  const [, id, a, b, c] = step.diagram
  return [
    [3, index, '式の変形', 1, '段階'],
    [a, index ? a : 0, '加えた水', 1, 'g'],
    [c, 0, '時間', 0.05, '分'],
    [200, index * 100, '折り方', 1, '%'],
    [360, 35, '回転', 1, '°'],
    [c / (a + b) + c / (a - b), index === 1 ? c / (a + b) + 1 : 0, '時間', 0.05, '時間'],
    [2, index + 1, '枝の深さ', 1, '段'],
    [index, index, '考え方', 1, '段階'],
  ][id - 24]
}
function position(value, unit) {
  if (unit === '%') return value <= 100 ? '１回目 ' + value + '%' : '２回目 ' + (value - 100) + '%'
  if ((unit === '時間' || unit === '分') && !Number.isInteger(value))
    return Math.floor(value) + unit + Math.round((value % 1) * 60) + (unit === '時間' ? '分' : '秒')
  return value + ' ' + unit
}
export function lab(step, index) {
  const [max, start, title, inc, unit] = settings(step, index)
  return `<div class="lab" data-step="${index}"><div class="frame">${frame(step, index, start)}</div>${max ? `<div class="labControls"><button type="button" class="deep play">再生</button><label>${title}<output>${position(start, unit)}</output><input aria-label="${title}" type="range" min="0" step="${inc}" max="${max}" value="${start}"></label></div>` : ''}</div>`
}
export function bindLab(step, index, root = document.querySelector('.lesson .lab')) {
  const range = root?.querySelector('input')
  if (!range) return
  const [max, , , inc, unit] = settings(step, index)
  let raf
  const button = root.querySelector('.play')
  function draw() {
    const t = +range.value
    root.querySelector('output').textContent = position(t, unit)
    root.querySelector('.frame').innerHTML = frame(step, index, t)
  }
  function stop() {
    cancelAnimationFrame(raf)
    raf = null
    button.textContent = '再生'
  }
  range.oninput = () => {
    stop()
    draw()
  }
  button.onclick = () => {
    if (raf) return stop()
    const start = performance.now(),
      initial = +range.value === max ? 0 : +range.value
    button.textContent = '停止'
    function tick(now) {
      if (!root.isConnected || root.closest('dialog:not([open])')) return stop()
      const next = Math.min(max, initial + ((now - start) * max) / 6000)
      range.value = Math.floor(next / inc + 1e-6) * inc
      draw()
      if (next < max) raf = requestAnimationFrame(tick)
      else stop()
    }
    raf = requestAnimationFrame(tick)
  }
}

// Distances are expressed in metres before projecting the two paths onto a shared axis.
export function walking(diagram, tool, t) {
  const [, , a, b, h] = diagram
  const parallel = tool === 'parallel'
  const distance = (a + b) * h
  const green = tool === 'right' ? 0 : a * t
  const amber = tool === 'left' ? 0 : b * t
  const k = 332 / (distance + (parallel ? b * h : 0))
  const x = 44 + green * k,
    start = 44 + distance * k,
    y = start + (parallel ? 1 : -1) * amber * k
  const meters = (n) => Number(n.toFixed(2)) + ' m'
  return scene(
    label(
      210,
      21,
      { left: 'A だけ動く', right: 'B だけ動く', parallel: '同じ向き → →', meet: '向かい合う → ←' }[
        tool
      ],
      ink,
      16,
    ) +
      label(98, 51, 'A  分速 ' + a + ' m', mint) +
      label(319, 51, 'B  分速 ' + b + ' m', orange) +
      line(44, 126, 376, 126, '#c8ddd8', 5) +
      person(x - 8, 124, mint, 1, tool === 'right' ? 0 : t) +
      person(y + 8, 124, orange, parallel ? 1 : -1, tool === 'left' ? 0 : t) +
      line(44, 138, x, 138, mint, 7) +
      line(start, 138, y, 138, orange, 7) +
      label(85, 166, meters(green), mint) +
      label(335, 166, meters(amber), orange) +
      label(
        210,
        198,
        '２人の間  ' + meters(distance - green + (parallel ? amber : -amber)),
        ink,
        21,
      ),
    214,
  )
}
