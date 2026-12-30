import { icon, star, logo, avatar } from './art.js'
import { lesson } from '../../curriculum/lessons.js'
const app = document.querySelector('#app'),
  modal = document.querySelector('#modal')
let state,
  toastTimer,
  screenName = 'home'
function show(name = 'home') {
  document.dispatchEvent(new CustomEvent('navigate', { detail: name }))
}
function setScreen(name) {
  screenName = name
}
const esc = (t) =>
  String(t ?? '').replace(
    /[&<>"']/g,
    (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[x],
  )
const btn = (action, label, cls = '', extra = '') =>
  '<button type="button" data-do="' +
  action +
  '" class="' +
  cls +
  '" ' +
  extra +
  '>' +
  label +
  '</button>'
const jst = (ts, full = false) =>
  new Date(ts).toLocaleString('ja-JP', {
    timeZone: 'Asia/Tokyo',
    month: 'numeric',
    day: 'numeric',
    ...(full ? { hour: '2-digit', minute: '2-digit' } : {}),
  })
const dayMs = 86400000
function notice(msg) {
  const el = document.querySelector('#toast')
  el.textContent = msg
  el.classList.add('show')
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => el.classList.remove('show'), 3500)
}
async function api(op, fields = {}) {
  const res = await fetch('/api', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ op, ...fields }),
  })
  const data = await res.json()
  if (!res.ok) throw Error(data.error)
  state = data
  return data
}
function popup(title, html) {
  modal.innerHTML =
    '<div class="row"><h2 id="modalTitle" tabindex="-1">' +
    title +
    '</h2>' +
    btn('close', icon('close'), 'round', 'aria-label="とじる"') +
    '</div>' +
    html +
    '<p class="error" role="alert"></p>'
  modal.setAttribute('aria-labelledby', 'modalTitle')
  if (!modal.open) modal.showModal()
  if (modal.querySelector('.connection,.previewPicker'))
    modal.querySelector('#modalTitle').focus({ preventScroll: true })
}
const score = (k) => new Set(k.log.map((e) => e.id + '-' + e.v)).size
function header() {
  const adult = state.role !== 'child'
  const tabs = [
    ['home', 'ホーム', 'home'],
    ['library', 'もんだい', 'book'],
    ['records', 'きろく', 'chart'],
  ]
  return (
    '<header><div class="wrap bar">' +
    btn(adult ? 'child' : 'home', logo + 'まなびの森', 'logo') +
    (!adult
      ? '<nav>' +
        tabs
          .map(([id, text, key]) => btn(id, icon(key) + text, screenName === id ? 'active' : ''))
          .join('') +
        '</nav>'
      : '<strong>' + (state.role === 'teacher' ? '先生の教室' : '保護者ページ') + '</strong>') +
    '<div class="profile">' +
    (adult
      ? btn('child', icon('back') + 'こどもに戻る', 'soft') + btn('logout', 'ログアウト', 'link')
      : '<span class="stars">' +
        star +
        score(state.kid) +
        '</span>' +
        btn('account', avatar + icon('down', 16), 'avatar', 'aria-label="アカウントと設定"')) +
    '</div></div></header>'
  )
}
const foot = () =>
  '<footer>まなびの森　·　算数　' +
  btn('parent', '保護者の方') +
  btn('teacher', '先生の方') +
  '<span>音声：HTS Voice Mei · MMDAgent / 名古屋工業大学 · CC BY 3.0</span></footer>'
function eventLabel(e) {
  if (e.held) return '判定保留'
  return (
    (e.review ? '再テスト · ' : '') +
    (!e.fresh
      ? '再練習'
      : e.independ
        ? '初回正解・補助なし'
        : e.helped || e.adult === 'yes'
          ? 'サポートあり'
          : e.adult !== 'no'
            ? '補助未確認'
            : '見直し')
  )
}
function detail(e) {
  const l = lesson(e.id, e.v)
  return (
    '<details><summary><span>' +
    esc(l.title) +
    '</span><small>' +
    jst(e.date) +
    '　' +
    eventLabel(e) +
    '</small></summary><p>' +
    l.question +
    '</p><p>最初の答え　' +
    esc(e.first ?? '未回答') +
    '　 /　正解　' +
    l.answer +
    l.unit +
    '</p><p>' +
    l.formula +
    ' ＝ ' +
    l.answer +
    '　・　読み上げ ' +
    Number(e.reads || 0) +
    '回</p>' +
    (e.classroom
      ? '<p>森の教室　練習でできた問題 ' +
        e.classroom.correct +
        ' / ' +
        e.classroom.answered +
        '　見直し ' +
        e.classroom.revisit +
        ' 問</p>'
      : '') +
    (e.coaching
      ? '<p>先生との対話　数や式が合った回数 ' +
        e.coaching.matches +
        ' 回　見直し ' +
        e.coaching.revisit +
        ' か所</p>'
      : '') +
    (e.actions || [])
      .map((a) => '<div class="evidence">' + esc(a.q) + '　' + esc(a.a) + '</div>')
      .join('') +
    ((state.role === 'child' ||
      (state.role === 'parent' && state.kid.ai.enabled && state.kid.ai.adultOnly)) &&
    (e.first != null || (state.role === 'child' && e.helped))
      ? btn('talk:l.' + e.key, 'この問題について聞く', 'link')
      : '') +
    '</details>'
  )
}

export {
  app,
  modal,
  state,
  screenName,
  setScreen,
  show,
  api,
  notice,
  popup,
  esc,
  btn,
  jst,
  dayMs,
  score,
  header,
  foot,
  eventLabel,
  detail,
}
