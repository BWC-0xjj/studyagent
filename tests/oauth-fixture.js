// Imported only by the disposable child process in oauth-browser.js.
import { generateKeyPair, SignJWT, exportJWK } from 'jose'
import assert from 'node:assert/strict'
assert.equal(process.env.STUDY_DB, ':memory:')
const { privateKey, publicKey } = await generateKeyPair('RS256')
const issuer = 'https://auth.openai.com'
globalThis.fetch = async (url, options) => {
  const path = new URL(url).pathname
  if (path.endsWith('openid-configuration'))
    return Response.json({ issuer, jwks_uri: issuer + '/keys', revocation_endpoint: issuer + '/revoke' })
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
  if (path === '/v1/models' && options.headers['x-api-key']) {
    assert.equal(options.headers['x-api-key'], 'mock-claude-test')
    return Response.json({ data: [{ id: 'mock-model' }, { id: 'mock-model' }] })
  }
  if (path === '/v1/models')
    return Response.json({
      models: [{ slug: 'vision-test', display_name: 'Vision test', visibility: 'list' }],
    })
  if (path === '/revoke') return new Response('')
  if (path === '/v1/responses') {
    assert.equal(options.headers.Authorization, 'Bearer test-access')
    const body = JSON.parse(options.body)
    assert.equal(body.model, 'vision-test')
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
