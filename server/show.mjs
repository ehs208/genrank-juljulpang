import { catalog, topics } from '../public/lib/catalog.mjs'
import { unavailable } from '../public/lib/http.mjs'
import { host, isPreviousWeek, label, validWeek, versionPattern } from './source/edition.mjs'
import { digest } from './source/digest.mjs'

const order = [
  /^(?:chatgpt|gpt)/u,
  /^(?:네이버ai브리핑|naveraibriefing)/u,
  /^claude/u,
  /^gemini/u,
  /^(?:구글ai개요|googleaioverviews?)/u,
  /^(?:네이버ai탭|naveraitab)/u
]
const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0
const identity = name => name.normalize('NFKC').toLowerCase().replace(/[\s_-]+/gu, '')
const serviceOrder = name => {
  const key = identity(name)
  const i = order.findIndex(pattern => pattern.test(key))
  return i < 0 ? order.length : i
}

// A repeated identifier or visible service name makes both responses ambiguous.
function uniqueLines(lines) {
  const ids = new Set()
  const names = new Set()
  const duplicates = new Set()
  const accepted = []
  for (const line of lines) {
    if (!label(line?.id, 160) || !label(line.name, 120)) continue
    const index = serviceOrder(line.name)
    const key = index < order.length ? index : identity(line.name)
    if (ids.has(line.id)) duplicates.add('id/' + line.id)
    if (names.has(key)) duplicates.add('name/' + key)
    ids.add(line.id)
    names.add(key)
    accepted.push({ line, key })
  }
  return accepted.filter(({ line, key }) =>
    !duplicates.has('id/' + line.id) && !duplicates.has('name/' + key))
}

// The private adapter already clips each answer at the first gap, tie or repeat.
// Keep the same boundary for a reordered, independently supplied edition.
function prefix(stops) {
  if (!Array.isArray(stops)) return []
  const byRank = new Map()
  for (const stop of stops) {
    if (!Number.isSafeInteger(stop?.rank) || stop.rank < 1) return []
    if (stop.rank <= 6) byRank.set(stop.rank, byRank.has(stop.rank) ? null : stop)
  }
  const result = []
  const seen = new Set()
  for (let rank = 1; rank <= 6; rank++) {
    const stop = byRank.get(rank)
    if (typeof stop?.id !== 'string' || !stop.id.trim() || seen.has(stop.id) || !label(stop.name, 120)) break
    seen.add(stop.id)
    result.push(stop)
  }
  return result
}

function questionRows(topic, question, comparison = false) {
  if (!label(question?.text, 500) || !Array.isArray(question.lines)) return null
  const slug = catalog[topic]
  const names = new Map()
  const ids = new Map()
  const lines = []
  let rows = question.lines
  if (comparison) {
    if (!Array.isArray(question.extra)) return null
    const combined = new Map(question.extra.map(line=>[line?.id,line]))
    if (combined.size!==question.extra.length || combined.has(undefined)) return null
    rows = question.lines.map(line => combined.get(line?.id) ?? line)
    for (const [id, extra] of combined) if (!rows.some(row=>row?.id===id)) rows.push(extra)
  }
  for (const { line, key } of uniqueLines(rows)) {
    const sequence = comparison ? line.stops : prefix(line.stops)
    if (comparison && (!Array.isArray(sequence) || !sequence.every((s,i)=>
      typeof s?.id==='string' && s.id.trim() && label(s.name,120) &&
      Number.isInteger(s.rank) && s.rank>(sequence[i-1]?.rank ?? 0) && s.rank<=6 &&
      sequence.findIndex(stop=>stop.id===s.id)===i))) return null
    if (sequence.length < 2) continue
    // A label must identify one registered item throughout the question.
    // Reject the question on conflict, without silently renumbering later items.
    const stops = []
    for (const { id, name, rank } of sequence) {
      if ((names.has(name) && names.get(name) !== id) || (ids.has(id) && ids.get(id) !== name)) return null
      names.set(name, id)
      ids.set(id, name)
      stops.push({ id: digest(JSON.stringify([slug, id])).slice(0, 12), name, rank })
    }
    // All citations belong to the complete answer, including its unmatched stops.
    const domains = Array.isArray(line.domains)
      ? [...new Set(line.domains.map(host).filter(Boolean))].sort().slice(0, 20) : []
    lines.push({ key, service: line.name, domains, stops })
  }
  return { topic, slug, question: question.text, lines }
}

function playable(question) {
  if (!question || question.lines.length < 3) return false
  const items = question.lines.flatMap(line => line.stops.map(stop => stop.id))
  return new Set(items).size < items.length
}

// Never attribute several versions of one service to a single displayed label.
function lanesFor(questions) {
  const services = new Map()
  for (const { lines } of questions) for (const { key, service } of lines) {
    const lane = services.get(key) || { key, name: service, count: 0 }
    if (service !== lane.name) lane.ambiguous = true
    lane.count++
    services.set(key, lane)
  }
  return [...services.values()].filter(lane => !lane.ambiguous)
    .sort((a, b) => serviceOrder(a.name) - serviceOrder(b.name) ||
      b.count - a.count || compare(a.name, b.name)).slice(0, 6)
}

export function makeBoard(edition) {
  if (!validWeek(edition?.week) || typeof edition.version !== 'string' ||
      !versionPattern.test(edition.version) || !Array.isArray(edition.questions)) return null
  const { week, version } = edition
  const candidates = topics.map(topic => {
    const matches = edition.questions.filter(q => q?.slug === catalog[topic])
    return matches.length === 1 ? questionRows(topic, matches[0]) : null
  }).filter(playable)

  const lanes = lanesFor(candidates)
  const selected = new Set(lanes.map(lane => lane.key))
  for (const q of candidates) q.lines = q.lines.filter(line => selected.has(line.key))
  const questions = candidates.filter(playable)
  if (questions.length < 3) return null

  const used = new Set(questions.flatMap(q => q.lines.map(line => line.key)))
  const active = lanes.filter(lane => used.has(lane.key))
  const services = active.map(lane => lane.name)
  const indices = new Map(active.map((lane, i) => [lane.key, i]))
  for (const q of questions) {
    q.lines = q.lines.map(({ key, domains, stops }) => ({ lane: indices.get(key), domains, stops }))
      .sort((a, b) => a.lane - b.lane)
  }
  // Each question has a one-to-one ID and name mapping. Reissuing only the
  // upstream identifiers therefore leaves the visible challenge unchanged.
  const reference = digest(JSON.stringify([week, version, services, questions],
    (key, value) => key === 'id' ? undefined : value)).slice(0, 20)
  // Extra comparison ranks never take a spot in a puzzle or change an existing invitation.
  for (const q of questions) {
    const raw = edition.questions.find(item=>item.slug===q.slug)
    if (!raw.extra?.length) continue
    const view = questionRows(q.topic,raw,true)
    if (!view) return null
    q.answers = view.lines.filter(row=>services[indices.get(row.key)]===row.service)
      .map(({key,domains,stops})=>({lane:indices.get(key),domains,stops}))
      .sort((a,b)=>a.lane-b.lane)
  }
  return { reference, week, version, services, questions }
}

export function gameFeed(source, now = Date.now) {
  return async reference => {
    try {
      const { state, reason, edition, retryAt } = await source.read()
      if (state === 'unavailable') return unavailable(reason, retryAt, now())
      if (!['live', 'cached', 'stale'].includes(state) || !edition) return unavailable('invalid-data')
      const current = makeBoard(edition)
      if (!current) return unavailable('no-game')
      if (!reference || current.reference === reference) return { state, reason, ...current }
      const prior = source.previous?.()
      if (prior && isPreviousWeek(prior.week, edition.week)) {
        const past = makeBoard(prior)
        if (past?.reference === reference) return { state: 'archive', reason: 'previous', ...past }
      }
      return unavailable('edition-changed')
    } catch { return unavailable('invalid-data') }
  }
}
