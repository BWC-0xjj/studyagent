import { btn, state } from '../ui/common.js'
import { logo, icon, landscape, many } from '../ui/art.js'

export function gradeOptions() {
  return many(6, (i) => btn('enrol:' + (i + 1), '<b>' + (i + 1) + '</b>年生', 'gradeChoice'))
}

export function welcome(choose = false) {
  const known = state.kid.log.length > 0
  return (
    '<main class="welcome wrap"><div class="welcomeTop"><div class="logo">' +
    logo +
    'まなびの森</div>' +
    (choose
      ? ''
      : btn(
          'teacher',
          icon('book', 17) + '先生の方' + icon('next', 14),
          'forTeachers',
          'aria-label="先生ログイン・教室作成"',
        )) +
    '</div>' +
    '<section class="welcomeCard"><div class="welcomeArt">' +
    landscape('apple')
      .replace('0 0 1100 310', '584 0 412 310')
      .replace('xMaxYMid slice', 'xMidYMid slice') +
    '</div>' +
    '<div class="intro">' +
    (choose
      ? '<small>プロフィール設定</small><h1>いま なんねんせい？</h1><p>あとから かえられるよ。</p><div class="gradeChoices">' +
        gradeOptions() +
        '</div>' +
        btn('welcome', 'もどる', 'link')
      : '<small>小学１〜６年生　・　算数</small><h1>うごかして、わかる。<br>じぶんで、とける。</h1><p>図をうごかして、先生と考えよう。</p>' +
        btn(
          'choose',
          (known ? '学年を設定して続ける' : '学年をえらんで体験') + icon('arrow'),
          'startStudy',
        ) +
        btn('familyLogin', 'こどもログイン　›', 'childEntry') +
        '<section class="familyEntry" aria-label="保護者の方"><h2>保護者アカウント</h2>' +
        (state.canGPT ? btn('loginGPT', 'Continue with ChatGPT', 'chatEntry') : '') +
        '<div class="familyLinks">' +
        btn('restore', '保護者 ID でログイン') +
        (!known ? btn('parent', '新規登録', '', 'aria-label="保護者の新規登録"') : '') +
        '</div></section>') +
    '</div></section><footer>子どもは専用 ID でログインできます。名前や連絡先は入力しないでください。</footer></main>'
  )
}
