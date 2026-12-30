const { one, all, run } = require('./database')
const { randomInt, randomBytes } = require('node:crypto')
const accounts = require('./accounts')
const qr = require('qrcode-generator')
let invalidCodes = []
const token = (n = 16) => randomBytes(n).toString('hex')
const member = (id) => one('SELECT * FROM family_members WHERE kid=?', id)
const owner = (id) => member(id)?.owner
const check = (ok, msg = '家族の設定を確認してください。') => {
  if (!ok) throw Error(msg)
}
function revoke(home) {
  const owner = accounts.byHome(home).id
  run("UPDATE family_members SET grantId='', epoch=? WHERE owner=?", token(), owner)
}
function list(id) {
  const model = require('./model')
  const day = new Date(Date.now() + 32400000).toISOString().slice(0, 10)
  return all(
    `SELECT f.kid AS id, f.name, f.daily, f.pin IS NOT NULL AS ready,
    p.schoolGrade AS grade, COALESCE(u.count,0) AS used,
    (SELECT COUNT(*) FROM sessions s WHERE s.kid=f.kid AND s.role='child') AS devices,
    (SELECT COUNT(*) FROM events e WHERE e.kid=f.kid) AS lessons
    FROM family_members f JOIN kids k ON f.kid=k.id LEFT JOIN preferences p ON p.kid=f.kid
    LEFT JOIN ai_usage u ON u.kid=f.kid AND u.day=?
    WHERE f.owner=? ORDER BY f.rowid`,
    day,
    id,
  ).map((m) => ({ ...m, ...model.permissions(m.id) }))
}
function kick(id) {
  run("DELETE FROM sessions WHERE kid=? AND role!='parent'", id)
  run('DELETE FROM family_codes WHERE kid=?', id)
}
function handle({ p, k, adult, now, login, pinHash, verify, origin, view, kid }) {
  const parent = accounts.forKid(k.id)
  const id = parent?.id
  const valid = (x) => typeof x === 'string' && /^[a-f0-9]{10}$/.test(x)
  const name = () => {
    check(
      typeof p.name === 'string' &&
        p.name.trim() &&
        p.name.length <= 24 &&
        !/[\x00-\x1f]/.test(p.name),
    )
    return p.name.trim()
  }
  if (p.op === 'familyLogin') {
    const pairing = p.code != null
    if (pairing) {
      invalidCodes = invalidCodes.filter((t) => now - t < 60000)
      check(invalidCodes.length < 30, '１分後にお試しください。')
    }
    const code =
      pairing && typeof p.code === 'string' && /^\d{6}$/.test(p.code)
        ? one('SELECT kid FROM family_codes WHERE code=? AND expires>?', p.code, now)
        : null
    if (pairing && !code) invalidCodes.push(now)
    const dest = pairing ? code?.kid : p.id
    check(valid(dest), 'ID・招待コード・暗証番号を確認してください。')
    const m = member(dest)
    verify(p.pin, 'child:' + dest, m?.pin)
    if (pairing) run('DELETE FROM family_codes WHERE kid=?', dest)
    login(dest, 'child')
    return
  }
  check(adult && parent, '保護者としてログインしてください。')
  if (p.op === 'familyLimit') {
    check(Number.isInteger(p.daily) && p.daily >= 1 && p.daily <= 400)
    run('UPDATE parents SET daily=? WHERE id=?', p.daily, id)
    return
  }
  function childPin(dest) {
    check(pinHash(p.pin, parent.salt) !== parent.pass, '保護者とは別の暗証番号にしてください。')
    return pinHash(p.pin, 'child:' + dest)
  }
  if (p.op === 'familyAdd') {
    const dest = token(5)
    const hash = childPin(dest)
    check(Number.isInteger(p.grade) && p.grade >= 1 && p.grade <= 6)
    run('INSERT INTO kids(id,grade) VALUES(?,?)', dest, p.grade)
    run('INSERT INTO preferences(kid,schoolGrade) VALUES(?,?)', dest, p.grade)
    run(
      "INSERT INTO family_members(kid,owner,name,pin,grantId) VALUES(?,?,?,?,'')",
      dest,
      id,
      name(),
      hash,
    )
    return
  }
  const m = valid(p.id) && member(p.id)
  check(m && m.owner === id)
  const dest = m.kid
  switch (p.op) {
    case 'familyEdit':
      if (p.pin) {
        run('UPDATE family_members SET pin=? WHERE kid=?', childPin(dest), dest)
        kick(dest)
      }
      run('UPDATE family_members SET name=? WHERE kid=?', name(), dest)
      break
    case 'familySelect':
      login(dest, 'parent')
      break
    case 'familyChild':
      login(dest, 'child')
      break
    case 'familyReport':
      return { report: view(kid(dest), false) }
    case 'familyKick':
      kick(dest)
      break
    case 'familyRelease':
      check(dest !== parent.home && p.confirm === true)
      verify(p.original, parent.salt, parent.pass)
      check(
        p.pin !== p.original && pinHash(p.pin, 'child:' + dest) !== m.pin,
        '新しい保護者用の暗証番号を設定してください。',
      )
      kick(dest)
      run('DELETE FROM family_members WHERE kid=?', dest)
      run('DELETE FROM ai_scopes WHERE kid=?', dest)
      run('DELETE FROM ai_access WHERE kid=?', dest)
      run('DELETE FROM sessions WHERE kid=?', dest)
      const salt = token()
      return { released: accounts.create(dest, pinHash(p.pin, salt), salt).id }
    case 'familyGrant': {
      check(
        typeof p.enabled === 'boolean' &&
          Number.isInteger(p.daily) &&
          p.daily >= 1 &&
          p.daily <= 40,
      )
      const source = require('./model').familySource(parent.home)
      check(
        !p.enabled || (source && p.provider === source),
        'AI 接続設定で教室用のモデルを選んでください。',
      )
      const scopes = ['chat', 'photo', 'voice', 'memory'].map((s) =>
        Number(
          p.enabled && (p[s] === true || (p[s] === undefined && (s === 'voice' || s === 'memory'))),
        ),
      )
      run('INSERT OR REPLACE INTO ai_scopes VALUES(?,?,?,?,?)', dest, ...scopes)
      run('DELETE FROM worksheets WHERE kid=? AND preview IS NOT NULL', dest)
      if (!p.enabled && !require('./model').status(dest).adultOnly) {
        run('DELETE FROM ai_access WHERE kid=?', dest)
        run('DELETE FROM worksheets WHERE kid=? AND preview IS NOT NULL', dest)
      }
      run(
        'UPDATE family_members SET grantId=?,daily=?,epoch=? WHERE kid=?',
        p.enabled ? source : '',
        p.daily,
        token(),
        dest,
      )
      break
    }
    case 'familyInvite': {
      check(m.pin, '先に子ども用の暗証番号を設定してください。')
      const previous = one('SELECT code FROM family_codes WHERE kid=?', dest)
      run('DELETE FROM family_codes WHERE kid=? OR expires<=?', dest, now)
      let code
      do {
        code = String(randomInt(100000, 1000000))
      } while (code === previous?.code || one('SELECT 1 FROM family_codes WHERE code=?', code))
      const expires = now + 10 * 60000
      run('INSERT INTO family_codes VALUES(?,?,?)', code, dest, expires)
      const q = qr(0, 'M')
      q.addData(origin + '/#pair=' + code)
      q.make()
      return { code, expires, image: q.createDataURL(6, 24), local: origin.startsWith('http:') }
    }
    default:
      check(false)
  }
}
module.exports = { owner, member, revoke, list, handle }
