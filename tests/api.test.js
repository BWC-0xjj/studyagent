import test from 'node:test'
import assert from 'node:assert/strict'
import { launch, client } from './helpers.js'
import { lesson } from '../curriculum/lessons.js'
test('Class isolation, invitation, worksheet, publication, corrections and withdrawal', async (t) => {
  const server = await launch()
  t.after(server.close)
  const teacher = client(server.url),
    other = client(server.url),
    family = client(server.url)
  const pin = '123456'
  await teacher('teacher', { pin })
  await other('teacher', { pin })
  const code = (await teacher('invite')).invites[0].code
  const root = await family('registerParent', { pin })
  await family('join', { code }, true)
  const { kid } = await family('join', { code, consent: true })
  const again = client(server.url)
  await again('registerParent', { pin })
  await again('join', { code, consent: true }, true)
  const id = kid.id
  const photo = 'data:image/jpeg;base64,AA=='
  await family('page', { photo, slot: 1 })
  assert.equal((await teacher('state')).classList[0].pages.length, 1)
  assert.equal((await other('state')).classList.length, 0)
  const plan = { id, status: '確認済み', ids: [0, 1], due: '2027-01-02T09:00' }
  await other('plan', plan, true)
  await teacher('plan', plan)
  const child = (await family('child')).kid
  assert.deepEqual(child.plan.ids, [0, 1])
  assert.ok(!child.pages)
  await family('page', { slot: 1 }, true)
  await family('invite', {}, true)
  await family('parentLogin', { id:root.parent.id,pin: '999999' }, true)
  await teacher('plan', { ...plan, status: '正解' })
  assert.deepEqual((await family('state')).kid.plan.ids, [])
  await family('parentLogin', { id:root.parent.id,pin })
  await family('leave')
  assert.equal((await teacher('state')).classList.length, 0)
  await teacher('plan', plan, true)
  assert.equal((await fetch(server.url + '/data/manabi.sqlite')).status, 404)
})
test('First response, expression, assistance and duplicate submission', async (t) => {
  const server = await launch()
  t.after(server.close)
  const call = client(server.url)
  for (const [v, expression, adult] of [
    [0, '8＋3', 'no'],
    [1, '6−2', 'yes'],
    [2, '9−2', 'no'],
  ]) {
    const d = {
      id: 0,
      key: 'item' + v,
      v,
      mode: 'start',
      phase: 'solo',
      index: 0,
      actions: [],
      count: 0,
    }
    await call('draft', { draft: d })
    Object.assign(d, { first: lesson(0, v).answer, expression, adult, phase: 'adult' })
    await call('draft', { draft: d })
    await call('draft', { draft: { ...d, first: '0' } }, true)
    await call('finish', { key: d.key })
    const { kid } = await call('finish', { key: d.key })
    assert.equal(kid.log.length, v + 1)
    assert.equal(kid.log.at(-1).independ, v === 2)
    assert.equal(kid.log.at(-1).review, false)
  }
})

test('Family notebook consent, review, answer privacy, grade persistence and erasure', async (t) => {
  const server = await launch()
  t.after(server.close)
  const call = client(server.url),
    outsider = client(server.url)
  const pin = '123456',
    photo = 'data:image/jpeg;base64,/9j/2Q=='
  await call('capture', { photo }, true)
  await call('enrol', { grade: 5 })
  const k = (await call('grade', { grade: 3 })).kid
  assert.equal(k.schoolGrade, 5)
  assert.equal(k.grade, 3)
  const { parent } = await call('registerParent', { pin })
  await call('camera', { enabled: true })
  await call('child')
  const source = (await call('capture', { photo })).kid.sources[0].id
  await outsider('sourceImage', { source }, true)
  const approve = { source, topic: 23, question: '濃さの問題', answer: '2/5' }
  await call('approveSource', approve, true)
  await call('parentLogin', { id:parent.id,pin })
  await call('approveSource', approve)
  assert.equal((await call('child')).kid.sources[0].answer, undefined)
  await call('original', { source, value: '0.3' })
  const result = await call('original', { source, value: '0.4' })
  assert.deepEqual(
    result.kid.sources[0].attempts.map((a) => a.correct),
    [false, true],
  )
  const logout = await call('logout')
  assert.notEqual(logout.kid.id, k.id)
  await call('sourceImage', { source }, true)
  await call('parentLogin', { pin, id: k.id }, true)
  await call('parentLogin', { pin, id: parent.id })
  await call('camera', { enabled: false })
  await call('capture', { photo }, true)
  assert.equal((await call('removeSource', { source })).kid.sources.length, 0)
})
test('Each built-in question has its own local MPEG file', async (t) => {
  const server = await launch()
  t.after(server.close)
  for (let id = 0; id < 32; id++) {
    for (let v = 0; v < 6; v++) {
      const r = await fetch(server.url + '/audio/' + id + '-' + v + '.mp3')
      assert.equal(r.headers.get('content-type'), 'audio/mpeg')
      assert.ok((await r.arrayBuffer()).byteLength > 10000)
    }
  }
})
