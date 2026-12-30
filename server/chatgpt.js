const { randomBytes, createHash } = require('node:crypto')
const { jwtVerify, createLocalJWKSet } = require('jose')
const vault = require('./vault')
const issuer = 'https://auth.openai.com',
  resource = 'https://api.openai.com/v1'
const setups = new Map()
function stage(session, job, answer) {
  const ticket = random()
  const expires = Date.now() + 300000
  setups.set(session, { ticket, job, answer, expires })
  setTimeout(() => {
    if (setups.get(session)?.ticket === ticket) setups.delete(session)
  }, 300000).unref()
  return { ticket }
}
function staged(session, ticket) {
  const saved = setups.get(session)
  fail(
    saved && saved.ticket === ticket && saved.expires > Date.now(),
    '認証の期限が切れました。ChatGPTで再度ログインしてください。',
  )
  return saved
}
function finish(session) {
  setups.delete(session)
}
const pending = new Map(),
  refreshes = new Map()
const random = () => randomBytes(32).toString('base64url')
const fail = (ok, msg = 'ChatGPT の認証を完了できませんでした。もう一度お試しください。') => {
  if (!ok) throw Object.assign(Error(msg), { display: true })
}
const scopes = 'openid profile email offline_access resource.invoke chatgpt.tokens.use.direct'
function begin(session, profile, host, restore = false, signup = false, mode = '') {
  const web = vault.hosted
  const identityOnly = web || mode === 'study'
  if (web)
    fail(
      process.env.STUDY_CHATGPT_CLIENT_ID &&
        process.env.STUDY_FAMILY_ORIGIN &&
        host === new URL(process.env.STUDY_FAMILY_ORIGIN).host,
      'サイトのログイン設定を確認してください。',
    )
  else fail(/^127\.0\.0\.1:\d+$/.test(host), '127.0.0.1 のアドレスから開いてください。')
  const saved = web
    ? { client: process.env.STUDY_CHATGPT_CLIENT_ID }
    : vault.read(profile).registration
  if (restore)
    fail(
      saved,
      'この端末に連携がありません。IDと暗証番号でログインし、AI 接続設定から連携してください。',
    )
  if (signup) fail(!saved)
  const state = random(),
    nonce = random(),
    verifier = random(),
    redirect = (web ? process.env.STUDY_FAMILY_ORIGIN : 'http://' + host) + '/auth/callback'
  for (const [key, r] of pending)
    if (r.until < Date.now() || r.session === session) pending.delete(key)
  pending.set(state, {
    mode,
    web,
    identityOnly,
    session,
    nonce,
    verifier,
    redirect,
    profile,
    saved,
    restore,
    signup,
    until: Date.now() + 300000,
  })
  const params = new URLSearchParams({
    client_id: saved?.client || 'dynamic_agent_client',
    ...(saved ? {} : { agent_name_hint: 'まなびの森' }),
    ...(web ? {} : { ext_agent_host_id: vault.host() }),
    response_type: 'code',
    redirect_uri: redirect,
    scope: identityOnly ? 'openid profile email' : scopes,
    ...(identityOnly ? {} : { resource }),
    state,
    nonce,
    code_challenge_method: 'S256',
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
  })
  return { url: issuer + '/api/accounts/authorize?' + params }
}
function consume(p, session) {
  const r = pending.get(p.state)
  fail(
    r && r.session === session && r.until > Date.now(),
    '認証の期限が切れたか、開始したブラウザと異なります。同じブラウザでやり直してください。',
  )
  pending.delete(p.state)
  fail(
    !p.error && typeof p.code === 'string' && p.code.length > 0 && p.code.length < 4096,
    '連携がキャンセルされました。',
  )
  const client = p.client_id || r.saved?.client
  fail(
    typeof client === 'string' &&
      /^[\w.-]{1,200}$/.test(client) &&
      client !== 'dynamic_agent_client' &&
      (!r.saved || client === r.saved.client),
  )
  return { ...r, client, code: p.code }
}
async function json(url, options = {}) {
  const r = await fetch(url, { ...options, signal: AbortSignal.timeout(18000), redirect: 'error' })
  fail(
    r.ok,
    r.status === 429
      ? '認証サービスが混み合っています。しばらくしてからやり直してください。'
      : 'ChatGPTから認証情報を取得できませんでした。権限と接続を確認してください。',
  )
  return r.json()
}
async function discovery() {
  const d = await json(issuer + '/.well-known/openid-configuration')
  fail(d.issuer === issuer && new URL(d.jwks_uri).origin === issuer)
  return d
}
function grant(params, identityOnly = false) {
  return json(issuer + '/api/accounts/oauth/token', {
    method: 'POST',
    body: new URLSearchParams(identityOnly ? params : { ...params, resource }),
  })
}
function credentials(response, prior) {
  const granted = response.scope ?? prior?.scope
  fail(
    typeof granted === 'string' &&
      ['resource.invoke', 'chatgpt.tokens.use.direct'].every((x) => granted.split(' ').includes(x)),
    'プランの利用許可がありません。APIキーでも設定できます。',
  )
  fail(
    typeof response.access_token === 'string' &&
      response.access_token &&
      Number(response.expires_in) > 0,
  )
  return {
    access: response.access_token,
    refresh: response.refresh_token || prior?.refresh,
    expires: Date.now() + Number(response.expires_in) * 1000,
    scope: granted,
  }
}
async function exchange(r) {
  const d = await discovery()
  const answer = await grant(
    {
      grant_type: 'authorization_code',
      client_id: r.client,
      code: r.code,
      code_verifier: r.verifier,
      redirect_uri: r.redirect,
    },
    r.identityOnly,
  )
  const { payload } = await jwtVerify(answer.id_token, createLocalJWKSet(await json(d.jwks_uri)), {
    algorithms: ['RS256', 'ES256'],
    issuer,
    audience: r.client,
    requiredClaims: ['sub', 'exp', 'nonce', 'iat'],
  })
  fail(
    payload.nonce === r.nonce &&
      typeof payload.sub === 'string' &&
      payload.sub &&
      (!payload.azp || payload.azp === r.client) &&
      (!Array.isArray(payload.aud) || payload.aud.length === 1 || payload.azp === r.client),
  )
  fail(
    r.web || !r.saved || r.saved.sub === payload.sub,
    '連携済みのChatGPTアカウントを選んでください。',
  )
  if (r.identityOnly) return { registration: { sub: payload.sub, client: r.client } }
  const tokens = credentials(answer)
  const catalog = await json(resource + '/models', {
    headers: { Authorization: 'Bearer ' + tokens.access },
  })
  const models = catalog.models
    ?.filter(
      (m) =>
        m.visibility === 'list' && typeof m.slug === 'string' && /^[\w.:-]{1,120}$/.test(m.slug),
    )
    .map((m) => ({ id: m.slug, label: String(m.display_name || m.slug) }))
  fail(models?.length, '利用できるモデルがありません。APIキーで設定できます。')
  return { registration: { sub: payload.sub, client: r.client }, tokens, models }
}
async function access(id) {
  const entry = vault.read(id)
  fail(entry.tokens, 'ChatGPTに再接続してください。')
  if (entry.tokens.expires > Date.now() + 60000) return entry.tokens.access
  if (!refreshes.has(id))
    refreshes.set(
      id,
      (async () => {
        fail(entry.tokens.refresh, 'ChatGPTに再接続してください。')
        const tokens = credentials(
          await grant({
            grant_type: 'refresh_token',
            client_id: entry.registration.client,
            refresh_token: entry.tokens.refresh,
          }),
          entry.tokens,
        )
        fail(vault.read(id) === entry)
        vault.write(id, { ...entry, tokens })
        return tokens.access
      })().finally(() => refreshes.delete(id)),
    )
  return refreshes.get(id)
}
async function revoke(entry) {
  if (!entry.tokens) return true
  if (!entry.tokens.refresh) return false
  try {
    const url = new URL((await discovery()).revocation_endpoint)
    fail(url.origin === issuer)
    const r = await fetch(url, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
      body: new URLSearchParams({
        client_id: entry.registration.client,
        token: entry.tokens.refresh,
        token_type_hint: 'refresh_token',
      }),
    })
    return r.status === 200
  } catch {
    return false
  }
}
async function stream(response) {
  const decoder = new TextDecoder()
  let buffer = '',
    size = 0,
    finished
  for await (const chunk of response.body) {
    size += chunk.length
    fail(size <= 6000000)
    buffer += decoder.decode(chunk, { stream: true })
    const events = buffer.split(/\r?\n\r?\n/)
    buffer = events.pop()
    for (const event of events) {
      const raw = event
        .split(/\r?\n/)
        .filter((s) => s.startsWith('data:'))
        .map((s) => s.slice(5).trim())
        .join('\n')
      if (!raw || raw === '[DONE]') continue
      const part = JSON.parse(raw)
      if (['error', 'response.failed', 'response.incomplete'].includes(part.type))
        throw Error('ChatGPT の利用枠・接続を確認してください。自動課金への切替はありません。')
      if (part.type === 'response.completed') finished = part.response
    }
  }
  fail(finished?.status === 'completed')
  return finished
}
module.exports = { stage, staged, finish, begin, consume, exchange, access, revoke, stream }
