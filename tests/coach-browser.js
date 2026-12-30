import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
import { launch } from './helpers.js'
const { chromium } = createRequire(import.meta.url)('playwright')
const f = await launch()
let browser
try {
  const voice = !!process.env.TEST_COACH_MIC
  browser = await chromium.launch({
    channel: 'msedge',
    headless: true,
    args: voice
      ? [
          '--use-fake-ui-for-media-stream',
          '--use-fake-device-for-media-stream',
          '--use-file-for-fake-audio-capture=' + process.env.TEMP + '\\mori-spoken.wav',
        ]
      : [],
  })
  for (const [id, width] of [
    [26, 1130],
    [25, 375],
    [28, 320],
    [0, 375],
  ]) {
    const p = await browser.newPage({ viewport: { width, height: 920 } })
    const errors = []
    p.on('pageerror', (e) => errors.push(e.message))
    p.setDefaultTimeout(9000)
    await p.goto(f.url)
    async function tap(key) {
      await p
        .locator('[data-do="' + key + '"]')
        .first()
        .click()
      await p.waitForFunction(() => !document.body.hasAttribute('aria-busy'))
    }
    for (const key of ['choose', 'enrol:' + (id ? 6 : 1), 'start:' + id, 'classroom'])
      await tap(key)
    await p.waitForSelector('.live .words')
    const live = p.locator('.live')
    const answer = async (text) => {
      await live.locator('form input').fill(text)
      await live.locator('form .deep').click()
      await p.waitForFunction(
        (t) =>
          document.querySelector('.live .past').innerText.includes(t) ||
          document.querySelector('.live .past').textContent.includes(t),
        text,
      )
    }
    if (id === 26) {
      if (voice)
        await p.waitForFunction(
          () => document.querySelector('.live .scrub input').valueAsNumber > 0,
          {},
          { timeout: 15000 },
        )
      await answer('50')
      assert.match(await live.locator('.words').innerText(), /緑/)
      await answer('20')
      assert.match(await live.locator('.words').innerText(), /同じ向き/)
      await live.locator('input[type=range]').press('Home')
      await live.locator('input[type=range]').press('ArrowRight')
      assert.ok(await live.locator('.pause').isDisabled())
      await live.locator('.advance').click()
      await live.locator('.advance').click()
      assert.match(await live.locator('.prompt').innerText(), /２色/)
      if (process.env.CLASS_PREVIEW) await live.locator('.pause').click()
      if (process.env.CLASS_PREVIEW) await p.screenshot({ path: process.env.TEMP + '/coach26.png' })
      if (voice) {
        await live.locator('.mic').click()
        await p.waitForSelector('.mic.listening')
        await p.waitForTimeout(3200)
        await live.locator('.mic').click()
        await p.waitForFunction(
          () => document.querySelector('.live form input').value.length > 0,
          null,
          { timeout: 25000 },
        )
        assert.equal(await live.locator('.past p').count(), 3)
        console.log('Recognized local sample', await live.locator('form input').inputValue())
      }
      await answer('120')
      await tap('close')
      await tap('classroom')
      assert.match(await live.locator('.prompt').innerText(), /出会/)
    } else {
      await answer('わからない')
      if (id === 28 || id === 25) await live.locator('.advance').click()
      if (process.env.CLASS_PREVIEW)
        await p.screenshot({ path: process.env.TEMP + '/coach' + id + '.png' })
    }
    assert.ok(await p.locator('dialog').evaluate((e) => e.scrollWidth <= e.clientWidth))
    await live.locator('.study').click()
    await p.waitForSelector('.studio')
    assert.deepEqual(errors, [])
    console.log('Teacher classroom passed', id)
    await p.close()
  }
} finally {
  await browser?.close()
  f.close()
}
