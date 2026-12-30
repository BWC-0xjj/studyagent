import { catalog } from './catalog.js'
const dayMs = 86400000
const priority = (e) => (e.independ ? 2 : 0) + (e.classroom?.revisit || e.coaching?.revisit ? 0 : 1)
export function pending(k) {
  return (k.plan?.ids || []).filter((id) => !k.log.some((e) => e.id === id && e.date >= k.plan.date))
}
export function reviewQueue(k, now = Date.now()) {
  // Schedule each source independently, but never expose the same test item twice.
  const pool = []
  for (const lesson of catalog) {
    const events = k.log.filter((e) => e.id === lesson.id)
    const latest = new Map(events.map((e) => [e.source || null, e]))
    const fresh = [2, 3, 4, 5].filter((v) => !events.some((e) => e.v === v))
    const due = [...latest.values()]
      .filter((e) => {
        if (e.held) return false
        const last = k.sources?.find((s) => s.id === e.source)?.attempts.at(-1)
        return (
          !last?.held &&
          !(
            last?.correct &&
            (last.revisedAt >= e.date || (last.method === 'recheck' && last.date >= e.date))
          )
        )
      })
      .filter((e) => now - e.date >= 2 * dayMs && now - e.date <= 7 * dayMs)
      .sort((a, b) => priority(a) - priority(b) || a.date - b.date)
    for (const last of due.slice(0, fresh.length)) {
      pool.push({
        ...lesson,
        v: fresh.shift(),
        source: last.source || null,
        rank: priority(last),
      })
    }
  }
  return pool.sort((a, b) => a.rank - b.rank).slice(0, 10)
}
