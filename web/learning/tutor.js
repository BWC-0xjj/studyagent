import { coach, disposeCoach } from './coach.js'
import { teach, stopClass, currentClass, pauseClass } from './classroom.js'
import { lab, bindLab } from './lab.js'
import { api, state, show, screenName, modal, popup, btn, esc } from '../ui/common.js'
import { renderDiagram } from './diagrams.js'
import { lesson, catalog, variants } from '../../curriculum/lessons.js'
import { icon } from '../ui/art.js'
import { silence } from './speech.js'

const quick = {
  challenge: '合ってると思う！',
  why: 'どうして？',
  hint: 'ヒント',
  next: '次の一歩',
  picture: '図で見たい',
  alternative: '別の解き方をしたよ',
  hold: 'まだ納得できない',
}
async function request(op, params, signal) {
  const res = await fetch('/api', {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ op, ...params }),
  })
  const data = await res.json()
  if (!res.ok) throw Error(data.error)
  return data
}
function visual(d, thread, progress) {
  if (!d) return ''
  if (d.lab) return lab(d.lab, d.step)
  if (d.step != null) {
    const l = lesson(thread.topic, thread.variant)
    const box = document.createElement('div')
    const step = l.steps[d.step]
    const view = { index: d.step }
    if (progress != null) {
      const [kind, a, b, c] = step.diagram
      if (kind === 'move') view.count = Math.round(progress * b)
      if (kind === 'strip') view.measure = Math.round(progress * b)
      if (kind === 'grid') view.measure = Math.round(progress * (c ?? a * b))
    }
    box.innerHTML = renderDiagram(view, l, step)
    if (!box.querySelector('.lab'))
      box.querySelectorAll('button,label,input').forEach((el) => el.remove())
    return box.innerHTML
  }
  const n = Number(d.left),
    m = Number(d.right)
  const bars = (a, b) =>
    '<div class="parts"><b style="flex:' +
    a +
    '">' +
    a +
    '</b><b style="flex:' +
    b +
    '">' +
    b +
    '</b></div>'
  if ([n, m].every((x) => Number.isInteger(x) && x > 0 && x <= 1000)) {
    if (d.op === '+') return bars(n, m) + '<center>合わせて ' + esc(d.value) + '</center>'
    if (d.op === '−' && n > m)
      return bars(n - m, m) + '<center>' + n + ' から ' + m + ' をひく</center>'
    if ((d.op === '×' && m <= 10) || (d.op === '÷' && m <= 10 && n % m === 0))
      return (
        '<div class="parts">' +
        ('<b>' + (d.op === '×' ? n : n / m) + '</b>').repeat(m) +
        '</div><center>' +
        m +
        ' つのまとまり</center>'
      )
  }
  return (
    '<div class="tree"><span>' +
    esc(d.left) +
    '</span> ' +
    esc(d.op) +
    ' <span>' +
    esc(d.right) +
    '</span><br>↓<br><b>' +
    esc(d.value) +
    '</b></div>'
  )
}
function refreshParentUsage() {
  if (!modal.open && state.role === 'parent')
    document.dispatchEvent(new CustomEvent('command', { detail: 'refresh' }))
}
export function previewPicker() {
  modal.addEventListener('close', refreshParentUsage, { once: true })
  disposeCoach()
  const choices = [26, 25, 28]
  const options = (ids) =>
    ids
      .map(
        (id) =>
          '<option value="' +
          id +
          '">' +
          esc(catalog[id].title) +
          ' ・ ' +
          esc(catalog[id].skill) +
          '</option>',
      )
      .join('')
  popup(
    '保護者の体験教室',
    '<div class="previewPicker"><small class="trialModel">' +
      icon('spark', 17) +
      'ChatGPT　' +
      esc(state.connections.model) +
      '</small>' +
      '<form data-form="startPreview"><div class="previewInputs">' +
      '<label>教材<select name="topic"><optgroup label="おすすめの実験・図解">' +
      options(choices) +
      '</optgroup>' +
      Array.from(
        { length: 6 },
        (_, i) =>
          '<optgroup label="小学' +
          (i + 1) +
          '年生">' +
          options(
            catalog.filter((l) => l.grade === i + 1 && !choices.includes(l.id)).map((l) => l.id),
          ) +
          '</optgroup>',
      ).join('') +
      '</select></label><label>問題<select name="variant">' +
      Array.from(
        { length: variants },
        (_, i) => '<option value="' + i + '">問題 ' + (i + 1) + '</option>',
      ).join('') +
      '</select></label></div><section class="questionSheet"><b>問題のプレビュー</b><p class="sampleQuestion" aria-live="polite"></p></section><small>例題・発言・操作を ChatGPT に送ります。お子さまの記録は使わず、終了時にアプリから会話を破棄します。</small>' +
      '<small>開始時と送信ごとに保護者・家族の利用枠を１回使います。</small><button class="deep" type="submit">授業を始める →</button></form></div>',
  )
  modal.scrollTop = 0
  const form = modal.querySelector('[data-form=startPreview]')
  form.onchange = () => {
    form.querySelector('.sampleQuestion').textContent = lesson(
      +form.elements.topic.value,
      +form.elements.variant.value,
    ).question
  }
  form.onchange()
}
export async function startPreview(fields) {
  const form = modal.querySelector('[data-form=startPreview]')
  const record = await request('startPreview', { topic: +fields.topic, variant: +fields.variant })
  const send = (op, params, signal) => request(op, { ...params, preview: record.id }, signal)
  if (!modal.open || !form.isConnected) return send('endPreview')
  silence()
  stopClass()
  return coach(undefined, record, send, visual, previewPicker, undefined, true)
}
export async function dialogue(target, text, action) {
  silence()
  disposeCoach()
  if (
    action === 'classroom' ||
    (action === 'ai' &&
      modal.querySelector('.tutor[data-coachable="true"]') &&
      !modal.querySelector('.studio'))
  ) {
    const origin = modal.querySelector('.tutor')
    const t = await request('openTutor', { target })
    if (action === 'ai' && (!modal.open || origin !== modal.querySelector('.tutor'))) return
    if (t.scenes.length) {
      stopClass()
      return coach(target, t, request, visual, () => dialogue(target, undefined, 'study'), text)
    }
    if (action === 'classroom') action = 'study'
  }
  let view = text ? currentClass() : {}
  pauseClass()
  const classroom =
    action === 'study' || action === 'ai' || !!(text && modal.querySelector('.inClass'))
  const previous = modal.querySelector('.tutor')
  const turn = Number(modal.querySelector('[data-turn]')?.dataset.turn ?? 0)
  if (action === 'ai')
    modal.querySelector('.error').textContent = 'この問題についてAIに聞いています…'
  let t
  if (previous) previous.inert = true
  try {
    t = await request(action === 'ai' ? 'aiChat' : text ? 'tutor' : 'openTutor', {
      target,
      text,
      action,
      turn,
      ...(action === 'ai' ? view : {}),
    })
  } finally {
    if (previous) previous.inert = false
  }
  if (text) {
    if (previous && (!modal.open || previous !== modal.querySelector('.tutor'))) return
    const scroll = window.scrollY
    await api('state')
    if (previous && !modal.open) return
    show(screenName)
    window.scrollTo(0, scroll)
  }
  if (action === 'ai') view.scene = t.messages.at(-1).scene
  const source = target.startsWith('n.') ? target.split('.')[1] : null
  const history = t.messages
    .map(
      (m) =>
        '<div class="mine">' +
        esc(m.text) +
        '</div><div class="reply">' +
        (m.action === 'ai' ? '<small>AIの説明・採点には使いません</small>' : '') +
        esc(m.reply) +
        (m.revision
          ? '<strong>正解の訂正　' + esc(m.revision.from) + ' → ' + esc(m.revision.to) + '</strong>'
          : '') +
        visual(m.diagram, t) +
        '</div>',
    )
    .join('')
  const adult = state.role === 'parent'
  const ai = state.kid.ai.enabled && (!state.kid.ai.adultOnly || adult)
  popup(
    'いっしょに確認',
    `<div class="tutor" data-coachable="${!adult && !!t.scenes.length}" data-target="${esc(target)}" data-turn="${t.messages.length}">
 <div class="context"><b>${esc(t.question)}</b><div class="original">${t.first == null ? 'いっしょに練習中' : 'あなたの答え　' + esc(t.first)} ${t.held ? '<span class="tag">判定を保留中</span>' : ''}</div></div>
 ${adult ? '' : '<button type="button" class="soft switchClass">教室で学ぶ</button><section class="classroom" aria-live="polite"></section>'}
 <div class="thread" role="log">${history || '<div class="reply">どこが気になった？ 気になるところを選んでね。自分で考えた式も送れるよ。</div>'}</div>
 <div class="chips">${Object.entries(quick)
   .map(([key, label]) => btn('ask:' + key, label, 'soft'))
   .join('')}
 ${source && state.kid.camera && t.canSupplement ? (t.canRead ? btn('readMath:' + source, '読み取りを確認', 'soft') : '') + btn('evidence:' + source, '写真を追加', 'soft') : ''}</div>
 <form data-form="chat"><input aria-label="質問や式" name="text" autocomplete="off" placeholder="例　4 × 3 − 2 = 10" required maxlength="180"><button type="submit" class="deep">送る</button>${ai ? '<button class="soft" value="ai" type="submit">AIに聞く</button>' : ''}</form>
 <small>${ai ? '「送る」は端末内。「AIに聞く」は問題・板書の進み具合・直近の会話を送信します。' : 'この問題だけの計算ガイドです。'}名前や連絡先は書かないでね。</small></div>`,
  )
  if (adult) {
    modal.querySelector('.chips').remove()
    modal.querySelector('.tutor form .deep').remove()
    modal.querySelector('.tutor > small:last-child')?.remove()
    modal
      .querySelector('.tutor')
      .insertAdjacentHTML(
        'beforeend',
        '<small>保護者の方が質問してください。お子さまの会話とは別に記録します。</small>',
      )
  }
  const list = modal.querySelector('.thread')
  if (!adult) {
    const root = modal.querySelector('.tutor')
    if (t.scenes.length) {
      const button = document.createElement('button')
      button.className = 'openCoach'
      button.textContent = state.kid.ai.classroom ? 'AI先生と対話する' : '先生と対話する'
      button.type = 'button'
      button.onclick = () => {
        stopClass()
        silence()
        coach(target, t, request, visual, () => dialogue(target, undefined, 'study'))
      }
      root.querySelector('.switchClass').after(button)
    }
    const toggle = root.querySelector('.switchClass')
    const room = root.querySelector('.classroom')
    const last = t.messages.at(-1)
    const board = t.board
    function setClass(open) {
      if (!open && root.classList.contains('inClass')) view = currentClass()
      stopClass()
      room.classList.toggle('studio', open && !!t.scenes.length)
      root.classList.toggle('inClass', open)
      toggle.textContent = open ? '会話にもどる' : '教室で学ぶ'
      modal.querySelector('h2').textContent = open ? '森の教室' : 'いっしょに確認'
      room.replaceChildren()
      if (!open) {
        root.classList.remove('transfer')
        root.querySelector('.context b').textContent = t.question
        list.scrollTop = list.scrollHeight
        return
      }
      for (const stop of list.querySelectorAll('.lab .play')) {
        if (stop.textContent === '停止') stop.click()
      }
      if (t.scenes.length) {
        teach(room, t, request, visual, {
          ...view,
          reply: !!text || !!last,
          fresh: action === 'ai',
        })
        action = undefined
        return
      }
      room.innerHTML = `<div class="teacherTalk"><b>${last?.action === 'ai' ? 'AI先生 · 採点には使いません' : '算数ガイド'}</b>
        ${last ? '<small>きみの質問　' + esc(last.text) + '</small>' : ''}
        <div>${esc(last?.reply || 'どこで迷ったかな？「ヒント」を選ぶか、下に質問を書いてね。')}</div>
        ${last?.revision ? '<strong>正解の訂正　' + esc(last.revision.from) + ' → ' + esc(last.revision.to) + '</strong>' : ''}</div>
        ${
          board
            ? `<div class="classBoard"><b>ステップ ${board.number} / ${board.total}</b>
          <div>${esc(board.ask || '図と式を見くらべよう。')}</div>${visual(board.diagram, t)}</div>`
            : '<p>問題の数や条件を確認してから、いっしょに考えよう。</p>'
        }`
      const tool = room.querySelector('.lab')
      if (tool) {
        const i = board.diagram.step
        bindLab(board.diagram.lab || lesson(t.topic, t.variant).steps[i], i, tool)
      }
    }
    toggle.onclick = () => setClass(!root.classList.contains('inClass'))
    setClass(classroom)
  }
  list.querySelectorAll('.lab').forEach((root) => {
    const i = Number(root.dataset.step)
    const m = t.messages[[...list.querySelectorAll('.reply')].indexOf(root.closest('.reply'))]
    bindLab(m?.diagram?.lab || lesson(t.topic, t.variant).steps[i], i, root)
  })
  list.scrollTop = list.scrollHeight
  modal.scrollTop = 0
}
export function ask(action, text) {
  const target = modal.querySelector('.tutor').dataset.target
  return dialogue(target, text || quick[action], action)
}
export async function readMath(source, extra = false) {
  const item = state.kid.sources.find((s) => s.id === source)
  popup('写真を確認中', '<p>この端末で１行の計算式を読み取っています…</p>')
  const token = modal.firstChild
  const data = await request('sourceImage', { source })
  const shot = extra ? data.extra : data.photo
  const scan = await request('scanSource', { source, extra })
  if (!modal.open || token !== modal.firstChild) return
  const [expression, value = ''] = scan.text.split('=')
  popup(
    '式と答えを見くらべよう',
    `<div class="sheet reading">${shot ? '<img alt="確認する写真" src="' + esc(shot) + '">' : ''}
 <p>${esc(scan.reason || (scan.confidence < 70 ? '読み取りに自信がないよ。' : '') + '写真と違うところは直してね。分数は 1/2、わり算は ÷ で書こう。')}</p>
 <form data-form="autoMark">
 <input type="hidden" name="scanId" value="${esc(scan.id)}"><input type="hidden" name="source" value="${source}"><input type="hidden" name="index" value="${item.attempts.length}">
 <label>問題の式（１行）<input required name="expression" maxlength="120" value="${esc(expression.replaceAll('?', ''))}" placeholder="(8 + 4) × 3"></label>
 <label>写真に書いた答え<input required name="value" maxlength="21" value="${esc(value.replaceAll('?', ''))}"></label>
 <label class="confirm"><input type="checkbox" required> 写真と式・答えが合っているよ</label>
 <button class="deep" type="submit">${item.status === 'ready' ? '読み直した答えで再確認' : '答え合わせ'}</button></form>
 <small>式だけの問題用です。文章題・図形は問題帳に残して、あとから確認できます。</small></div>`,
  )
}
