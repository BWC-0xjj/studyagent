const vault = require('./vault')
const chatgpt = require('./chatgpt')
const catalog = {
  openai: ['OpenAI', 'https://api.openai.com/v1/responses'],
  claude: ['Claude', 'https://api.anthropic.com/v1/messages'],
  gemini: ['Gemini', 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions'],
  deepseek: ['DeepSeek', 'https://api.deepseek.com/chat/completions'],
  ollama: ['Ollama', 'http://127.0.0.1:11434/v1/chat/completions'],
  studio: ['LM Studio', 'http://127.0.0.1:1234/v1/chat/completions'],
  chatgpt: ['ChatGPT', 'https://api.openai.com/v1/responses'],
}
function setup({ kind, model, secret }) {
  if (typeof secret === 'string') secret = secret.trim()
  if (typeof model === 'string') model = model.trim()
  if (
    typeof kind !== 'string' ||
    !Object.hasOwn(catalog, kind) ||
    kind === 'chatgpt' ||
    typeof model !== 'string' ||
    !/^[\w][\w.:/-]{0,119}$/.test(model)
  )
    throw Error('サービスとモデルIDを確認してください。')
  const local = ['ollama', 'studio'].includes(kind)
  if (!local && (typeof secret !== 'string' || !/^[-a-zA-Z0-9_.+=~:/]{10,1024}$/.test(secret)))
    throw Error('API キーを確認してください。')
  return { kind, model, secret: local ? undefined : secret }
}
function describe(id) {
  const { active, registration, models, tokens, child } = vault.read(id)
  return {
    classroom: child ? name(child) : '',
    kind: active?.kind,
    model: active?.model,
    linked: !!registration,
    models: tokens ? models : [],
    memory: vault.memory,
    choices: Object.entries(catalog)
      .filter(([k]) => k !== 'chatgpt')
      .map(([id, [label]]) => ({ id, label })),
  }
}
function name(active) {
  return catalog[active.kind][0] + ' / ' + active.model
}
function checkStatus(response) {
  if (!response.ok) {
    const message = {
      400: 'モデルIDまたはJSONへの対応を確認してください。',
      401: '認証できません。API キーまたは連携の期限を確認してください。',
      403: 'このアカウントには利用権限がありません。',
      404: 'モデルが見つかりません。モデルIDを確認してください。',
      429: '利用上限に達しました。時間をおいて再試行してください。',
    }[response.status]
    throw Object.assign(Error(message || 'サービスに接続できません。時間をおいてお試しください。'), {
      display: true,
    })
  }
}
async function listModels(config) {
  const { kind, secret } = config
  const base = catalog[kind][1]
  const url = base.replace(/(responses|messages|chat\/completions)$/, 'models')
  const headers =
    kind === 'claude'
      ? { 'x-api-key': secret, 'anthropic-version': '2023-06-01' }
      : secret
        ? { Authorization: 'Bearer ' + secret }
        : {}
  const response = await fetch(url, { headers, redirect: 'error', signal: AbortSignal.timeout(15000) })
  checkStatus(response)
  const data = await response.json()
  const models = Array.isArray(data.data)
    ? data.data
        .map((m) => m?.id)
        .filter((id) => typeof id === 'string' && /^[\w][\w.:/-]{0,119}$/.test(id) && id !== secret)
    : []
  if (!models.length)
    throw Object.assign(Error('利用可能なモデルを取得できません。モデル ID を直接入力してください。'), {
      display: true,
    })
  return [...new Set(models)].slice(0, 500)
}
async function request(active, body, id) {
  const { kind, model, secret } = active
  const [, url] = catalog[kind]
  const oauth = kind === 'chatgpt',
    claude = kind === 'claude'
  const key = oauth ? await chatgpt.access(id) : secret
  const headers = { 'Content-Type': 'application/json' }
  if (claude) Object.assign(headers, { 'x-api-key': key, 'anthropic-version': '2023-06-01' })
  else if (key) headers.Authorization = 'Bearer ' + key
  let payload = { ...body, model, stream: oauth }
  const native = oauth || kind === 'openai'
  if (!native) {
    const input = body.input[0].content[0],
      image = input.type === 'input_image'
    if (image && kind === 'deepseek')
      throw Error('この設定は文字での質問専用です。画像対応モデルを選んでください。')
    const system =
      body.instructions +
      '\nJSON only. Match this JSON schema exactly: ' +
      JSON.stringify(body.text.format.schema)
    const content = image
      ? [
          claude
            ? {
                type: 'image',
                source: {
                  type: 'base64',
                  media_type: 'image/jpeg',
                  data: input.image_url.split(',')[1],
                },
              }
            : { type: 'image_url', image_url: { url: input.image_url } },
          { type: 'text', text: '問題を読み取ってください。' },
        ]
      : input.text
    const messages = [{ role: 'user', content }]
    payload = {
      model,
      max_tokens: body.max_output_tokens,
      ...(claude
        ? { system, messages }
        : {
            messages: [{ role: 'system', content: system }, ...messages],
            response_format: { type: 'json_object' },
          }),
    }
  }
  const response = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(60000),
    redirect: 'error',
  })
  checkStatus(response)
  const data = oauth ? await chatgpt.stream(response) : await response.json()
  if (native) return data
  const text = claude
    ? data.content.find((x) => x.type === 'text').text
    : data.choices[0].message.content
  return { status: 'completed', output: [{ content: [{ type: 'output_text', text }] }] }
}
async function execute(job) {
  if (job.task === 'catalog') return listModels(job.config)
  if (job.task === 'exchange') return chatgpt.exchange(job.pending)
  if (job.task === 'revoke') return chatgpt.revoke(job.entry)
  const response = await request(
    job.config,
    {
      store: false,
      instructions: 'Return only JSON with ok set to true.',
      input: [{ role: 'user', content: [{ type: 'input_text', text: 'Connection test' }] }],
      max_output_tokens: 500,
      text: {
        format: {
          type: 'json_schema',
          name: 'probe',
          strict: true,
          schema: {
            type: 'object',
            properties: { ok: { type: 'boolean' } },
            required: ['ok'],
            additionalProperties: false,
          },
        },
      },
    },
    job.kid,
  )
  if (
    response.status !== 'completed' ||
    JSON.parse(
      response.output.flatMap((x) => x.content || []).find((x) => x.type === 'output_text').text,
    ).ok !== true
  )
    throw Error('JSONの応答を確認できません。')
  return true
}
module.exports = { setup, describe, name, request, execute }
