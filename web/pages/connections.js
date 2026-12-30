import { api, btn, esc, modal, notice, popup, show, state } from '../ui/common.js'
import { icon } from '../ui/art.js'
async function send(op, p = {}) {
  const r = await fetch('/api', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ op, ...p }),
  })
  const out = await r.json()
  if (!r.ok) throw Error(out.error)
  return out
}
export function connectionCard() {
  const c = state.connections
  if (!c) return ''
  if (state.hosted)
    return (
      '<section class="providerCard"><h3>家庭の AI</h3><p>' +
      esc(state.familyModel || '標準サービス未設定') +
      '</p>' +
      btn('connections', 'サービスとログイン設定', 'soft') +
      '</section>'
    )
  return `<section class="providerCard"><small>保護者専用　/　この端末</small>
 <h3>AI 接続設定</h3><b>${esc(state.kid.ai.provider || '未接続')}</b>
 <p>${c.kind === 'chatgpt' ? '保護者が操作してください。プランの利用枠を使います。' : 'ChatGPT プランの連携、またはお手持ちの API キーを設定できます。'}</p>
 ${c.classroom ? '<p>お子さまの AI 教室　' + esc(c.classroom) + '</p>' : ''}
 ${btn('connections', '接続を管理', 'deep')}
 ${state.kid.camera && state.kid.ai.adultOnly && state.kid.ai.enabled ? btn('wholePage', 'AIで１ページを読み取る', 'primary') : ''}</section>`
}
function classroomSettings(c) {
  if (c.kind !== 'chatgpt')
    return c.classroom
      ? '<section><b>家族の AI 教室　' +
          esc(c.classroom) +
          '</b>' +
          btn('stopClassroom', '教室の接続を解除', 'soft') +
          '</section>'
      : ''
  return `<section><div class="serviceHeading">${icon('book', 21)}<h3>お子さまの AI 教室</h3></div>
    <p>別の API または端末モデルを選び、お子さまごとに許可します。</p>
    ${c.classroom ? '<strong>利用中　' + esc(c.classroom) + '</strong>' + btn('stopClassroom', '教室の利用を停止してキーを削除', 'link disconnect') : '<small>' + (state.familyModel ? '利用中　' + esc(state.familyModel) : '現在は端末内の練習のみ') + '</small>'}
    <details class="classConfig"><summary>教室のモデルを設定${icon('down', 18)}</summary>
    <form data-form="childClassroom" autocomplete="off">
    ${modelFields(c, true)}
    <small>接続変更でほかの子の利用許可は解除されます。問題・操作・会話・授業の要約・単元別と表示方法別の正誤集計を送ります。接続テストと授業には料金が発生する場合があります。架空の教材のみ。保護者のログアウト後も教室の接続は残ります。</small>
    <label><input type="checkbox" required name="consent"> 選択中の子（${esc(state.family?.find((m) => m.id === state.kid.id)?.name)}）の教室での利用を許可します。他の子は「家族の管理」で個別に許可してください。</label>
    <button type="submit" class="deep">接続をテストして許可</button></form></details></section>`
}
function planSettings(c) {
  const connected = c.kind === 'chatgpt'
  const models =
    connected && c.models?.length
      ? `<form data-form="chooseGPT">
        <label>使用するモデル<select name="model">${c.models.map((m) => '<option value="' + esc(m.id) + '" ' + (m.id === c.model ? 'selected' : '') + '>' + esc(m.label) + '</option>').join('')}</select></label>
        <div class="modelChanges" hidden>
          <button type="reset" class="link">キャンセル</button>
          <button type="submit" class="deep">変更を保存</button>
        </div></form>`
      : ''
  const signIn =
    location.hostname !== '127.0.0.1'
      ? '<small>ChatGPT 連携はサーバーの PC から設定してください。</small>'
      : c.kind
        ? '<small>切り替えるには、先に現在の接続を解除してください。</small>'
        : btn('connectGPT', 'Continue with ChatGPT', 'gpt')
  return `<section class="planPanel">
    <div class="serviceHeading">${icon('spark', 21)}<h3>保護者の ChatGPT</h3>
    ${connected ? '<span class="connected">連携中</span>' : ''}</div>
    ${connected ? models || '<strong>' + esc(c.model) + '</strong>' : '<p>保護者ご本人のプランで AI 教室を体験できます。</p>' + signIn}
    ${
      connected
        ? `<div class="trialActions">
      ${btn('previewPicker', icon('play', 18) + '保護者としてAI教室を体験', 'deep')}
      ${btn('testTeacher', icon('book', 17) + '例題でAI先生を試す' + icon('next', 16), 'exampleAction')}
      <small>例題は小６の旅人算１問です。どちらも保護者の利用枠を使います。</small>
      <div class="sampleTeacher" role="status"></div></div>`
        : ''
    }
    </section>`
}
function bindPlan() {
  const form = modal.querySelector('[data-form=chooseGPT]')
  if (!form) return
  const model = form.elements.model
  const original = model.value
  form.onsubmit = (e) => {
    if (model.value === original) {
      e.preventDefault()
      e.stopPropagation()
    }
  }
  const actions = form.querySelector('.modelChanges')
  const update = (dirty) => {
    actions.hidden = !dirty
    form.closest('section').querySelector('.trialActions').hidden = dirty
  }
  form.onchange = () => {
    form.querySelector('.savedStatus')?.remove()
    update(model.value !== original)
  }
  form.onreset = () => {
    update(false)
    model.focus()
  }
}
export function settings() {
  const c = state.connections
  if (state.hosted)
    return popup(
      '家庭の AI とログイン',
      '<p>子ども用　' +
        esc(state.familyModel || '標準サービス未設定') +
        '</p><small>オンライン版では個人の API キーを入力・保存しません。お子さまごとの利用は家族の管理で選んでください。</small>' +
        (state.canGPT
          ? '<h3>保護者の ChatGPT</h3><p>本人確認専用です。個人プランは教室に使いません。</p>' +
            (c.identity
              ? btn('unlinkIdentity', 'ログイン連携を解除', 'soft')
              : btn('connectGPT', 'Continue with ChatGPT', 'gpt'))
          : ''),
    )
  popup(
    'AI 接続設定',
    `<div class="connection">
 ${planSettings(c)}
 ${c.platform ? '<section><b>標準サービス</b><p>' + esc(c.platform) + '</p>' + (c.classroom || (c.kind && c.kind !== 'chatgpt') ? btn('platformConfirm', '標準サービスに切り替える', 'soft') : '') + '</section>' : ''}
 ${classroomSettings(c)}
 ${
   !c.models?.length
     ? `<section><div class="serviceHeading">${icon('grid', 20)}<h3>API キー・ローカルモデル</h3></div>
 <form data-form="saveConnection" autocomplete="off">${modelFields(c, false)}
 <div class="flex"><button type="submit" class="soft" value="test">接続テスト</button><button class="deep" type="submit">保存する</button></div></form></section>`
     : ''
 }
 <section class="connectionTools">
 ${c.kind || c.linked ? '<h3>接続の管理</h3>' : ''}
 ${c.kind ? btn('testCurrent', icon('repeat', 16) + '保存済みの接続をテスト', 'soft') + '<small>短いテキストを送信します。利用枠の消費や料金が発生する場合があります。</small>' : ''}
 <small>${c.memory ? 'キーと連携トークンはこの起動中だけ保持します。' : 'キーと連携トークンはこの PC のアプリに渡し、Windows のユーザー単位で暗号化して保存します。利用時に接続先へ送ります。'} 接続変更後は「家族の管理」で各自の許可を確認してください。</small>
 ${c.kind || c.linked ? btn('unlinkAI', '連携・保存情報を削除', 'link disconnect') : ''}
 </section></div>`,
  )
  bindPlan()
  modal.scrollTop = 0
  for (const form of modal.querySelectorAll('.modelFields')) bindModels(form.closest('form'), c)
}
export async function connect(button, id, choice, study = false) {
  const label = [...button.childNodes]
  const reset = () => {
    button.replaceChildren(...label)
    button.disabled = false
    button.removeAttribute('aria-busy')
    window.removeEventListener('pageshow', reset)
  }
  button.disabled = true
  button.setAttribute('aria-busy', 'true')
  button.textContent = '認証を準備中…'
  if (modal.open) modal.querySelector('.error').textContent = ''
  let navigating = false
  try {
    const result = await send(
      'beginChatGPT',
      study ? { entry: 'study', id } : id === undefined ? {} : { id, entry: 'login', choice },
    )
    if (result.profiles) {
      return popup(
        '連携先を選ぶ',
        '<p>この端末で利用した保護者 ID を選んでください。</p><div class="stack">' +
          result.profiles
            .map((p) => btn('selectGPT:' + p.ref, '保護者 ID　••••••' + esc(p.suffix), 'soft'))
            .join('') +
          btn('selectGPT:new', '別のアカウントで新規登録', 'link') +
          '</div>',
      )
    }
    const destination = new URL(result.url)
    if (destination.origin !== 'https://auth.openai.com') throw Error('認証先を確認できません。')
    location.assign(destination.href)
    navigating = true
    window.addEventListener('pageshow', reset, { once: true })
    window.setTimeout(() => {
      if (button.disabled && button.isConnected) reset()
    }, 12000)
  } finally {
    if (!navigating) reset()
  }
}
export async function callback() {
  const {
    code,
    state: nonce,
    error,
    client_id,
  } = Object.fromEntries(new URLSearchParams(location.search))
  history.replaceState(null, '', '/')
  popup('ChatGPT 連携', '<p>ログインを確認しています…</p>')
  try {
    const result = await send('completeChatGPT', { code, state: nonce, error, client_id })
    await api('state')
    show()
    if (result.studyTicket) {
      return popup(
        'だれが勉強する？',
        '<p>保護者の方が選んでください。子どもの学習画面だけを開きます。</p><div class="stack">' +
          result.children
            .map((c) =>
              btn(
                'enterStudy:' + c.id,
                esc(c.name) + '　·　' + esc(c.suffix),
                'soft',
                'data-ticket="' + esc(result.studyTicket) + '"',
              ),
            )
            .join('') +
          '</div>',
      )
    }
    if (result.ticket) {
      return popup(
        '保護者の初期設定',
        `<p>ChatGPT の認証が完了しました。保護者用に、６桁の暗証番号を決めてください。</p>
    <form data-form="finishChatGPT"><input type="hidden" name="ticket" value="${esc(result.ticket)}">
    <label>新しい暗証番号<input type="password" name="pin" autocomplete="new-password" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required></label>
    <button type="submit" class="deep">登録して連携する</button></form><small>５分以内に設定してください。既存の家庭の記録は変更されません。</small>`,
      )
    }
    settings()
  } catch (e) {
    await api('state')
    show()
    popup(
      'ChatGPT 連携',
      '<p>' +
        esc(e.message) +
        '</p><div class="stack">' +
        btn(state.role === 'parent' ? 'connectGPT' : 'loginGPT', 'もう一度試す', 'deep') +
        (state.hosted
          ? btn('restore', '保護者 ID でログイン', 'link')
          : state.role === 'parent'
            ? btn('connections', 'API キーで設定', 'soft')
            : btn('restore', '保護者ログインへ', 'soft') +
              btn('selectGPT:new', '別のアカウントで新規登録', 'link')) +
        '</div>',
    )
  }
}
export async function testTeacher() {
  const out = modal.querySelector('.sampleTeacher')
  modal.querySelector('.error').textContent = ''
  out.textContent = '先生の応答を確認しています…'
  let result
  try {
    result = await send('testTeacher')
  } catch (e) {
    out.replaceChildren()
    if (out.isConnected) throw e
    return
  }
  if (!out.isConnected) return
  modal.querySelector('.error').textContent = ''
  out.innerHTML =
    '<h3>AI先生の応答を確認しました</h3><p>例題　分速50mと70mで向かい合う２人。どうして速さを足すの？</p>' +
    result.beats
      .map(
        (b) =>
          '<p>' +
          esc(b.say) +
          '</p>' +
          (b.note ? '<strong>板書　' + esc(b.note) + '</strong>' : ''),
      )
      .join('') +
    '<p>問いかけ　' +
    esc(result.ask) +
    '</p>'
  out.scrollIntoView({ block: 'nearest' })
}
export async function testConnection(data) {
  const trigger = modal.querySelector(data.useCurrent ? '[data-do=testCurrent]' : '[value=test]')
  const out = document.createElement('small')
  out.className = 'testStatus'
  out.setAttribute('role', 'status')
  modal.querySelector('.testStatus')?.remove()
  modal.querySelector('.error').textContent = ''
  const anchor = data.useCurrent ? trigger : trigger.parentElement
  anchor.after(out)
  out.textContent = '接続を確認しています…'
  if (data.secret) data.secret = data.secret.trim()
  if (data.model) data.model = data.model.trim()
  try {
    await send('testConnection', data)
  } catch (e) {
    if (!out.isConnected) return
    out.remove()
    throw e
  }
  out.textContent = '接続できました。画像対応は別途確認してください。'
}
export async function unlink() {
  const r = await send('disconnectAI')
  await api('state')
  show()
  if (!r.revoked)
    popup(
      'この端末から削除しました',
      '<p>ChatGPT 側の解除は確認できませんでした。ChatGPT の設定から解除してください。</p>',
    )
  else notice('この端末の保存情報を削除しました。')
}

function modelFields(c, child) {
  return `<div class="modelFields">
  <label>サービス<select name="kind">${c.choices.map((s) => '<option value="' + esc(s.id) + '" ' + (!child && s.id === c.kind ? 'selected' : '') + '>' + esc(s.label) + '</option>').join('')}</select></label>
  <label>API キー<input name="secret" type="password" maxlength="1024" autocomplete="new-password" spellcheck="false"></label>
  <small class="providerHint"></small>
  <button type="button" class="soft" value="catalog">モデル一覧を取得</button>
  <label hidden>利用可能なモデル<select id="providerModels"></select></label>
  <small class="modelStatus" role="status"></small>
  <details class="manualModel"><summary>詳細設定 ・ モデル ID を直接入力</summary>
  <label>モデル ID<input name="model" required maxlength="120" pattern="[a-zA-Z0-9_][a-zA-Z0-9_.:\\/\\-]*" placeholder="提供元のモデル ID"></label></details>
  <small class="modelHint"></small>
  </div>`
}
// Standard text API prices per million tokens. Keep unknown models unpriced.
const openaiRates = new Map([
  ['gpt-5.4-mini', ['0.75', '4.50']],
  ['gpt-5-mini', ['0.25', '2.00']],
  ['gpt-5.4', ['2.50', '15.00']],
])
function bindModels(form, c) {
  const { kind, secret, model } = form.elements
  const list = form.querySelector('#providerModels'),
    refresh = form.querySelector('[value=catalog]')
  const manual = form.querySelector('.manualModel'),
    status = form.querySelector('.modelStatus')
  const hint = form.querySelector('.modelHint')
  const local = () => ['ollama', 'studio'].includes(kind.value)
  const saved = () => kind.value === c.kind && form.dataset.form === 'saveConnection'
  const lightweight = (id) => /mini|flash|haiku/i.test(id)
  let version = 0,
    timer
  function describe() {
    const id = model.value.trim()
    const rate = kind.value === 'openai' && openaiRates.get(id)
    if (rate) {
      hint.textContent =
        '文字・画像対応　／　参考料金（テキスト100万トークン）入力 $' +
        rate[0] +
        ' ・ 出力 $' +
        rate[1] +
        '　'
      const link = document.createElement('a')
      link.href = 'https://developers.openai.com/api/docs/models/' + id
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
      link.textContent = '公式料金を確認'
      hint.append(link)
      return
    }
    const cost = local()
      ? '端末内処理 ・ API 料金なし'
      : lightweight(id)
        ? '軽量モデル候補 ・ 従量課金'
        : 'クラウド ・ 従量課金'
    hint.textContent = id
      ? cost +
        '　／　' +
        (kind.value === 'deepseek' ? '文字のみ' : '文字対話 ・ 画像対応は提供元で確認')
      : ''
  }
  let manualId = false
  function clear() {
    version++
    clearTimeout(timer)
    refresh.disabled = false
    list.replaceChildren()
    list.parentElement.hidden = true
    status.textContent = ''
    model.value = ''
    describe()
  }
  async function load() {
    clearTimeout(timer)
    if (!form.isConnected || !modal.open || (!secret.disabled && !secret.reportValidity())) return
    const request = ++version
    refresh.disabled = true
    status.textContent = 'モデル一覧を取得中…'
    const current = () => form.isConnected && modal.open && request === version
    try {
      const { models } = await send('listModels', { kind: kind.value, secret: secret.value.trim() })
      if (!current()) return
      const usable = models.filter(
        (id) =>
          !/(embed|moderation|whisper|audio|tts|transcri|realtime|image|dall-e|video|rerank|search-preview)/i.test(
            id,
          ),
      )
      if (!usable.length) throw Error('対話用のモデルが見つかりません。')
      const recommended =
        kind.value === 'openai'
          ? ['gpt-5.4-mini', 'gpt-5-mini'].find((id) => usable.includes(id))
          : usable.find((id) => lightweight(id) && !/preview|experimental|nano|audio/i.test(id))
      const preferred = model.value || recommended || (usable.length === 1 ? usable[0] : '')
      list.replaceChildren(
        new Option('モデルを選択', ''),
        ...usable.map((id) => new Option(id === recommended ? 'おすすめ候補 ・ ' + id : id, id)),
      )
      if (preferred && !usable.includes(preferred)) {
        list.add(new Option('設定済み ・ ' + preferred, preferred))
      }
      list.value = model.value = preferred
      list.parentElement.hidden = false
      status.textContent =
        usable.length +
        ' 件 ・ ' +
        (recommended ? '軽量モデルを優先しています。' : '') +
        '利用可否は接続テストで確認してください。'
      describe()
    } catch (e) {
      if (!current()) return
      list.parentElement.hidden = true
      status.textContent =
        (e instanceof TypeError ? '通信を確認してください。' : e.message) +
        ' 一覧を再取得するか ID を入力してください。'
      manual.open = true
    } finally {
      if (current()) refresh.disabled = false
    }
  }
  function update() {
    manualId = false
    clear()
    manual.open = false
    secret.value = ''
    secret.disabled = local()
    secret.required = !local() && !saved()
    secret.parentElement.hidden = local()
    secret.placeholder = saved() ? '空欄で保存済みのキーを使用' : '公式 API キーを入力'
    form.querySelector('.providerHint').textContent = local()
      ? 'この PC の ' +
        (kind.value === 'ollama' ? 'Ollama :11434' : 'LM Studio :1234') +
        ' を起動してください。'
      : 'キー入力後、提供元から一覧を自動取得します。ログイン用トークンは使えません。'
    if (saved()) model.value = c.model
    describe()
    if (local() || saved()) load()
  }
  secret.oninput = () => {
    const entered = manualId ? model.value : ''
    clear()
    if (entered) {
      model.value = entered
      status.textContent = '手動設定'
      describe()
      return
    }
    if (secret.value.trim().length >= 10) timer = setTimeout(load, 700)
    else if (!secret.value && saved()) model.value = c.model
  }
  kind.onchange = update
  refresh.onclick = load
  list.onchange = () => {
    manualId = false
    model.value = list.value
    describe()
  }
  model.oninvalid = () => {
    manual.open = true
  }
  model.oninput = () => {
    manualId = !!model.value
    version++
    clearTimeout(timer)
    refresh.disabled = false
    status.textContent = '手動設定'
    list.value = model.value
    describe()
  }
  update()
}
