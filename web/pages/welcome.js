import { btn, state } from '../ui/common.js'
import { logo, icon, landscape, many } from '../ui/art.js'

export function welcome(choose = false) {
  const known = state.kid.protected || state.kid.log.length
  const options = many(6, (i) => btn('enrol:' + (i + 1), '<b>' + (i + 1) + '</b>年生', 'gradeChoice'))
  return (
    '<main class="welcome wrap"><div class="logo">' +
    logo +
    'まなびの森</div>' +
    '<section class="welcomeCard"><div class="welcomeArt">' +
    landscape('apple')
      .replace('0 0 1100 310', '584 0 412 310')
      .replace('xMaxYMid slice', 'xMidYMid slice') +
    '</div>' +
    '<div class="intro">' +
    (choose
      ? '<small>プロフィール設定</small><h1>いま なんねんせい？</h1><p>あとから かえられるよ。</p><div class="gradeChoices">' +
        options +
        '</div>' +
        btn('welcome', 'もどる', 'link')
      : '<small>小学１〜６年生　・　算数</small><h1>うごかして、わかる。<br>じぶんで、とける。</h1><p>学校や塾の問題を、次の練習につなげよう。</p><div class="stack">' +
        btn(
          'choose',
          (known ? '学年を設定して続ける' : '学年をえらんで体験') + icon('arrow'),
          'primary',
        ) +
        btn('loginGPT', 'Continue with ChatGPT', 'gpt') +
        btn('restore', '家庭ログイン', 'soft') +
        btn('teacher', '先生ログイン・教室作成', 'soft') +
        (!known ? btn('parent', '保護者の新規登録', 'link') : '') +
        '</div>') +
    '</div></section><footer>ローカル体験版　・　実在する児童の情報は使用しないでください</footer></main>'
  )
}
