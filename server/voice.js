const { execFile } = require('node:child_process')
const { existsSync } = require('node:fs')
const { join } = require('node:path')
const python =
  process.env.STUDY_VOICE_PYTHON ||
  (process.env.LOCALAPPDATA &&
    join(process.env.LOCALAPPDATA, 'ManabiNoMori', 'voice', 'Scripts', 'python.exe'))
let ready = Promise.resolve(),
  queued = 0

// Pass a server-selected reply or bounded microphone PCM to an isolated offline process.
module.exports = async function voice(reply, listen = false, response) {
  if (queued >= 4 || !python || !existsSync(python)) return {}
  let release
  const previous = ready
  ready = new Promise((resolve) => {
    release = resolve
  })
  queued++
  try {
    await previous
    if (response?.destroyed) return {}
    return await new Promise((resolve) => {
      const child = execFile(
        python,
        ['-I', join(__dirname, listen ? '../scripts/listen.py' : '../scripts/voice.py')],
        {
          timeout: 15000,
          maxBuffer: 2500000,
          encoding: 'buffer',
          windowsHide: true,
          env: {
            SystemRoot: process.env.SystemRoot,
            TEMP: process.env.TEMP,
            TMP: process.env.TMP,
            PATH: process.env.PATH,
            LOCALAPPDATA: process.env.LOCALAPPDATA,
            USERPROFILE: process.env.USERPROFILE,
          },
        },
        (error, output) =>
          resolve(
            !error && output.length
              ? listen
                ? { text: output.toString('utf8').slice(0, 180) }
                : { mp3: output.toString('base64') }
              : {},
          ),
      )
      const cancel = () => child.kill()
      response?.once('close', cancel)
      child.once('exit', () => response?.off('close', cancel))
      child.stdin.on('error', () => {})
      child.stdin.end(reply)
    })
  } finally {
    queued--
    release()
  }
}
