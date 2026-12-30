import test from 'node:test'
import assert from 'node:assert/strict'
import { generateKeyPair, exportJWK, SignJWT } from 'jose'
import { createRequire } from 'node:module'
import { launch, client } from './helpers.js'
process.env.STUDY_DB = ':memory:'
const require = createRequire(import.meta.url)
const vault = require('../server/vault')
const auth = require('../server/chatgpt')
const providers = require('../server/providers')
test('Only a parent can set, replace or delete device credentials. Secrets never echo.', async (t) => {
  const app = await launch()
  t.after(app.close)
  const call = client(app.url),
    other = client(app.url)
  const config = { kind: 'openai', model: 'test-model', secret: 'sk-this-is-a-fake-test-string' }
  const pin = '178249'
  await call('saveConnection', config, true)
  await call('listModels', config, true)
  const {parent} = await call('registerParent', { pin })
  await call('saveConnection', { ...config, kind: 'custom' }, true)
  const out = await call('saveConnection', config)
  assert.ok(!JSON.stringify(out).includes(config.secret))
  assert.equal(out.connections.kind, 'openai')
  assert.equal((await other('state')).kid.ai.provider, '')
  await call('camera', { enabled: true })
  await call('consentAI', { enabled: true, provider: out.kid.ai.provider })
  assert.equal(
    (await call('saveConnection', { kind: 'ollama', model: 'qwen:8b' })).kid.ai.enabled,
    false,
  )
  const child = await call('child')
  assert.equal(child.connections, undefined)
  await call('disconnectAI', {}, true)
  await call('beginChatGPT', {}, true)
  await call('parentLogin', { id:parent.id,pin })
  await call('disconnectAI')
  assert.equal((await call('state')).kid.ai.provider, '')
  const first = await call('beginChatGPT')
  const address = new URL(first.url)
  assert.equal(address.hostname, 'auth.openai.com')
  assert.equal(address.searchParams.get('client_id'), 'dynamic_agent_client')
  assert.equal(address.searchParams.get('redirect_uri'), app.url + '/auth/callback')
  const denied = { state: address.searchParams.get('state'), error: 'access_denied' }
  await other('completeChatGPT', denied, true)
  await call('completeChatGPT', denied, true)
  await call('completeChatGPT', denied, true)
})
test('Signed OIDC exchange, plan scopes, session isolation, token rotation, catalog and streaming', async (t) => {
  const id = 'aaaabbbbbb',
    session = 'demo'
  const { privateKey, publicKey } = await generateKeyPair('RS256')
  const jwk = await exportJWK(publicKey)
  const issuer = 'https://auth.openai.com',
    clientId = 'oaiapp_testing'
  const start = new URL(auth.begin(session, id, '127.0.0.1:4173').url).searchParams
  const cb = { code: 'sample', state: start.get('state'), client_id: clientId }
  assert.throws(() => auth.consume(cb, 'other'))
  const r = auth.consume(cb, session)
  assert.throws(() => auth.consume(cb, session))
  let nonce = 'bad',
    scope = 'openid',
    sub = 'test-user'
  const tokens = { access_token: 'access', refresh_token: 'renew', expires_in: 3600 }
  const completed = {
    type: 'response.completed',
    response: {
      status: 'completed',
      output: [{ content: [{ type: 'output_text', text: '{"ok":true}' }] }],
    },
  }
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const path = new URL(url).pathname
    if (path.endsWith('openid-configuration'))
      return Response.json({
        issuer,
        jwks_uri: issuer + '/keys',
        revocation_endpoint: issuer + '/revocation',
      })
    if (path === '/keys') return Response.json({ keys: [jwk] })
    if (path.endsWith('/token')) {
      if (options.body.get('grant_type') === 'refresh_token')
        return Response.json({ ...tokens, access_token: 'fresh', refresh_token: 'rotated' })
      assert.equal(options.body.get('client_id'), clientId)
      assert.equal(options.body.get('code_verifier'), r.verifier)
      const id_token = await new SignJWT({ nonce })
        .setProtectedHeader({ alg: 'RS256' })
        .setAudience(clientId)
        .setSubject(sub)
        .setIssuer(issuer)
        .setIssuedAt()
        .setExpirationTime('5m')
        .sign(privateKey)
      return Response.json({ ...tokens, id_token, scope })
    }
    if (path === '/v1/models')
      return Response.json({
        models: [
          { slug: 'demo', display_name: 'Demo', visibility: 'list' },
          { slug: 'x', visibility: 'hidden' },
        ],
      })
    if (path === '/revocation') {
      assert.equal(options.body.get('token'), 'rotated')
      return new Response('', { status: 200 })
    }
    assert.equal(path, '/v1/responses')
    assert.equal(options.headers.Authorization, 'Bearer fresh')
    const body = JSON.parse(options.body)
    assert.equal(body.stream, true)
    assert.equal(body.store, false)
    return new Response('data: ' + JSON.stringify(completed) + '\n\n')
  })
  await assert.rejects(auth.exchange(r))
  nonce = start.get('nonce')
  await assert.rejects(auth.exchange(r))
  scope = start.get('scope')
  const entry = await auth.exchange(r)
  assert.deepEqual(entry.models, [{ id: 'demo', label: 'Demo' }])
  entry.tokens.expires = 1
  vault.write(id, entry)
  const retry = new URL(auth.begin(session, id, '127.0.0.1:4173', true).url).searchParams
  assert.equal(retry.get('client_id'), clientId)
  assert.equal(retry.get('ext_agent_host_id'), start.get('ext_agent_host_id'))
  nonce = retry.get('nonce')
  sub = 'other-user'
  await assert.rejects(auth.exchange(auth.consume({ ...cb, state: retry.get('state') }, session)))
  assert.ok(await providers.execute({ config: { kind: 'chatgpt', model: 'demo' }, kid: id }))
  assert.ok(await auth.revoke(vault.read(id)))
  await assert.rejects(auth.stream(new Response('data: {"type":"response.failed"}\n\n')))
  await assert.rejects(auth.stream(new Response('')))
})
test('Windows user encryption round trip', { skip: process.platform !== 'win32' }, () => {
  const sample = Buffer.from('simulated key')
  const protectedBytes = vault.crypt(sample, true)
  assert.ok(!protectedBytes.includes(sample))
  assert.deepEqual(vault.crypt(protectedBytes, false), sample)
})
test('Provider adapters send supplied credentials only to fixed destinations', async (t) => {
  let opts, target
  t.mock.method(globalThis, 'fetch', async (url, p) => {
    opts = p
    target = new URL(url).host
    return Response.json({
      content: [{ type: 'text', text: '{"ok":true}' }],
      choices: [{ message: { content: '{"ok":true}' } }],
      status: 'completed',
      output: [{ content: [{ type: 'output_text', text: '{"ok":true}' }] }],
    })
  })
  const secret = 'test-secret-foo'
  for (const [kind, host] of Object.entries({
    openai: 'api.openai.com',
    claude: 'api.anthropic.com',
    gemini: 'generativelanguage.googleapis.com',
    deepseek: 'api.deepseek.com',
    ollama: '127.0.0.1:11434',
    studio: '127.0.0.1:1234',
  })) {
    const config = providers.setup({ kind, model: 'unit', secret })
    assert.ok(await providers.execute({ config }))
    assert.equal(target, host)
    assert.equal(JSON.stringify(opts.headers).includes(secret), !host.startsWith('127.'))
  }
})

test('No ID starts registration without elevating a child, ticket or browser session', async (t) => {
  const app = await launch()
  t.after(app.close)
  const call = client(app.url)
  await call('state')
  const fresh = await call('beginChatGPT', { id: '' })
  assert.equal(new URL(fresh.url).searchParams.get('client_id'), 'dynamic_agent_client')
  assert.equal((await call('state')).role, 'child')
  await call('finishChatGPT', { ticket: 'fake', pin: '123456' }, true)
  assert.equal((await call('state')).role, 'child')
  const bad = await call('beginChatGPT', { id: 'bad' }, true)
  assert.match(bad.error, /10文字/)
  const invalid = await call('beginChatGPT', { id: '0000000000' }, true)
  assert.notEqual(invalid.error, '操作できません')
})
test('Setup ticket is bound to the initiating session and cannot be reused', () => {
  const { ticket } = auth.stage('alpha', { kid: 'mock' }, {})
  assert.throws(() => auth.staged('beta', ticket))
  assert.throws(() => auth.staged('alpha', 'wrong'))
  assert.equal(auth.staged('alpha', ticket).job.kid, 'mock')
  auth.finish('alpha')
  assert.throws(() => auth.staged('alpha', ticket))
})
