import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
import { fixture } from './fixture.js'
const { chromium } = createRequire(import.meta.url)('playwright')
const server = await fixture(({ text }) =>
  text === '線分図を描いて'
    ? {
        beats: [
          {
            tool: 'sketch',
            amount: 0,
            note: 'A と B',
            say: '２本の矢印を合わせよう。',
            marks: [
              { kind: 'arrow', x: 20, y: 100, x2: 170, y2: 100, text: '', color: 'green' },
              { kind: 'arrow', x: 380, y: 100, x2: 170, y2: 100, text: '', color: 'orange' },
              { kind: 'label', x: 90, y: 80, x2: 0, y2: 0, text: '50 m', color: 'ink' },
            ],
          },
        ],
        ask: '１分に何メートル縮む？',
        check: 'step1',
      }
    : null,
)
let browser
try {
  browser = await chromium.launch({ channel: 'msedge', headless: true })
  const p = await browser.newPage({ viewport: { width: 375, height: 850 } })
  p.setDefaultTimeout(5000)
  const errors = []
  p.on('pageerror', (e) => errors.push(String(e)))
  p.on('console', (e) => {
    if (e.type() === 'error') console.error(e.text())
  })
  const idle = () => p.waitForFunction(() => !document.body.hasAttribute('aria-busy'))
  async function tap(key) {
    await p
      .locator('[data-do="' + key + '"]')
      .first()
      .click()
    await idle()
  }
  await p.goto(server.url)
  await tap('choose')
  await tap('enrol:6')
  await tap('account')
  await p.locator('dialog [data-do=parent]').click()
  await p.locator('[name=pin]').fill('123456')
  await p.locator('dialog [type=submit]').click()
  await tap('connections')
  assert.equal(await p.locator('dialog .gpt').count(), 1)
  await p.route('**/api', (route) =>
    route.request().postDataJSON().op === 'listModels'
      ? route.fulfill({ json: { models: ['fixture-model'] } })
      : route.continue(),
  )
  const selector = p.locator('select[name=kind]')
  await selector.selectOption('ollama')
  assert.ok(await p.locator('input[name=secret]').isHidden())
  await selector.selectOption('claude')
  await p.locator('.manualModel summary').click()
  await p.locator('input[name=model]').fill('example')
  await p.locator('input[name=secret]').fill('example-unit-token')
  assert.equal(await p.locator('input[name=model]').inputValue(), 'example')
  await p.locator('dialog button.deep').click()
  await idle()
  assert.match(await p.locator('.providerCard').innerText(), /Claude/)
  await tap('connections')
  assert.equal(await p.locator('input[name=secret]').inputValue(), '')
  await tap('unlinkAI')
  await tap('unlinkNow')
  await tap('camera:on')
  await tap('consentAI:on')
  await tap('child')
  await tap('notebook')
  await tap('wholePage')
  const sample = await p.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 600
    canvas.height = 900
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, 600, 900)
    ctx.fillStyle = 'black'
    ctx.font = '22px sans-serif'
    ctx.fillText('1. 12÷3+2=7', 30, 40)
    ctx.fillText('2. 720m / (50+70) = 6', 30, 150)
    ctx.fillText('3. ? ', 30, 280)
    return canvas.toDataURL().split(',')[1]
  })
  await p.locator('#wholePage').setInputFiles({
    name: 'test.png',
    mimeType: 'image/png',
    buffer: Buffer.from(sample, 'base64'),
  })
  await tap('scanSheet')
  assert.equal(await p.locator('fieldset').count(), 3)
  for (const box of await p
    .locator('form input[name=keep],form input[type=checkbox][required]')
    .all())
    await box.check()
  await p.locator('dialog [type=submit]').click()
  await idle()
  await p.waitForSelector('.sheet .mismatch')
  await p.locator('[data-do^="tool:"]').click()
  await p.locator('dialog .lab input').press('End')
  assert.match(await p.locator('dialog .frame').innerText(), /残り 0 m/)
  await tap('close')
  await p.locator('.sheet').filter({ hasText: '720m' }).locator('.tutorLink').click()
  await tap('ask:picture')
  await p.locator('.reply .lab input').press('End')
  await p.locator('.tutor input[name=text]').fill('どうして足すの？')
  await p.locator('[value=ai]').click()
  await idle()
  await p.waitForSelector('.live .words')
  assert.match(await p.locator('.live .words').innerText(), /縮まる距離/)
  assert.equal(server.requests.at(-1).text.format.name, 'coach')
  await p.locator('.live form input').fill('線分図を描いて')
  await p.locator('.live form .deep').click()
  await p.waitForSelector('.live [aria-label="先生の板書"]')
  await p.locator('.live .advance').click()
  assert.equal(await p.locator('.live .paper svg text').textContent(), '50 m')
  assert.equal(await p.locator('.live .paper svg path').count(), 4)
  await p.locator('.live .study').click()
  await p.waitForSelector('.studio')
  await p.locator('.tutor input[name=text]').fill('１分で何が変わるの？')
  await p.locator('[value=ai]').click()
  await idle()
  assert.match(await p.locator('.teacherTalk').innerText(), /AI先生[\s\S]*縮まる距離/)
  assert.equal(JSON.parse(server.requests.at(-1).input[0].content[0].text).board.step, 1)
  if (process.env.TEST_CLASS_VOICE) {
    await p.locator('[data-class=read]').click()
    await p.waitForFunction(
      () =>
        document.querySelector('.soundNote').textContent === '' &&
        parseFloat(document.querySelector('.track i').style.width) > 0,
    )
    await p.waitForFunction(() => document.querySelector('.track i').style.width === '100%', null, {
      timeout: 20000,
    })
    assert.equal(await p.locator('.classBoard input').inputValue(), '1')
  }
  await p.locator('.classBoard input').press('End')
  assert.match(await p.locator('.classBoard .frame').innerText(), /残り 0 m/)
  assert.ok(await p.locator('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth))
  await p.locator('[data-class=step2]').click()
  assert.match(await p.locator('.context').innerText(), /960m/)
  await p.locator('.classBoard input').press('End')
  if (process.env.TEST_CLASS_VOICE) await p.locator('.autoVoice input').check()
  await p.locator('.tutor input[name=text]').fill('今度は何が違うの？')
  await p.locator('[value=ai]').click()
  await idle()
  const context = JSON.parse(server.requests.at(-1).input[0].content[0].text)
  assert.equal(context.board.position, 8)
  assert.equal(context.board.transfer, true)
  assert.match(context.question, /960m/)
  assert.equal(context.verified, null)
  if (process.env.TEST_CLASS_VOICE) {
    await p.waitForFunction(
      () =>
        document.querySelector('.soundNote').textContent === '' &&
        parseFloat(document.querySelector('.track i').style.width) > 0,
    )
  }
  await p.locator('.switchClass').click()
  await p.waitForSelector('.thread')
  await tap('close')
  await p.locator('[data-do^="variant:"]').click()
  await p.locator('dialog [name=value]').fill('6')
  await p.locator('dialog [type=submit]').click()
  await idle()
  await tap('records')
  assert.match(await p.locator('.insight').innerText(), /ドリル\s*1問/)
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await p.goto(server.url + '/auth/callback?error=access_denied&state=invalid')
  await p.waitForSelector('dialog[open]')
  assert.equal(new URL(p.url()).search, '')
  assert.deepEqual(errors, [])
  console.log('Worksheet browser passed')
} finally {
  await browser?.close()
  server.close()
}
