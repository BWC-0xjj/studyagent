import { gradeOptions } from './welcome.js'
import { profileView } from './profile.js'
import { pending, reviewQueue } from '../../curriculum/review.js'
import { state, esc, btn, score, detail, eventLabel } from '../ui/common.js'
import { avatar, many, icon, star, landscape, drawings, svg } from '../ui/art.js'
import { catalog, lesson } from '../../curriculum/lessons.js'

function gradePicker() {
  return (
    '<div class="grades" aria-label="学年">' +
    many(6, (i) =>
      btn(
        'grade:' + (i + 1),
        i + 1 + '年',
        state.kid.grade === i + 1 ? 'selected' : '',
        'aria-pressed="' + (state.kid.grade === i + 1) + '"',
      ),
    ) +
    '</div>'
  )
}
function tile(l) {
  const events = state.kid.log.filter((e) => e.id === l.id)
  const progress = events.length ? new Set(events.map((e) => e.v)).size : 0
  return btn(
    'start:' + l.id,
    '<span class="tileArt tone' +
      (l.id % 3) +
      '">' +
      svg(drawings[l.art]) +
      '</span><span class="tileCopy"><small>' +
      l.skill +
      '</small><b>' +
      l.topic +
      '</b><span class="meta">' +
      (progress
        ? icon('check', 16) + progress + 'もん クリア'
        : icon('clock', 15) + (l.grade < 4 ? '3' : '5') + 'ぷん') +
      '</span></span>' +
      icon('next', 19),
    'tile',
  )
}
function trails() {
  const l = catalog.find((x) => x.challenge && x.grade === state.kid.grade)
  return (
    '<div class="trails">' +
    btn(
      'notebook',
      icon('book', 25) +
        '<span>わたしの問題帳<small>写真から練習・復習</small></span>' +
        icon('next'),
    ) +
    btn(
      'start:' + l.id,
      icon('spark', 25) +
        '<span>チャレンジ ・ ' +
        l.grade +
        '年<small>' +
        l.topic +
        '</small></span>' +
        icon('next'),
    ) +
    '</div>'
  )
}
function topics() {
  return (
    '<div class="cards">' +
    catalog
      .filter((l) => l.grade === state.kid.grade && !l.challenge)
      .map(tile)
      .join('') +
    '</div>' +
    (state.kid.grade === 6
      ? '<div class="row subhead"><h2>' +
        icon('spark') +
        '中学受験 ・ 動かして学ぶ</h2></div><div class="cards">' +
        catalog
          .filter((l) => l.id >= 24)
          .map(tile)
          .join('') +
        '</div>'
      : '')
  )
}
function homePage() {
  if (state.kid.hasFamily && !state.kid.schoolGrade) {
    return (
      '<div class="row head"><h1>きょうの がくしゅう</h1></div>' +
      '<div class="teacherStatus">' +
      icon('spark', 19) +
      '<b>' +
      esc(state.nickname) +
      ' さん</b><span>ようこそ！</span></div>' +
      '<section class="panel intro"><h2>いま なんねんせい？</h2>' +
      '<p>学年をえらぶと、きょうのもんだいが出るよ。あとから変更できます。</p>' +
      '<div class="gradeChoices">' +
      gradeOptions() +
      '</div></section>'
    )
  }
  const k = state.kid,
    g = k.grade,
    tests = reviewQueue(k),
    open = pending(k)
  const list = catalog.filter((l) => l.grade === g)
  const draft = k.draft,
    focus =
      (draft && catalog[draft.id].grade === g ? draft.id : null) ??
      open.find((id) => catalog[id].grade === g) ??
      tests.find((x) => x.grade === g)?.id ??
      list.find((x) => !k.log.some((e) => e.id === x.id))?.id ??
      list[0].id
  const l = catalog[focus],
    resume = draft?.id === focus,
    retest = tests.some((t) => t.id === focus)
  return (
    '<div class="row head"><h1>きょうの がくしゅう</h1>' +
    gradePicker() +
    '</div>' +
    (state.nickname
      ? '<div class="teacherStatus">' +
        icon('spark', 19) +
        '<b>' +
        esc(state.nickname) +
        ' さん</b><span>' +
        (k.ai.classroom
          ? k.ai.remaining
            ? 'AI 先生と学べるよ'
            : '今日は端末で練習しよう'
          : '図をうごかして練習しよう') +
        '</span></div>'
      : '') +
    '<section class="hero">' +
    landscape(l.art) +
    '<div class="heroText"><span class="tag">' +
    icon('flag', 17) +
    (resume
      ? 'つづきから'
      : open.includes(focus)
        ? '先生からの かだい'
        : retest
          ? 'ふくしゅう'
          : 'きょうの ミッション') +
    '</span><h2>' +
    l.title +
    '</h2><p>' +
    l.desc +
    '</p>' +
    btn(
      resume ? 'resume' : retest ? 'review:' + focus : 'start:' + focus,
      (resume ? 'つづける' : 'はじめる') + icon('arrow', 23),
      'primary',
    ) +
    '</div></section>' +
    trails() +
    (draft && !resume
      ? '<div class="panel row">' +
        catalog[draft.id].title +
        btn('resume', 'つづける', 'soft') +
        '</div>'
      : '') +
    (open.length
      ? '<section class="panel"><h3>先生からの かだい</h3><div class="flex">' +
        open.map((id) => btn('start:' + id, catalog[id].title + icon('next'), 'soft')).join('') +
        '</div></section>'
      : '') +
    (tests.length
      ? '<section class="panel"><h3>もういちど ためそう</h3><div class="flex">' +
        tests
          .map((t) =>
            btn(
              'review:' + t.id + ':review:' + (t.source || 'general'),
              t.skill + (t.source ? ' #' + t.source.slice(0, 6) : '') + icon('next'),
              'soft',
            ),
          )
          .join('') +
        '</div></section>'
      : '') +
    '<div class="row subhead"><h2>' +
    icon('book', 25) +
    'おはなしで まなぼう</h2>' +
    btn('library', 'すべて みる' + icon('next', 17), 'link') +
    '</div>' +
    topics()
  )
}
function libraryPage() {
  return (
    '<div class="row head"><h1>もんだい</h1>' +
    gradePicker() +
    '</div>' +
    trails() +
    '<br>' +
    topics() +
    '<div class="row subhead"><h2>' +
    icon('spark') +
    'ほかの がくねん</h2></div><div class="library">' +
    many(6, (i) =>
      i + 1 === state.kid.grade
        ? ''
        : btn(
            'grade:' + (i + 1),
            '<b>' +
              (i + 1) +
              '年</b><span>' +
              catalog
                .filter((l) => l.grade === i + 1)
                .map((l) => l.skill)
                .join(' ・ ') +
              '</span>' +
              icon('next'),
            'gradeRow',
          ),
    ) +
    '</div>'
  )
}
function recordsPage() {
  const k = state.kid
  return (
    '<div class="row head"><h1>がくしゅうの きろく</h1><span class="stars">' +
    star +
    score(k) +
    ' もん</span></div>' +
    profileView(k, true) +
    '<section class="panel">' +
    (k.log.length
      ? k.log.slice().reverse().map(detail).join('')
      : k.sources.length
        ? btn('notebook', '写真の問題を確認', 'soft')
        : '<div class="empty">' +
          avatar +
          '<h2>さいしょの １もんを やってみよう！</h2>' +
          btn('home', 'ホームへ', 'primary') +
          '</div>') +
    '</section>'
  )
}
function donePage() {
  const k = state.kid,
    e = k.log.at(-1),
    l = lesson(e.id, e.v)
  return (
    '<div class="finish panel">' +
    star +
    '<h1>できたね！</h1><p>' +
    l.title +
    '</p><strong>' +
    l.formula +
    ' ＝ ' +
    l.answer +
    l.unit +
    '</strong><p>' +
    eventLabel(e) +
    (e.first != null
      ? '</p>' +
        btn('talk:l.' + e.key, icon('spark') + 'とき方・採点について聞く', 'tutorLink') +
        '<p>'
      : '') +
    '</p><p>つぎは ちがう もんだいで ためそう。</p><div class="flex">' +
    btn('home', 'ホームへ', 'soft') +
    btn('library', 'ほかの もんだい' + icon('arrow'), 'primary') +
    '</div></div>'
  )
}

export { homePage, libraryPage, recordsPage, donePage }
