import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pending, reviewQueue } from '../curriculum/review.js'
const day = 86400000
const event = { id: 1, v: 0, date: 10 * day }
test('No early reviews, no expired or repeated review variants', () => {
  const k = { log: [event] }
  assert.equal(reviewQueue(k, 12 * day - 1).length, 0)
  assert.equal(reviewQueue(k, 12 * day)[0].v, 2)
  assert.equal(reviewQueue(k, 17 * day + 1).length, 0)
  k.log.push({ ...event, v: 2, date: 12 * day })
  assert.equal(reviewQueue(k, 14 * day)[0].v, 3)
  for (const v of [3, 4, 5]) k.log.push({ ...event, v, date: 12 * day })
  assert.equal(reviewQueue(k, 14 * day).length, 0)
})
test('Earlier practice cannot settle a new assignment', () => {
  const k = { plan: { ids: [1, 2], date: 11 * day }, log: [event] }
  assert.deepEqual(pending(k), [1, 2])
  k.log.push({ ...event, date: 12 * day })
  assert.deepEqual(pending(k), [2])
})

test('Two original worksheets retain independent schedules and distinct unseen variants', () => {
  const k = {
    log: [
      { ...event, source: 'a' },
      { ...event, source: 'b', v: 1 },
      { ...event, date: 12 * day },
    ],
  }
  const due = reviewQueue(k, 12 * day)
  assert.deepEqual(
    due.map((t) => [t.source, t.v]),
    [
      ['a', 2],
      ['b', 3],
    ],
  )
  k.log.push({ ...event, date: 12 * day, v: 2, source: 'a' })
  assert.equal(reviewQueue(k, 12 * day)[0].source, 'b')
})
