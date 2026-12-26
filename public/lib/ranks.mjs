// A stable order for shared tapes. The keys are local indices, not provider IDs.
export const apps = [
  {name:'Spotify', short:'Spotify'},
  {name:'지니뮤직', short:'지니뮤직'},
  {name:'Melon', short:'멜론'},
  {name:'YouTube Music', short:'유튜브 뮤직'},
  {name:'FLO', short:'FLO'},
  {name:'네이버 바이브', short:'바이브'}
]
export const allPairs = apps.flatMap((_,a) => apps.slice(a+1).map((_,n) => [a,a+n+1]))
export const pairId = ([a,b]) => ''+Math.min(a,b)+Math.max(a,b)
export const validPair = p => Array.isArray(p) && p.length===2 && p[0]!==p[1] &&
  p.every(n=>Number.isInteger(n) && n>=0 && n<apps.length)

// Project only the selected services and their positions, never close a gap.
// A zero means unobserved, even when the readable part ends before rank six.
export function ranksFor(stops) {
  if (!Array.isArray(stops)) return null
  const seen=new Set(), ranks=apps.map(()=>0)
  for (const item of stops.slice(0,6)) {
    if (!item?.name || typeof item.name!=='string' || seen.has(item.name) || item.rank!==seen.size+1) break
    seen.add(item.name)
    const n=apps.findIndex(a=>a.name===item.name)
    if (n>=0) ranks[n]=item.rank
  }
  return seen.size<3 ? null : {length:seen.size, ranks}
}

export function weekRows(board) {
  const q=board?.questions?.find(q=>q.topic==='music')
  if (!q || !Array.isArray(q.lines)) return []
  return q.lines.flatMap(line=>{
    const ai=board.services[line.lane], data=ranksFor(line.stops)
    return ai && data ? [{week:board.week,version:board.version,ai,...data}] : []
  })
}

// At depth k, a response is a match exactly when the later of the two ranks
// exists and is <= k. The denominator never changes as the player turns the dial.
export function crossings(rows,pair) {
  if (!validPair(pair)) throw Error('Unknown app combination')
  const [a,b]=pair
  const samples=rows.map(row=>{
    const x=row.ranks[a], y=row.ranks[b]
    return {...row,x,y,meet:x && y ? Math.max(x,y) : 0}
  })
  const counts=Array.from({length:7},(_,depth)=>samples.filter(s=>s.meet && s.meet<=depth).length)
  const first=counts.findIndex(n=>n>0)
  const solo=pair.map(k=>rows.filter(r=>r.ranks[k]>0 && r.ranks[k]<=3).length)
  const full=Array.from({length:7},(_,depth)=>rows.filter(s=>s.length>=depth).length)
  const jumps=[4,5,6].sort((a,b)=>(counts[b]-counts[b-1])-(counts[a]-counts[a-1]))
  const jump=counts[6]>counts[3] ? jumps[0] : 3
  return {samples,counts,first,solo,full,jump,total:rows.length}
}

export function bestWitness(stats,depth,week='') {
  const rows=stats.samples.filter(r=>!week || week===r.week)
  const hits=rows.filter(s=>s.meet && s.meet<=depth)
  // Prefer an example unlocked at this depth, then the most recent answer.
  return (hits.length ? hits : rows).slice().sort((a,b)=>
    Number(b.meet===depth)-Number(a.meet===depth) ||
    Number(!!b.meet)-Number(!!a.meet) || b.week.localeCompare(a.week))[0]
}

// Hold one app fixed. Among still-unplayed alternatives, find the largest change
// in how often its top-three appearances were shared with the other app.
export function contrast(rows,pair,unplayed) {
  const current=crossings(rows,pair)
  const previous=current.counts[3], options=[]
  for (const trial of unplayed) {
    const shared=pair.find(k=>trial.includes(k))
    if (shared===undefined || pairId(pair)===pairId(trial)) continue
    const total=current.solo[pair.indexOf(shared)]
    if (!total) continue
    const other=trial.find(k=>k!==shared)
    const next=pair.map(k=>k===shared?k:other)
    const count=crossings(rows,next).counts[3]
    options.push({next,shared,total,other,previous,count,difference:Math.abs(count-previous)/total})
  }
  return options.sort((a,b)=>b.difference-a.difference || b.total-a.total)[0]
}

// Two sets with more hits than available answers must overlap.
// Use an exact-count round only when the two totals leave room to guess.
export function countChallenge({total,solo,counts}) {
  const least=solo[0]+solo[1]-total
  const most=Math.min(...solo)
  if (least<=0 || least>=most) return null
  const actual=counts[3]
  const others=Array.from({length:most-least+1},(_,k)=>least+k).filter(n=>n!==actual)
  const i=(total+solo[0]*solo[1])%others.length
  const options=[actual,others[i]]
  if (others.length>1) options.push(others[(i+Math.floor(others.length/2))%others.length])
  return {least,options:options.sort((a,b)=>a-b)}
}

export function correctGuess(answer,count) {
  return typeof answer==='boolean' ? answer===(count>0) : answer===count
}

// Count answers separately from weeks. Only opposite orders within the same
// measurement week are evidence of a split. Keep one original answer per side.
export function orderSplit(stats,depth) {
  const weeks=new Map()
  let left=0, right=0, splitWeeks=0, example=null
  for (const sample of stats.samples) {
    const {week,meet,x,y}=sample
    if (!meet || meet>depth) continue
    if (!weeks.has(week)) weeks.set(week,{week,left:null,right:null})
    const pair=weeks.get(week)
    if (x<y) {
      left++
      pair.left??=sample
    } else {
      right++
      pair.right??=sample
    }
  }
  for (const pair of weeks.values()) {
    if (!pair.left || !pair.right) continue
    splitWeeks++
    if (!example || pair.week>example.week) example=pair
  }
  return {left,right,sharedWeeks:weeks.size,splitWeeks,example}
}
