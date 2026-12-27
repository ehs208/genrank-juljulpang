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

// Show part of the observed list before the guess. Never show enough
// to determine a majority, even if all visible marks are for one app.
export function leadPreview(rows) {
  const n=Math.min(3,Math.floor((rows.length-1)/2))
  return n>0?rows.slice(-n):[]
}

// Sample only the last measurement. When it is the only measurement,
// show one answer. Keep at least two possible totals in the question.
export function countPreview(rows,choices) {
  const last=rows.at(-1)?.week
  const recent=rows.filter(r=>r.week===last)
  const n=recent.length===rows.length?1:recent.length
  if (!n || n>=rows.length) return ''
  const part=recent.slice(-n)
  const count=part.filter(s=>s.x>0 && s.x<=3 && s.y>0 && s.y<=3).length
  const remaining=rows.length-n
  if (choices.filter(v=>v>=count && v<=count+remaining).length<2) return ''
  if (n===1) return `${part[0].ai}의 답 하나만 보면 둘 다 3위 안에 ${count?'들었어요.':'들진 않았어요.'}`
  return `${last.slice(5).replace('-','.')} 측정만 보면 ${n}개 중 ${count}개에 함께 나왔어요.`
}

// Two sets with more hits than available answers must overlap.
// After the guess, explain the count with one subtraction.
// If both sets coincide, the result already contains the complete story.
export function countClue(names,solo,both) {
  const pick=[0,1].filter(i=>solo[i]>both).sort((a,b)=>solo[a]-solo[b])[0]
  if (pick==null) return ''
  const used=solo[pick]
  return `${names[pick]} 등장 ${used}번. 그중 ${names[1-pick]} 없이 나온 건 ${used-both}번이에요.`
}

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

// The measurement used two Gemini models for one service. Keep the model on
// each original row and group it only for the service count and the filter.
export function sourceService(name) {
  if (name==='Gemini 3.6 Flash' || name==='Gemini 3.5 Flash-Lite') return 'Gemini'
  return name
}

function firstCounts(rows) {
  const left=rows.filter(row=>row.x<row.y).length
  return [left,rows.length-left]
}

// Each row has the same weight here. Dates describe the full measurement
// window, including weeks with no usable pair. No missing rank receives a vote.
export function compareMethods(rows,samples) {
  const close=row=>Math.abs(row.x-row.y)===1
  const score=list=>({near:firstCounts(list.filter(close)),chosen:firstCounts(list)})
  const margin=([a,b])=>Math.sign(a-b)
  const group=row=>row.version.split('.')[0]
  const periods=Array.from(new Set(samples.map(group)),version=>{
    const dates=samples.filter(row=>group(row)===version).map(row=>row.week).sort()
    return {version,first:dates[0],last:dates.at(-1),...score(rows.filter(row=>group(row)===version))}
  })
  const total=score(rows)
  const combinedOnly=periods.length>1 && margin(total.near)*margin(total.chosen)===-1 &&
    periods.every(v=>margin(v.near)*margin(v.chosen)===1)
  const by=new Map()
  for (const row of rows) {
    const name=sourceService(row.ai)
    if (!by.has(name)) by.set(name,[])
    by.get(name).push(row)
  }
  // Show the largest group of additional answers first, even if
  // leaving it out makes no difference to the leader.
  const services=Array.from(by,([name,list])=>({
    name,count:list.length,extra:list.filter(row=>!close(row)).length,
    ...score(rows.filter(row=>sourceService(row.ai)!==name))
  })).sort((a,b)=>b.extra-a.extra || b.count-a.count)
  return {periods,total,services,combinedOnly}
}

// A pair is adjacent only in the original list. A third app, including
// one outside the six players, must never disappear from between them.
export function neighbors(stats,pair) {
  const shared=stats.samples.filter(row=>row.meet>0)
  const together=shared.filter(row=>Math.abs(row.x-row.y)===1)
  const close=firstCounts(together), all=firstCounts(shared)
  if (close[0]===close[1] || !close[0] || !close[1] || together.length<3) return null
  // Try the most frequent single intervening app we can name. Never infer a
  // third name from a gap, or pick one based on how it affects the winner.
  const gaps=shared.filter(s=>Math.abs(s.x-s.y)===2)
  const between=s=>s.ranks.indexOf(Math.min(s.x,s.y)+1)
  const bridge=apps.map((_,id)=>({id,rows:gaps.filter(s=>between(s)===id)}))
    .sort((a,b)=>b.rows.length-a.rows.length)[0]
  let skip=null
  if (bridge.rows.length>=2 && together.length+bridge.rows.length<shared.length) {
    const rows=shared.filter(s=>together.includes(s) || bridge.rows.includes(s))
    skip={id:bridge.id,extra:bridge.rows,rows,counts:firstCounts(rows)}
  }
  return {shared,together,close,all,skip,leader:pair[Number(close[1]>close[0])]}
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
