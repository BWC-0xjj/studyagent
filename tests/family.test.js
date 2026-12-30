import test from 'node:test'
import assert from 'node:assert/strict'
import { fixture } from './fixture.js'
import { client } from './helpers.js'

test('Family members, one-use invitations, independent sessions, isolated coach memory and grants', async (t) => {
  const f = await fixture()
  t.after(f.close)
  const parent = client(f.url),
    other = client(f.url),
    a = client(f.url),
    b = client(f.url)
  const root = await parent('registerParent', { pin: '123456' })
  await other('registerParent', { pin: '123456' })
  const add = async (name, pin) =>
    (await parent('familyAdd', { name, pin, grade: 6 })).family.at(-1).id
  const id = await add('A', '234567'),
    sibling = await add('B', '345678')
  assert.equal((await parent('state')).family.length, 3)
  await parent('familyEdit', { id: root.kid.id, name: 'first', pin: '123456' }, true)
  await parent('familyEdit', { id: root.kid.id, name: 'first', pin: '898989' })
  const firstDevice = client(f.url)
  await firstDevice('familyLogin', { id: root.kid.id, pin: '898989' })
  await firstDevice('registerParent', { pin: '898989' }, true)
  await firstDevice('parentLogin', { id: root.kid.id, pin: '898989' }, true)
  await other('familyInvite', { id }, true)
  await other('familyReport', { id }, true)
  await other('familyGrant', { id, enabled: true, daily: 10, provider: root.familyModel }, true)
  const first = await parent('familyInvite', { id })
  const { code, image } = await parent('familyInvite', { id })
  assert.match(image, /^data:image\/gif;base64,/)
  await a('familyLogin', { code: first.code, pin: '234567' }, true)
  await a('familyLogin', { code, pin: '345678' }, true)
  const child = await a('familyLogin', { code, pin: '234567' })
  assert.equal(child.kid.id, id)
  assert.equal(child.role, 'child')
  assert.equal(child.family, undefined)
  assert.equal(child.kid.ai.classroom, false)
  await b('familyLogin', { code, pin: '234567' }, true)
  await b('familyLogin', { id: sibling, pin: '345678' })
  await a('registerParent', { pin: '234567' }, true)
  await a('parentLogin', { id, pin: '234567' }, true)
  await a('familyChild', { id: sibling }, true)
  await a('familyGrant', { id, enabled: true, provider: root.familyModel, daily: 1 }, true)
  const grant = (id, enabled, daily = 1) =>
    parent('familyGrant', { id, enabled, daily, provider: root.familyModel })
  await grant(id, true)
  assert.equal((await a('state')).kid.ai.classroom, true)
  assert.equal((await b('state')).kid.ai.classroom, false)
  const draft = { id: 26, key: 'walk', v: 0, phase: 'solo', index: 0, actions: [], count: 0 }
  for (const c of [a, b]) {
    await c('draft', { draft })
    await c('draft', { draft: { ...draft, phase: 'guide', helped: true } })
  }
  const turn = { target: 'l.walk', seq: 0, online: true, text: 'どうして？' }
  await a('coachTurn', turn)
  await a('coachTurn', { ...turn, seq: 1 }, true)
  await b('coachTurn', turn, true)
  await grant(sibling, true)
  await b('coachTurn', turn)
  const data = JSON.parse(f.requests.at(-1).input[0].content[0].text)
  assert.equal(data.memory.summary, null)
  assert.deepEqual(data.history, [])
  assert.equal(data.memory.knowledge.sessions, 0)
  await grant(id, false, 10)
  await a('coachTurn', { ...turn, seq: 1 }, true)
  assert.equal(f.requests.length, 2)
  assert.equal((await b('state')).kid.ai.classroom, true)
  await parent('familyKick', { id })
  assert.notEqual((await a('state')).kid.id, id)
  assert.equal((await b('state')).kid.id, sibling)
  await parent('familyEdit', { id, name: 'A2', pin: '456789' })
  await a('familyLogin', { id, pin: '234567' }, true)
  assert.equal((await a('familyLogin', { id, pin: '456789' })).nickname, 'A2')
  assert.equal((await a('parentLogin', { id: root.parent.id, pin: '123456' })).kid.id, root.kid.id)
})
test('Child cannot register over a family or use PIN alone, release invalidates devices', async (t) => {
  const f = await fixture()
  t.after(f.close)
  const parent = client(f.url),
    original = client(f.url),
    device = client(f.url)
  const root = await parent('registerParent', { pin: '121212' })
  const r = await parent('familyAdd', { name: 'C', grade: 5, pin: '141414' })
  const id = r.family.at(-1).id
  const fields = { id, confirm: true }
  await device('familyLogin', { id, pin: '141414' })
  await device('registerParent', { pin: '121212' }, true)
  await device('parentLogin', { pin: '121212' }, true)
  await device('parentLogin', { id, pin: '121212' }, true)
  await device('parent', { pin: '121212' }, true)
  await parent('familyImport', { id: root.kid.id }, true)
  assert.equal((await device('state')).role, 'child')
  const { released } = await parent('familyRelease', {
    ...fields,
    original: '121212',
    pin: '151515',
  })
  assert.notEqual((await device('state')).kid.id, id)
  await parent('familyReport', { id }, true)
  assert.equal((await original('parentLogin', { id: released, pin: '151515' })).kid.grade, 5)
})

test('Configured family HTTPS origin accepts only matching web requests and sets secure session cookies', async (t) => {
  const { launch } = await import('./helpers.js')
  const { request } = await import('node:http')
  const origin = 'https://family.example.test'
  const f = await launch({ STUDY_FAMILY_ORIGIN: origin })
  t.after(f.close)
  const parent = client(f.url)
  await parent('registerParent', { pin: '272727' })
  const { family } = await parent('familyAdd', { name: 'Test', grade: 3, pin: '484848' })
  const id = family.at(-1).id
  const invitation = await parent('familyInvite', { id })
  assert.equal(invitation.local, false)
  const post = (from) =>
    new Promise((resolve, reject) => {
      const req = request(
        f.url + '/api',
        {
          method: 'POST',
          headers: {
            host: 'family.example.test',
            origin: from,
            'content-type': 'application/json',
          },
        },
        (res) => {
          let body = ''
          res.on('data', (s) => (body += s))
          res.on('end', () =>
            resolve({
              code: res.statusCode,
              cookie: res.headers['set-cookie']?.[0],
              body: JSON.parse(body),
            }),
          )
        },
      )
      req.on('error', reject)
      req.end(JSON.stringify({ op: 'familyLogin', code: invitation.code, pin: '484848' }))
    })
  assert.equal((await post('https://different.example.test')).code, 400)
  const response = await post(origin)
  assert.equal(response.body.kid.id, id)
  assert.match(response.cookie, /; Secure/)
  assert.equal((await post(origin)).code, 400)
})

test('Parent account recovery rotates credentials, removes child sessions and cannot be replayed', async (t) => {
  const f = await fixture()
  t.after(f.close)
  const p = client(f.url),
    device = client(f.url),
    recovery = client(f.url)
  const root = await p('registerParent', { pin: '121212' })
  const id = root.parent.id
  assert.notEqual(id, root.kid.id)
  await p('familyEdit', { id: root.kid.id, name: 'A', pin: '232323' })
  await device('familyLogin', { id: root.kid.id, pin: '232323' })
  await device('recoveryCode', { pin: '121212' }, true)
  const { code } = await p('recoveryCode', { pin: '121212' })
  assert.doesNotMatch(JSON.stringify(await p('state')), new RegExp(code))
  await recovery('recoverParent', { id, code, pin: '232323' }, true)
  const restored = await recovery('recoverParent', { id, code, pin: '343434' })
  assert.equal(restored.parent.id, id)
  assert.equal(restored.parent.recovery, false)
  assert.notEqual((await device('state')).kid.id, root.kid.id)
  assert.equal((await p('state')).role, 'child')
  await p('recoverParent', { id, code, pin: '454545' }, true)
  await p('parentLogin', { id, pin: '121212' }, true)
  assert.equal((await p('parentLogin', { id, pin: '343434' })).kid.id, root.kid.id)
})
test('All child routes share the last family request atomically, including photo and chat scopes', async (t) => {
  const f = await fixture()
  t.after(f.close)
  const p = client(f.url),
    a = client(f.url),
    b = client(f.url)
  const root = await p('registerParent', { pin: '121212' })
  const grant = async (id, extra) =>
    p('familyGrant', {
      id,
      enabled: true,
      daily: 8,
      provider: root.familyModel,
      voice: false,
      memory: false,
      ...extra,
    })
  const draft = { id: 26, key: 'walk', v: 0, phase: 'solo', index: 0, actions: [], count: 0 }
  const turn = { target: 'l.walk', text: 'なぜ？', online: true, seq: 0 }
  const photo = 'data:image/jpeg;base64,/9j/2Q=='
  for (const [c, name, pin] of [
    [a, 'A', '232323'],
    [b, 'B', '343434'],
  ]) {
    const id = (await p('familyAdd', { name, grade: 6, pin })).family.at(-1).id
    const selected = await p('familySelect', { id })
    assert.equal(selected.parent.id, root.parent.id)
    assert.equal(selected.kid.id, id)
    await p('camera', { enabled: true })
    await grant(id, { chat: false, photo: false })
    await c('familyLogin', { id, pin })
    await c('draft', { draft })
    await c('draft', { draft: { ...draft, phase: 'guide', helped: true } })
    await c('scanSheet', { photo }, true)
    await c('aiChat', { target: turn.target, turn: 0, text: 'なぜ？' }, true)
    await c('coachHear', { pcm: 'A'.repeat(2500) }, true)
    await grant(id, { chat: true, photo: true })
  }
  await p('familyLimit', { daily: 3 })
  await a('scanSheet', { photo })
  await b('aiChat', { target: turn.target, turn: 0, text: 'どうして？' })
  const results = await Promise.allSettled([a('coachTurn', turn), b('coachTurn', turn)])
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1)
  assert.equal(f.requests.length, 3)
  const sent = JSON.parse(f.requests.at(-1).input[0].content[0].text)
  assert.equal(sent.memory.summary, null)
  assert.equal(sent.memory.profile, undefined)
  const final = await p('state')
  assert.equal(final.parent.familyUsed, 3)
  assert.equal(final.parent.used, 0)
  assert.equal(
    final.family.reduce((total, m) => total + m.used, 0),
    3,
  )
  await p('familyLimit', { daily: 6 })
  const after = await p('state')
  assert.equal(after.parent.used, 0)
  assert.equal(
    after.family.reduce((total, m) => total + m.used, 0),
    3,
  )
})

test('Hosted accounts reject personal tokens and never offer a saved service', async (t) => {
  const { launch } = await import('./helpers.js')
  const f = await launch({ NODE_ENV: 'production' })
  t.after(f.close)
  const call = client(f.url)
  const { kid, parent } = await call('registerParent', { pin: '123456' })
  assert.notEqual(kid.id, parent.id)
  for (const op of ['saveConnection', 'listModels', 'childClassroom', 'testConnection'])
    await call(op, { kind: 'openai', model: 'test', secret: 'sk-example-only' }, true)
  await call('beginChatGPT', {}, true)
  assert.equal((await call('state')).familyModel, '')
})

test('Website sign-in requests identity only and opens a one-use child selection without parent authority', async (t) => {
  const { launch } = await import('./helpers.js')
  const { request } = await import('node:http')
  const origin = 'https://family.example.test'
  const f = await launch({
    STUDY_FAMILY_ORIGIN: origin,
    STUDY_CHATGPT_CLIENT_ID: 'sample-registration',
    NODE_OPTIONS: '--import=' + new URL('./oauth-fixture.js', import.meta.url).href,
  })
  t.after(f.close)
  let cookie = ''
  const post = (op, fields = {}, status = 200) =>
    new Promise((resolve, reject) => {
      const req = request(
        f.url + '/api',
        {
          method: 'POST',
          headers: {
            host: 'family.example.test',
            origin,
            cookie,
            'content-type': 'application/json',
          },
        },
        (res) => {
          let raw = ''
          res.on('data', (s) => (raw += s))
          res.on('end', () => {
            if (res.statusCode !== status || /test-access|test-refresh/.test(raw))
              return reject(Error('Unexpected result for ' + op + ' ' + res.statusCode))
            if (res.headers['set-cookie']) cookie = res.headers['set-cookie'][0].split(';')[0]
            resolve(JSON.parse(raw))
          })
        },
      )
      req.on('error', reject)
      req.end(JSON.stringify({ op, ...fields }))
    })
  const auth = async (entry) => {
    const { url } = await post('beginChatGPT', { entry })
    const params = new URL(url).searchParams
    assert.equal(params.get('scope'), 'openid profile email')
    assert.equal(params.get('redirect_uri'), origin + '/auth/callback')
    assert.equal(params.has('resource'), false)
    return post('completeChatGPT', { state: params.get('state'), code: params.get('nonce') })
  }
  const signup = await auth('login')
  const created = await post('finishChatGPT', { ticket: signup.ticket, pin: '123456' })
  assert.equal(created.connections.identity, true)
  assert.equal(created.connections.kind, undefined)
  const family = await post('familyAdd', { name: 'second', pin: '654321', grade: 2 })
  const id = family.family.at(-1).id
  await post('logout')
  const result = await auth('study')
  assert.equal(result.children.length, 2)
  assert.equal(result.parent, undefined)
  await post('enterStudy', { ticket: result.studyTicket, id: 'bad' }, 400)
  const child = await post('enterStudy', { ticket: result.studyTicket, id })
  assert.equal(child.role, 'child')
  assert.equal(child.kid.id, id)
  assert.equal(child.connections, undefined)
  await post('familyLimit', { daily: 999 }, 400)
  await post('enterStudy', { ticket: result.studyTicket, id }, 400)
  await post('logout')
  assert.equal((await auth('login')).parent.id, created.parent.id)
  await post('unlinkIdentity')
  assert.equal((await post('state')).connections.identity, false)
})
