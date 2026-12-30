import { createRequire } from 'node:module'
import jsQR from 'jsqr'
import { fixture } from './fixture.js'
import assert from 'node:assert/strict'
const { chromium } = createRequire(import.meta.url)('playwright')
const f = await fixture()
const browser = await chromium.launch({ channel: 'msedge', headless: true })
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 840 } })
  const device = await browser.newPage({ viewport: { width: 375, height: 812 } })
  const errors = []
  for (const page of [p, device]) {
    page.on('pageerror', (e) => errors.push(e.message))
    page.setDefaultTimeout(4500)
  }
  const tap = (op, page = p) =>
    page
      .locator('[data-do="' + op + '"]')
      .first()
      .click()
  const fill = (name, val, page = p) => page.locator('dialog [name=' + name + ']').fill(val)
  const submit = (page = p) => page.locator('dialog [type=submit]').click()
  await p.goto(f.url)
  // A direct signup has no school grade yet. It must never show the guest landing page.
  await tap('parent')
  await fill('pin', '345678')
  await submit()
  await p.locator('.houseName').filter({ hasText: '学年未設定' }).waitFor()
  await p.locator('[data-do^="familyChild:"]').first().click()
  await p.waitForSelector('h1')
  console.log('After child switch:', await p.locator('h1').innerText())
  await p.locator('.teacherStatus').waitFor()
  assert.equal(await p.locator('.welcome').count(), 0)
  await tap('enrol:4')
  await p.locator('[data-do="grade:4"][aria-pressed="true"]').waitFor()
  await p.reload()
  await p.locator('[data-do="grade:4"][aria-pressed="true"]').waitFor()
  await tap('account')
  await tap('logout')
  await tap('exitNow')
  await tap('choose')
  await tap('enrol:6')
  await tap('parent')
  await fill('pin', '123456')
  await submit()
  await tap('familyAdd')
  await fill('name', 'そら')
  await fill('pin', '234567')
  await submit()
  const manage = p.locator('[data-do^="familyInvite:"]')
  await manage.waitFor()
  const id = (await manage.getAttribute('data-do')).split(':')[1]
  await tap('familyGrant:' + id)
  await p.locator('dialog [name=enabled]').check()
  await fill('daily', '12')
  await submit()
  await manage.waitFor()
  await tap('close')
  assert.match(await p.locator('.house').innerText(), /0 \/ 12/)
  if (process.env.PREVIEW) await p.screenshot({ path: process.env.PREVIEW })
  for (const width of [320, 390, 1024]) {
    await p.setViewportSize({ width, height: 850 })
    assert.ok(
      await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      'overflow ' + width,
    )
  }
  await tap('familySelect:' + id)
  await p.locator('.activeKid').filter({ hasText: 'そら' }).waitFor()
  assert.match(await p.locator('.head + p').innerText(), /保護者 ID/)
  await tap('familyManage:' + id)
  await tap('familyInvite:' + id)
  const code = await p.locator('.pairBox b').innerText()
  assert.ok(await p.locator('.pairBox img').evaluate((i) => i.naturalWidth > 100))
  const pixels = await p.locator('.pairBox img').evaluate((img) => {
    const c = document.createElement('canvas')
    c.width = img.naturalWidth
    c.height = img.naturalHeight
    const ctx = c.getContext('2d')
    ctx.drawImage(img, 0, 0)
    return {
      width: c.width,
      height: c.height,
      data: Array.from(ctx.getImageData(0, 0, c.width, c.height).data),
    }
  })
  const qr = jsQR(new Uint8ClampedArray(pixels.data), pixels.width, pixels.height)
  assert.equal(qr.data, f.url + '/#pair=' + code)
  await device.goto(qr.data)
  await device.locator('dialog [name=code]').waitFor()
  assert.equal(await device.locator('dialog [name=code]').inputValue(), code)
  assert.equal(new URL(device.url()).hash, '')
  await fill('pin', '234567', device)
  await submit(device)
  await tap('account', device)
  assert.match(await device.locator('dialog').innerText(), /そら/)
  await tap('logout', device)
  await tap('exitNow', device)
  await tap('familyLogin', device)
  await fill('id', id, device)
  await fill('pin', '234567', device)
  await submit(device)
  await tap('account', device)
  assert.match(await device.locator('dialog').innerText(), /そら/)
  await tap('close')
  await tap('familyChild:' + id)
  await p.locator('.teacherStatus').filter({ hasText: 'そら' }).waitFor()
  assert.equal(await p.locator('.welcome, .gradeChoices').count(), 0)
  await p.reload()
  await p.locator('.teacherStatus').filter({ hasText: 'そら' }).waitFor()
  assert.deepEqual(errors, [])
  console.log('Family settings, mobile pairing and independent child login passed')
} finally {
  await browser.close()
  f.close()
}
