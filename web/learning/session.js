import { speak, silence } from './speech.js'
import { app, state, show, btn, esc, api, notice, popup } from '../ui/common.js'
import { icon, svg, star, drawings } from '../ui/art.js'
import { catalog, lesson } from '../../curriculum/lessons.js'
import { renderDiagram, bindDiagram } from './diagrams.js'
import { reviewQueue } from '../../curriculum/review.js'
function order(options, d) {
  const i = (parseInt(d.key.slice(0, 4), 16) + d.index + d.v) % options.length
  return options.slice(i).concat(options.slice(0, i))
}
async function startLesson(id, mode, accept = false, source = null) {
  const k = state.kid,
    old = k.draft
  if (mode === 'review' && !source) source = reviewQueue(k).find((t) => t.id === id)?.source || null
  if (source === 'general') source = null
  if (old && !accept) {
    if (old.id === id && (old.source || null) === source && old.mode === mode)
      return show('session')
    return popup(
      'つづきの もんだいが あるよ',
      '<p>' +
        catalog[old.id].title +
        '</p><p>あたらしく はじめると、とちゅうの きろくは きえます。</p><div class="flex">' +
        btn('resume', 'つづける', 'deep') +
        btn(
          'replace:' + id + ':' + mode + ':' + (source || (mode === 'review' ? 'general' : '')),
          'あたらしく はじめる',
          'soft',
        ) +
        '</div>',
    )
  }
  const used = k.log.filter((e) => e.id === id)
  const v =
    mode === 'review'
      ? reviewQueue(k).find((t) => t.id === id && t.source === source)?.v
      : source
        ? [0, 1].find((v) => !used.some((e) => e.v === v))
        : used.length % 2
  if (v == null) {
    notice(source ? '新しい練習問題はありません。復習を待ってね。' : 'ふくしゅうは まだです')
    return
  }
  const draft = {
    id,
    v,
    mode,
    source,
    key: crypto.randomUUID(),
    start: Date.now(),
    phase: 'solo',
    index: 0,
    actions: [],
    reads: 0,
    count: 0,
  }
  await api('draft', { draft })
  show('session')
}
function renderSession() {
  const d = state.kid.draft
  if (!d) return show('home')
  const l = lesson(d.id, d.v),
    step = l.steps[d.index],
    solo = d.phase === 'solo',
    guided = d.phase === 'guide',
    final = d.phase === 'adult'
  let body = ''
  const choices = (options) =>
    '<div class="choices">' +
    order(options, d)
      .map((x, i) =>
        btn('answer:' + esc(x), esc(x), 'choice', d.wrong === x ? 'aria-pressed="true"' : ''),
      )
      .join('') +
    '</div>'
  if (solo) {
    const pickFormula = l.id < 3 && !d.expression
    body =
      '<div class="solo">' +
      svg(drawings[l.art]) +
      '<h2>' +
      (pickFormula
        ? 'しきを えらぼう'
        : (l.grade === 1
            ? 'こたえを えらぼう'
            : l.challenge && l.grade >= 4
              ? '答えを入力しよう'
              : '答えを選ぼう') +
          '　' +
          l.unit) +
      '</h2></div>' +
      (l.challenge && l.grade >= 4
        ? '<form data-form="number" class="numeric"><input name="value" aria-label="答え" placeholder="数字で入力" type="text" inputmode="numeric" maxlength="7" required><span>' +
          l.unit +
          '</span><button class="deep" type="submit">答える</button></form>'
        : choices(pickFormula ? l.steps[1].choices : l.steps.at(-1).choices)) +
      btn('hint', icon('bulb') + 'いっしょに とく', 'link')
  } else if (guided) {
    const needsMove = step.diagram[0] === 'move' && d.prediction
    body =
      renderDiagram(d, l, step) +
      '<h2>' +
      (needsMove ? step.diagram[2] + l.unit + ' うごかそう' : step.ask) +
      '</h2>' +
      (step.caption ? '<div class="equation">' + step.caption + '</div>' : '') +
      (needsMove ? btn('moved', 'できた' + icon('arrow'), 'primary') : choices(step.choices)) +
      '<div class="feedback" role="status">' +
      esc(d.hint) +
      '</div>' +
      '<div class="row">' +
      btn('hint', icon('bulb') + 'ヒント', 'link') +
      btn('backstep', icon('back', 17) + 'ひとつ もどる', 'link', !d.index ? 'disabled' : '') +
      '</div>'
  } else if (final) {
    body =
      '<h2>おとなの ひとに きこう</h2><p>ときかたを てつだって もらった？</p><div class="flex">' +
      btn('adult:no', 'じぶんで といた', 'deep') +
      btn('adult:yes', 'てつだって もらった', 'soft') +
      btn('adult:unknown', 'わからない', 'soft') +
      '</div>'
  } else {
    body =
      '<div class="solo">' +
      star +
      '<h2>' +
      (d.phase === 'right' ? 'せいかい！' : 'たしかめよう') +
      '</h2></div><p class="equation">' +
      l.formula +
      ' ＝ ' +
      l.answer +
      l.unit +
      '</p><div class="flex">' +
      (d.phase === 'right' ? btn('explain', icon('bulb') + 'ときかたを みる', 'soft') : '') +
      btn('askAdult', 'つぎへ' + icon('arrow'), 'primary') +
      '</div>'
  }
  const label = solo
    ? d.mode === 'review'
      ? 'ふくしゅう'
      : 'ひとりで とこう'
    : guided
      ? 'いっしょに とこう　' + (d.index + 1) + ' / ' + l.steps.length
      : 'ふりかえり'
  app.innerHTML =
    '<main class="session"><div class="row">' +
    btn('home', icon('back') + 'あとで つづける', 'link') +
    '<strong>' +
    label +
    '</strong></div><div class="progress"><i style="width:' +
    (solo ? 10 : guided ? 25 + (60 * d.index) / l.steps.length : 100) +
    '%"></i></div><article class="lesson"><div class="row"><span class="tag">' +
    l.grade +
    '年 · ' +
    l.skill +
    '</span>' +
    '<div class="flex">' +
    btn('read', icon('sound') + 'きく', 'soft') +
    btn('silence', 'とめる', 'link') +
    '</div>' +
    '</div><h1>' +
    l.question +
    '</h1>' +
    body +
    (!final
      ? '<div class="classEntries">' +
        btn(
          'classroom',
          icon('spark') +
            (state.kid.ai.classroom
              ? 'AI先生と対話する'
              : '森の教室で対話する'),
          'openClass',
        ) +
        btn('study', 'ステップで学ぶ', 'soft') +
        '</div>'
      : '') +
    (!solo && d.first != null
      ? btn('talk:l.' + d.key, icon('spark') + '採点について聞く', 'tutorLink')
      : '') +
    '</article></main>'
  bindDiagram()
}
async function lessonAction(op, param) {
  if (op !== 'read') silence()
  const d = structuredClone(state.kid.draft)
  const previousPieces =
    op === 'reshape'
      ? [...document.querySelectorAll('.circle path')].map((el) => getComputedStyle(el).transform)
      : []
  const dest = op === 'move' && (d.id === 0) === Number(param) > 0 ? 'R' : 'L'
  const from = document
    .querySelector('[data-side="' + (dest === 'R' ? 'L' : 'R') + '"] .object:last-child')
    ?.getBoundingClientRect()
  const l = lesson(d.id, d.v),
    step = l.steps[d.index]
  function record(q, a) {
    if (d.actions.length < 40) d.actions.push({ q, a })
  }
  function toGuide() {
    d.phase = 'guide'
    d.index = 0
    if (d.first !== l.answer || (l.id < 3 && d.expression !== l.formula)) d.helped = true
  }
  function jump(i) {
    d.index = i
    d.hint = ''
    d.wrong = null
    d.measure = null
    d.round = false
    if (!i) {
      d.count = 0
      d.prediction = null
    }
    if (i === l.steps.length) {
      d.phase = 'sum'
      d.index--
    }
  }
  if (op === 'read') {
    if (!(await speak(l, notice))) return
    d.reads++
  } else if (op === 'answer') {
    if (d.phase === 'solo') {
      if (l.id < 3 && !d.expression) {
        d.expression = param
        record('最初の式', param)
      } else {
        d.first = param
        if (param === l.answer && (l.id >= 3 || d.expression === l.formula)) d.phase = 'right'
        else {
          toGuide()
          d.hint = 'いっしょに たしかめよう！'
        }
      }
    } else {
      record(step.ask, param)
      if (step.diagram[0] === 'move') {
        d.prediction = param
        d.hint = 'うごかして たしかめよう。'
      } else if (step.value === param) jump(d.index + 1)
      else {
        d.wrong = param
        d.hint = step.hint
      }
    }
  } else if (op === 'hint') {
    if (d.phase === 'solo') toGuide()
    else {
      d.hint = step.hint
      record(step.ask, 'ヒント')
    }
  } else if (op === 'move') {
    const [, a, b, c] = step.diagram
    d.count = Math.min(c ? b : a, Math.max(0, d.count + Number(param)))
    record('移動', d.count)
    d.hint = d.count > b ? 'ちょっと おおいね。もどしてみよう。' : ''
  } else if (op === 'moved') {
    if (d.count !== step.diagram[2])
      d.hint = 'うごかした かずは ' + d.count + '。もういちど みてみよう。'
    else jump(1)
  } else if (op === 'replay') jump(0)
  else if (op === 'backstep') jump(Math.max(d.index - 1, 0))
  else if (op === 'reshape') d.round = !d.round
  else if (op === 'explain') toGuide()
  else if (op === 'askAdult') d.phase = 'adult'
  else if (op === 'adult') {
    d.adult = param
    await api('draft', { draft: d })
    await api('finish', { key: d.key })
    return show('done')
  }
  await api('draft', { draft: d })
  renderSession()
  if (op === 'reshape' && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.querySelectorAll('.circle path').forEach((el, i) => {
      if (previousPieces[i])
        el.animate(
          [{ transform: previousPieces[i] }, { transform: getComputedStyle(el).transform }],
          {
            duration: 650,
            easing: 'ease-in-out',
          },
        )
    })
  }
  if (op === 'move' && from && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const obj = document.querySelector('[data-side="' + dest + '"] .object:last-child')
    if (!obj) return
    const to = obj.getBoundingClientRect(),
      delta = from.left - to.left
    obj.animate(
      [
        { transform: 'translate(' + delta + 'px,' + (from.top - to.top) + 'px)' },
        { transform: 'translate(' + delta / 2 + 'px,-48px)' },
        { transform: 'translate(0,0)' },
      ],
      { duration: 400, easing: 'ease-out' },
    )
  }
}

export { startLesson, renderSession, lessonAction }
