import test from 'node:test'
import assert from 'node:assert/strict'
import { client, launch } from './helpers.js'
import { catalog, lesson, variants } from '../curriculum/lessons.js'
import { reviewQueue } from '../curriculum/review.js'
import maths from '../server/arithmetic.js'
const { solve, same, auditLesson, validateWork } = maths
test('Independent evaluation across the full catalog and exact fractions', () => {
  for (const { id } of catalog)
    for (let v = 0; v < variants; v++) {
      const l = lesson(id, v)
      assert.ok(same(auditLesson(l).answer, l.answer), l.formula)
    }
  assert.equal(solve('（1/2＋0.25）÷ 1/8').answer, '6')
  assert.ok(validateWork('0.5＝1/2＝2/4').consistent)
  assert.ok(!validateWork('4×3=14=12').consistent)
  for (const bad of ['3÷0', '0/0', 'eval(2)', '2(4)', '1 2', '(4+3'])
    assert.throws(() => solve(bad))
})
const pin = '912345',
  photo = 'data:image/jpeg;base64,/9j/2Q=='
async function setup(t) {
  const server = await launch()
  t.after(server.close)
  const call = client(server.url)
  await call('enrol', { grade: 6 })
  const { parent } = await call('registerParent', { pin })
  await call('camera', { enabled: true })
  await call('child')
  const source = (await call('capture', { photo })).kid.sources[0].id
  return { parent, call, source, target: 'n.' + source + '.0', other: client(server.url) }
}
test('Reference correction, challenge history and child isolation', async (t) => {
  const { parent, call, source, target, other } = await setup(t)
  await call('parentLogin', { id: parent.id, pin })
  await call('approveSource', { source, question: '9 + 1 = ?', topic: 1, answer: '11' })
  await call('child')
  await call('original', { source, value: '10' })
  await other('openTutor', { target }, true)
  await other('supplement', { source, photo }, true)
  await call('supplement', { source, photo })
  assert.equal((await call('sourceImage', { source })).extra, photo)
  const thread = await call('tutor', { target, turn: 0, text: 'あってると思う！' })
  assert.deepEqual(thread.messages[0].revision, { from: '11', to: '10' })
  await call('tutor', { target, turn: 0, text: '次' }, true)
  const a = (await call('state')).kid.sources[0].attempts[0]
  assert.equal(a.correct, true)
  assert.equal(a.previousCorrect, false)
  await call('parentLogin', { id: parent.id, pin })
  await call('openTutor', { target }, true)
  await call('removeSource', { source })
  await call('child')
  await call('openTutor', { target }, true)
})
test('Student confirmation, alternate proof, re-read and unsupported challenge', async (t) => {
  const { parent, call, source, target } = await setup(t)
  const p = { source, expression: '1/2+1/4', value: '1/2', index: 0 }
  const marked = (await call('autoMark', p)).kid.sources[0]
  assert.equal(marked.topic, 13)
  assert.equal(marked.attempts[0].correct, false)
  await call('autoMark', p, true)
  await call('tutor', { target, text: '合ってると思う！', action: 'challenge', turn: 0 })
  assert.equal((await call('state')).kid.sources[0].attempts[0].correct, false)
  assert.match(
    (await call('tutor', { target, text: '3÷4=0.75', turn: 1 })).messages[1].reply,
    /同じ/,
  )
  await call('autoMark', { ...p, index: 1, expression: '1+1' }, true)
  const updated = (await call('autoMark', { ...p, index: 1, value: '0.75' })).kid.sources[0]
  assert.ok(updated.attempts[0].superseded && updated.attempts[1].correct)
  const id = (await call('capture', { photo })).kid.sources[0].id
  await call('parentLogin', { id: parent.id, pin })
  await call('approveSource', { source: id, question: '図の面積', topic: 21, answer: '4' })
  await call('child')
  await call('original', { source: id, value: '6' })
  assert.ok(
    (await call('tutor', { target: 'n.' + id + '.0', text: 'あってると思う', turn: 0 })).held,
  )
  await call('parentLogin', { id: parent.id, pin })
  const ok = await call('correctReference', { source: id, answer: '6', reason: '図の再確認' })
  assert.ok(ok.kid.sources[0].attempts[0].correct)
})
test('Pending disputes and superseded wrong answers stop related review only', () => {
  const day = 86400000,
    log = [{ id: 1, date: day, source: 'x', v: 0 }]
  const last = { held: true }
  const k = { log, sources: [{ id: 'x', attempts: [last] }] }
  assert.equal(reviewQueue(k, 3 * day).length, 0)
  Object.assign(last, { held: false, correct: true, revisedAt: day * 2 })
  assert.equal(reviewQueue(k, 3 * day).length, 0)
  log.push({ id: 1, date: day * 3, source: 'x', v: 1 })
  assert.equal(reviewQueue(k, 5 * day).length, 1)
})
