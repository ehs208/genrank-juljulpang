// Row bits index the supplied answers. Candidate bits follow display order,
// so a larger bitset breaks ties the same way on the server and in a browser.
const validId = id => typeof id === 'string' && id.trim().length > 0
const validList = ids => Array.isArray(ids) && ids.every(validId)

function collect(rows, limit, pinned, excluded) {
  const places = new Map()
  for (const [index, row] of rows.entries()) {
    if (!Array.isArray(row?.stops)) return null
    const ranks = new Set()
    const best = new Map()
    for (const stop of row.stops) {
      if (!Number.isInteger(stop?.rank)) return null
      const {id, rank} = stop
      if (rank < 1 || rank > limit) continue
      if (!validId(id) || ranks.has(rank)) return null
      ranks.add(rank)
      if (!excluded.has(id) && rank < (best.get(id) ?? Infinity)) best.set(id, rank)
    }
    if (!best.size) return null
    for (const [id, rank] of best) {
      if (!places.has(id)) places.set(id, {id, fixed: pinned.has(id), hits: []})
      places.get(id).hits.push({row: 1 << index, rank})
    }
  }
  for (const id of pinned) if (!places.has(id)) return null
  return [...places.values()]
}

function atDepth(places, depth) {
  const options = []
  for (const {id, fixed, hits} of places) {
    const seen = hits.filter(hit => hit.rank <= depth)
    if (!seen.length) {
      if (fixed) return null
      continue
    }
    const mask = seen.reduce((mask, hit) => mask | hit.row, 0)
    const best = Math.min(...seen.map(hit => hit.rank))
    options.push({id, fixed, seen, mask, best})
  }
  options.sort((a, b) => b.seen.length - a.seen.length || a.best - b.best ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  options.forEach((option, i) => { option.bit = 1n << BigInt(options.length - i - 1) })
  return options
}

// Count each ID set once even when several places share a row. Descending
// mask order prevents reuse of the place that just created a new state.
function minimum(options, full) {
  const states = Array(full + 1)
  const fixed = options.filter(option => option.fixed)
  const start = fixed.reduce((mask, option) => mask | option.mask, 0)
  const pins = fixed.reduce((bits, option) => bits | option.bit, 0n)
  states[start] = {size: fixed.length, count: 1, common: pins}
  for (const option of options) {
    if (option.fixed) continue
    for (let mask = full - 1; mask >= 0; mask--) {
      const state = states[mask]
      const next = mask | option.mask
      if (!state || next === mask) continue
      const best = states[next]
      const size = state.size + 1
      if (!best || size < best.size) {
        states[next] = {size, count: state.count, common: state.common | option.bit}
      } else if (size === best.size) {
        best.count += state.count
        best.common &= state.common | option.bit
      }
    }
  }
  return states[full]
}

// For the rank sum each row must be charged exactly once. A place may
// take any subset of its rows, leaving a better rank to another place.
// There are at most 256 row subsets, even for 48 distinct places.
function bestRanks(options, full) {
  const states = Array(full + 1)
  states[0] = {added: 0, rankSum: 0, bits: 0n}
  for (const option of options) {
    const sums = new Uint8Array(full + 1)
    for (let group = option.mask; group; group = (group - 1) & option.mask) {
      for (const hit of option.seen) if (hit.row & group) sums[group] += hit.rank
    }
    for (let mask = full - 1; mask >= 0; mask--) {
      const state = states[mask]
      if (!state) continue
      const added = state.added + (option.fixed ? 0 : 1)
      const bits = option.fixed ? state.bits : state.bits | option.bit
      const available = option.mask & ~mask
      for (let group = available; group; group = (group - 1) & available) {
        const next = mask | group
        const best = states[next]
        const rankSum = state.rankSum + sums[group]
        if (!best || added < best.added || (added === best.added &&
            (rankSum < best.rankSum || (rankSum === best.rankSum && bits > best.bits)))) {
          states[next] = {added, rankSum, bits}
        }
      }
    }
  }
  return states[full]
}

// Minimize size first, then the deepest rank needed to cover every answer
// and include every pin. Count and intersect all such sets before choosing
// one by rank sum and display order. Invalid or impossible inputs yield null.
export function solveBallot(rows, options = {}) {
  if (!Array.isArray(rows) || !rows.length || rows.length > 8 ||
      !options || typeof options !== 'object' || Array.isArray(options)) return null
  const {pinned = [], excluded = [], limit = 6} = options
  if (!Number.isInteger(limit) || limit < 1 || limit > 6 ||
      !validList(pinned) || !validList(excluded)) return null
  const places = collect(rows, limit, new Set(pinned), new Set(excluded))
  if (!places) return null

  // Removing lower ranks can only increase the minimum or lose a row.
  const full = (1 << rows.length) - 1
  let result
  for (let depth = limit; depth >= 1; depth--) {
    const choices = atDepth(places, depth)
    const cover = choices && minimum(choices, full)
    if (!cover || (result && cover.size > result.size)) break
    result = {...cover, choices, depth}
  }
  if (!result) return null
  const {size, count, common, choices, depth} = result
  const {rankSum, bits} = bestRanks(choices, full)
  const list = mask => choices.filter(option => option.bit & mask).map(option => option.id)
  // A required place can be present without being the best in any row.
  return {size, depth, count, mandatory: list(common), ids: list(bits | common), rankSum}
}
