// Imported only by the disposable child process in oauth-browser.js.
import { generateKeyPair, SignJWT, exportJWK } from 'jose'
import assert from 'node:assert/strict'
assert.equal(process.env.STUDY_DB, ':memory:')
const { privateKey, publicKey } = await generateKeyPair('RS256')
const issuer = 'https://auth.openai.com'
globalThis.fetch = async (url, options) => {
  const path = new URL(url).pathname
  if (path.endsWith('openid-configuration'))
    return Response.json({
      issuer,
      jwks_uri: issuer + '/keys',
      revocation_endpoint: issuer + '/revoke',
    })
  if (path === '/keys') return Response.json({ keys: [await exportJWK(publicKey)] })
  if (path.endsWith('/token')) {
    const id_token = await new SignJWT({ nonce: options.body.get('code') })
      .setProtectedHeader({ alg: 'RS256' })
      .setAudience('sample-registration')
      .setSubject('sample-user')
      .setIssuer(issuer)
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(privateKey)
    return Response.json({
      id_token,
      access_token: 'test-access',
      refresh_token: 'test-refresh',
      scope: 'openid resource.invoke chatgpt.tokens.use.direct',
      expires_in: 3600,
    })
  }
  if (path === '/v1/models' && options.headers.Authorization === 'Bearer mock-api-catalog')
    return Response.json({
      data: [{ id: 'gpt-4.1-mini' }, { id: 'gpt-5.4-mini' }, { id: 'gpt-5-mini' }],
    })
  if (path === '/v1/models' && options.headers['x-api-key']) {
    if (options.headers['x-api-key'] === 'mock-child-api-key')
      return Response.json({ data: [{ id: 'embedding-only' }, { id: 'child-model' }] })
    assert.equal(options.headers['x-api-key'], 'mock-claude-test')
    return Response.json({ data: [{ id: 'mock-model' }, { id: 'mock-model' }] })
  }
  if (path === '/v1/models')
    return Response.json({
      models: [
        { slug: 'vision-test', display_name: 'Vision test', visibility: 'list' },
        {
          slug: 'second-test',
          display_name: 'Second model with an intentionally long name for small screens',
          visibility: 'list',
        },
      ],
    })
  if (path === '/revoke') return new Response('')
  if (path === '/v1/messages') {
    assert.equal(options.headers['x-api-key'], 'mock-child-api-key')
    assert.equal(options.headers.Authorization, undefined)
    const body = JSON.parse(options.body)
    assert.equal(body.model, 'child-model')
    const result =
      body.system.includes('Connection test') ||
      JSON.stringify(body.messages).includes('Connection test')
        ? { ok: true }
        : {
            beats: [{ tool: 'board', amount: 0, note: '図', say: '子ども用の図だよ。' }],
            check: 'open',
            ask: 'どうかな？',
          }
    return Response.json({ content: [{ type: 'text', text: JSON.stringify(result) }] })
  }
  if (path === '/v1/responses') {
    assert.equal(options.headers.Authorization, 'Bearer test-access')
    const body = JSON.parse(options.body)
    assert.equal(body.model, 'vision-test')
    const lessonData =
      body.text.format.name === 'coach' ? JSON.parse(body.input[0].content[0].text) : null
    const tools = lessonData?.tools || {}
    if (lessonData?.text === 'なぜ足すの？') {
      assert.equal(lessonData.history.length, 1)
      assert.equal(lessonData.memory.summary.turns, 1)
      assert.deepEqual(lessonData.priorLessons, [])
      assert.equal(lessonData.memory.profile, undefined)
    }
    const payload = {
      type: 'response.completed',
      response: {
        status: 'completed',
        output: [
          {
            content: [
              {
                type: 'output_text',
                text: JSON.stringify(
                  {
                    probe: { ok: true },
                    coach: {
                      beats: [
                        {
                          tool: tools.pour ? 'pour' : tools.turn ? 'turn' : 'meet',
                          amount: 1,
                          marks: [],
                          say: '２人の間を見てね。',
                          note: '向かい合う',
                        },
                      ],
                      ask: '１分で何メートル縮まる？',
                      check: 'step1',
                    },
                    chat: { reply: '保護者のテスト回答' },
                    page: {
                      items: [
                        {
                          label: '1',
                          question: '4+5',
                          answer: '8',
                          unit: '',
                          values: [],
                          kind: 'calculation',
                          work: [],
                          uncertain: false,
                        },
                      ],
                    },
                  }[body.text.format.name],
                ),
              },
            ],
          },
        ],
      },
    }
    return new Response('data: ' + JSON.stringify(payload) + '\n\n')
  }
  throw Error('Unexpected request')
}
