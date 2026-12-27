import { position, size, solver, take } from './game.mjs'

export const topicsKO = {
  cafe: '가성비 커피', movie: '영화 구독', ramen: '매운 라면', music: '음악 앱',
  city: '여행 도시', island: '섬 여행', novel: '웹소설', pizza: '피자'
}
export const STAGES = 7
const dimensions = [[3,3], [3,3], [3,3], [4,4], [4,4], [4,4], [4,4]]

function subsets(lines, n) {
  if (!n) return [[]]
  return lines.flatMap((line,i) => subsets(lines.slice(i + 1), n - 1).map(rest => [line, ...rest]))
}

// Keep separate API entities distinct. Skip a board if a short form and its
// longer label could look like a broken match on a small screen.
export function legible(rows) {
  const names = new Map()
  for (const { stops } of rows) for (const item of stops) {
    if (names.has(item.id)) continue
    const name = item.name.normalize('NFKC').toLowerCase()
      .replace(/\([^()]*\)/gu, '').replace(/[\p{Z}\p{S}\p{P}]/gu, '')
    const units = [...item.name].reduce((n, ch) => n + (ch.charCodeAt(0) <= 127 ? 0.56 : 1), 0)
    if (!name || units > (rows.length === 3 ? 13 : 10)) return false
    for (const other of names.values()) {
      const [a, b] = other.length <= name.length ? [other, name] : [name, other]
      if (a === b || (a.length >= 3 && (b.startsWith(a) || b.endsWith(a)))) return false
    }
    names.set(item.id, name)
  }
  return true
}

export function analyze(topic, rows, excerpt=false) {
  if (!legible(rows)) return null
  const solve = solver(rows)
  const { moves: par, bonus, choices } = solve()
  const total = size(rows)
  if (total - par < (excerpt ? 2 : 3) || par < 4) return null
  let at = position(rows)
  let decisions = 0, traps = 0, bursts = 0, peak = 0
  while (solve(at).moves) {
    const options = solve(at).choices
    const best = options[0]
    const largest = Math.max(...options.map(o => o.count))
    // A trap is a state where every largest immediate match wastes a move.
    if (options.every(o => o.count !== largest || o.moves > best.moves)) traps++
    if (options.at(-1).moves > best.moves) decisions++
    if (best.count >= 3) bursts++
    peak = Math.max(peak, best.count)
    at = take(rows, at, best.lane).at
  }
  if (!decisions || peak < 2) return null
  const bonusFork = choices.some(o => o.moves === par && o.bonus < bonus)
  const key = topic + ':' + rows.map(r => r.lane).join('') + ':' + rows[0].stops.length
  return {
    key, topic, rows, total, par, bonus, ceiling: (total - par) * 100 + bonus * 10,
    opening:choices.map(({count,moves})=>({count,moves})),
    fastStarts:choices.filter(c=>c.moves===par).map(c=>rows[c.lane].stops[0].id).sort(),
    decisions, traps, bursts, peak, bonusFork, starts: choices.length, first: choices[0].count,
    gap: choices.at(-1).moves - par
  }
}

export function hash(str) {
  let n = 0x811c9dc5
  for (let i = 0; i < str.length; i++) n = Math.imul(n ^ str.charCodeAt(i), 0x01000193)
  return n >>> 0
}

// The seed changes which AI answers are selected, never the order of their recommendations.
function* choicesFor(board) {
  for (const q of board.questions) {
    for (const [width, depth] of [[3,3], [4,3], [3,4], [4,4]]) {
      const eligible = q.lines.filter(row => row.stops.length >= depth)
      for (const group of subsets(eligible, width)) {
        const rows = group.map(row => ({ ...row, stops: row.stops.slice(0, depth) }))
        const level = analyze(q.topic, rows)
        if (level) yield level
      }
    }
  }
}

// The edge only has to establish that the same generator has at least seven
// distinct candidates from three topics. The player computes the full order.
export function canStart(board) {
  const topics=new Set()
  let count=0
  for (const q of board.questions) {
    for (const candidate of choicesFor({questions:[q]})) {
      topics.add(candidate.topic)
      count++
      if (count>=STAGES) break
    }
    if (count>=STAGES && topics.size>=3) return true
  }
  return false
}

export function candidates(board) {
  return Array.from(choicesFor(board))
}

// A player can enter a seven-stage course from a comparison. Only pick an
// existing board. Exact answers and the order of their recommendations stay intact.
// The reference fixes the pool order. The link needs only its one-based index.
export function pairedCourse(pool, topic, ids) {
  if (!Array.isArray(ids) || ids.length!==2 || !ids[0] || !ids[1] || ids[0]===ids[1]) return null
  let best = -Infinity, evidence = -1, code = null
  for (const [index,level] of pool.entries()) {
    if (level.topic !== topic) continue
    const hits = [0,0], wins = [0,0]
    for (const {stops} of level.rows) {
      const [a,b] = ids.map(id=>stops.findIndex(item=>item.id===id))
      if (a>=0) hits[0]++
      if (b>=0) hits[1]++
      if (a>=0 && b>=0) wins[Number(b<a)]++
    }
    if (!hits.every(Boolean)) continue
    // Prefer opposite orders, then one shared row, then matches across separate rows.
    const shown = wins.filter(Boolean).length
    const fit = 9*Math.min(...hits) + 3*(wins[0]+wins[1]) + Math.min(3,level.bursts) - level.par
    if (shown>evidence || (shown===evidence && fit>best)) {
      evidence = shown
      best = fit
      code = 'm'+(index+1)
    }
  }
  return code
}

function priority(level, i, mix, shape) {
  const [width, depth] = shape
  const { rows, topic, par, decisions, traps, bursts, peak, bonus, total, gap, starts, first } = level
  const fit = Math.abs(width - rows.length) + Math.abs(depth - rows[0].stops.length)
  const target = [4,5,6,8,7,9,7][i]
  const variety = total - par + bursts * 2 + Math.min(bonus, 2) * 2 - (par > total * 0.7 ? 30 : 0)
  if (mix && !i) return -70 * fit - 5 * Math.abs(par - 5) +
    3 * bursts + 3 * Math.min(1, gap) + Math.min(1, traps) * 3
  if (!i) {
    return -70 * fit - 11 * Math.abs(par - 4) + (topic === 'cafe' ? 9 : 0) +
      (first === 1 && starts === 2 && gap > 0 ? 15 : 0) + 4 * bursts + 3 * traps
  }
  const arc = i < 3 ? (starts === 2 ? 4 : 0) - Math.abs(decisions - i - 1)
    : Math.min(decisions, i + 1) * 2 + Math.min(traps, 2) * 2
  const finale = i === STAGES - 1 ? (peak === 4 ? 12 : 0) + 2 * bursts + 4 * bonus + (level.bonusFork ? 3 : 0) : 0
  if (!mix && i === 3) return -fit * 28 + (peak === 4 ? 12 : 0) + 3 * bonus - Math.abs(1 - decisions) * 4
  return variety + arc + finale + Math.min(1, gap) * 3 - 28 * fit - 2 * Math.abs(par - target)
}

// A remix varies both the services and the number of real recommendations on view.
// The default course keeps the same difficulty curve for everyone on this issue.
function shapeFor(seed, i) {
  if (!seed || i < 2 || i === STAGES - 1) return dimensions[i]
  const tall = hash(String(seed) + '/shape/' + i) % 5
  if (i < 4) return tall < 3 ? [4,3] : [3,4]
  return tall < 2 ? [3,4] : tall < 3 ? [4,3] : [4,4]
}

export function buildRun(board, seed = 0, pool = candidates(board)) {
  if (new Set(pool.map(l => l.topic)).size < 3 || pool.length < STAGES) return null
  const run = Array(STAGES)
  const used = new Set()
  // Weight topics equally before picking the opener so topics with many
  // eligible answers do not crowd out shorter lists.
  const openers = [...new Set(pool.filter(l=>l.total===9).map(l=>l.topic))]
  const custom = typeof seed === 'string'
  const selected = custom && /^s[0-7][0-9a-f]{8}$/.test(seed) ? findExcerpt(board,seed) :
    custom && /^m[1-9]\d{0,2}$/.test(seed) ? pool[Number(seed.slice(1))-1] : null
  if (custom && !selected) return null
  const opener = !custom && seed && openers.length ? openers[hash(board.reference + '/open/' + seed) % openers.length] : ''
  const last = STAGES - 1
  // Reserve a satisfying final board before allocating the middle of the run.
  for (const i of [0, last, 3, 4, 1, 2, 5]) {
    if (i===0 && selected) {
      run[i] = selected
      used.add(selected.key)
      continue
    }
    const shape = shapeFor(seed,i)
    let best = null, max = -Infinity
    for (const level of pool) {
      if (used.has(level.key) || (i===0 && opener && opener!==level.topic)) continue
      const appearances = run.filter(l => l?.topic === level.topic).length
      const repeat = [run[i - 1],run[i + 1]].some(l => l?.topic === level.topic)
      const draw = hash([board.reference, seed, i, level.key].join('/')) / 4294967296
      const score = priority(level, i, seed !== 0, shape) + draw * (seed ? 26 : 0.6) -
        (seed ? 65 : 25) * appearances - (repeat ? 50 : 0) - 4 * Math.max(0,level.decisions-6)
      if (score > max) {
        best = level
        max = score
      }
    }
    if (!best) return null
    used.add(best.key)
    run[i] = best
  }
  return run
}

// Try several reproducible runs. The chosen seed alone is enough to share the result.
export function remix(board, pool, previous, seed, random = Math.random, earlier = []) {
  const before = new Set(earlier.map(l => l.key))
  const used = new Set(previous.map(l => l.key))
  const last = new Set(previous.slice(-3).map(l => l.key))
  const begin = Math.floor(random() * 99999)
  let choice, min = Infinity
  for (let i=0; i<12; i++) {
    const number = 1 + (begin + 7919 * i) % 99999
    if (number === seed) continue
    const run = buildRun(board, number, pool)
    const overlap = run.reduce((n,l,j) => n + (used.has(l.key) ? 10 : 0) +
      (j >= 4 && last.has(l.key) ? 3 : 0) + (previous[j].key === l.key ? 1 : 0), 0)
    const penalty = overlap + (run[0].topic === previous[0].topic ? 24 : 0) +
      (run[0].topic === earlier[0]?.topic ? 12 : 0) + run.filter(l=>before.has(l.key)).length * 2
    if (penalty < min) {
      choice = number
      min = penalty
    }
    if (!min) break
  }
  return choice
}

// These openers are separate from the weekly pool. Choose three verified
// entries in their original order, retaining the published numbers including gaps.
const excerpts = new WeakMap()
function windows(q) {
  if (excerpts.has(q)) return excerpts.get(q)
  const choices = new Map()
  const answers = q.answers ?? q.lines
  const slices = answers.map(row=>{
    const {stops} = row
    const parts = stops.slice(2).map((_,start)=>({ ...row,stops:stops.slice(start,start+3) }))
    // An isolated first pair can only interact through a later shared name.
    // Keep that name's original rank instead of labelling it third.
    const shared = s=>answers.some(r=>r!==row && r.stops.some(t=>t.id===s.id))
    if (stops.length>3) {
      const later = stops.slice(3).find(shared)
      const earlier = stops.slice(0,-3).findLast(shared)
      if (later) parts.push({...row,stops:[stops[0],stops[1],later]})
      if (earlier) parts.push({...row,stops:[earlier,...stops.slice(-2)]})
    }
    return parts
  }).filter(list=>list.length)
  const seen = new Set()
  function include(rows) {
    const shape = rows.map(r=>[r.lane,r.domains,r.stops.map(s=>[s.id,s.rank,s.name])])
    const key = JSON.stringify(shape)
    if (seen.has(key)) return
    seen.add(key)
    const ids = rows.flatMap(r=>r.stops.map(s=>s.id))
    if (ids.length-new Set(ids).size<2) return
    const level = analyze(q.topic,rows,true)
    if (!level) return
    // A revised comparison-only rank must not silently change an invitation.
    const signature = hash(key).toString(16).padStart(8,'0')
    const code = 's'+Object.keys(topicsKO).indexOf(q.topic)+signature
    const connected = rows.every(r=>r.stops.some(s=>ids.indexOf(s.id)!==ids.lastIndexOf(s.id)))
    choices.set(code,choices.has(code) ? null : { ...level, excerpt:true, key:code, connected })
  }
  for (const [a,b,c] of subsets(slices,3)) for (const x of a) for (const y of b) for (const z of c) {
    if ([x,y,z].every(row=>row.stops.every((s,i)=>s.rank===i+1))) continue
    include([x,y,z])
  }
  // Two distant or non-adjacent ranks can be the only witnesses to a reversal.
  // Never invent a third name for a response that only verified two.
  for (const [one,two] of subsets(answers,2)) {
    const common = one.stops.filter(s=>two.stops.some(t=>t.id===s.id))
    for (const [a,b] of subsets(common,2)) {
      if (two.stops.find(s=>s.id===a.id).rank < two.stops.find(s=>s.id===b.id).rank) continue
      const witness = row=>{
        const belongs = s=>s.id===a.id || s.id===b.id
        const extra = row.stops.find(s=>!belongs(s))
        return { ...row,stops:row.stops.filter(s=>belongs(s)||s===extra) }
      }
      for (const other of answers) {
        if (other===one || other===two) continue
        for (const third of [other.stops.slice(0,3),other.stops.slice(-3)]) {
          include([witness(one),witness(two),{...other,stops:third}].sort((x,y)=>x.lane-y.lane))
        }
      }
    }
  }
  const result = [...choices.values()].filter(Boolean)
  excerpts.set(q,result)
  return result
}

function coverage(level, ids) {
  const hits = ids.map(id=>level.rows.filter(r=>r.stops.some(s=>s.id===id)).length)
  if (!hits.every(Boolean)) return null
  const orders = new Set()
  if (ids.length===2) for (const row of level.rows) {
    const [a,b] = ids.map(id=>row.stops.find(s=>s.id===id))
    if (a && b) orders.add(a.rank<b.rank)
  }
  return {split:orders.size===2,shared:orders.size>0,hits:hits.reduce((sum,n)=>sum+n,0)}
}

export function entryFor(board, pool, topic, ids=[]) {
  const q=board.questions.find(item=>item.topic===topic)
  if (!q || ids.length>2 || new Set(ids).size!==ids.length) return null
  let best=null, high=-Infinity
  function consider(level,code) {
    const seen=coverage(level,ids)
    if (!seen) return
    const score=Number(seen.split)*1000 + Number(seen.shared)*100 + seen.hits*4 +
      Number(level.traps>0)*5 + Number(level.gap>0)*6 + level.bursts -
      (level.connected===false?30:0) - Math.abs(level.par-5)*2 - Number(!!level.excerpt)*3
    if (score>high) {
      best={code,level,split:seen.split}
      high=score
    }
  }
  if (ids.length===2) {
    const code=pairedCourse(pool,topic,ids)
    if (code) consider(pool[Number(code.slice(1))-1],code)
  } else {
    for (const [i,level] of pool.entries()) if (level.topic===topic) consider(level,'m'+(i+1))
  }
  if (!best || (ids.length===2 && !best.split)) {
    for (const level of windows(q)) consider(level,level.key)
  }
  return best
}


function findExcerpt(board,seed) {
  const topic = Object.keys(topicsKO)[Number(seed[1])]
  const q = board.questions.find(x=>x.topic===topic)
  return q && windows(q).find(level=>level.key===seed)
}
