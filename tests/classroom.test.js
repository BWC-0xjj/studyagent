import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { statSync } from 'node:fs'
import { classroomPlan } from '../curriculum/classroom.js'
import { lesson, catalog, variants } from '../curriculum/lessons.js'
import { client, launch } from './helpers.js'
import maths from '../server/arithmetic.js'

test('Every classroom question has a unique answer and a playable-size narration asset', () => {
  for (const { id } of catalog) {
    for (let v = 0; v < variants; v++) {
      const l = lesson(id, v)
      const scenes = classroomPlan(l)
      assert.equal(scenes.length, l.steps.length + Number([25, 26, 28].includes(id)))
      scenes.forEach((s, i) => {
        assert.equal(new Set(s.choices).size, 3)
        assert.ok(s.choices.includes(s.value))
        if (!s.transfer) assert.equal(s.value, l.steps[i].value)
        if (s.equation) assert.ok(maths.same(maths.solve(s.equation).answer, s.value))
        for (const text of [s.line + ' ' + s.ask, ...(s.equation ? [s.line] : [])]) {
          const hash = createHash('sha256').update(text).digest('hex').slice(0, 16)
          assert.ok(
            statSync(new URL('../web/audio/class-' + hash + '.mp3', import.meta.url)).size > 1000,
          )
        }
      })
    }
  }
})

test('Worksheet diagrams use the confirmed values and keep the transfer example separate', () => {
  for (const [d, answer, transfer] of [
    [['lab', 25, 150, 7], '3.5', '4.5'],
    [['lab', 26, 30, 30, 1], '1', '3'],
    [['lab', 28, 1, 1, 1], '1', '2'],
  ]) {
    const plan = classroomPlan(null, { diagram: d })
    assert.equal(plan.at(-2).value, answer)
    assert.equal(plan.at(-1).value, transfer)
    assert.notDeepEqual(plan.at(-1).diagram, d)
    assert.deepEqual(plan.at(0).diagram, d)
    for (const s of plan) assert.equal(new Set(s.choices).size, 3)
  }
  assert.deepEqual(classroomPlan(null, null), [])
})

test('Checks are scoped, reject stale attempts, persist separately and stop on hold', async (t) => {
  const server = await launch()
  t.after(server.close)
  const call = client(server.url)
  await call('enrol', { grade: 6 })
  const draft = { id: 26, v: 0, phase: 'solo', index: 0, key: 'testclass', actions: [], count: 0 }
  const target = 'l.' + draft.key
  await call('draft', { draft })
  await call('openTutor', { target }, true)
  await call('draft', { draft: { ...draft, first: '5', phase: 'guide', helped: true } })
  const room = await call('openTutor', { target })
  assert.equal(room.scenes.length, 3)
  assert.equal(room.scenes[0].value, undefined)
  const attempt = { target, turn: 0, tries: 0, index: 0, choice: '70' }
  await client(server.url)('classCheck', attempt, true)
  await call('classCheck', { ...attempt, choice: 'invalid' }, true)
  assert.equal((await call('classCheck', attempt)).correct, false)
  await call('classCheck', attempt, true)
  assert.equal((await call('classCheck', { ...attempt, choice: '120', tries: 1 })).correct, true)
  const saved = await call('openTutor', { target })
  assert.equal(saved.first, '5')
  assert.equal(saved.messages.length, 0)
  assert.equal(saved.scenes[0].check.tries, 2)
  await call('classVoice', { target, turn: 0 }, true)
  const held = await call('tutor', { target, turn: 0, action: 'hold', text: 'まだ納得できない' })
  assert.equal(held.scenes.length, 0)
  await call('classCheck', { ...attempt, index: 1, choice: '6', turn: 1 }, true)
})

test('Practice is reported separately and only breaks ties in the existing review schedule', async (t) => {
  const { reviewQueue } = await import('../curriculum/review.js')
  const server = await launch()
  t.after(server.close)
  const call = client(server.url)
  await call('enrol', { grade: 6 })
  const draft = { id: 28, v: 0, phase: 'solo', index: 0, key: 'class28', actions: [], count: 0 }
  await call('draft', { draft })
  await call('draft', { draft: { ...draft, phase: 'guide', helped: true } })
  const target = 'l.' + draft.key
  await call('classCheck', { target, index: 0, choice: '9', turn: 0, tries: 0 })
  await call('classCheck', { target, index: 0, choice: '18', turn: 0, tries: 1 })
  await call('draft', { draft: { ...draft, phase: 'adult', adult: 'no' } })
  const { kid } = await call('finish', { key: draft.key })
  const e = kid.log[0]
  assert.deepEqual(e.classroom, { answered: 1, correct: 1, revisit: 1 })
  assert.equal(e.independ, false)
  assert.equal(e.first, undefined)
  kid.log.push({ id: 1, date: e.date, v: 0, independ: false })
  const due = e.date + 48 * 3600000
  assert.equal(reviewQueue(kid, due - 1).length, 0)
  assert.equal(reviewQueue(kid, due)[0].id, 28)
})
