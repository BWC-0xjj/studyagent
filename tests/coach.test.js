import test from 'node:test'
import assert from 'node:assert/strict'
import { fixture } from './fixture.js'
import { client } from './helpers.js'
import { catalog, lesson, variants } from '../curriculum/lessons.js'
import coach from '../server/coach.js'
const draft = { id: 26, key: 'walk', v: 0, phase: 'solo', index: 0, actions: [], count: 0 }
const target = 'l.walk'
async function setup(t, responder) {
  const f = await fixture(responder)
  t.after(f.close)
  const call = client(f.url)
  await call('enrol', { grade: 6 })
  await call('draft', { draft })
  await call('draft', { draft: { ...draft, helped: true, phase: 'guide' } })
  const parent = await call('registerParent', { pin: '123456' })
  await call('consentAI', { provider: parent.kid.ai.provider, enabled: true })
  await call('coachOpen', { target }, true)
  await call('child')
  return { parent, f, call }
}
test('Questions follow the tool actually shown, validated arithmetic and a model-chosen sequence', async (t) => {
  const { parent, call, f } = await setup(t, (context) =>
    context.text === '50'
      ? {
          beats: [
            { tool: 'right', amount: 1, say: 'こんどは右だけ。', note: 'B' },
            { tool: 'meet', amount: 1, say: '２人を動かそう。', note: 'いっしょに' },
          ],
          ask: '１分間に何メートル縮まるかな？',
          check: 'step1',
        }
      : null,
  )
  await client(f.url)('coachOpen', { target }, true)
  const first = await call('coachTurn', { target, seq: 0, online: true, text: 'なぜ？' })
  assert.equal(first.history[0].beats[0].tool, 'left')
  const second = await call('coachTurn', {
    target,
    seq: 1,
    online: true,
    text: '50',
    view: { part: 0, amount: 0.5 },
  })
  const req = JSON.parse(f.requests.at(-1).input[0].content[0].text)
  assert.equal(req.answerComparison, 'match')
  assert.equal(req.observed.amount, 0.5)
  assert.equal(req.history.length, 1)
  assert.equal(req.limits.meet, 6)
  assert.deepEqual(
    second.history[1].beats.map((b) => b.tool),
    ['right', 'meet'],
  )
  await call('coachTurn', { target, seq: 1, online: true, text: '50' }, true)
  const saved = await call('coachOpen', { target })
  assert.deepEqual(saved.results.left, { matches: 1, misses: 0 })
  assert.equal((await call('openTutor', { target })).messages.length, 0)
  await call('parentLogin', { id:parent.parent.id, pin: '123456' })
  await call('consentAI', { enabled: false })
  await call('child')
  await call('coachTurn', { target, seq: 2, online: true, text: '50' }, true)
  await call('coachVoice', { target, seq: 2, part: 0 }, true)
  assert.equal(f.requests.length, 2)
})
test('Unknown tools, impossible parameters and unsafe narration do not persist', async (t) => {
  const { call } = await setup(t, ({ text }) => ({
    beats: [
      {
        tool: text === 'bad' ? 'other' : 'meet',
        amount: text === 'far' ? 99 : 1,
        note: '図',
        say: text,
      },
    ],
    check: 'open',
    ask: 'どうかな？',
  }))
  for (const text of ['bad', 'far', 'https://example.org'])
    await call('coachTurn', { target, text, seq: 0, online: true }, true)
  assert.equal((await call('coachOpen', { target })).seq, 0)
  await call('tutor', { target, text: '保留', action: 'hold', turn: 0 })
  await call('coachTurn', { target, text: '問題', seq: 0, online: false }, true)
})
test('All variants open, with distinct misconception and recovery tools', () => {
  for (const { id } of catalog)
    for (let v = 0; v < variants; v++) {
      const kit = coach.lessonTools({ l: lesson(id, v) })
      const step = coach.validate(coach.offline(kit, null, '授業を始めよう', 'open'), kit)
      assert.ok(step.ask)
      const next = coach.validate(coach.offline(kit, step, 'わからない', 'different'), kit)
      if (id === 25) assert.equal(next.beats.at(-1).tool, 'salt')
      if (id === 28) assert.equal(next.beats.at(-1).tool, 'stack')
      if (id === 26)
        assert.deepEqual(
          coach.offline(kit, step, '引くのかな？', 'open').beats.map((b) => b.tool),
          ['parallel', 'meet'],
        )
    }
})
test('Practice branch uses no AI calls, supports interruption, and never scores the original', async (t) => {
  const { call, f } = await setup(t)
  const send = (text, seq) => call('coachTurn', { target, text, seq, online: false })
  await send('授業を始めよう', 0)
  const m = await send('５０メートル', 1)
  assert.equal(m.history.at(-1).check, 'step1')
  const wrong = await send('70 − 50 = 20 m', 2)
  assert.equal(wrong.history.at(-1).beats[0].tool, 'parallel')
  const fixed = await send('50+70', 3)
  assert.equal(fixed.history.at(-1).check, 'step2')
  assert.equal(f.requests.length, 0)
  assert.equal((await call('state')).kid.draft.first, undefined)
})

test('Board tools only draw checked primitives, with arithmetic verified before display', () => {
  const kit = coach.lessonTools({ l: lesson(26) })
  const mark = { kind: 'box', x: 20, y: 20, x2: 220, y2: 100, text: '', color: 'green' }
  const plan = {
    beats: [
      { say: '線を見よう。', note: '50 ＋ 70 ＝ 20', tool: 'sketch', amount: 0, marks: [mark] },
    ],
    ask: 'どこまで？',
    check: 'open',
  }
  const clean = coach.validate(plan, kit)
  assert.equal(clean.beats[0].note, '')
  assert.deepEqual(clean.beats[0].marks, [mark])
  for (const change of [
    { x: 401 },
    { y: -1 },
    { color: 'url()' },
    { kind: 'html' },
    { kind: 'label', text: '<script>' },
  ]) {
    plan.beats[0].marks = [{ ...mark, ...change }]
    assert.throws(() => coach.validate(plan, kit))
  }
})
test('Later lessons get limited same-skill evidence without previous transcripts', async (t) => {
  const { f, call } = await setup(t)
  await call('coachTurn', { target, seq: 0, online: false, text: '授業を始めよう' })
  await call('coachTurn', { target, seq: 1, online: false, text: '51' })
  await call('draft', { draft: { ...draft, phase: 'adult', adult: 'no' } })
  const finished = await call('finish', { key: draft.key })
  assert.equal(finished.kid.log[0].coaching.revisit, 1)
  const next = { ...draft, key: 'next', v: 1 }
  await call('draft', { draft: next })
  await call('draft', { draft: { ...next, phase: 'guide', helped: true } })
  await call('coachTurn', { target: 'l.next', seq: 0, online: true, text: '問題を教えて' })
  const data = JSON.parse(f.requests.at(-1).input[0].content[0].text)
  assert.deepEqual(data.priorLessons, [{ left: { matches: 0, misses: 1 } }])
  assert.deepEqual(data.history, [])
})

test('Bounded online window retains early error and recovery without carrying raw text across lessons', async (t) => {
  const { f, call } = await setup(t, () => ({
    beats: [{tool:'meet',amount:1,note:'２人',say:'いっしょに動くよ。'}],
    ask:'１分で何メートル縮まる？',check:'step1'
  }))
  const view = {part:0, amount:1}
  for (let seq = 0; seq < 14; seq++) {
    await call('coachTurn',{target,seq,online:true,view,
      text: seq === 0 ? '最初の質問だけ' : seq === 1 ? '20' : '120'})
  }
  const data = () => JSON.parse(f.requests.at(-1).input[0].content[0].text)
  assert.equal(data().history.length,8)
  assert.equal(data().memory.summary.turns,13)
  assert.equal(data().memory.summary.signals.differenceInsteadOfSum,1)
  assert.equal(data().memory.summary.checks.step1.last,'match')
  assert.doesNotMatch(JSON.stringify(data()),/最初の質問だけ/)
  assert.equal((await call('coachOpen',{target})).history.length,10)
  for (const [key,v] of [['next',1],['last',2]]) {
    await call('draft',{draft:{...draft,key:v===1?'walk':'next',v:v-1,phase:'adult',adult:'no'}})
    await call('finish',{key:v===1?'walk':'next'})
    const next = {...draft,key,v}
    await call('draft',{draft:next})
    await call('draft',{draft:{...next,helped:true,phase:'guide'}})
    await call('coachTurn',{target:'l.'+key,seq:0,online:true,text:'はじめよう'})
    const {knowledge,summary,profile}=data().memory
    assert.equal(knowledge.sessions,v)
    assert.equal(knowledge.signals.differenceInsteadOfSum,1)
    assert.equal(summary,null)
    assert.deepEqual(data().history,[])
    if(v===1) {
      assert.deepEqual(profile,{})
      await call('coachTurn',{target:'l.next',seq:1,online:true,text:'999',view})
    } else assert.equal(profile.visual.sessions,2)
  }
  const other = client(f.url)
  await other('enrol',{grade:6})
  await other('draft',{draft})
  await other('draft',{draft:{...draft,phase:'guide',helped:true}})
  const parent = await other('registerParent',{pin:'654321'})
  await other('consentAI',{enabled:true,provider:parent.kid.ai.provider})
  await other('child')
  await other('coachTurn',{target,seq:0,online:true,text:'はじめよう'})
  assert.equal(data().memory.knowledge.sessions,0)
  assert.deepEqual(data().memory.profile,{})
})
test('Memory budget keeps complete newest turns and excludes offline quotes', async () => {
  const {pack} = (await import('../server/teaching-memory.js')).default
  const history = ['古','秘','新'].map(text=>({online:text!=='秘',text:text.repeat(100),beats:[]}))
  const data=pack({question:'問題'}, {history}, {knowledge:null,profile:{}},500)
  assert.deepEqual(data.history.map(h=>h.text),['新'.repeat(100)])
  assert.ok(Buffer.byteLength(JSON.stringify(data))<=500)
})
