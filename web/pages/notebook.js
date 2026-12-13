import { workView } from './worksheet.js'
import { state, esc, btn, jst, detail, popup } from '../ui/common.js'
import { catalog } from '../../curriculum/catalog.js'
import { reviewQueue } from '../../curriculum/review.js'
import { icon } from '../ui/art.js'
export function sources(k) {
  const child = state.role === 'child',
    parent = state.role === 'parent'
  const reviewer = parent ? !k.room : !child
  const queue = reviewQueue(k)
  return k.sources
    .map((s) => {
      const topic = catalog[s.topic],
        last = s.attempts.at(-1),
        links = k.log.filter((e) => e.source === s.id)
      const status =
        s.status === 'ready'
          ? topic?.skill || '計算式'
          : s.status === 'rejected'
            ? 'もう一度 写真をとろう'
            : '未確認'
      const retry = queue.find((t) => t.source === s.id)
      const result = last
        ? '<p>最初の答え　' +
          esc(s.attempts[0].value) +
          '　・　' +
          s.attempts.length +
          '回目　' +
          esc(last.value) +
          '　<b>' +
          (last.held ? '判定を保留中' : last.correct ? '正解！' : 'もう一度 考えてみよう') +
          '</b></p>'
        : ''
      const practice =
        last && s.status === 'ready' && !last.held && topic && child
          ? btn('similar:' + s.id, '似た問題に挑戦' + icon('arrow'), 'deep')
          : ''
      const review =
        retry && child ? btn('review:' + s.topic + ':review:' + s.id, '新しい問題で復習', 'deep') : ''
      const edit =
        reviewer && s.status !== 'ready' ? btn('checkSource:' + s.id, '確認・単元を選ぶ', 'deep') : ''
      const erase = parent ? btn('eraseSource:' + s.id, '削除', 'link') : ''
      return (
        '<section class="panel sheet"><span class="tag">' +
        esc(status) +
        '</span><small>' +
        jst(s.created, true) +
        '　#' +
        s.id.slice(0, 6) +
        '</small><h3>' +
        esc(s.question || 'プリントの問題') +
        '</h3>' +
        workView(s.info) +
        result +
        (last?.reading
          ? '<details><summary>読み取りと確認</summary><p>' +
            esc(last.reading.text) +
            ' → ' +
            esc(s.question) +
            ' = ' +
            esc(last.value) +
            '</p></details>'
          : '') +
        (last?.revisedAt
          ? '<p class="tag">再確認済み　' +
            (last.previousCorrect ? '○' : '×') +
            ' → ' +
            (last.correct ? '○' : '×') +
            '　' +
            esc(last.reason || '式から再計算') +
            '</p>'
          : '') +
        (last?.previous ? '<p>読み直し前　' + esc(last.previous) + '</p>' : '') +
        ((child || (parent && k.ai.adultOnly && k.ai.enabled)) && last && s.status !== 'rejected'
          ? btn(
              'talk:n.' + s.id + '.' + (s.attempts.length - 1),
              '解き方・採点について聞く',
              'tutorLink',
            )
          : '') +
        (s.attempts.length > 1
          ? '<details><summary>これまでの答え</summary>' +
            s.attempts
              .map(
                (a, i) =>
                  '<p>' +
                  jst(a.date, true) +
                  '　' +
                  esc(a.value) +
                  (a.reading ? '（読取 ' + esc(a.reading.text) + '）' : '') +
                  '　' +
                  (a.superseded ? '読み直し前' : a.held ? '保留' : a.correct ? '正解' : 'もう一度') +
                  (a.previousCorrect != null
                    ? '（初回判定 ' + (a.previousCorrect ? '○' : '×') + '）'
                    : '') +
                  (child ? btn('talk:n.' + s.id + '.' + i, '質問', 'link') : '') +
                  '</p>',
              )
              .join('') +
            '</details>'
          : '') +
        (child && k.camera && !s.info && s.status === 'pending'
          ? btn('readMath:' + s.id, '式を読み取って採点', 'primary')
          : '') +
        (reviewer && last && s.status === 'ready'
          ? btn('correctReference:' + s.id, '正解を再確認', 'soft')
          : '') +
        '<div class="flex">' +
        (s.info?.parent
          ? '<small>元の問題 #' + esc(s.info.parent.slice(0, 6)) + '</small>'
          : btn('image:' + s.id, '写真を見る', 'soft')) +
        (child &&
        last?.correct === false &&
        !last.held &&
        !s.info?.parent &&
        s.status === 'ready' &&
        (s.info?.expression || /^[0-9.+*/()×÷ −＋=?-]+$/.test(s.question))
          ? btn('variant:' + s.id, '数字を変えて練習', 'deep')
          : '') +
        edit +
        erase +
        (child && s.status === 'ready'
          ? btn('solve:' + s.id, last ? 'もう一度とく' : '元の問題をとく', 'soft')
          : '') +
        (child && s.info?.lab ? btn('tool:' + s.id, '動かして考える', 'soft') : '') +
        practice +
        review +
        '</div>' +
        (links.length ? '<p>この問題からの練習</p>' + links.map(detail).join('') : '') +
        '</section>'
      )
    })
    .join('')
}
export function notebook() {
  const k = state.kid
  return (
    '<div class="row head"><h1>わたしの問題帳</h1>' +
    btn('notebook', icon('repeat') + '更新', 'soft') +
    '</div><div class="panel"><h2>写真から、つぎの練習へ</h2><p>１行の式と答えを撮る → 読み取りを確認 → 答え合わせ → 解き方を聞く</p>' +
    (k.camera
      ? btn('capture', '写真を追加する', 'primary') +
        (k.ai.enabled && !k.ai.adultOnly && !k.ai.textOnly
          ? btn('wholePage', 'AIで１ページを読み取る', 'deep')
          : '<p>ページ読み取りは保護者の設定で確認できます。</p>')
      : '<p>写真を使うには、保護者の許可が必要です。</p>' + btn('parent', '保護者の設定へ', 'deep')) +
    '<p><small>体験版では架空の教材だけを使ってね。名前や顔は写さないでね。</small></p></div>' +
    sources(k)
  )
}
export async function openSource(op, source) {
  const k = (state.role === 'teacher' ? state.classList : [state.kid]).find((k) =>
    k.sources.some((s) => s.id === source),
  )
  const item = k.sources.find((s) => s.id === source)
  const res = await fetch('/api', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ op: 'sourceImage', source }),
  })
  const data = await res.json()
  if (!res.ok) throw Error(data.error)
  let body =
    '<div class="sheet">' +
    (data.photo
      ? '<img alt="切り抜いた問題" src="' + esc(data.photo) + '">'
      : '<p>写真の保管期間が終了しました。</p>') +
    (data.extra ? '<img alt="追加の写真" src="' + esc(data.extra) + '">' : '') +
    '</div>'
  const key = '<input type="hidden" name="source" value="' + source + '">'
  if (op === 'correctReference')
    body +=
      '<p>' +
      esc(item.question) +
      '</p><form data-form="correctReference">' +
      key +
      '<label>正解<input name="answer" required maxlength="21" value="' +
      esc(item.answer) +
      '"></label><label>確認の理由<input name="reason" required maxlength="100"></label><button type="submit" class="deep">再採点して保存</button></form>'
  if (item.info?.parent) body = ''
  if (op === 'solve')
    body +=
      '<p>' +
      esc(item.question) +
      '</p><form data-form="original">' +
      key +
      '<label>答え（単位なし、分数は 1/2）<input name="value" required maxlength="16"></label><button type="submit" class="deep">答え合わせ</button></form>'
  if (op === 'checkSource')
    body +=
      '<p>手動確認です。自動読み取りは行いません。写真は７日後に削除します。</p><form data-form="approveSource">' +
      key +
      '<label>問題の要約（単位を含める）<textarea name="question" rows="3" maxlength="500" required>' +
      esc(item.question || '') +
      '</textarea></label><label>正解（単位なし、分数は 1/2）<input required name="answer" maxlength="16"></label>' +
      '<label>同じ解き方の単元<select name="topic" required><option value="">選択してください</option>' +
      catalog
        .map(
          (l) =>
            '<option value="' +
            l.id +
            '">' +
            l.grade +
            '年 · ' +
            l.skill +
            ' / ' +
            l.topic +
            '</option>',
        )
        .join('') +
      '</select></label><button class="deep" type="submit">確認して練習に追加</button></form>' +
      btn('rejectSource:' + source, '単元が合わない・写真が不鮮明', 'link')
  popup(op === 'solve' ? '元の問題' : op === 'image' ? '提出した写真' : '写真の確認', body)
}
