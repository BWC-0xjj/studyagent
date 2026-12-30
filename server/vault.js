// Windows loopback companion only. Node passes binary data on stdin, never in process arguments.
const fs = require('node:fs'),
  path = require('node:path'),
  { spawnSync } = require('node:child_process')
const { randomUUID, createHash } = require('node:crypto')
const hosted = !!process.env.STUDY_FAMILY_ORIGIN || process.env.NODE_ENV === 'production'
const memory = hosted || process.env.STUDY_DB === ':memory:' || process.platform !== 'win32'
const root = path.join(
  process.env.LOCALAPPDATA || require('node:os').homedir(),
  'ManabiNoMori',
  createHash('sha256')
    .update(path.resolve(process.env.STUDY_DB || path.join(__dirname, '../data/manabi.sqlite')))
    .digest('hex')
    .slice(0, 20),
)
const cache = new Map()
function crypt(bytes, protect) {
  const command = `$ErrorActionPreference='Stop';Add-Type -AssemblyName System.Security;$s=New-Object IO.MemoryStream;[Console]::OpenStandardInput().CopyTo($s);$result=[Security.Cryptography.ProtectedData]::${protect ? 'Protect' : 'Unprotect'}($s.ToArray(),$null,[Security.Cryptography.DataProtectionScope]::CurrentUser);[Console]::OpenStandardOutput().Write($result,0,$result.Length)`
  const out = spawnSync(
    path.join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe'),
    ['-NoProfile', '-NonInteractive', '-Command', command],
    { input: bytes, windowsHide: true, timeout: 10000 },
  )
  if (out.status !== 0 || !out.stdout?.length) throw Error('Windows の資格情報を確認できません。')
  return out.stdout
}
function file(id) {
  if (!/^([a-f0-9]{10}|host)$/.test(id)) throw Error('プロフィールを確認してください。')
  return path.join(root, id + '.bin')
}
function read(id) {
  const name = file(id)
  if (!cache.has(id)) {
    const v =
      !memory && fs.existsSync(name)
        ? JSON.parse(crypt(fs.readFileSync(name), false).toString())
        : {}
    if (v.owner && v.owner !== id) throw Error('保存先が違います。')
    cache.set(id, v)
  }
  return cache.get(id)
}
function write(id, value) {
  const name = file(id)
  if (!memory) {
    if (value) {
      fs.mkdirSync(root, { recursive: true })
      const tmp = name + '.' + randomUUID()
      try {
        fs.writeFileSync(tmp, crypt(Buffer.from(JSON.stringify({ ...value, owner: id })), true), {
          flag: 'wx',
        })
        fs.renameSync(tmp, name)
      } finally {
        fs.rmSync(tmp, { force: true })
      }
    } else fs.rmSync(name, { force: true })
  }
  cache.set(id, value || {})
}
function host() {
  if (!read('host').uuid) write('host', { uuid: 'urn:uuid:' + randomUUID() })
  return read('host').uuid
}
// The picker exposes only a masked label and a session-scoped reference.
function linked() {
  const ids = memory
    ? [...cache.keys()]
    : fs.existsSync(root)
      ? fs
          .readdirSync(root)
          .filter((n) => /^[a-f0-9]{10}\.bin$/.test(n))
          .map((n) => n.slice(0, -4))
      : []
  return ids.filter((id) => id !== 'host' && read(id).registration)
}
module.exports = { hosted, read, write, host, memory, crypt, linked }
