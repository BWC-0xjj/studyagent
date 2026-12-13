import test from 'node:test'
import assert from 'node:assert/strict'
import { catalog, lesson, variants } from '../curriculum/lessons.js'
const expected = [
  '5 4 7 3 6 2',
  '7 8 8 9 6 10',
  '7 8 8 9 6 10',
  '12 20 6 15 18 24',
  '9 8 11 14 12 15',
  '23 26 31 31 31 34',
  '3 4 5 6 7 8',
  '4 5 6 4 5 6',
  '7 14 23 13 23 35',
  '15 24 35 48 63 80',
  '1.2 1.4 1.6 1.8 2 2.2',
  '640 480 300 550 360 150',
  '640 630 600 990 840 1040',
  '5/6 7/12 5/12 8/15 7/10 9/20',
  '45 50 55 60 65 70',
  '120 150 60 200 240 350',
  '28.26 50.24 78.5 113.04 153.86 200.96',
  '3 4 3 5 6 5',
  '7 7 7 10 10 10',
  '11 19 31 25 38 51',
  '5 7 10 14 10 13',
  '36 45 62 82 102 118',
  '1280 1470 1570 2390 2445 2410',
  '120 140 160 180 200 220',
  '6 8 10 12 14 16',
  '4 5 6 7 8 9',
  '6 7 8 9 10 11',
  '16 25 36 49 64 81',
  '72 140 240 378 560 792',
  '20 24 28 32 36 40',
  '6 9 12 8 12 16',
  '3600 4364 5176 6036 6944 7900',
]
for (const { id, title } of catalog)
  test(title, () => {
    const questions = new Set()
    for (let v = 0; v < variants; v++) {
      const item = lesson(id, v)
      questions.add(item.question)
      assert.equal(item.answer, expected[id].split(' ')[v])
      assert.equal(item.answer, item.steps.at(-1).value)
      assert.ok(item.steps.length >= 2)
      for (const s of item.steps) {
        assert.equal(new Set(s.choices).size, 3)
        assert.ok(s.choices.includes(s.value))
        assert.ok(!s.choices.some((x) => x.includes('undefined')))
      }
    }
    assert.equal(questions.size, variants)
  })
