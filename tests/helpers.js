import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { fileURLToPath } from 'node:url'
export async function launch(env = {}) {
  const child = spawn(
    process.execPath,
    [fileURLToPath(new URL('../server/index.js', import.meta.url))],
    {
      env: {
        ...process.env,
        OPENAI_API_KEY: '',
        STUDY_MODEL: '',
        STUDY_RESPONSES_URL: '',
        ...env,
        STUDY_DB: ':memory:',
        PORT: '0',
      },
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'inherit'],
    },
  )
  const [message] = await once(child.stdout, 'data')
  const url = message.toString().trim()
  return { url, close: () => child.kill() }
}
export function client(url) {
  let cookie = ''
  return async (op, fields = {}, error = false) => {
    const res = await fetch(url + '/api', {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ op, ...fields }),
    })
    if (res.headers.get('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0]
    const data = await res.json()
    if (error === res.ok)
      throw Error('Unexpected ' + res.status + ' for ' + op + ' ' + (data.error || ''))
    return data
  }
}
