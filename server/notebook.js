const { solve, scalar, normalize, same, inferTopic } = require('./arithmetic')
const { one, all, run } = require('./database')
const { randomUUID } = require('node:crypto')
const { catalog } = require('../curriculum/catalog')
const day = 86400000
function ensure(cond, msg = 'この操作はできません') {
  if (!cond) throw Error(msg)
}
function list(k, adult) {
  const rows = all(
    'SELECT id,expiry,status,topic,question,answer,attempts,created FROM notebook WHERE kid=? ORDER BY created DESC',
    k.id,
  )
  return rows.map((row) => {
    row.attempts = JSON.parse(row.attempts)
    row.info = require('./worksheet').info(row.id)
    if (!adult) {
      delete row.answer
      if (row.info?.parent && !row.attempts.length) {
        delete row.info.expression
        delete row.info.lab
      }
    }
    return row
  })
}
function handle(p, k, session, now) {
  const family = session.role === 'parent',
    teacher = session.role === 'teacher'
  if (p.op === 'camera') {
    ensure(family)
    if (!p.enabled) {
      run('DELETE FROM ai_access WHERE kid=?', k.id)
      run('DELETE FROM worksheets WHERE kid=? AND preview IS NOT NULL', k.id)
    }
    run(
      'INSERT INTO preferences(kid,camera) VALUES(?,?) ON CONFLICT(kid) DO UPDATE SET camera=excluded.camera',
      k.id,
      p.enabled ? 1 : 0,
    )
    return
  }
  if (p.op === 'capture') {
    ensure(
      !teacher && one('SELECT camera FROM preferences WHERE kid=?', k.id)?.camera,
      '保護者の許可が必要です',
    )
    ensure(
      typeof p.photo === 'string' &&
        /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/=]+$/.test(p.photo) &&
        p.photo.length < 600000,
      '画像を小さくしてください',
    )
    ensure(one('SELECT count(*) AS n FROM notebook WHERE kid=?', k.id).n < 50, '体験版の上限は50問です')
    run(
      'INSERT INTO notebook(id,kid,room,photo,expiry,status,created) VALUES(?,?,?,?,?,?,?)',
      randomUUID(),
      k.id,
      k.room,
      p.photo,
      now + 7 * day,
      'pending',
      now,
    )
    return
  }
  const row = one('SELECT * FROM notebook WHERE id=?', p.source)
  ensure(
    row &&
      (teacher
        ? row.room === session.room &&
          one('SELECT room FROM kids WHERE id=?', row.kid)?.room === session.room
        : row.kid === k.id),
  )
  if (p.op === 'variant') {
    ensure(session.role === 'child')
    require('./variants').create(k, row.id, now)
    return
  }
  if (p.op === 'sourceImage')
    return {
      photo:
        row.photo ||
        one(
          'SELECT photo FROM worksheets JOIN insights ON worksheets.id=insights.sheet WHERE insights.source=?',
          row.id,
        )?.photo,
      extra: one('SELECT photo FROM supplements WHERE source=?', row.id)?.photo,
    }
  if (p.op === 'scanSource' || p.op === 'supplement') {
    ensure(session.role === 'child' && one('SELECT camera FROM preferences WHERE kid=?', k.id)?.camera)
    if (p.op === 'supplement') {
      ensure(
        typeof p.photo === 'string' &&
          /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/=]+$/.test(p.photo) &&
          p.photo.length < 600000,
      )
      run('INSERT OR REPLACE INTO supplements VALUES(?,?,?)', row.id, p.photo, now + 7 * day)
      return
    }
    return {
      source: row.id,
      extra: !!p.extra,
      photo: p.extra ? one('SELECT photo FROM supplements WHERE source=?', row.id)?.photo : row.photo,
    }
  }
  if (p.op === 'autoMark') {
    ensure(!require('./worksheet').info(row.id), 'ページの問題は問題帳から確認してください。')
    ensure(
      session.role === 'child' &&
        one('SELECT camera FROM preferences WHERE kid=?', k.id)?.camera &&
        ['pending', 'ready'].includes(row.status),
    )
    const proof = solve(p.expression)
    ensure(
      proof.steps.length && /^\d{1,10}(?:\/\d{1,10})?$/.test(proof.answer),
      'この式はまだ自動で確かめられません',
    )
    const attempts = JSON.parse(row.attempts)
    ensure(
      p.index === attempts.length && attempts.length < 100,
      '記録が更新されました。再読み込みしてください',
    )
    const value = normalize(p.value)
    scalar(value)
    const previous = row.status === 'ready'
    if (previous) {
      ensure(
        proof.expression.replaceAll(' ', '') === solve(row.question).expression.replaceAll(' ', '') &&
          same(row.answer, proof.answer),
        '元の式が違います。別の問題として登録するか、判定の見直しをしてください。',
      )
    }
    const a = {
      value,
      correct: same(value, proof.answer),
      date: now,
      method: previous ? 'recheck' : 'confirmed',
    }
    if (p.scanId) {
      const scanned = one('SELECT * FROM readings WHERE id=? AND source=?', p.scanId, row.id)
      ensure(scanned, '写真の確認画面を開き直してください')
      a.reading = { text: scanned.candidate, extra: !!scanned.extra, confidence: scanned.confidence }
      run('DELETE FROM readings WHERE id=?', p.scanId)
    }
    if (previous && attempts.length) {
      const before = attempts.at(-1)
      before.superseded = true
      a.previous = before.value
    }
    attempts.push(a)
    run(
      "UPDATE notebook SET status='ready',question=?,answer=?,topic=?,attempts=? WHERE id=?",
      proof.expression,
      proof.answer,
      previous ? row.topic : inferTopic(proof),
      JSON.stringify(attempts),
      row.id,
    )
    return
  }
  if (p.op === 'correctReference') {
    ensure(row.status === 'ready' && (teacher || (family && !row.room)))
    const answer = normalize(p.answer)
    scalar(answer)
    let proof
    try {
      proof = solve(require('./worksheet').info(row.id)?.expression || row.question)
    } catch {}
    ensure(!proof?.steps.length || same(proof.answer, answer), '計算結果と違うため更新できません')
    const attempts = JSON.parse(row.attempts)
    for (const a of attempts) {
      try {
        scalar(a.value)
      } catch {
        continue
      }
      a.previousCorrect ??= a.correct
      a.correct = same(a.value, answer)
      a.held = false
      a.revisedAt = now
      a.reason = String(p.reason || '')
        .trim()
        .slice(0, 100)
      ensure(a.reason, '理由を記入してください')
    }
    run('UPDATE notebook SET answer=?,attempts=? WHERE id=?', answer, JSON.stringify(attempts), row.id)
    return
  }
  if (p.op === 'removeSource') {
    ensure(family)
    for (const child of all('SELECT source FROM insights WHERE parent=? AND kid=?', row.id, k.id)) {
      handle({ op: 'removeSource', source: child.source }, k, session, now)
    }
    require('./worksheet').remove(row.id)
    run('DELETE FROM discussions WHERE source=?', row.id)
    run('DELETE FROM readings WHERE source=?', row.id)
    run('DELETE FROM supplements WHERE source=?', row.id)
    run('DELETE FROM notebook WHERE id=?', row.id)
    run("DELETE FROM events WHERE kid=? AND json_extract(data,'$.source')=?", k.id, row.id)
    if (JSON.parse(k.draft)?.source === row.id) run('UPDATE kids SET draft=NULL WHERE id=?', k.id)
    return
  }
  if (p.op === 'approveSource' || p.op === 'rejectSource') {
    ensure((teacher || (family && !row.room)) && row.status !== 'ready')
    if (p.op === 'rejectSource') {
      run("UPDATE notebook SET status='rejected' WHERE id=?", row.id)
      return
    }
    const question = String(p.question || '').trim(),
      answer = String(p.answer || '')
        .normalize('NFKC')
        .trim()
    ensure(
      question && question.length <= 500 && Number.isInteger(p.topic) && catalog[p.topic],
      '問題文と単元を確認してください',
    )
    ensure(/^\d{1,8}(?:\.\d{1,5}|\/[1-9]\d{0,5})?$/.test(answer), '答えは数字のみ。分数は 1/2 の形です')
    const previous = JSON.parse(row.attempts)
    if (previous.length) {
      for (const a of previous) {
        try {
          scalar(a.value)
          a.held = false
          a.correct = same(a.value, answer)
          a.revisedAt = now
          a.reason = '問題と正解を確認'
        } catch {}
      }
      run('UPDATE notebook SET attempts=? WHERE id=?', JSON.stringify(previous), row.id)
    }
    run(
      "UPDATE notebook SET question=?,answer=?,topic=?,status='ready' WHERE id=?",
      question,
      answer,
      p.topic,
      row.id,
    )
    return
  }
  if (p.op === 'original') {
    ensure(session.role === 'child' && row.status === 'ready')
    const value = String(p.value || '')
      .normalize('NFKC')
      .trim()
    ensure(
      /^\d{1,8}(?:\.\d{1,5}|\/[1-9]\d{0,5})?$/.test(value),
      '数字を入力してください。分数は 1/2 の形です',
    )
    const attempts = JSON.parse(row.attempts)
    ensure(attempts.length < 100, 'この問題の練習上限に達しました')
    attempts.push({ value, correct: same(row.answer, value), date: now })
    run('UPDATE notebook SET attempts=? WHERE id=?', JSON.stringify(attempts), row.id)
    return
  }
  ensure(false)
}
async function readLine({ photo, source, extra }) {
  const result = await require('./recognition')(photo)
  if (!result.text) return result
  const id = randomUUID()
  const saved = run(
    `INSERT INTO readings SELECT ?,id,?,?,?,? FROM notebook WHERE id=? AND
    (SELECT camera FROM preferences WHERE kid=notebook.kid)=1`,
    id,
    result.text,
    Math.round(result.confidence || 0),
    Number(extra),
    Date.now() + 30 * 60000,
    source,
  )
  if (!saved.changes) return { text: '' }
  run(
    'DELETE FROM readings WHERE source=? AND id NOT IN (SELECT id FROM readings WHERE source=? ORDER BY rowid DESC LIMIT 5)',
    source,
    source,
  )
  return { ...result, id }
}
module.exports = { list, handle, readLine }
