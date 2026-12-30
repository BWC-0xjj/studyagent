const { one, all, run } = require('./database')
const { randomBytes, createHash, timingSafeEqual } = require('node:crypto')
const token = (n) => randomBytes(n).toString('hex')
const byId = (id) => one('SELECT * FROM parents WHERE id=?', id)
const forKid = (kid) =>
  one('SELECT p.* FROM parents p JOIN family_members f ON p.id=f.owner WHERE f.kid=?', kid)
const byHome = (home) => one('SELECT * FROM parents WHERE home=?', home)
function create(home, pass, salt) {
  const id = token(5)
  run('INSERT INTO parents(id,home,pass,salt) VALUES(?,?,?,?)', id, home, pass, salt)
  run("INSERT INTO family_members(kid,owner,name) VALUES(?,?,'お子さま 1')", home, id)
  return byId(id)
}
const digest = (value) => createHash('sha256').update(value).digest()
function recovery(p) {
  const code = token(16)
  run('UPDATE parents SET recovery=? WHERE id=?', digest(code).toString('hex'), p.id)
  return code
}
function recover(p, data, hash) {
  if (
    !p?.recovery ||
    typeof data.code !== 'string' ||
    !timingSafeEqual(digest(data.code), Buffer.from(p.recovery, 'hex'))
  )
    throw Error('保護者 ID と復旧コードを確認してください。')
  const salt = token(16)
  const pass = hash(data.pin, salt)
  if (
    all('SELECT kid,pin FROM family_members WHERE owner=? AND pin IS NOT NULL', p.id).some(
      (m) => hash(data.pin, 'child:' + m.kid) === m.pin,
    )
  )
    throw Error('子どもとは別の番号を設定してください。')
  run('UPDATE parents SET pass=?,salt=?,recovery=NULL WHERE id=?', pass, salt, p.id)
  run(
    'DELETE FROM sessions WHERE parent=? OR kid IN (SELECT kid FROM family_members WHERE owner=?)',
    p.id,
    p.id,
  )
  run('DELETE FROM family_codes WHERE kid IN (SELECT kid FROM family_members WHERE owner=?)', p.id)
}
module.exports = { create, byId, forKid, byHome, recovery, recover }
