// A position is one cursor per answer. Consumed items never change their rank.
export const position = rows => rows.map(() => 0)
export const size = rows => rows.reduce((n, row) => n + row.stops.length, 0)
export const heads = (rows, at) => rows.map((row, i) => row.stops[at[i]] ?? null)

export function linkedDomains(rows, indices) {
  const seen = new Set()
  const shared = new Set()
  for (const i of indices) {
    for (const domain of new Set(rows[i].domains)) {
      if (seen.has(domain)) shared.add(domain)
      seen.add(domain)
    }
  }
  return [...shared].sort()
}

export function take(rows, at, i) {
  const front = heads(rows, at)
  const item = front[i]
  if (!item) return null
  const lanes = []
  const next = at.map((cursor, j) => {
    if (front[j]?.id !== item.id) return cursor
    lanes.push(j)
    return cursor + 1
  })
  const shared = linkedDomains(rows, lanes)
  return {
    at: next, item, lanes, shared,
    ranks: lanes.map(j => front[j].rank),
    points: 100 * (lanes.length - 1) + (shared.length ? 10 : 0)
  }
}

// Optimize tap count, then the number of moves with a shared citation.
// Every step removes at least one item. Four rows of four have at most 625 states.
export function solver(rows) {
  const width=rows.length
  const positions=position(rows)
  let states=1
  const stride=rows.map(row=>{
    const step=states
    states*=row.stops.length+1
    return step
  })
  // In a course there are at most 16 moves. One saved tap outweighs every
  // possible citation bonus, so an integer can compare both objectives.
  const base=size(rows)+1
  const cache=new Int32Array(states).fill(-1)
  const links=new Int8Array(1<<width).fill(-1)
  const saved=[]
  function bonus(mask) {
    if (links[mask]!==-1) return links[mask]
    const lanes=[]
    for (let i=0;i<width;i++) if (mask & (1<<i)) lanes.push(i)
    return links[mask]=Number(lanes.length>1 && linkedDomains(rows,lanes).length>0)
  }
  function visit(key,choices) {
    if (!choices && cache[key]!==-1) return cache[key]
    let used=0,best=Infinity
    for (let i=0;i<width;i++) {
      if (used & (1<<i)) continue
      const item=rows[i].stops[positions[i]]
      if (!item) continue
      let mask=0,count=0,next=key
      for (let j=i;j<width;j++) {
        if (rows[j].stops[positions[j]]?.id!==item.id) continue
        mask|=1<<j
        count++
        next+=stride[j]
      }
      used|=mask
      for (let j=i;j<width;j++) if (mask & (1<<j)) positions[j]++
      const cost=base-bonus(mask)+visit(next)
      for (let j=i;j<width;j++) if (mask & (1<<j)) positions[j]--
      if (cost<best) best=cost
      if (choices) {
        const moves=Math.ceil(cost/base)
        choices.push({lane:i,count,moves,bonus:moves*base-cost})
      }
    }
    return cache[key]=best===Infinity?0:best
  }
  return (at=position(rows))=>{
    let key=0
    for (let i=0;i<width;i++) {
      positions[i]=at[i]
      key+=stride[i]*at[i]
    }
    if (saved[key]) return saved[key]
    const choices=[]
    visit(key,choices)
    choices.sort((a,b)=>a.moves-b.moves || b.bonus-a.bonus || b.count-a.count || a.lane-b.lane)
    return saved[key]={moves:choices[0]?.moves??0,bonus:choices[0]?.bonus??0,choices}
  }
}

export function initial(level) {
  return { at: position(level.rows), path: [], score: 0, links: 0, removed: 0 }
}

export function play(level, current, index) {
  if (!Number.isInteger(index) || index < 0 || index >= level.rows.length) return null
  const step = take(level.rows, current.at, index)
  if (!step) return null
  const state = {
    at: step.at, path: [...current.path, index], score: current.score + step.points,
    links: current.links + Number(step.shared.length > 0), removed: current.removed + step.lanes.length
  }
  return { state, step }
}

// Only a reproducible sequence of valid moves can restore a game or set a rival score.
export function replay(level, path) {
  if (!Array.isArray(path) || path.length > level.total) return null
  let current = initial(level)
  for (const i of path) {
    const turn = play(level, current, i)
    if (!turn) return null
    current = turn.state
  }
  return current
}

export function summarize(levels, paths) {
  if (!Array.isArray(paths) || paths.length > levels.length) return null
  const records = []
  let moves = 0, score = 0, links = 0, perfect = 0
  for (const [i, path] of paths.entries()) {
    const record = replay(levels[i], path)
    if (!record || record.removed !== levels[i].total) return null
    records.push(record)
    score += record.score
    moves += record.path.length
    links += record.links
    perfect += Number(record.path.length === levels[i].par)
  }
  return { records, moves, score, links, perfect }
}

export function finishFrom(level, solve, from, lane) {
  const sequence = []
  let run = from
  while (lane !== undefined) {
    const turn = play(level,run,lane)
    sequence.push(turn.step)
    run = turn.state
    lane = solve(run.at).choices[0]?.lane
  }
  return { ...sequence[0], sequence, path:run.path, moves:run.path.length, score:run.score }
}

// Keep the player's moves up to a decision. For each possible next tap, finish
// optimally from there. The two totals are attainable, not a promise about later taps.
export function decision(level, path) {
  const {rows} = level
  const solve = solver(rows)
  let state = initial(level), first = null
  const steps = []
  const finish = (from,lane)=>finishFrom(level,solve,from,lane)
  const opening = solve().choices[0]
  if (!opening) return null
  for (const lane of path ?? finish(state,opening.lane).path) {
    const turn = play(level,state,lane)
    if (!turn) return null
    const {choices} = solve(state.at)
    const [best] = choices
    const different = x => x.moves !== best.moves || x.bonus !== best.bonus
    const picked = choices.find(x=>turn.step.lanes.includes(x.lane))
    const missed = different(picked)
    const alternative = missed ? best : choices.find(different)
    if (alternative && (!first || missed)) {
      first = {
        i:state.path.length, prefix:state.path, prefixSteps:steps.slice(), at:state.at, missed,
        options:[finish(state,lane),finish(state,alternative.lane)]
      }
      if (missed) break
    }
    steps.push(turn.step)
    state = turn.state
  }
  return first
}

// The unit is a generated puzzle, never an AI, person or quality rating.
export function openingStudy(levels) {
  const out = {playable:levels.length, comparable:0, smaller:0, equal:0, larger:0}
  for (const level of levels) {
    const choices = level.opening ?? solver(level.rows)().choices
    const largest = Math.max(...choices.map(c=>c.count))
    const big = choices.find(c=>c.count===largest)
    const small = choices.find(c=>c.count<largest)
    if (!small) continue
    out.comparable++
    if (small.moves < big.moves) {
      out.smaller++
      out.example ??= level
    } else if (small.moves === big.moves) out.equal++
    else out.larger++
  }
  return out
}
