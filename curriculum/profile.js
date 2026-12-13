import { catalog } from './catalog.js'
// Recompute on every read. A corrected verdict, hold or deletion affects the next report.
export function profile(k, now = Date.now()) {
  const groups = new Map(),
    counts = { pending: 0, redo: 0, variants: 0, photos: 0, work: 0, first: 0, right: 0 }
  const recent = (date) => date <= now && date > now - 7 * 86400000
  function add(id, correct, independent, review, miss) {
    const skill = catalog[id]?.skill || '計算式'
    const g = groups.get(skill) || { skill, id, total: 0, right: 0, independent: 0, review: 0, miss: '' }
    g.total++
    counts.first++
    if (correct) {
      g.right++
      counts.right++
    }
    if (independent) g.independent++
    if (review && independent) g.review++
    if (miss) g.miss = miss
    groups.set(skill, g)
  }
  for (const e of k.log) {
    if (!recent(e.date)) continue
    if (e.held) {
      counts.pending++
      continue
    }
    if (!e.fresh || e.first == null) continue
    const miss = e.actions?.find((x) => x.a === 'ヒント')
    add(e.id, e.correct, e.independ, e.review, miss?.q)
  }
  for (const s of k.sources) {
    const attempts = s.attempts.filter((a) => !a.superseded)
    const first = attempts[0],
      last = attempts.at(-1)
    if (s.status !== 'ready' || last?.held) {
      if (recent(last?.date || s.created)) counts.pending++
      continue
    }
    if (!first) continue
    if (recent(last.date) && !first.correct && last.correct && first !== last) counts.redo++
    if (first.held || typeof first.correct !== 'boolean' || !recent(first.date)) continue
    if (s.info?.parent) counts.variants++
    else counts.photos++
    const mismatch = s.info?.work?.find((x) => x.mismatch)
    if (mismatch) counts.work++
    add(s.topic, first.correct, false, false, mismatch ? '途中式　' + mismatch.line : '')
  }
  const topics = [...groups.values()].sort(
    (a, b) => b.total - b.right - (a.total - a.right) || a.review - b.review || b.total - a.total,
  )
  return { counts, topics }
}
