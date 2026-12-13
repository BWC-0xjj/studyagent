import { lab, bindLab } from './lab.js'
import { state, btn, esc } from '../ui/common.js'
import { icon, many, svg, duck, apple } from '../ui/art.js'
import { lesson } from '../../curriculum/lessons.js'

function segments(total, selected, label) {
  return (
    '<div class="strip' +
    (total > 24 ? ' dense' : '') +
    '">' +
    many(total, (i) => '<i class="' + (i >= total - selected ? 'on' : '') + '"></i>') +
    '</div><div class="legend">' +
    esc(label) +
    '</div>'
  )
}
function sectors(radius, flat, count = 16) {
  const r = 80,
    t = Math.PI / count,
    w = 2 * r * Math.sin(t),
    h = r * Math.cos(t)
  let pieces = ''
  for (let i = 0; i < count; i++) {
    const a = i % 2 === 0
    const path = 'M0 0 L' + -w / 2 + ' ' + -h + ' A' + r + ' ' + r + ' 0 0 1 ' + w / 2 + ' ' + -h + 'Z'
    pieces +=
      '<path transform="' +
      (flat
        ? 'translate(' +
          (180 + ((i - (count - 1) / 2) * w) / 2) +
          ' ' +
          (100 + ((a ? 1 : -1) * h) / 2) +
          ') rotate(' +
          (a ? 0 : 180) +
          ')'
        : 'translate(180 100) rotate(' + ((i * 360) / count + 180 / count) + ')') +
      '" d="' +
      path +
      '" fill="' +
      (a ? '#22b295' : '#83dcca') +
      '" stroke="white" stroke-width=".8"/>'
  }
  return (
    '<div class="circle">' +
    svg(
      pieces +
        (flat
          ? '<text x="180" y="36" text-anchor="middle">円周の半分 ≈ ' +
            radius +
            ' × 3.14 m</text><text x="321" y="105">' +
            radius +
            'm</text>'
          : '<path d="M100 100h160" stroke="#173a56" stroke-width="3"/><circle cx="180" cy="100" r="5" fill="#173a56"/><text x="180" y="91" text-anchor="middle">直径 ' +
            radius * 2 +
            'm</text>'),
      '0 0 360 200',
    ) +
    '</div>'
  )
}
function renderDiagram(d, l, step) {
  if (step.diagram[0] === 'lab') return lab(step, d.index)
  const [type, a, b, c, f] = step.diagram
  const range = (max, value, title, min = 0) =>
    '<label class="slider">' +
    title +
    '<input type="range" id="measure" min="' +
    min +
    '" max="' +
    max +
    '" value="' +
    value +
    '"><output>' +
    value +
    '</output></label>'
  const n = d.measure == null ? null : Number(d.measure)
  let chart = ''
  if (type === 'move') {
    const count = d.count || 0
    const left = c ? a + count : a - count,
      right = c ? b - count : count
    const art = l.v === 0 ? (c === 1 ? duck : apple) : '<circle cx="50" cy="50" r="35" fill="#ff885d"/>'
    const pile = (num, side) =>
      '<div class="pile" data-side="' +
      side +
      '">' +
      many(
        num,
        (i) => '<span draggable="' + Boolean(d.prediction) + '" class="object">' + svg(art) + '</span>',
      ) +
      '</div>'
    chart =
      '<div class="trays"><div><b>' +
      (c === 1 ? 'いけ' : c === 2 ? 'かご １' : 'わたし') +
      '</b>' +
      pile(left, 'L') +
      '</div><div><b>' +
      (c === 1 ? 'みち' : c === 2 ? 'かご ２' : 'ともだち') +
      '</b>' +
      pile(right, 'R') +
      '</div></div><div class="flex">' +
      (!d.prediction
        ? ''
        : btn('move:-1', icon('repeat', 17) + 'もどす', 'soft', !count ? 'disabled' : '') +
          btn(
            'move:1',
            '１' + l.unit + (c === 1 ? ' よぶ' : c === 2 ? ' あわせる' : ' あげる'),
            'deep',
            (!right && c) || (!left && !c) ? 'disabled' : '',
          )) +
      '</div>'
  } else if (type === 'dots') {
    chart =
      '<div class="dots">' +
      many(
        c ? a + b : a,
        (i) => '<i class="' + (i >= a ? 'alt' : !c && i >= a - b ? 'gone' : '') + '"></i>',
      ) +
      '</div>' +
      btn('replay', icon('repeat', 16) + 'うごかして みる', 'link')
  } else if (type === 'strip') {
    const value = n ?? b
    chart =
      segments(a, value, value === b ? c : '目標　' + c + '　' + b + '目盛り') +
      range(a, value, '色をつける')
    if (l.id === 15) {
      const total = Number(l.question.match(/([0-9]+)mL/)[1])
      const juice = l.v >= 2 ? '果汁' : '原液'
      const unit = total / a
      const showAmount = d.index >= 2
      chart =
        '<div class="ratioTitle">全体　' +
        total +
        ' mL</div><div class="mixture">' +
        many(
          a,
          (i) =>
            '<span class="glass ' +
            (i < value ? 'syrup' : 'water') +
            '">' +
            (showAmount ? unit : '？') +
            '</span>',
        ) +
        '</div><div class="legend">' +
        (d.index === 1 ? '選んだ目盛り' : juice) +
        ' ' +
        value +
        '　：　' +
        (d.index === 1 ? '残り' : '水') +
        ' ' +
        (a - value) +
        (showAmount ? '　→　' + unit * value + ' mL ＋ ' + unit * (a - value) + ' mL' : '') +
        '</div>' +
        range(a, value, d.index === 1 ? '目盛りを選ぶ' : juice + 'の目盛り') +
        '<small>問題の比 ' +
        l.question.match(/[0-9]+：[0-9]+/)[0] +
        ' と見くらべよう。</small>'
    }
  } else if (type === 'grid') {
    const count = n ?? c ?? a * b
    chart =
      '<div class="gridModel" style="--columns:' +
      a +
      '">' +
      many(a * b, (i) => '<i class="' + (i < count ? 'on' : '') + '"></i>') +
      '</div>' +
      range(a * b, count, 'マスの数')
  } else if (type === 'fraction') {
    chart = segments(f ? c : a, f ? c / a : 1, '1/' + a) + segments(f ? c : b, f ? c / b : 1, '1/' + b)
    if (f) chart += segments(c, n ?? 0, '合わせた長さ') + range(c, n ?? 0, '分子')
  } else if (type === 'cut') {
    chart =
      '<div class="gridModel" style="--columns:' +
      a +
      '">' +
      many(a * b, (i) => '<i class="' + (i % a < c && Math.floor(i / a) < f ? '' : 'on') + '"></i>') +
      '</div><p>うすい色が池です。１マスは１㎡。</p>'
  } else if (type === 'mix') {
    const row = (n) =>
      '<div class="mixrow">' +
      many(
        a + b + c,
        (i) =>
          '<span class="' +
          (i < a ? 'juice' : i < a + b ? '' : i < a + b + n ? 'extra' : 'blank') +
          '"></span>',
      ) +
      '</div>'
    chart =
      '飲んだあと　' +
      a +
      '：' +
      b +
      row(0) +
      '水を加えたあと　' +
      a +
      '：' +
      (b + c) +
      row(c) +
      '<p>１目盛り ' +
      f +
      'mL。緑が足した水。</p>'
  } else if (type === 'pairs') {
    chart =
      '<div class="pairModel">' +
      many(a, (i) => '<i class="' + (i < b ? 'on' : '') + '"></i>') +
      '</div><div>２つで１本分</div>'
  } else if (type === 'circle') {
    chart =
      sectors(a, b && !d.round, (n ?? 8) * 2) +
      (b
        ? '<div class="flex">' +
          btn('reshape', d.round ? 'ならべかえる' : '円にもどす', 'soft') +
          '</div>' +
          range(24, n ?? 8, '半円の分割数', 3)
        : '')
  }
  return '<div class="diagram">' + chart + '</div>'
}
function bindDiagram() {
  if (document.querySelector('.lesson .lab')) {
    const d = state.kid.draft
    return bindLab(lesson(d.id, d.v).steps[d.index], d.index)
  }
  const input = document.querySelector('#measure')
  if (input) {
    input.oninput = () => {
      const d = state.kid.draft,
        l = lesson(d.id, d.v)
      d.measure = +input.value
      const temp = document.createElement('div')
      temp.innerHTML = renderDiagram(d, l, l.steps[d.index])
      const live = document.querySelector('.diagram')
      live.querySelector('output').textContent = d.measure
      if (l.steps[d.index].diagram[0] === 'fraction')
        live.querySelectorAll('.strip')[2].replaceWith(temp.querySelectorAll('.strip')[2])
      else if (l.steps[d.index].diagram[0] === 'strip') {
        for (const selector of [l.id === 15 ? '.mixture' : '.strip', '.legend'])
          live.querySelector(selector).replaceWith(temp.querySelector(selector))
      } else live.firstElementChild.replaceWith(temp.firstElementChild.firstElementChild)
    }
  }
  let source
  document.querySelectorAll('.pile').forEach((p) => {
    p.ondragstart = () => (source = p.dataset.side)
    p.ondragover = (e) => e.preventDefault()
    p.ondrop = (e) => {
      e.preventDefault()
      if (state.kid.draft.prediction && source && source !== p.dataset.side)
        document.dispatchEvent(
          new CustomEvent('command', {
            detail: 'move:' + (source === (state.kid.draft.id ? 'R' : 'L') ? 1 : -1),
          }),
        )
      source = null
    }
  })
}

export { renderDiagram, bindDiagram }
