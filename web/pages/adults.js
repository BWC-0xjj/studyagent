import { familyPanel } from './family.js'
import { connectionCard } from './connections.js'
import { profileView } from './profile.js'
import { aiSettings } from './worksheet.js'
import { sources } from './notebook.js'
import { state, modal, esc, btn, dayMs, detail, eventLabel, popup, jst } from '../ui/common.js'
import { icon } from '../ui/art.js'
import { catalog, lesson } from '../../curriculum/lessons.js'
import { pending } from '../../curriculum/review.js'
const field = (name, title, type = 'text', attrs = '') =>
  '<label>' + title + '<input type="' + type + '" name="' + name + '" ' + attrs + '></label>'
const pinField = () =>
  field(
    'pin',
    '暗証番号（数字６桁）',
    'password',
    'inputmode="numeric" maxlength="6" pattern="[0-9]{6}" required autocomplete="off"',
  )
const form = (action, html, text) =>
  '<form data-form="' +
  action +
  '">' +
  html +
  '<button type="submit" class="deep">' +
  text +
  '</button></form>'
function adultGate(type) {
  const teacher = type === 'teacher',
    restore = type === 'restore' || (type === 'parent' && state.kid.hasFamily),
    create = type === 'create'
  const desc = teacher
    ? '教室ID と暗証番号でログインします。'
    : create
      ? '新しい体験教室を作成します。ID は作成後に表示されます。'
      : restore
        ? '保護者 ID と暗証番号を入力してください。'
        : '初回設定です。保護者の方が暗証番号を決めてください。'
  popup(
    teacher || create ? '先生の方' : '保護者の方',
    '<p>' +
      desc +
      '</p>' +
      form(
        create || teacher ? 'teacher' : restore ? 'parentLogin' : 'registerParent',
        (teacher || restore
          ? field('id', teacher ? '教室ID' : '保護者 ID', 'text', 'required')
          : '') + pinField(),
        create ? '教室を作成' : 'すすむ',
      ) +
      (restore
        ? (state.canGPT ? btn('restoreGPT', 'Continue with ChatGPT', 'gpt') : '') +
          btn('familyRecover', '暗証番号を忘れた方', 'link') +
          (state.canGPT
            ? '<small>ChatGPT 連携は保護者専用。既存の家庭では保護者 ID でログインしてから連携してください。</small>'
            : '')
        : '') +
      (teacher
        ? btn('create', '新しい教室を作成', 'link')
        : !create && !restore
          ? btn('restore', '別の保護者 ID でログイン', 'link')
          : '') +
      '<small>体験用です。実在する児童の情報は使用しないでください。</small>',
  )
}
function recommendation(k) {
  const last = k.log.at(-1)
  if (k.plan && k.plan.status !== '確認済み' && k.plan.status !== '正解') return k.plan.status
  if (pending(k).length) return '課題に未回答'
  if (k.sources.some((s) => s.attempts.at(-1)?.held)) return '写真の判定を確認'
  if (!last || last.held || last.adult === 'unknown') return '要確認'
  if (last.independ) return last.review ? '紙で確認' : '再テスト待ち'
  const l = lesson(last.id, last.v)
  const missed = l.steps.find((s) => last.actions?.some((a) => a.q === s.ask && a.a !== s.value))
  return missed ? '復習 · ' + missed.ask : '復習 · ' + l.skill
}
function pageImages(k, edit = false) {
  return (k.pages || [])
    .map(
      (p) =>
        '<details><summary>プリント ' +
        p.slot +
        '</summary><img alt="プリントの切り抜き" src="' +
        esc(p.data) +
        '">' +
        (edit ? btn('deletePage:' + p.slot, '削除', 'soft') : '') +
        '</details>',
    )
    .join('')
}
function parentPage() {
  const k = state.kid,
    week = k.log.filter((e) => Date.now() - e.date < dayMs * 7)
  return (
    '<div class="row head"><h1>家族のホーム</h1>' +
    btn('refresh', icon('repeat') + '更新', 'soft') +
    '</div><p>保護者 ID　<b>' +
    state.parent.id +
    '</b></p>' +
    familyPanel() +
    '<h2>' +
    esc(state.family.find((m) => m.id === k.id)?.name) +
    ' の１週間</h2>' +
    '<div class="metrics">' +
    [
      ['教材への取り組み', week.length],
      ['補助なしで初回正解', week.filter((e) => !e.held && e.independ).length],
      ['再テスト', week.filter((e) => e.review).length],
    ]
      .map(
        ([label, value]) => '<div class="panel">' + label + '<strong>' + value + '</strong></div>',
      )
      .join('') +
    '</div>' +
    profileView(k) +
    '<div class="adultGrid"><section class="panel"><h2>学習レポート</h2><p>次の確認　' +
    recommendation(k) +
    '</p>' +
    (k.plan
      ? '<p>先生から　' +
        esc(k.plan.status) +
        '　' +
        k.plan.ids.map((id) => catalog[id].skill).join('・') +
        ' ' +
        esc(k.plan.reason) +
        '</p>'
      : '') +
    (k.log.length ? k.log.slice().reverse().map(detail).join('') : 'まだ学習の記録はありません。') +
    '</section>' +
    '<section><section class="panel"><h2>写真の問題帳</h2><p>架空の教材のみ。' +
    (k.room ? '教室に共有し、先生が確認します。' : '家庭内で保護者が確認します。') +
    '画像は７日間以内、要約は削除まで保持します。</p>' +
    btn(
      'camera:' + (k.camera ? 'off' : 'on'),
      k.camera ? '子どもの写真追加を停止' : '子どもの写真追加を許可',
      'soft',
    ) +
    connectionCard() +
    aiSettings(k) +
    sources(k) +
    '</section><section class="panel"><h2>教室との連携</h2>' +
    (k.room
      ? '<p>連携中　' +
        k.room +
        '</p><h3>プリント提出</h3><p>体験用の架空の教材のみ。名前を除いて切り抜き、先生が手動で確認します。２ページまで、７日後に自動削除。</p>' +
        pageImages(k, true) +
        btn('photo', '切り抜いて提出', 'deep') +
        '<hr>' +
        btn('leave', '教室を退会し記録を削除', 'link')
      : '<p>招待コードは１回のみ有効です。練習済みのプロフィールは連携できません。</p>' +
        form(
          'join',
          field('code', '招待コード', 'text', 'required') +
            '<label><input type="checkbox" name="consent" required> 課題・記録・提出画像を招待元の先生と共有します。架空の教材のみを使用します。</label>',
          '教室に参加',
        )) +
    '<hr>' +
    btn('restore', '別の保護者 ID でログイン', 'link') +
    btn('clear', 'このプロフィールの記録を削除', 'link') +
    '</section></section></div>'
  )
}
function pupil(k) {
  const plan = k.plan,
    last = k.log.at(-1)
  return (
    '<section class="panel pupil"><div class="row"><h3>' +
    k.id +
    '　' +
    k.grade +
    '年</h3><span class="tag">' +
    recommendation(k) +
    '</span></div><p>' +
    (last
      ? catalog[last.id].title + '　' + eventLabel(last) + '　' + jst(last.date, true)
      : '記録なし') +
    '</p>' +
    (plan
      ? '<p>課題　' +
        esc(plan.status) +
        '　' +
        plan.ids.map((id) => catalog[id].skill).join('・') +
        '　' +
        esc(plan.reason) +
        '　次回 ' +
        esc(plan.due?.replace?.('T', ' ')) +
        '</p>'
      : '') +
    (k.decision ? '<p>対応　' + esc(k.decision) + '</p>' : '') +
    sources(k) +
    pageImages(k) +
    '<div class="flex">' +
    btn('assign:' + k.id, '課題を設定・訂正', 'deep') +
    btn('decide:' + k.id, '指導を記録', 'soft') +
    '</div><details><summary>解答の記録　' +
    k.log.length +
    '</summary>' +
    k.log.slice().reverse().map(detail).join('') +
    '</details></section>'
  )
}
function teacherPage() {
  const list = state.classList
  const groups = Object.groupBy(list, recommendation)
  return (
    '<div class="row head"><h1>授業前のチェック</h1>' +
    btn('refresh', icon('repeat') + '更新', 'soft') +
    '</div><div class="adultGrid"><div><h2>生徒一覧　' +
    list.length +
    '人</h2>' +
    (list.length
      ? Object.entries(groups)
          .map(
            ([label, students]) =>
              '<h3 class="sectionLabel">' + label + '</h3>' + students.map(pupil).join(''),
          )
          .join('')
      : '<div class="panel"><h3>最初の生徒を招待しましょう</h3><p>招待コードを発行し、保護者ページで入力してください。テスト用の別のブラウザーでも参加できます。</p></div>') +
    '</div><aside><section class="panel"><h2>教室ID　' +
    state.room +
    '</h2><p>再ログイン用にIDと暗証番号を保管してください。体験用の架空データに限ります。</p>' +
    btn('invite', '招待コードを発行', 'deep') +
    state.invites
      .map((i) => '<p><b>' + i.code + '</b>　' + jst(i.expires, true) + 'まで</p>')
      .join('') +
    '</section><section class="panel"><h2>再テスト</h2><p>未実施　' +
    list.filter((k) => !k.log.some((e) => e.review)).length +
    '人</p><p>練習の48時間後から７日以内に、未使用の問題を提示します。</p></section></aside></div>'
  )
}
function planDialog(id) {
  const k = state.classList.find((k) => k.id === id),
    plan = k.plan
  const options = ['確認済み', '要確認', '空欄', '未提出', '正解']
  popup(
    '課題の確認　' + id,
    form(
      'plan',
      '<input type="hidden" name="id" value="' +
        id +
        '"><label>採点結果<select name="status">' +
        options
          .map((s) => '<option ' + (plan?.status === s ? 'selected' : '') + '>' + s + '</option>')
          .join('') +
        '</select></label><p>確認済みの単元のみ配信（３つまで）</p><div class="topics">' +
        catalog
          .map(
            (l) =>
              '<label><input type="checkbox" name="ids" value="' +
              l.id +
              '" ' +
              (plan?.ids.includes(l.id) ? 'checked' : '') +
              '> ' +
              l.grade +
              '年　' +
              l.skill +
              '</label>',
          )
          .join('') +
        '</div>' +
        field(
          'due',
          '次回の授業（日本時間）',
          'datetime-local',
          'required value="' + esc(plan?.due) + '"',
        ) +
        field(
          'reason',
          '家庭へのメモ・訂正理由',
          'text',
          'maxlength="80" value="' + esc(plan?.reason) + '"',
        ),
      '内容を確認して配信',
    ),
  )
}
function photoDialog(single = false, supplement = '') {
  popup(
    'プリントを切り抜く',
    '<p>個人情報を含まないサンプルのみ。枠内の部分だけを送信します。</p><input id="sample" type="file" accept="image/jpeg,image/png,image/webp"><div id="crop" hidden><canvas width="840" height="560"></canvas><label>拡大<input type="range" min="100" max="500" value="100" id="zoom"></label><label>横<input type="range" id="cx"></label><label>縦<input type="range" id="cy"></label><div class="flex">' +
      (single
        ? (supplement ? '' : btn('sendScan', '式を読み取って採点', 'primary')) +
          btn(
            supplement ? 'addEvidence:' + supplement : 'sendCapture',
            supplement ? '追加の写真を送る' : 'あとで確認する',
            'deep',
          )
        : btn('page:1', '１ページ目に保存', 'deep') + btn('page:2', '２ページ目に保存', 'soft')) +
      '</div></div>',
  )
  const file = modal.querySelector('#sample'),
    cv = modal.querySelector('canvas'),
    ctx = cv.getContext('2d')
  file.onchange = async () => {
    if (!file.files[0]) return
    try {
      const image = await createImageBitmap(file.files[0])
      const [zoom, x, y] = modal.querySelectorAll('input[type=range]')
      function render() {
        const scale = (Math.max(840 / image.width, 560 / image.height) * zoom.value) / 100
        const w = 840 / scale,
          h = 560 / scale
        ctx.fillStyle = 'white'
        ctx.fillRect(0, 0, 840, 560)
        ctx.drawImage(
          image,
          ((image.width - w) * x.value) / 100,
          ((image.height - h) * y.value) / 100,
          w,
          h,
          0,
          0,
          840,
          560,
        )
      }
      zoom.oninput = x.oninput = y.oninput = render
      render()
      modal.querySelector('#crop').hidden = false
    } catch {
      modal.querySelector('.error').textContent = '画像を読み込めませんでした。'
    }
  }
}

export { teacherPage, parentPage, adultGate, planDialog, photoDialog, form, field }
