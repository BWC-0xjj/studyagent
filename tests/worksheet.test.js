import { profile } from '../curriculum/profile.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { fixture } from './fixture.js'
import { client } from './helpers.js'
test('Consent, whole-page split, independent work checks and scoped dialogue', async (t) => {
  const f = await fixture()
  t.after(f.close)
  const call = client(f.url),
    photo = 'data:image/jpeg;base64,/9j/2Q==',
    pin = '123456'
  await call('enrol', { grade: 6 })
  const {parent} = await call('registerParent', { pin })
  const { kid } = await call('camera', { enabled: true })
  await call('child')
  await call('scanSheet', { photo }, true)
  await call('consentAI', { enabled: true, provider: kid.ai.provider }, true)
  assert.equal(f.requests.length, 0)
  await call('parentLogin', { id:parent.id,pin })
  await call('consentAI', { enabled: true, provider: kid.ai.provider })
  await call('child')
  const page = await call('scanSheet', { photo })
  assert.equal(f.requests[0].store, false)
  assert.equal(page.items.length, 3)
  const fields = {
    sheet: page.sheet,
    items: page.items.map((x, index) => ({ ...x, index, work: x.work.join('\n') })),
    confirmed: true,
  }
  await client(f.url)('saveSheet', fields, true)
  const rows = (await call('saveSheet', fields)).kid.sources
  await call('saveSheet', fields, true)
  const report = profile({ sources: rows, log: [] })
  assert.equal(report.counts.pending, 1)
  assert.equal(report.counts.work, 1)
  assert.equal(report.counts.right, 1)
  assert.equal(report.counts.first, 2)
  const find = (n) => rows.find((s) => s.info.label === String(n))
  assert.equal(find(1).attempts[0].correct, false)
  assert.ok(find(1).info.work[0].mismatch)
  assert.equal(find(1).info.work[1].mismatch, false)
  assert.ok(find(3).attempts[0].held)
  assert.equal((await call('sourceImage', { source: find(2).id })).photo, photo)
  assert.ok(find(2).attempts[0].correct)
  assert.deepEqual(find(2).info.lab.diagram, ['lab', 26, 50, 70, 6])
  const generated = (await call('variant', { source: find(1).id })).kid.sources.find(
    (s) => s.info?.parent,
  )
  assert.notEqual(generated.question, find(1).question)
  assert.equal(generated.answer, undefined)
  assert.equal(generated.info.expression, undefined)
  assert.equal(generated.attempts.length, 0)
  await call('variant', { source: find(2).id }, true)
  const target = 'n.' + find(2).id + '.0'
  const chat = await call('aiChat', { target, text: 'なぜ足すの？', turn: 0 })
  assert.match(chat.messages[0].reply, /距離/)
  assert.equal(f.requests[1].input[0].content.length, 1)
  assert.ok(!JSON.stringify(f.requests[1]).includes('図の面積'))
  const picture = await call('tutor', { target, text: '図で見たい', action: 'picture', turn: 1 })
  assert.equal(picture.messages[1].diagram.lab.diagram[1], 26)
  const disputed = await call('tutor', { target, turn: 2, action: 'challenge', text: '気になる' })
  assert.ok(disputed.held)
  await call('parentLogin', { id:parent.id,pin })
  const cleared = await call('removeSource', { source: find(1).id })
  assert.ok(!cleared.kid.sources.some((s) => s.id === generated.id))
  assert.equal((await call('sourceImage', { source: find(2).id })).photo, photo)
  await call('camera', { enabled: false })
  await call('child')
  await call('aiChat', { target, text: '次は？', turn: 1 }, true)
  assert.equal(f.requests.length, 2)
})

test('Bounded diagram families, new parameters and refusal when conditions change', async () => {
  process.env.STUDY_DB = ':memory:'
  const {
    default: { interpret },
  } = await import('../server/worksheet.js')
  const {
    default: { candidate },
  } = await import('../server/variants.js')
  const fixtures = [
    ['calculation', [], '', '(1/2+1/4)÷1/8', 24, '6'],
    ['salt', [100, 8], '%', '8%の食塩水100gに同じ重さの水を加えます。濃度は何%ですか。', 25, '4'],
    [
      'meeting',
      [50, 70, 720],
      '分',
      '720m離れた２人が同時に向かい合って分速50mと分速70mで歩きます。何分後に出会いますか。',
      26,
      '6',
    ],
    [
      'fold',
      [8],
      '平方cm',
      '一辺8cmの正方形の紙を右から左に半分に折り、上から下に半分に折ります。上から見た面積は何平方cmですか。',
      27,
      '16',
    ],
    ['box', [6, 3, 4], 'cm³', '横6cm、たて3cm、高さ4cmの直方体の体積は何立方cmですか。', 28, '72'],
    [
      'river',
      [10, 2, 96],
      '時間',
      '静水で時速10kmの船で、時速2kmの川を片道96km往復します。何時間かかりますか。',
      29,
      '20',
    ],
    [
      'choices',
      [2, 3],
      '通り',
      'パンが2種類、飲み物が3種類あります。それぞれ1種類ずつ選ぶと何通りですか。',
      30,
      '6',
    ],
  ]
  for (const [kind, values, unit, question, topic, answer] of fixtures) {
    const base = { kind, values, unit, question }
    const proof = interpret(base)
    assert.equal(proof?.answer, answer, kind)
    assert.equal(proof?.lab.diagram[1], topic)
    assert.equal(interpret({ ...base, uncertain: true }), null)
    assert.equal(interpret({ ...base, question: question + 'ただし15分後に出発' }), null)
    const next = candidate({ ...base, ...proof }, 1)
    assert.equal(interpret(next)?.topic, topic, kind)
    assert.notEqual(interpret(next)?.answer, answer)
  }
})
test('Corrections, holds, repeated answers and stale events cannot inflate the seven-day report', () => {
  const date = Date.now()
  const k = {
    log: [
      { date, id: 1, fresh: true, first: '2', correct: true, held: true },
      { date: date - 8 * 86400000, id: 2, first: '3', fresh: true, correct: true },
    ],
    sources: [
      {
        topic: 1,
        status: 'ready',
        attempts: [
          { date, correct: false },
          { date, correct: true },
        ],
      },
    ],
  }
  assert.equal(profile(k).counts.redo, 1)
  assert.equal(profile(k).counts.right, 0)
  k.sources[0].attempts[0].correct = true
  assert.equal(profile(k).counts.right, 1)
  k.sources[0].attempts[1].held = true
  assert.equal(profile(k).counts.first, 0)
})
