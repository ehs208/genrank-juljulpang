import {solveBallot} from './ballot.mjs'

function answerCount(mask) {
  let count = 0
  for (; mask; mask &= mask - 1) count++
  return count
}

const valid = found => Array.isArray(found?.rows) && found.rows.length > 0 && found.rows.length <= 8 &&
  Number.isInteger(found.depth) && found.depth >= 1 && found.depth <= 6 &&
  Number.isInteger(found.size) && found.size >= 1 && found.size <= found.rows.length

// A bit represents one answer. The same service in two weeks gets two bits.
function places(rows, depth) {
  const items = new Map()
  for (const [i, row] of rows.entries()) {
    if (!Array.isArray(row?.stops) || !row.service) return null
    let seen = false
    for (const stop of row.stops) {
      if (!Number.isInteger(stop?.rank) || stop.rank < 1 || stop.rank > depth) continue
      const {id, rank} = stop
      if (typeof id !== 'string' || !id) return null
      if (!items.has(id)) items.set(id, {id, mask: 0, best: rank})
      const item = items.get(id)
      item.mask |= 1 << i
      item.best = Math.min(item.best, rank)
      seen = true
    }
    if (!seen) return null
  }
  return [...items.values()]
}

const services = (rows, mask) => rows.filter((_, i) => !(mask & (1 << i))).map(row => row.service)

// Every place strictly above the cutoff qualifies. Among the tied places,
// count ways to fill each number of seats and keep one witness per mask.
export function comparePopularity(found) {
  if (!valid(found) || found.choice?.pin) return null
  const {rows, depth, size} = found
  const items = places(rows, depth)
  if (!items || items.length < size) return null
  for (const item of items) item.frequency = answerCount(item.mask)
  items.sort((a, b) => b.frequency - a.frequency || a.best - b.best ||
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  const cutoff = items[size - 1].frequency
  const leaders = items.filter(item => item.frequency > cutoff)
  const seats = size - leaders.length
  const states = Array.from({length: seats + 1}, () => new Map())
  const initial = leaders.reduce((mask, item) => mask | item.mask, 0)
  states[0].set(initial, {count: 1, ids: leaders.map(item => item.id)})
  for (const item of items) {
    if (item.frequency !== cutoff) continue
    for (let k = seats; k > 0; k--) {
      for (const [mask, state] of states[k - 1]) {
        const next = mask | item.mask
        const saved = states[k].get(next)
        if (saved) saved.count += state.count
        else states[k].set(next, {count: state.count, ids: [...state.ids, item.id]})
      }
    }
  }
  let total = 0, complete = 0, minMissed = Infinity, maxMissed = 0, union = 0
  let example, missed
  for (const [mask, state] of states[seats]) {
    const missing = rows.length - answerCount(mask)
    total += state.count
    union |= mask
    if (!missing) complete += state.count
    maxMissed = Math.max(maxMissed, missing)
    if (missing < minMissed) {
      minMissed = missing
      example = state.ids
      missed = services(rows, mask)
    }
  }
  return {total, complete, minMissed, maxMissed, absent: services(rows, union), example, missed, cutoff}
}

// Compare two real lists, holding every other place and the rank limit fixed.
// A tie for the last seat can produce other lists. This is one example only.
export function tradeExample(found) {
  if (!found || found.paired || found.missing.length || found.choice.pin ||
      found.choice.local || found.choice.only || found.choice.skip.length ||
      found.choice.away || found.size<2) return null
  const pop=comparePopularity(found)
  if (!pop?.minMissed) return null
  const before=pop.example.filter(id=>!found.ids.includes(id))
  const after=found.picks.filter(p=>!pop.example.includes(p.id))
  if (before.length!==1 || after.length!==1) return null
  const old=found.active.find(p=>p.id===before[0])
  const added=after[0]
  const mentions=(row,id)=>row.stops.find(s=>s.rank<=found.depth && s.id===id)
  const shown=found.rows.flatMap(row=>{
    const hit=mentions(row,old.id)
    if (!hit) return []
    const kept=row.stops.find(s=>s.id!==added.id && found.ids.includes(s.id) && s.rank<=found.depth)
    return [{service:row.service,rank:hit.rank,other:kept?.name}]
  })
  if (!shown.length || shown.some(s=>!s.other) || shown.length<=added.hits.length) return null
  const gained=found.rows.flatMap(row=>{
    if (pop.example.some(id=>mentions(row,id))) return []
    const hit=mentions(row,added.id)
    return hit?[{service:row.service,rank:hit.rank}]:[]
  })
  if (gained.length!==pop.minMissed) return null
  return {old,added,shown,gained,choices:pop.total,fewest:pop.minMissed,most:pop.maxMissed}
}

// A minimum set can contain at most one ID with a given coverage mask.
// Merge identical masks, retaining the multiplicity for the exact count.
function coverageTable(items, rowCount, trace = false) {
  const groups = new Map()
  for (const {mask} of items) groups.set(mask, (groups.get(mask) || 0) + 1)
  const full = (1 << rowCount) - 1
  const paths = trace ? new Uint16Array(full + 1) : null
  const sizes = new Uint8Array(full + 1)
  const counts = new Float64Array(full + 1)
  counts[0] = 1
  const reached = [0]
  for (const [group, ways] of groups) {
    for (let i = reached.length - 1; i >= 0; i--) {
      const mask = reached[i]
      const next = mask | group
      if (next === mask) continue
      const size = sizes[mask] + 1
      if (!counts[next]) reached.push(next)
      if (!counts[next] || size < sizes[next]) {
        if (paths) paths[next] = mask
        sizes[next] = size
        counts[next] = counts[mask] * ways
      } else if (size === sizes[next]) {
        counts[next] += counts[mask] * ways
      }
    }
  }
  return {sizes, counts, reached, full, paths}
}

function jointMinimum(items, rowCount) {
  const {sizes, counts, full} = coverageTable(items, rowCount)
  return {size: sizes[full], count: counts[full]}
}

function weekTime(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return NaN
  const time = Date.parse(date + 'T00:00:00Z')
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === date ? time : NaN
}

const unfiltered = found => valid(found) && found.week?.question &&
  !found.choice?.only && !found.choice?.away && !found.choice?.pin && !found.choice?.local && !found.choice?.skip?.length

// As with other weekly comparisons, a change of method starts a new series.
const major = version => typeof version === 'string' && /^\d+(?:\.\d+)*$/.test(version) && version.split('.')[0]
export function sameMethod(now, older) {
  return !!now?.question && now.question === older?.question &&
    !!major(now.version) && major(now.version) === major(older.version)
}
export function sameSeries(now, older) {
  return sameMethod(now,older) && weekTime(now.week) - weekTime(older.week) === 7 * 86400000
}

const adjacent = (found, prior) => unfiltered(found) && unfiltered(prior) &&
  sameSeries(found.week, prior.week)

function jointCover(found, prior, depth) {
  const {ids} = found
  if (!Array.isArray(ids) || new Set(ids).size !== found.size || ids.length !== found.size) return null
  const rows = [...found.rows, ...prior.rows]
  const items = places(rows, depth)
  if (!items) return null
  const selected = items.reduce((mask, item) => ids.includes(item.id) ? mask | item.mask : mask, 0)
  const current = (1 << found.rows.length) - 1
  if ((selected & current) !== current) return null
  const previous = selected >> found.rows.length
  const missing = prior.rows.filter((_, i) => !(previous & (1 << i)))
  const add = missing.length ? solveBallot(missing, {limit: depth})?.ids : []
  if (!add) return null
  const {size, count} = jointMinimum(items, rows.length)
  return {size, count, add, missed: missing.map(row => row.service)}
}

export function compareWeeks(found, prior) {
  if (!adjacent(found, prior) || found.size !== prior.size || found.depth !== prior.depth) return null
  const cover = jointCover(found, prior, found.depth)
  // A joint cover of the original size is minimal for each week separately.
  return cover && {...cover, overlap: cover.size === found.size ? cover.count : 0}
}

// Last week's ballot stays as it was printed. Check every one of those
// sets against the newer answers, then compute a combined ballot at one
// shared depth. Different sizes cannot be compared by set equality.
export function bridgeWeeks(found, prior) {
  if (!adjacent(found, prior)) return null
  if (found.size === prior.size && found.depth === prior.depth) return compareWeeks(found, prior)
  const depth = Math.max(found.depth, prior.depth)
  const cover = jointCover(found, prior, depth)
  if (!cover) return null
  const buckets = oldCoverage(found, prior)
  if (!buckets) return null
  const hits = buckets.flatMap((count, i) => count ? [i] : [])
  return {...cover, depth, carry: {min: hits[0], max: hits.at(-1), all: buckets[found.rows.length]}}
}

export function oldCoverage(found, prior) {
  if (!adjacent(found, prior)) return null
  const depth = Math.max(found.depth, prior.depth)
  const before = prior.rows.map(row => ({...row, stops: row.stops.filter(s => s.rank <= prior.depth)}))
  const items = places([...before, ...found.rows], depth)
  if (!items) return null
  const cut = before.length
  const previous = (1 << cut) - 1
  // Every member of an old minimum set covered an old answer. At that
  // size, a shorter way to reach the same mask is impossible.
  const {sizes, counts, reached} = coverageTable(items.filter(x => x.mask & previous), cut + found.rows.length)
  const histogram = new Array(found.rows.length + 1).fill(0)
  for (const mask of reached) {
    if ((mask & previous) !== previous || sizes[mask] !== prior.size) continue
    histogram[answerCount(mask >> cut)] += counts[mask]
  }
  return histogram.reduce((n, count) => n + count, 0) === prior.count ? histogram : null
}

// The group may prefer a shorter ballot even if it replaces a suggestion.
// Keep the original common depth unless looking further actually saves a slot.
export function shorterBallot(found, prior, cover) {
  if (!cover?.add?.length || !adjacent(found, prior)) return null
  const rows = [...found.rows, ...prior.rows]
  const shared = Math.max(found.depth, prior.depth)
  const fixed = found.size + cover.add.length
  const deep = places(rows, 6)
  if (!deep) return null
  const min = shared === 6 ? cover.size : jointMinimum(deep, rows.length).size
  if (min >= fixed) return null
  let items, depth
  for (depth = shared; depth <= 6; depth++) {
    items = depth === 6 ? deep : places(rows, depth)
    if (depth === 6 || (depth === shared ? cover.size : jointMinimum(items, rows.length).size) === min) break
  }
  const keep = found.ids.concat(cover.add)
  const position = id => keep.includes(id) ? keep.indexOf(id) : keep.length
  items.sort((a, b) => position(a.id) - position(b.id) || answerCount(b.mask) - answerCount(a.mask) ||
    a.best - b.best || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  const {counts, full, paths} = coverageTable(items, rows.length, true)
  const ids = []
  for (let mask = full; mask; mask = paths[mask]) {
    const before = paths[mask]
    const item = items.find(candidate => (before | candidate.mask) === mask)
    if (!item || before === mask) return null
    ids.unshift(item.id)
  }
  return ids.length === min ? {depth, size: min, count: counts[full], ids} : null
}

// Can even one minimum selection from last week include a stop from this row?
export function alwaysMissing(found,prior) {
  if (!unfiltered(found) || !unfiltered(prior) || found.depth!==prior.depth) return []
  return found.rows.filter(row=>{
    const rows=[...prior.rows,row]
    const items=places(rows,prior.depth)
    return items && jointMinimum(items,rows.length).size>prior.size
  })
}

// Count the old ballots that contain this place. In a second pass,
 // give that place just one extra coverage bit, never an invented rank.
export function oneAnswerChange(found,prior,service,id) {
  if (!adjacent(found,prior) || found.depth!==prior.depth) return null
  const lane=found.rows.findIndex(row=>row.service===service)
  if (lane<0 || !found.rows[lane].stops.some(s=>s.id===id && s.rank>found.depth)) return null
  const old=places(prior.rows,prior.depth)
  const item=old?.find(s=>s.id===id)
  if (!item) return null
  item.mask|=1<<prior.rows.length
  const withPlace=jointMinimum(old,prior.rows.length+1)
  const rows=[...prior.rows,...found.rows]
  const all=places(rows,found.depth)
  if (!all) return null
  all.find(s=>s.id===id).mask|=1<<(lane+prior.rows.length)
  const together=jointMinimum(all,rows.length)
  return {included:withPlace.size===prior.size?withPlace.count:0,
    possible:together.size===prior.size?together.count:0}
}

// When a lower bound is visible in the answers, show a small certificate:
// no one place can cover two of these rows. Some minima have no such witness.
export function separateRows(rows,depth,size) {
  if (!rows.length || rows.length>16 || size<2 || size>rows.length) return []
  const stops=rows.map(r=>r.stops.filter(s=>s.rank<=depth))
  function pick(i,chosen,used) {
    if (chosen.length===size) return chosen
    for (;i<=rows.length-(size-chosen.length);i++) {
      if (!stops[i].length || stops[i].some(s=>used.has(s.id))) continue
      const witness=pick(i+1,[...chosen,{...rows[i],stops:stops[i]}],new Set([...used,...stops[i].map(s=>s.id)]))
      if (witness) return witness
    }
    return null
  }
  return pick(0,[],new Set()) || []
}

// Once a group starts editing the shared ballot, keep its two dates and
// cutoff fixed. The caller lists any answer left with no eligible islands.
export function coverChoices(rows,depth,preferred,pin='') {
  if (!Array.isArray(rows) || !rows.length || rows.length>16 ||
      !Number.isInteger(depth) || depth<1 || depth>6) return null
  const options=places(rows,depth)
  if (!options || (pin && !options.some(p=>p.id===pin))) return null
  const index=id=>preferred.includes(id)?preferred.indexOf(id):preferred.length
  options.sort((a,b)=>index(a.id)-index(b.id)||answerCount(b.mask)-answerCount(a.mask)||
    a.best-b.best||(a.id<b.id?-1:a.id>b.id?1:0))
  const rest=pin?rows.filter(row=>!row.stops.some(s=>s.id===pin&&s.rank<=depth)):rows
  if (!rest.length) return {size:1,count:1,ids:[pin],depth}
  const masks=new Map(places(rest,depth).map(x=>[x.id,x.mask]))
  const usable=options.filter(item=>masks.has(item.id)).map(item=>({id:item.id,mask:masks.get(item.id)}))
  const {sizes,counts,paths,full}=coverageTable(usable,rest.length,true)
  if (!counts[full]) return null
  const chosen=new Set(pin?[pin]:[])
  for (let mask=full;mask;mask=paths[mask]) {
    const before=paths[mask]
    const pick=usable.find(item=>(before|item.mask)===mask)
    if (!pick || before===mask) return null
    chosen.add(pick.id)
  }
  const ids=options.filter(p=>chosen.has(p.id)).map(p=>p.id)
  const size=sizes[full]+(pin?1:0)
  return ids.length===size?{size,count:counts[full],ids,depth}:null
}
