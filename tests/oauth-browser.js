import { launch } from './helpers.js'
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
const { chromium } = createRequire(import.meta.url)('playwright')
const app = await launch({
  NODE_OPTIONS: '--import=' + new URL('./oauth-fixture.js', import.meta.url).href,
})
let browser
try {
  browser = await chromium.launch({ channel: 'msedge', headless: true })
  const p = await browser.newPage({ viewport: { width: 375, height: 815 } })
  p.setDefaultTimeout(7000)
  const errors = [],
    ids = []
  p.on('pageerror', (err) => errors.push(err.message))
  await p.route('https://auth.openai.com/**', async (route) => {
    const q = new URL(route.request().url()).searchParams
    ids.push(q.get('client_id'))
    const cb = new URL(q.get('redirect_uri'))
    cb.searchParams.set('code', q.get('nonce'))
    cb.searchParams.set('state', q.get('state'))
    if (q.get('client_id') === 'dynamic_agent_client')
      cb.searchParams.set('client_id', 'sample-registration')
    await route.fulfill({
      contentType: 'text/html',
      body: '<a href="' + cb.href + '">Continue</a>',
    })
  })
  const tap = async (op) =>
    p
      .locator('[data-do="' + op + '"]')
      .first()
      .click()
  await p.goto(app.url)
  for (const width of [320, 375, 768, 1280]) {
    await p.setViewportSize({ width, height: 812 })
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    for (const key of ['teacher', 'restore', 'loginGPT', 'parent', 'choose'])
      assert.ok(await p.locator('[data-do="' + key + '"]').isVisible())
  }
  await p.setViewportSize({ width: 375, height: 815 })
  await tap('teacher')
  await p.waitForSelector('dialog input[name=id]')
  await tap('close')
  await tap('choose')
  await tap('enrol:6')
  await tap('parent')
  await p.locator('input[name=pin]').fill('231456')
  await p.locator('dialog [type=submit]').click()
  const id = await p.locator('.head + p b').first().textContent()
  await tap('camera:on')
  await tap('connections')
  await tap('connectGPT')
  await p.getByText('Continue', { exact: true }).click()
  await p.waitForSelector('select[name=model]')
  assert.equal(new URL(p.url()).pathname, '/')
  const plan = p.locator('[data-form=chooseGPT]')
  const actions = plan.locator('.modelChanges')
  assert.ok(await actions.isHidden())
  for (const width of [320, 375, 768, 1280]) {
    await p.setViewportSize({ width, height: 815 })
    const buttons = p.locator('dialog .trialActions button')
    const main = await buttons.first().boundingBox()
    const sample = await buttons.last().boundingBox()
    assert.ok(sample.y - main.y - main.height >= 9 && Math.abs(sample.width - main.width) < 1)
    await plan.locator('select').selectOption('second-test')
    assert.ok((await actions.isVisible()) && (await buttons.first().isHidden()))
    assert.ok(await p.locator('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
    await actions.locator('[type=reset]').click()
    assert.equal(await plan.locator('select').inputValue(), 'vision-test')
    assert.ok(await actions.isHidden())
  }
  await p.setViewportSize({ width: 375, height: 815 })
  await p.locator('dialog [data-do=previewPicker]').click()
  const picker = p.locator('[data-form=startPreview]')
  await picker.locator('button').click()
  await p.waitForFunction(() =>
    document.querySelector('.live .past')?.textContent.includes('２人の間を見てね'),
  )
  assert.match(await p.locator('.live .mode').innerText(), /ChatGPT/)
  await p.locator('.live form input').fill('なぜ足すの？')
  await p.locator('.live form .deep').click()
  await p.waitForFunction(() => document.querySelectorAll('.live .past p').length === 2)
  await p.locator('.live .study').click()
  for (const [topic, amount] of [
    ['25', '15'],
    ['28', '90'],
  ]) {
    await picker.locator('select[name=topic]').selectOption(topic)
    await picker.locator('select[name=variant]').selectOption('1')
    await picker.locator('button').click()
    await p.locator('.live .scrub input').waitFor()
    await p.locator('.live .scrub input').fill(amount)
    assert.ok(await p.locator('.live .paper svg').count())
    assert.ok(
      await p.evaluate(
        () =>
          document.querySelector('dialog').scrollWidth <=
          document.querySelector('dialog').clientWidth + 1,
      ),
    )
    await p.locator('.live .study').click()
  }
  await tap('close')
  await tap('refresh')
  await p.waitForSelector('.parentTrial')
  await p.waitForFunction(() =>
    document.querySelector('.familyUsage')?.innerText.includes('保護者 4 回'),
  )
  await tap('connections')
  async function share() {
    const form = p.locator('[data-form=childClassroom]')
    await p.getByText('教室のモデルを設定').click()
    await form.locator('[name=kind]').selectOption('claude')
    await form.locator('[name=secret]').fill('mock-child-api-key')
    await form.locator('#providerModels').waitFor()
    assert.equal(await form.locator('[name=model]').inputValue(), 'child-model')
    assert.equal(await form.locator('#providerModels option:not([value=""])').count(), 1)
    await form.locator('[name=consent]').check()
    await form.locator('button[type=submit]').click()
    await p.waitForSelector('[data-do=stopClassroom]')
  }
  await share()
  await tap('stopClassroom')
  await p.getByText('現在は端末内の練習のみ').waitFor()
  await share()
  await tap('testCurrent')
  await p.getByText(/接続できました/).waitFor()
  await tap('testTeacher')
  await p.getByText(/AI先生の応答を確認しました/).waitFor()
  assert.match(await p.locator('.sampleTeacher').innerText(), /２人の間を見てね/)
  await tap('close')
  await tap('refresh')
  await p.waitForFunction(() =>
    document.querySelector('.familyUsage')?.innerText.includes('保護者 8 回'),
  )
  assert.match(await p.locator('.houseCards').innerText(), /0 \/ 40/)
  await tap('consentAI:on')
  await p.waitForSelector('[data-do=wholePage]')
  await tap('wholePage')
  const sample = await p.evaluate(() => document.createElement('canvas').toDataURL().split(',')[1])
  await p.locator('#wholePage').setInputFiles({
    name: 'test.png',
    mimeType: 'image/png',
    buffer: Buffer.from(sample, 'base64'),
  })
  await tap('scanSheet')
  await p.locator('[name=keep]').check()
  await p.locator('dialog input[required][type=checkbox]').check()
  await p.locator('dialog [type=submit]').click()
  await p.locator('.sheet .tutorLink').first().click()
  await p.locator('[name=text]').fill('教え方は？')
  await p.locator('[value=ai]').click()
  await p.getByText('保護者のテスト回答', { exact: false }).waitFor()
  await tap('close')
  await tap('child')
  const request = async (op, fields = {}) =>
    p.request.post(app.url + '/api', { data: { op, ...fields } })
  assert.equal((await request('childClassroom', { enabled: false })).status(), 400)
  const state = await (await request('state')).json()
  assert.equal(state.kid.ai.classroom, true)
  assert.equal((await request('startPreview', { topic: 26, variant: 0 })).status(), 400)
  assert.equal((await request('coachOpen', { preview: 'fake' })).status(), 400)
  assert.doesNotMatch(JSON.stringify(state), /mock-child-api-key|test-access/)
  const draft = { id: 26, key: 'walk', v: 0, phase: 'solo', index: 0, actions: [], count: 0 }
  await request('draft', { draft })
  await request('draft', { draft: { ...draft, helped: true, phase: 'guide' } })
  const response = await (
    await request('coachTurn', { target: 'l.walk', text: 'どうして？', seq: 0, online: true })
  ).json()
  assert.equal(response.history?.[0]?.beats[0].say, '子ども用の図だよ。', JSON.stringify(response))
  await tap('notebook')
  await p.locator('.sheet .tutorLink').first().click()
  await p.waitForSelector('dialog .thread')
  assert.doesNotMatch(await p.locator('.thread').innerText(), /保護者のテスト回答/)
  assert.equal(await p.locator('[value=ai]').count(), 0)
  await tap('close')
  await tap('account')
  await tap('logout')
  await tap('exitNow')
  await tap('familyLogin')
  await tap('studyGPT')
  await p.locator('[name=guardian]').fill(id)
  await tap('startStudyGPT')
  await p.getByText('Continue', { exact: true }).click()
  await p.locator('dialog [data-ticket]').click()
  await p.waitForSelector('[data-do=account]')
  const childSession = await (await request('state')).json()
  assert.equal(childSession.role, 'child')
  assert.equal(childSession.connections, undefined)
  await tap('account')
  await tap('logout')
  await tap('exitNow')
  await tap('restore')
  await p.locator('[name=id]').fill(id)
  await tap('restoreGPT')
  await p.getByText('Continue', { exact: true }).click()
  await p.waitForSelector('select[name=model]')
  assert.deepEqual(ids, ['dynamic_agent_client', 'sample-registration', 'sample-registration'])
  await tap('unlinkAI')
  await tap('unlinkNow')
  await p.getByText('未接続', { exact: true }).waitFor()
  // A new family must not have to know a profile ID or a PIN before OAuth.
  await tap('logout')
  await tap('exitNow')
  await tap('restore')
  await tap('restoreGPT')
  await p.getByText('Continue', { exact: true }).click()
  const setup = p.locator('[data-form=finishChatGPT]')
  await setup.locator('input[name=pin]').fill('768901')
  await setup.locator('button').click()
  await p.waitForSelector('select[name=model]')
  await tap('close')
  const fresh = await p.locator('.head + p b').first().textContent()
  assert.notEqual(fresh, id)
  await tap('logout')
  await tap('exitNow')
  await tap('loginGPT')
  await p.getByText('Continue', { exact: true }).click()
  await p.waitForSelector('select[name=model]')
  assert.equal(await p.locator('.head + p b').first().textContent(), fresh)
  assert.deepEqual(ids, [
    'dynamic_agent_client',
    'sample-registration',
    'sample-registration',
    'dynamic_agent_client',
    'sample-registration',
  ])
  await tap('unlinkAI')
  await tap('unlinkNow')
  await p.getByText('未接続', { exact: true }).waitFor()
  await tap('connections')
  await p.locator('[name=secret]').fill('mock-api-catalog')
  await p.locator('#providerModels').waitFor()
  assert.equal(await p.locator('[name=model]').inputValue(), 'gpt-5.4-mini')
  assert.match(await p.locator('.modelHint').innerText(), /0.75/)
  await p.locator('select[name=kind]').selectOption('claude')
  assert.equal(await p.locator('[name=model]').inputValue(), '')
  assert.equal(await p.locator('[name=secret]').inputValue(), '')
  await p.locator('[name=secret]').fill('mock-claude-test')
  await p.locator('[value=catalog]').click()
  await p.locator('#providerModels').selectOption('mock-model')
  assert.equal(await p.locator('[name=model]').inputValue(), 'mock-model')
  await p.locator('dialog button.deep').click()
  await p.getByText('Claude / mock-model', { exact: true }).first().waitFor()
  await tap('connections')
  assert.equal(await p.locator('[name=secret]').inputValue(), '')
  await p.locator('[value=catalog]').click()
  await p.waitForSelector('#providerModels')
  await p.locator('select[name=kind]').selectOption('gemini')
  assert.ok(await p.locator('#providerModels').isHidden())
  assert.deepEqual(errors, [])
  console.log('Mock ChatGPT link, model test, logout, family login and unlink passed')
} finally {
  await browser?.close()
  app.close()
}
