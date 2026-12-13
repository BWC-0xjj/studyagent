import { lab, bindLab } from './lab.js'
import { api, state, show, screenName, modal, popup, btn, esc } from '../ui/common.js'
import { renderDiagram } from './diagrams.js'
import { lesson } from '../../curriculum/lessons.js'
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
async function request(op, params) {
  const res = await fetch('/api', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ op, ...params }),
  })
  const data = await res.json()
  if (!res.ok) throw Error(data.error)
  return data
}
function visual(d, thread) {
  if (!d) return ''
  if (d.lab) return lab(d.lab, d.step)
  if (d.step != null) {
    const l = lesson(thread.topic, thread.variant)
    const box = document.createElement('div')
    box.innerHTML = renderDiagram({ index: d.step }, l, l.steps[d.step])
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
    if (d.op === '−' && n > m) return bars(n - m, m) + '<center>' + n + ' から ' + m + ' をひく</center>'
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
export async function dialogue(target, text, action) {
  silence()
  const turn = Number(modal.querySelector('[data-turn]')?.dataset.turn ?? 0)
  if (action === 'ai') modal.querySelector('.error').textContent = 'この問題についてAIに聞いています…'
  const t = await request(action === 'ai' ? 'aiChat' : text ? 'tutor' : 'openTutor', {
    target,
    text,
    action,
    turn,
  })
  if (text) {
    const scroll = window.scrollY
    await api('state')
    show(screenName)
    window.scrollTo(0, scroll)
  }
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
    `<div class="tutor" data-target="${esc(target)}" data-turn="${t.messages.length}">
 <div class="context"><b>${esc(t.question)}</b><br>あなたの答え　${esc(t.first)} ${t.held ? '<span class="tag">判定を保留中</span>' : ''}</div>
 <div class="thread" role="log">${history || '<div class="reply">どこが気になった？ 気になるところを選んでね。自分で考えた式も送れるよ。</div>'}</div>
 <div class="chips">${Object.entries(quick)
   .map(([key, label]) => btn('ask:' + key, label, 'soft'))
   .join('')}
 ${source && state.kid.camera && t.canSupplement ? (t.canRead ? btn('readMath:' + source, '読み取りを確認', 'soft') : '') + btn('evidence:' + source, '写真を追加', 'soft') : ''}</div>
 <form data-form="chat"><input aria-label="質問や式" name="text" autocomplete="off" placeholder="例　4 × 3 − 2 = 10" required maxlength="180"><button type="submit" class="deep">送る</button>${ai ? '<button class="soft" value="ai" type="submit">AIに聞く</button>' : ''}</form>
 <small>${ai ? '「送る」は端末内。「AIに聞く」は問題と直近の会話を送信します。' : 'この問題だけの計算ガイドです。'}名前や連絡先は書かないでね。</small></div>`,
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
