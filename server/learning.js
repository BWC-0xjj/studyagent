const { run, one } = require('./database')
const { lesson, catalog, variants } = require('../curriculum/lessons')
const day = 86400000
function check(ok, msg = '記録を保存できませんでした') {
  if (!ok) throw Error(msg)
}
function processLearning(p, k, now, records) {
  const op = p.op
  if (op === 'draft') {
    check(JSON.stringify(p.draft).length < 10000)
    if (p.draft)
      check(
        Number.isInteger(p.draft.id) &&
          catalog[p.draft.id] &&
          Number.isInteger(p.draft.v) &&
          p.draft.v >= 0 &&
          p.draft.v < variants,
      )
    const d = p.draft
    if (d) {
      if (d.source) {
        const src = one("SELECT * FROM notebook WHERE id=? AND kid=? AND status='ready'", d.source, k.id)
        check(src && src.topic === d.id && JSON.parse(src.attempts).length > 0)
      }
      const l = lesson(d.id, d.v)
      check(
        typeof d.key === 'string' && d.key.length <= 64 && Number.isInteger(d.index) && l.steps[d.index],
      )
      check(
        ['solo', 'guide', 'right', 'sum', 'adult'].includes(d.phase) &&
          Array.isArray(d.actions) &&
          d.actions.every((a) => a && typeof a.q === 'string'),
      )
      check(Number.isInteger(d.count) && d.count >= 0 && d.count <= 10)
      const previous = JSON.parse(k.draft)
      if (previous?.key === d.key) {
        check(d.id === previous.id && d.v === previous.v && d.source === previous.source)
        if (previous.first != null) check(d.first === previous.first)
        if (previous.expression != null) check(d.expression === previous.expression)
        if (previous.helped) d.helped = true
        d.held = !!previous.held
        d.start = previous.start
      } else {
        if (previous?.key)
          run('DELETE FROM discussions WHERE kid=? AND target=?', k.id, 'l.' + previous.key)
        check(
          /^[\w-]{1,64}$/.test(d.key) && !one('SELECT id FROM events WHERE kid=? AND id=?', k.id, d.key),
        )
        check(d.phase === 'solo' && !d.first && !d.expression)
        d.held = false
        d.start = now
      }
    }
    if (!d && k.draft)
      run('DELETE FROM discussions WHERE kid=? AND target=?', k.id, 'l.' + JSON.parse(k.draft).key)
    run('UPDATE kids SET draft=? WHERE id=?', JSON.stringify(p.draft), k.id)
  } else if (op === 'finish') {
    const d = JSON.parse(k.draft)
    if (d && d.key === p.key) {
      check(d.phase === 'adult' && ['no', 'yes', 'unknown'].includes(d.adult))
      const l = lesson(d.id, d.v)
      const log = records(k.id).filter((e) => e.id === d.id)
      const fresh = !log.some((e) => e.v === d.v)
      const last = log.filter((e) => (e.source || null) === (d.source || null)).at(-1)
      const elapsed = now - (last?.date || now)
      const review = d.mode === 'review' && d.v >= 2 && fresh && elapsed >= 2 * day && elapsed <= 7 * day
      const correct = d.first === l.answer && (l.id >= 3 || d.expression === l.formula)
      const independ = correct && !d.helped && d.adult === 'no' && fresh
      const result = {
        id: d.id,
        key: d.key,
        v: d.v,
        version: 1,
        source: d.source || null,
        date: now,
        mode: d.mode,
        review,
        correct,
        held: !!d.held,
        expression: d.expression,
        independ,
        fresh,
        first: d.first,
        helped: !!d.helped,
        adult: d.adult,
        actions: d.actions,
        reads: d.reads,
        seconds: Math.round((now - d.start) / 1000),
      }
      run('INSERT OR IGNORE INTO events VALUES(?,?,?)', k.id, d.key, JSON.stringify(result))
      run('UPDATE kids SET draft=NULL WHERE id=?', k.id)
    } else
      check(one('SELECT id FROM events WHERE kid=? AND id=?', k.id, p.key), '別のタブで更新されました')
  }
}
module.exports = processLearning
