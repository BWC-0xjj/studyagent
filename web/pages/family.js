import { icon } from '../ui/art.js'
import { profileView } from './profile.js'
import { catalog } from '../../curriculum/lessons.js'
import { api, btn, esc, jst, notice, popup, show, state, eventLabel } from '../ui/common.js'

const pin = (label = '子ども用の暗証番号', name = 'pin', optional = false) =>
  '<label>' +
  label +
  '（数字６桁）<input type="password" name="' +
  name +
  '" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="off" ' +
  (optional ? '' : 'required') +
  '></label>'
const idField =
  '<label>子ども ID<input name="id" required maxlength="10" pattern="[a-f0-9]{10}" autocomplete="off" autocapitalize="none"></label>'
const form = (op, fields, submit, id = '') =>
  '<form data-form="' +
  op +
  '">' +
  (id ? '<input type="hidden" name="id" value="' + id + '">' : '') +
  fields +
  '<button class="deep" type="submit">' +
  submit +
  '</button></form>'
const nickname = (name = '') =>
  '<label>ニックネーム<input required name="name" maxlength="24" value="' +
  esc(name) +
  '" placeholder="例　そら"></label>'
const confirmBox = (label) =>
  '<label><input required type="checkbox" name="confirm"> ' + label + '</label>'
export function familyPanel() {
  if (!state.family) return ''
  return (
    '<section class="house panel"><div class="row"><h2>家族の管理</h2>' +
    btn('familyAdd', '＋ 子どもを追加', 'soft') +
    '</div><div class="houseModel">' +
    btn('houseSettings', icon('spark', 17) + '家庭の AI 設定' + icon('next', 15), 'link') +
    '<small>' +
    esc(state.familyModel || '子ども用は未設定') +
    '</small></div>' +
    (state.connections.kind === 'chatgpt' && !state.hosted
      ? '<div class="parentTrial"><div><b>保護者の ChatGPT</b><small>連携中　·　' +
        esc(state.connections.model) +
        '</small></div>' +
        btn('previewPicker', icon('play', 17) + '保護者としてAI教室を体験', 'deep') +
        '</div>'
      : '') +
    '<div class="familyUsage"><div><b>今日の AI 利用</b><span>' +
    state.parent.familyUsed +
    ' / ' +
    state.parent.familyDaily +
    ' 回</span></div>' +
    '<progress aria-label="家族の AI 利用" max="' +
    state.parent.familyDaily +
    '" value="' +
    Math.min(state.parent.familyDaily, state.parent.familyUsed) +
    '"></progress><div><small>保護者 ' +
    state.parent.used +
    ' 回 ・ 日本時間 0 時更新</small>' +
    btn('familyLimit', '上限を変更', 'link') +
    '</div></div>' +
    '<div class="houseCards">' +
    state.family
      .map(
        (m) =>
          '<article class="' +
          (m.id === state.kid.id ? 'activeKid' : '') +
          '"><div class="houseName"><span>' +
          (m.grade ? m.grade + '年' : '学年未設定') +
          '</span><b>' +
          esc(m.name) +
          '</b>' +
          (m.id === state.kid.id ? '<small>選択中</small>' : '') +
          '</div><small>ID　' +
          m.id +
          '　·　' +
          m.lessons +
          ' 回学習</small>' +
          '<p class="' +
          (m.enabled ? 'on' : '') +
          '">AI 教室　' +
          (m.enabled ? '利用可' : 'オフ') +
          '　·　今日 ' +
          m.used +
          ' / ' +
          m.daily +
          ' 回</p>' +
          '<div class="houseButtons">' +
          btn('familyManage:' + m.id, '管理', 'soft') +
          btn('familyChild:' + m.id, 'この子で学ぶ', 'deep') +
          '</div>' +
          (m.id === state.kid.id
            ? ''
            : btn('familySelect:' + m.id, 'この子の設定と記録を開く　›', 'link')) +
          '</article>',
      )
      .join('') +
    '</div>' +
    '<small>下のレポートと写真設定は ' +
    esc(state.family.find((m) => m.id === state.kid.id)?.name) +
    ' のものです。</small>' +
    btn(
      'familyRecovery',
      state.parent.recovery ? '保護者の復旧コードを再発行' : '保護者の復旧コードを発行',
      'link',
    ) +
    '</section>'
  )
}
export function childLogin(code) {
  const pair = code !== undefined
  popup(
    pair ? '家族の招待コード' : 'こどもログイン',
    form(
      'familyLogin',
      (pair
        ? '<label>招待コード<input name="code" inputmode="numeric" required pattern="[0-9]{6}" maxlength="6" value="' +
          esc(code) +
          '"></label>'
        : idField) + pin(),
      'ログイン',
    ) +
      btn(
        pair ? 'familyLogin' : 'familyPair',
        pair ? 'ID でログイン' : '招待コードでつなぐ',
        'link',
      ) +
      (state.canGPT ? btn('studyGPT', '保護者の ChatGPT で学習を始める', 'soft') : '') +
      '<small>家族から受け取った子ども用の暗証番号を使ってね。保護者用とは別の番号です。</small>',
  )
}
async function read(op, id, fields = {}) {
  const res = await fetch('/api', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ op, id, ...fields }),
  })
  const data = await res.json()
  if (!res.ok) throw Error(data.error)
  return data
}
export async function familyAction(op, id) {
  if (op === 'familyLimit')
    return popup(
      '家庭の AI 利用上限',
      form(
        op,
        '<label>１日の合計（1〜400 回）<input name="daily" type="number" required min="1" max="400" value="' +
          state.parent.familyDaily +
          '"></label><small>保護者の接続テスト、AI 教室、質問、写真の読み取りを含みます。失敗した送信も１回です。端末内の音声や練習は数えません。金額の上限ではありません。</small>',
        '保存する',
      ),
    )
  if (op === 'familyRecovery')
    return popup(
      '保護者の復旧コード',
      form(
        op,
        pin('保護者の暗証番号') + '<small>発行すると以前の復旧コードは使えなくなります。</small>',
        '発行する',
      ),
    )
  if (op === 'familyRecover')
    return popup(
      '保護者アカウントの復旧',
      form(
        op,
        idField.replace('子ども', '保護者') +
          '<label>復旧コード<input name="code" required autocomplete="off" maxlength="32"></label>' +
          pin('新しい保護者の暗証番号') +
          '<small>家族全員のログインと招待コードは無効になります。</small>',
        '暗証番号を再設定',
      ),
    )
  if (op === 'familyLogin') return childLogin()
  if (op === 'familyPair') return childLogin('')
  if (op === 'familyAdd')
    return popup(
      '子どもを追加',
      form(
        op,
        nickname() +
          '<label>学年<select name="grade">' +
          [1, 2, 3, 4, 5, 6]
            .map((i) => '<option value="' + i + '">小学' + i + '年生</option>')
            .join('') +
          '</select></label>' +
          pin() +
          '<small>保護者と別の番号を設定してください。AI 教室は最初はオフです。</small>',
        '追加する',
      ),
    )
  const m = state.family.find((c) => c.id === id)
  if (!m) throw Error('家族の情報を更新してください。')
  const title = esc(m.name)
  if (op === 'familyChild' || op === 'familySelect') {
    await api(op, { id })
    return show()
  }
  if (op === 'familyManage')
    return popup(
      title,
      '<p>' +
        (m.grade ? '小' + m.grade : '学年未設定') +
        '　·　ID ' +
        id +
        '　·　ログイン中 ' +
        m.devices +
        ' 台</p><div class="stack">' +
        btn(
          'familyGrant:' + id,
          'AI 教室　' + (m.enabled ? '利用可' : 'オフ') + '　·　上限 ' + m.daily + ' 回',
          'soft',
        ) +
        btn('familyReport:' + id, '学習レポート', 'soft') +
        (m.ready
          ? btn('familyInvite:' + id, 'QR コード・招待コード', 'deep')
          : '<small>ログインには子ども用の暗証番号を設定してください。</small>') +
        btn(
          'familyEdit:' + id,
          m.ready ? '名前・暗証番号を変更' : '名前・暗証番号を設定',
          m.ready ? 'link' : 'deep',
        ) +
        btn('familyKick:' + id, '子どもの全端末をログアウト', 'link') +
        (id !== state.parent.home ? btn('familyRelease:' + id, '家族から外す', 'link') : '') +
        '</div>',
    )
  if (op === 'familyEdit')
    return popup(
      'プロフィール設定',
      form(
        op,
        nickname(m.name) +
          pin('子ども用の暗証番号', 'pin', !!m.ready) +
          '<small>暗証番号を変えると、ログイン中の子どもの端末と招待コードは無効になります。' +
          (m.ready ? '変更しない場合は空欄。' : '') +
          '</small>',
        '保存する',
        id,
      ),
    )
  if (op === 'familyGrant')
    return popup(
      title + ' の AI 教室',
      form(
        op,
        '<p>' +
          esc(state.familyModel || '家庭の AI 設定で先にモデルを登録してください。') +
          '</p>' +
          '<label><input type="checkbox" name="enabled" ' +
          (m.enabled ? 'checked ' : '') +
          (state.familyModel ? '' : 'disabled') +
          '> この子の AI 教室を許可</label>' +
          (m.blocked
            ? '<p>子ども向けクラウド利用の確認が必要です。現在は端末内の練習のみです。</p>'
            : '') +
          '<fieldset class="grantOptions"><legend>追加で許可する機能</legend>' +
          [
            ['chat', '問題帳での AI 質問'],
            ['photo', '写真の AI 読み取り（写真追加の許可も必要）'],
            ['voice', '教室のマイク・読み上げ（端末内）'],
            ['memory', '過去の授業要約・学習傾向を利用'],
          ]
            .map(
              ([key, label]) =>
                '<label><input type="checkbox" name="' +
                key +
                '" ' +
                (m[key] ? 'checked' : '') +
                '> ' +
                label +
                '</label>',
            )
            .join('') +
          '</fieldset>' +
          '<label>１日の AI 利用上限（1〜40 回）<input name="daily" type="number" min="1" max="40" required value="' +
          m.daily +
          '"></label>' +
          '<small>問題、操作、最近の会話、授業要約、正誤集計を送ります。費用が発生する場合があります。日付は日本時間で更新します。写真を許可すると画像全体が送られます。過去の記録を使わない場合も直近の会話と進行状況は使います。</small>',
        '保存する',
        id,
      ),
    )
  if (op === 'familyInvite') {
    const r = await read(op, id)
    return popup(
      title + ' の端末をつなぐ',
      '<div class="pairBox"><img alt="ログイン用 QR コード" src="' +
        r.image +
        '"><b>' +
        r.code +
        '</b><p>１回限り · 10 分間有効（' +
        esc(
          new Date(r.expires).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' }),
        ) +
        ' まで）</p></div>' +
        '<p>端末のカメラで読み取るか、「こどもログイン」から招待コードを入力し、子ども用の暗証番号でログインします。</p>' +
        (r.local
          ? '<small>ローカル版です。別の端末から接続するには、共通の HTTPS アドレスを設定してください。この QR は同じ PC 用です。</small>'
          : '') +
        btn('familyInvite:' + id, 'コードを作り直す', 'link'),
    )
  }
  if (op === 'familyReport') {
    const { report } = await read(op, id)
    return popup(
      title + ' の学習記録',
      '<p>学習 ' +
        report.log.length +
        ' 回　·　今日の AI 利用 ' +
        m.used +
        ' 回</p>' +
        profileView(report) +
        (report.log
          .slice(-15)
          .reverse()
          .map(
            (e) =>
              '<p>' + esc(jst(e.date) + '　' + catalog[e.id].skill + '　' + eventLabel(e)) + '</p>',
          )
          .join('') || '<small>まだ記録がありません。</small>'),
    )
  }
  if (op === 'familyKick')
    return popup(
      '端末のログアウト',
      form(
        op,
        '<p>' +
          title +
          ' の子ども端末と招待コードを無効にします。ID と暗証番号で再ログインできます。</p>',
        'ログアウトする',
        id,
      ),
    )
  if (op === 'familyRelease')
    return popup(
      '家族から外す',
      form(
        op,
        '<p>' +
          title +
          ' の ID ' +
          id +
          ' を控えてください。独立した家庭として学習を続けられます。</p>' +
          pin('現在の保護者用暗証番号', 'original') +
          pin('独立後の新しい保護者用暗証番号') +
          confirmBox('端末と AI の利用許可を解除します。学習記録は残ります。'),
        '独立させる',
        id,
      ),
    )
}
export async function familySubmit(op, p) {
  if (op === 'familyLimit') p.daily = Number(p.daily)
  if (op === 'familyRecovery') {
    const result = await read('recoveryCode', undefined, p)
    await api('state')
    show()
    return popup(
      '復旧コードを保管してください',
      '<p>保護者 ID　' +
        state.parent.id +
        '</p><code style="overflow-wrap:anywhere">' +
        esc(result.code) +
        '</code><p>この画面でのみ表示します。子どもと共有せず、安全な場所に保管してください。</p>',
    )
  }
  if (op === 'familyRecover') {
    await api('recoverParent', p)
    show()
    return notice('復旧しました。新しい復旧コードを発行してください。')
  }
  if (op === 'familyRelease') {
    p.confirm = p.confirm === 'on'
    const result = await read(op, p.id, p)
    await api('state')
    show()
    return popup(
      '独立しました',
      '<p>新しい保護者 ID　<b>' +
        esc(result.released) +
        '</b></p><p>この ID と新しい保護者の暗証番号でログインできます。</p>',
    )
  }
  if (op === 'familyGrant')
    for (const s of ['chat', 'photo', 'voice', 'memory']) p[s] = p[s] === 'on'
  if (op === 'familyGrant')
    Object.assign(p, {
      daily: Number(p.daily),
      enabled: p.enabled === 'on',
      provider: state.familyModel,
    })
  if (op === 'familyAdd') p.grade = Number(p.grade)
  if (p.confirm) p.confirm = p.confirm === 'on'
  await api(op, p)
  show()
  if (op === 'familyLogin') return notice((state.nickname || '') + ' さん、ようこそ！')
  if (op === 'familyAdd') return familyAction('familyManage', state.family.at(-1).id)
  if (op === 'familyEdit' || op === 'familyGrant') return familyAction('familyManage', p.id)
  notice('設定を更新しました。')
}
