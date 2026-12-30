import { createRequire } from 'node:module'
import { launch } from './helpers.js'
import { lesson, catalog } from '../curriculum/lessons.js'
import assert from 'node:assert/strict'
const { chromium } = createRequire(import.meta.url)('playwright')
const server = await launch()
let browser
try {
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge', headless: true })
  const p = await browser.newPage()
  const errors = []
  p.setDefaultTimeout(4000)
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (e) => {
    if (e.type() === 'error') errors.push(e.text())
  })
  const click = async (a) => {
    await p
      .locator('[data-do="' + a + '"]')
      .first()
      .click()
    await p.waitForFunction(() => !document.body.hasAttribute('aria-busy'))
  }
  const fit = async () =>
    assert.ok(
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'horizontal overflow',
    )
  await p.goto(server.url)
  await click('choose')
  await click('enrol:1')
  await p.waitForSelector('.hero')
  for (const width of [320, 390, 768, 960, 1366]) {
    await p.setViewportSize({ width, height: 850 })
    await fit()
  }
  for (const { id, grade } of catalog) {
    const l = lesson(id)
    await p.setViewportSize({ width: id % 2 ? 375 : 1024, height: 900 })
    await click('grade:' + grade)
    await fit()
    await click('start:' + id)
    if (id === 0) {
      const voice = p.waitForResponse((r) => r.url().endsWith('/audio/0-0.mp3'))
      await click('read')
      assert.equal((await voice).status(), 200)
      await click('silence')
    }
    await click('hint')
    if (id === 0) {
      await click('home')
      await p.reload()
      await click('resume')
    }
    for (const s of l.steps) {
      await fit()
      if (await p.locator('#measure').count()) await p.locator('#measure').press('ArrowLeft')
      if (await p.locator('.lab input').count()) {
        const slider = p.locator('.lab input')
        await slider.press('Home')
        const start = await p.locator('.frame').innerHTML()
        await slider.press('End')
        assert.notEqual(await p.locator('.frame').innerHTML(), start)
        await p.locator('.play').click()
        await p.waitForFunction(() => document.querySelector('.play').textContent === '停止')
        await p.locator('.play').click()
      }
      if (id === 16 && s.diagram[2]) {
        await click('reshape')
        await click('reshape')
      }
      await click('answer:' + s.value)
      if (s.diagram[0] === 'move') {
        for (let i = 0; i < s.diagram[2]; i++) await click('move:1')
        await click('moved')
      }
    }
    await click('askAdult')
    await click('adult:no')
    await p.waitForSelector('.finish')
    assert.match(await p.locator('.finish').innerText(), /サポートあり/)
    await click('home')
    console.log('OK', l.title)
  }
  await click('records')
  assert.equal(await p.locator('details').count(), catalog.length)
  await click('account')
  await p.locator('dialog [data-do=parent]').click()
  await p.locator('input[name=pin]').fill('123456')
  await p.locator('[type=submit]').click()
  await p.waitForSelector('.metrics')
  await fit()
  await click('child')
  await click('teacher')
  await click('create')
  await p.locator('input[name=pin]').fill('123456')
  await p.locator('[type=submit]').click()
  await click('invite')
  await p.waitForSelector('aside b')
  const code = await p.locator('aside b').first().textContent()
  const q = await browser.newPage({ viewport: { width: 390, height: 850 } })
  q.on('pageerror', (e) => errors.push(e.message))
  q.setDefaultTimeout(4000)
  await q.goto(server.url)
  await q.locator('[data-do=parent]').click()
  await q.locator('input[name=pin]').fill('987654')
  await q.locator('[type=submit]').click()
  const parentId = await q.locator('.head + p b').first().textContent()
  await q.locator('[name=code]').fill(code)
  await q.locator('[name=consent]').check()
  await q.locator('form[data-form=join] button').click()
  await q.waitForSelector('[data-do=photo]')
  await click('refresh')
  await p.locator('[data-do^="assign:"]').click()
  await p.locator('input[name=ids]').first().check()
  await p.locator('[name=due]').fill('2027-02-02T18:00')
  await p.locator('dialog [type=submit]').click()
  await p.waitForSelector('.pupil .tag')
  await p.waitForFunction(() => !document.body.hasAttribute('aria-busy'))
  await q.locator('.profile [data-do=child]').click()
  await q.locator('[data-do="enrol:1"]').click()
  await q.waitForSelector('.panel [data-do="start:0"]')
  await q.locator('.hero button').click()
  for (const action of ['answer:8−3', 'answer:5', 'askAdult', 'adult:no']) {
    await q.locator('[data-do="' + action + '"]').click()
  }
  await q.waitForSelector('.finish')
  await click('refresh')
  assert.match(await p.locator('.pupil').innerText(), /初回正解/)
  // Photograph a synthetic exercise, approve it from the teacher account and practise a related topic.
  const tap = async (a) => {
    await q
      .locator('[data-do="' + a + '"]')
      .first()
      .click()
    await q.waitForFunction(() => !document.body.hasAttribute('aria-busy'))
  }
  await tap('home')
  await q.locator('footer [data-do=parent]').click()
  await q.locator('dialog input[name=id]').fill(parentId)
  await q.locator('input[name=pin]').fill('987654')
  await q.locator('dialog [type=submit]').click()
  await tap('camera:on')
  await q.locator('.profile [data-do=child]').click()
  await tap('notebook')
  await tap('capture')
  const image = await q.evaluate(() => {
    const cv = document.createElement('canvas')
    cv.width = 840
    cv.height = 560
    const ctx = cv.getContext('2d')
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, 840, 560)
    ctx.fillStyle = 'black'
    ctx.font = 'bold 56px sans-serif'
    ctx.fillText('9 + 1 = ?', 160, 220)
    return cv.toDataURL().split(',')[1]
  })
  await q
    .locator('#sample')
    .setInputFiles({ name: 'sample.png', mimeType: 'image/png', buffer: Buffer.from(image, 'base64') })
  await tap('sendCapture')
  await click('refresh')
  await p.locator('[data-do^="checkSource:"]').click()
  await p.locator('textarea').fill('9 + 1 = ?')
  await p.locator('input[name=answer]').fill('10')
  await p.locator('[name=topic]').selectOption('1')
  await p.locator('dialog [type=submit]').click()
  await p.waitForSelector('dialog', { state: 'hidden' })
  await tap('notebook')
  await q.locator('[data-do^="solve:"]').click()
  await q.locator('input[name=value]').fill('10')
  await q.locator('dialog [type=submit]').click()
  await q.locator('[data-do^="similar:"]').click()
  await tap('answer:4＋3')
  await tap('answer:7')
  await tap('askAdult')
  await tap('adult:no')
  await tap('home')
  await tap('notebook')
  await q.waitForSelector('.sheet details')
  await tap('home')
  await tap('grade:6')
  await tap('start:23')
  await q.locator('.numeric [name=value]').fill('120')
  await q.locator('.numeric button').click()
  await q.waitForSelector('[data-do=explain]')
  await q.locator('.lesson .tutorLink').click()
  await q.locator('.switchClass').click()
  await q.waitForSelector('.classBoard .diagram')
  await q.locator('[data-class=next]').click()
  await q.waitForSelector('.teacherTalk')
  await q.locator('.switchClass').click()
  await tap('ask:picture')
  await q.waitForSelector('.reply .diagram')
  await tap('ask:challenge')
  await tap('close')
  await tap('home')
  await tap('notebook')
  await tap('capture')
  const jpeg = await q.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 840
    c.height = 560
    const ctx = c.getContext('2d')
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, 840, 560)
    ctx.fillStyle = 'black'
    ctx.font = 'bold 56px sans-serif'
    ctx.fillText('9 + 1 = 11', 160, 220)
    return c.toDataURL().split(',')[1]
  })
  await q
    .locator('#sample')
    .setInputFiles({ name: 'line.png', mimeType: 'image/png', buffer: Buffer.from(jpeg, 'base64') })
  q.setDefaultTimeout(12000)
  await tap('sendScan')
  assert.equal(await q.locator('[name=expression]').inputValue(), '9+1')
  assert.equal(await q.locator('dialog [name=value]').inputValue(), '11')
  await q.locator('.confirm input').check()
  await q.locator('.reading button[type=submit]').click()
  await q.waitForSelector('.reply')
  await tap('ask:challenge')
  assert.match(await q.locator('.reply').last().innerText(), /10/)
  await tap('ask:picture')
  await q.waitForSelector('.parts')
  await q.locator('.tutor input').fill('5+5=10')
  await q.locator('.tutor button[type=submit]').click()
  await q.waitForFunction(() => document.querySelector('.thread').innerText.includes('答えの数は同じ'))
  await tap('ask:hold')
  await q.waitForSelector('.context .tag')
  await tap('close')
  assert.match(await q.locator('.sheet').first().innerText(), /保留/)
  assert.match(await q.locator('.sheet').first().textContent(), /9\+1=11/)
  assert.deepEqual(errors, [])
  console.log('Browser checks passed')
} finally {
  await browser?.close()
  server.close()
}
