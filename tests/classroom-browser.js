import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
import { launch } from './helpers.js'
import { lesson, catalog } from '../curriculum/lessons.js'
import { classroomPlan } from '../curriculum/classroom.js'
const { chromium } = createRequire(import.meta.url)('playwright')
const server = await launch()
let browser
try {
  browser = await chromium.launch({ channel: 'msedge', headless: true })
  for (const { id, grade } of catalog) {
    const p = await browser.newPage({
      viewport: { width: 375, height: 860 },
      reducedMotion: 'reduce',
    })
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    p.setDefaultTimeout(6000)
    await p.goto(server.url)
    for (const key of ['choose', 'enrol:' + grade, 'start:' + id, 'study']) {
      await p
        .locator('[data-do="' + key + '"]')
        .first()
        .click()
      await p.waitForFunction(() => !document.body.hasAttribute('aria-busy'))
    }
    const plan = classroomPlan(lesson(id))
    await p.waitForSelector('.studio .teacherTalk')
    for (const [i, s] of plan.entries()) {
      await p.locator('[data-class=step' + i + ']').click()
      assert.equal(await p.locator('.quickCheck h3').textContent(), s.ask)
      assert.equal(await p.locator('.responses button').count(), 3)
      assert.ok(
        await p.locator('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth),
        'unit ' + id,
      )
    }
    assert.deepEqual(errors, [])
    await p.close()
  }
  console.log('All classroom steps passed', catalog.length)
  for (const [id, width] of [
    [26, 375],
    [25, 1024],
    [28, 320],
    [0, 375],
  ]) {
    const p = await browser.newPage({ viewport: { width, height: 850 } })
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    p.setDefaultTimeout(5000)
    const tap = async (key) => {
      await p
        .locator('[data-do="' + key + '"]')
        .first()
        .click()
      await p.waitForFunction(() => !document.body.hasAttribute('aria-busy'))
    }
    const button = (key) => p.locator('[data-class="' + key + '"]')
    await p.goto(server.url)
    await tap('choose')
    await tap(id ? 'enrol:6' : 'enrol:1')
    await tap('start:' + id)
    await tap('study')
    await p.waitForSelector('.studio .teacherTalk')
    const plan = classroomPlan(lesson(id))
    const sound = p.waitForResponse((r) => r.url().includes('/audio/class-'))
    await button('play').click()
    assert.equal((await sound).status(), 200)
    await p.waitForFunction(() => parseFloat(document.querySelector('.track i').style.width) > 0)
    if (process.env.CLASS_PREVIEW && id) {
      await p.setViewportSize({ width: 1200, height: 1200 })
      await p.waitForFunction(
        () => parseFloat(document.querySelector('.track i').style.width) > 73,
        null,
        { timeout: 20000 },
      )
      await p.locator('dialog').screenshot({ path: process.env.TEMP + '/class' + id + '.png' })
      await p.setViewportSize({ width, height: 850 })
    }
    await button('play').click()
    assert.equal(await button('play').innerText(), 'つづきから')
    if (id) {
      const range = p.locator('.classBoard input').first()
      await range.press('End')
      assert.equal(await range.inputValue(), await range.getAttribute('max'))
      if (id === 26) assert.match(await p.locator('.classBoard .frame').innerText(), /残り 0 m/)
      if (id === 28) {
        await p.locator('[aria-label="段の数"]').press('End')
        assert.match(await p.locator('.classBoard .frame').innerText(), /4 \/ 4 段/)
      }
    }
    for (const [i, step] of plan.entries()) {
      assert.ok(await p.locator('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth))
      const pick = (value) =>
        p
          .locator('.responses button')
          .filter({ hasText: new RegExp('^' + value + step.unit + '$') })
      if (!i) {
        await pick(step.choices[1]).click()
        await p.waitForSelector('.responses .retry')
      }
      await pick(step.value).click()
      await p.waitForSelector('.responses .yes')
      await button('next').click()
      if (!i) {
        await tap('close')
        await tap('study')
        await p.waitForSelector('[data-class="step1"][aria-current="step"]')
      }
    }
    await button('exit').click()
    await p.waitForSelector('dialog', { state: 'hidden' })
    await p.waitForSelector('[data-do=askAdult]')
    assert.deepEqual(errors, [])
    console.log('Classroom passed', id)
    await p.close()
  }
} finally {
  await browser?.close()
  server.close()
}
