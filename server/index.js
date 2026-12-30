const envFile = require('node:path').join(__dirname, '../.env')
if (process.env.STUDY_DB !== ':memory:' && require('node:fs').existsSync(envFile))
  process.loadEnvFile(envFile)
const api = require('./api')
const { db } = require('./database')
const fs = require('node:fs'),
  path = require('node:path'),
  http = require('node:http')
const port = Number(process.env.PORT || 4173)
const publicOrigin = process.env.STUDY_FAMILY_ORIGIN
if (
  publicOrigin &&
  (!publicOrigin.startsWith('https://') || new URL(publicOrigin).origin !== publicOrigin)
)
  throw Error('STUDY_FAMILY_ORIGIN must be an HTTPS origin without path')
const mime = {}
for (const name of [
  'index.html',
  'app.js',
  'pages/family.js',
  'learning/tutor.js',
  'learning/classroom.js',
  'learning/coach.js',
  'styles/coach.css',
  'styles/classroom.css',
  'learning/lab.js',
  'styles/lab.css',
  'styles/tutor.css',
  'pages/welcome.js',
  'pages/notebook.js',
  'pages/worksheet.js',
  'pages/connections.js',
  'styles/entry.css',
  'learning/speech.js',
  'ui/art.js',
  'ui/common.js',
  'pages/student.js',
  'pages/profile.js',
  'pages/adults.js',
  'learning/diagrams.js',
  'learning/session.js',
  'styles/base.css',
  'styles/home.css',
  'styles/learning.css',
  'styles/adults.css',
]) {
  mime['/' + name] = { html: 'text/html', js: 'text/javascript', css: 'text/css' }[
    name.split('.').pop()
  ]
}
mime['/curriculum/entrance.js'] = 'text/javascript'
mime['/curriculum/lessons.js'] = 'text/javascript'
mime['/curriculum/challenges.js'] = 'text/javascript'
mime['/curriculum/catalog.js'] = 'text/javascript'
mime['/curriculum/profile.js'] = 'text/javascript'
mime['/curriculum/review.js'] = 'text/javascript'
for (let i = 1; i <= 6; i++) mime['/curriculum/grade' + i + '.js'] = 'text/javascript'
function check(ok) {
  if (!ok) throw Error('不正なリクエスト')
}
const server = http
  .createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; media-src 'self' data:; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    )
    try {
      res.setHeader('Referrer-Policy', 'no-referrer')
      const callback = req.url.split('?')[0] === '/auth/callback'
      const file = req.url === '/' || callback ? '/index.html' : req.url
      const external = publicOrigin && req.headers.host === new URL(publicOrigin).host
      if (external) req.external = true
      check(
        external ||
          ['localhost:' + server.address().port, '127.0.0.1:' + server.address().port].includes(
            req.headers.host,
          ),
      )
      if (/^\/audio\/(?:\d{1,3}-[0-5]|class-[a-f0-9]{16})\.mp3$/.test(file)) {
        const audio = path.join(__dirname, '../web', file)
        if (!fs.existsSync(audio)) {
          res.writeHead(404)
          return res.end()
        }
        res.setHeader('Content-Type', 'audio/mpeg')
        return res.end(fs.readFileSync(audio))
      }
      if (Object.hasOwn(mime, file)) {
        res.setHeader('Content-Type', mime[file] + '; charset=utf-8')
        return res.end(
          fs.readFileSync(
            path.join(__dirname, file.startsWith('/curriculum/') ? '..' : '../web', file),
          ),
        )
      }
      if (file !== '/api') {
        res.writeHead(404)
        return res.end()
      }
      check(
        req.method === 'POST' &&
          req.headers['content-type'] === 'application/json' &&
          (!req.headers.origin ||
            req.headers.origin === (external ? publicOrigin : 'http://' + req.headers.host)),
      )
      let body = ''
      req.setEncoding('utf8')
      for await (const chunk of req) {
        body += chunk
        check(body.length <= 3000000)
      }
      const p = JSON.parse(body)
      res.setHeader('Content-Type', 'application/json')
      function transaction(completion) {
        db.exec('BEGIN IMMEDIATE')
        try {
          const result = api(req, res, p, completion)
          db.exec('COMMIT')
          return result
        } catch (e) {
          db.exec('ROLLBACK')
          throw e
        }
      }
      let result = transaction()
      if (result?.task) {
        let answer
        if (['exchange', 'revoke', 'probe', 'catalog'].includes(result.task)) {
          try {
            answer = await require('./providers').execute(result)
          } catch (e) {
            if (e.display) throw e
            if (e.name === 'TimeoutError')
              throw Error('接続がタイムアウトしました。ネットワークを確認して再試行してください。')
            if (e.cause?.code === 'ECONNREFUSED')
              throw Error('接続を拒否されました。サービスが起動しているか確認してください。')
            throw Error(
              result.task === 'exchange'
                ? 'ChatGPTの認証またはプラン利用を確認できません。連携し直すかAPIキーを選んでください。'
                : '接続テストに失敗しました。モデルID・キー・利用枠を確認してください。',
            )
          }
        } else answer = await require('./model').generate(result)
        if (res.destroyed && p.op === 'coachTurn') return
        result = transaction({ job: result, kid: result.kid, epoch: result.epoch, answer })
      }
      if (p.op === 'coachHear')
        result = await require('./voice')(Buffer.from(result.pcm, 'base64'), true, res)
      if (p.op === 'classVoice' || p.op === 'coachVoice')
        result = await require('./voice')(result.reply, false, res)
      if (p.op === 'scanSource') result = await require('./notebook').readLine(result)
      res.end(JSON.stringify(result))
    } catch (e) {
      res.writeHead(400)
      res.end(
        JSON.stringify({ error: /[ぁ-龠]/.test(e.message) ? e.message : '入力を確認してください' }),
      )
    }
  })
  .listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + server.address().port))
