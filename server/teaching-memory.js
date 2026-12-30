const { all } = require('./database')

// Store only bounded, server-derived evidence. No model-written profile or quoted child text.
function topic(c, kit) {
  const id = c.l?.id ?? (kit.d[0] === 'lab' ? kit.d[1] : null)
  return Number.isInteger(id) ? 'lesson-' + id : null
}
function add(map, key, result) {
  const row = (map[key] ??= { matches: 0, misses: 0 })
  row[result === 'match' ? 'matches' : 'misses']++
  row.last = result
}
function record(state, skill, previous, observation, result, plan, text, kit) {
  const m = (state.memory ??= { skill, turns: 0, checks: {}, methods: {}, demonstrated: {}, signals: {} })
  m.turns++
  for (const b of plan.beats) m.demonstrated[b.tool] = (m.demonstrated[b.tool] || 0) + 1
  if (observation) m.lastView = observation
  if (result === 'open') return
  const check = previous.check
  add(m.checks, check, result)
  // Attribute an outcome only to an observed tool, never guess which scene the child saw.
  if (observation) add(m.methods, observation.tool === 'board' ? 'board' : 'visual', result)
  if (kit.tools.meet && check === 'step1' && Number(kit.values.step1) !== kit.values.difference &&
      /^\d+(?:m|メートル)?$/.test(text.normalize('NFKC')) &&
      parseInt(text.normalize('NFKC'), 10) === kit.values.difference && result === 'different')
    m.signals.differenceInsteadOfSum = (m.signals.differenceInsteadOfSum || 0) + 1
  if (kit.tools.salt && check === 'add' && result === 'different')
    m.signals.saltChange = (m.signals.saltChange || 0) + 1
  if (kit.tools.stack && check === 'height' && result === 'different')
    m.signals.layerCount = (m.signals.layerCount || 0) + 1
}
function recall(kid, target, skill) {
  const rows = all(
    `SELECT json_extract(d.data,'$.coach.memory') AS memory
       FROM discussions d LEFT JOIN events e ON e.kid=d.kid AND e.id=substr(d.target,3) AND d.target LIKE 'l.%'
       LEFT JOIN notebook n ON n.kid=d.kid AND n.id=d.source AND d.target LIKE 'n.%'
      WHERE d.kid=? AND d.target<>? AND d.target NOT LIKE 'parent.%'
        AND ((n.status='ready' AND NOT COALESCE(json_extract(n.attempts,
          '$['||substr(d.target,length(n.id)+4)||'].held'),0))
          OR (e.id IS NOT NULL AND NOT COALESCE(json_extract(e.data,'$.held'),0)))
        AND json_extract(d.data,'$.coach.memory.turns')>0
      ORDER BY d.rowid DESC LIMIT 60`, kid, target)
  const knowledge = { skill, sessions: 0, checks: {}, signals: {} }
  const profile = {}
  for (const row of rows) {
    const m = JSON.parse(row.memory)
    for (const [method, stats] of Object.entries(m.methods)) {
      const p = (profile[method] ??= { sessions: 0, matches: 0, misses: 0 })
      p.sessions++
      p.matches += stats.matches
      p.misses += stats.misses
    }
    if (!skill || m.skill !== skill) continue
    knowledge.sessions++
    for (const [key, stats] of Object.entries(m.checks)) {
      const k = (knowledge.checks[key] ??= { matches: 0, misses: 0, last: stats.last })
      k.matches += stats.matches
      k.misses += stats.misses
    }
    for (const [key, count] of Object.entries(m.signals))
      knowledge.signals[key] = (knowledge.signals[key] || 0) + count
  }
  for (const key of Object.keys(profile)) if (profile[key].sessions < 2) delete profile[key]
  return { knowledge, profile }
}
// Conservative UTF-8 byte budget, independent of provider tokenizers. Keep newest whole turns.
function pack(data, state, recalled, budget = 10500) {
  data.memory = { summary: state.memory || null, ...recalled }
  data.history = []
  const size = () => Buffer.byteLength(JSON.stringify(data))
  for (const m of state.history.filter((x) => x.online).slice(-8).reverse()) {
    const { text, beats, ask, check } = m
    data.history.unshift({ text, beats, ask, check })
    if (size() > budget) {
      data.history.shift()
      break
    }
  }
  if (size() > budget) data.memory.profile = {}
  if (size() > budget) data.memory.knowledge = null
  if (size() > budget) throw Error('問題が長すぎます。短くして試してね。')
  return data
}
module.exports = { topic, record, recall, pack }
