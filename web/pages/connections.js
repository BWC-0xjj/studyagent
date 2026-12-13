import { api, btn, esc, modal, notice, popup, show, state } from '../ui/common.js'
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
  return `<section class="providerCard"><small>保護者専用　/　この端末</small>
 <h3>AI 接続設定</h3><b>${esc(state.kid.ai.provider || '未接続')}</b>
 <p>${c.kind === 'chatgpt' ? '保護者が操作してください。プランの利用枠を使います。' : 'ChatGPT プランの連携、またはお手持ちの API キーを設定できます。'}</p>
 ${btn('connections', '接続を管理', 'deep')}
 ${state.kid.camera && state.kid.ai.adultOnly && state.kid.ai.enabled ? btn('wholePage', 'AIで１ページを読み取る', 'primary') : ''}</section>`
}
export function settings() {
  const c = state.connections
  const models = c.models?.length
    ? `<form data-form="chooseGPT"><label>プランのモデル<select name="model">${c.models.map((m) => '<option value="' + esc(m.id) + '" ' + (m.id === c.model ? 'selected' : '') + '>' + esc(m.label) + '</option>').join('')}</select></label><button type="submit" class="soft">モデルを変更</button></form>`
    : ''
  popup(
    'AI 接続設定',
    `<div class="connection">
 <small>${c.memory ? 'この起動中だけ保持します。' : 'Windows のユーザーごとに暗号化してこの端末に保存します。'} 接続の変更後は利用許可を確認してください。</small>
 <section><b>ChatGPT プラン</b><p>対象の Plus・Pro アカウントで連携できます。API キーは不要です。保護者ご本人が操作してください。</p>
 ${c.kind && c.kind !== 'chatgpt' ? '<small>切り替えるには、先に現在の接続を解除してください。</small>' : btn('connectGPT', 'Continue with ChatGPT', 'gpt')}
 ${models}</section>
 ${
   !c.models?.length
     ? `<section><b>API キー・ローカルモデル</b>
 <form data-form="saveConnection" autocomplete="off"><label>サービス<select name="kind">${c.choices.map((s) => '<option value="' + esc(s.id) + '" ' + (s.id === c.kind ? 'selected' : '') + '>' + esc(s.label) + '</option>').join('')}</select></label>

 <label id="keyLabel">API キー<input name="secret" type="password" maxlength="1024" autocomplete="new-password" spellcheck="false" placeholder="新しいキーを入力"></label>
 <small id="providerHint"></small>
 <button type="submit" class="soft" formnovalidate value="catalog">モデル一覧を取得</button>
 <label hidden id="catalogLabel">利用可能なモデル<select id="providerModels"></select></label>
 <label>モデル ID<input name="model" required maxlength="120" value="${esc(c.model)}" placeholder="利用するモデル名"></label>
 <div class="flex"><button type="submit" class="soft" value="test">接続テスト</button><button class="deep" type="submit">保存する</button></div></form></section>`
     : ''
 }
 ${c.kind || c.linked ? '<div class="flex">' + (c.kind ? btn('testCurrent', '保存済みの接続をテスト', 'soft') : '') + btn('unlinkAI', '連携・保存情報を削除', 'link') + '</div>' : ''}
 <small>テストは短いテキストを送信します。利用枠の消費や料金が発生する場合があります。</small></div>`,
  )
  const form = modal.querySelector('[data-form=saveConnection]')
  if (form) {
    const { kind, model, secret } = form.elements
    const catalog = modal.querySelector('#providerModels')
    const clear = () => {
      catalog.replaceChildren()
      catalog.parentElement.hidden = true
    }
    catalog.onchange = () => {
      model.value = catalog.value
    }
    secret.oninput = clear
    form.oninput = () => {
      modal.querySelector('.error').textContent = ''
    }
    const update = () => {
      const local = ['ollama', 'studio'].includes(kind.value)
      secret.disabled = local
      clear()
      secret.required = !local && kind.value !== c.kind
      secret.placeholder = kind.value === c.kind ? '空欄で保存済みのキーを使用' : 'API キーを入力'
      secret.value = ''
      modal.querySelector('#keyLabel').hidden = local
      modal.querySelector('#providerHint').textContent = local
        ? 'この端末の ' +
          (kind.value === 'ollama' ? 'Ollama :11434' : 'LM Studio :1234') +
          ' を使用します。'
        : kind.value === 'deepseek'
          ? '文字での質問専用です。'
          : 'サービスの公式 API キーのみ。ログイン用のパスワードや Cookie は入力しないでください。'
    }
    kind.onchange = () => {
      model.value = ''
      update()
    }
    update()
  }
}
export async function connect(id, choice) {
  const out = modal.open ? modal.querySelector('.error') : null
  if (out) out.textContent = 'ChatGPT の認証を準備しています…'
  else notice('ChatGPT の認証を準備しています…')
  const result = await send('beginChatGPT', id === undefined ? {} : { id, entry: 'login', choice })
  if (result.profiles) {
    return popup(
      '連携先を選ぶ',
      '<p>この端末で利用したプロフィールを選んでください。</p><div class="stack">' +
        result.profiles
          .map((p) => btn('selectGPT:' + p.ref, 'プロフィール　••••••' + esc(p.suffix), 'soft'))
          .join('') +
        btn('selectGPT:new', '別のアカウントで新規登録', 'link') +
        '</div>',
    )
  }
  const destination = new URL(result.url)
  if (destination.origin !== 'https://auth.openai.com') throw Error('認証先を確認できません。')
  popup(
    'ChatGPT 連携',
    '<p>OpenAI の認証画面に移動します。自動で開かない場合は下のボタンを押してください。</p><a class="gpt" href="' +
      esc(destination.href) +
      '">認証画面を開く</a>',
  )
  location.assign(destination.href)
}
export async function callback() {
  const {
    code,
    state: nonce,
    error,
    client_id,
  } = Object.fromEntries(new URLSearchParams(location.search))
  history.replaceState(null, '', '/')
  popup('ChatGPT 連携', '<p>アカウントと利用できるモデルを確認しています…</p>')
  try {
    const result = await send('completeChatGPT', { code, state: nonce, error, client_id })
    await api('state')
    show()
    if (result.ticket) {
      return popup(
        '保護者の初期設定',
        `<p>ChatGPT の認証が完了しました。この端末の保護者用に、６桁の暗証番号を決めてください。</p>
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
        (state.role === 'parent'
          ? btn('connections', 'API キーで設定', 'soft')
          : btn('restore', '家庭ログインへ', 'soft') +
            btn('selectGPT:new', '別のアカウントで新規登録', 'link')) +
        '</div>',
    )
  }
}
export async function testConnection(data) {
  const out = modal.querySelector('.error')
  out.textContent = '接続を確認しています…'
  if (data.secret) data.secret = data.secret.trim()
  if (data.model) data.model = data.model.trim()
  await send('testConnection', data)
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

export async function loadModels(form, data) {
  const { kind, secret } = form.elements
  if (!secret.disabled && !secret.reportValidity()) return
  const message = modal.querySelector('.error')
  message.textContent = 'モデルを取得しています…'
  const list = modal.querySelector('#providerModels')
  const { models } = await send('listModels', data)
  if (kind.value !== data.kind || secret.value !== (data.secret || '') || !form.isConnected) return
  list.replaceChildren(new Option('モデルを選択', ''), ...models.map((name) => new Option(name, name)))
  list.parentElement.hidden = false
  message.textContent = ''
  list.focus()
}
