// Use only two adjacent measurements of the same question. The comparison is
// descriptive. Even with the same model names a minor version may have changed.
import {allPairs,apps,pairId,validPair} from './ranks.mjs'
import {recordTape} from './tapesound.mjs'
import {hash} from './levels.mjs'

export function alignWeeks(now,past) {
  if (!now?.weekly || !past?.weekly || now.slug!==past.slug || now.question!==past.question ||
      Date.parse(now.last)-Date.parse(past.last)!==7*86400000) return null
  const a=past.rows[0]?.version, b=now.rows[0]?.version
  if (!a || !b || a.split('.')[0]!==b.split('.')[0]) return null
  const valid=side=>new Set(side.rows.map(r=>r.ai)).size===side.rows.length &&
    side.rows.every(r=>r.week===side.last && r.version===side.rows[0].version &&
      typeof r.ai==='string' && r.ai.trim() && Number.isInteger(r.length) && r.length>=3 && r.length<=6 &&
      r.ranks.length===apps.length && r.ranks.every(n=>Number.isInteger(n) && n>=0 && n<=r.length) &&
      new Set(r.ranks.filter(Boolean)).size===r.ranks.filter(Boolean).length)
  if(!valid(now) || !valid(past)) return null
  const rows=now.rows.flatMap(current=>{
    const old=past.rows.find(r=>r.ai===current.ai)
    return old?[[old,current]]:[]
  })
  return rows.length ? {rows,complete:rows.length===now.rows.length && rows.length===past.rows.length,days:[past.last,now.last],versions:[a,b]} : null
}

// Include a short prior track with the matching home page. It is already
// projected to six ranks per AI and does not need another API request.
export function priorTrack(now,past) {
  if(!alignWeeks(now,past))return ''
  return JSON.stringify([now.reference,past.last,past.rows[0].version,
    past.rows.map(({ai,length,ranks})=>[ai,length,...ranks])])
}

export function restoreTrack(now,text) {
  if(!now || !text || text.length>8192)return null
  try {
    const [ref,week,version,data]=JSON.parse(text)
    if(ref!==now.reference || !/^\d{4}-\d\d-\d\d$/.test(week) ||
       !/^\d{1,4}(?:\.\d{1,4}){1,3}$/.test(version))return null
    const rows=data.map(([ai,length,...ranks])=>({week,version,ai,length,ranks}))
    return alignWeeks(now,{...now,rows,first:week,last:week})
  } catch {return null}
}

const positions=(row,pair,depth)=>pair.map(k=>row.ranks[k]<=depth?row.ranks[k]:0)
const changed=notes=>notes[0].some((n,i)=>n!==notes[1][i])

export function weekDelta(weeks,pair,depth) {
  if(!weeks || !validPair(pair) || !Number.isInteger(depth) || depth<2 || depth>6)return null
  const rows=weeks.rows.filter(sides=>sides.every(r=>r.length>=depth)).map(sides=>{
    const notes=sides.map(r=>positions(r,pair,depth))
    return {ai:sides[0].ai,notes,changed:changed(notes)}
  })
  const hits=[0,1].map(t=>rows.filter(r=>r.notes[t].every(Boolean)).length)
  return {rows,hits,changed:rows.filter(r=>r.changed).length}
}

// Use a real change from the last pair. Prefer a sound on both dates.
export function lastChange(weeks,pair) {
  const changes=weekDelta(weeks,pair,3)?.rows.filter(r=>r.changed)
  return changes?.find(r=>r.notes.every(notes=>notes.some(Boolean))) || changes?.[0] || null
}

// A fair round needs one changed beat and at least one unchanged, audible beat.
// With only two usable answers, leave out the third instead of inventing it.
// No rearranging an AI's answer or synthesizing decoys to make a round.
export function beatDeck(weeks,focus) {
  if(!weeks || !validPair(focus))return []
  const rest=allPairs.filter(p=>pairId(p)!==pairId(focus))
  const cards=[]
  for (const pair of [focus,...rest]) {
    const delta=weekDelta(weeks,pair,3)
    const audible=r=>r.notes.every(ns=>ns.some(Boolean))
    const same=delta.rows.filter(r=>!r.changed && audible(r))
    const changes=delta.rows.filter(r=>r.changed && audible(r))
    if(!same.length || !changes.length)continue
    const seed=Number(weeks.days[1].replaceAll('-',''))+Number(pairId(pair))
    const slots=[same[seed%same.length]]
    if (same.length>1) slots.push(same[(seed+1)%same.length])
    slots.push(changes[seed%changes.length])
    cards.push({weeks,pair,slots,delta})
  }
  // Spread the correct positions evenly within each size. The dates and
  // unordered app IDs keep a round reproducible after a reload or a swap.
  const draw=card=>hash([pairId(card.pair),...weeks.days,'beat'].join('/'))
  for (const size of [2,3]) {
    const group=cards.filter(c=>c.slots.length===size)
    group.sort((a,b)=>draw(a)-draw(b) || Number(pairId(a.pair))-Number(pairId(b.pair)))
    group.forEach((card,i)=>{
      card.at=i%size
      const changed=card.slots.pop()
      card.slots.splice(card.at,0,changed)
    })
  }
  return cards
}

// If both editions used the same listeners and the count stayed the same,
// stake the new turn on an audible change. Preserve a recorded count wager.
export function listeningPairs(weeks,deck) {
  return new Set(weeks?.complete ? deck.filter(({delta:{hits}})=>hits[0]===hits[1]).map(c=>pairId(c.pair)) : [])
}

export function listeningTurn(m,pair=m.pair) {
  const key=pairId(pair)
  return !!(m.side.weekly && !m.gift && m.listening?.has(key) && m.saved.get(key)==null)
}

// Keep the same instruments, pitches and relative loudness on both takes.
export function beatRecording(card) {
  const n=card.slots.length
  return twoTakes(card.weeks,card.slots,3,n===2?1:.72,2.6,5)
}

// Isolate one model so a change in pitch or a rest can be heard directly.
export function answerRecording(weeks,row,depth) {
  return twoTakes(weeks,[row],depth,.8,1,2)
}

function twoTakes(weeks,slots,depth,beat,spacing,duration) {
  const parts=weeks.days.map((week,t)=>recordTape(slots.map(row=>{
    const [x,y]=row.notes[t]
    return {week,ai:row.ai,x,y}
  }),depth,{beat}))
  const rate=parts[0].rate
  const samples=new Float32Array(rate*duration)
  const events=[]
  parts.forEach((part,t)=>{
    samples.set(part.samples,t*spacing*rate)
    for(const evt of part.events) events.push({...evt,t,start:t*spacing+evt.start})
  })
  return {samples,events,rate,duration}
}

// Only describe a reshuffle if all three distinct names were observed
// for every matched model on both days, with no membership changes.
export function reordered(weeks) {
  if(!weeks?.rows.length)return null
  let moved=0
  const top=row=>row.ranks.map(n=>n>0 && n<=3?n:0)
  for (const [past,now] of weeks.rows) {
    const a=top(past), b=top(now)
    if(a.filter(Boolean).length!==3 || a.some((n,i)=>Boolean(n)!==Boolean(b[i])))return null
    if(a.some((n,i)=>n!==b[i]))moved++
  }
  return moved
}

// A stable count can hide a change in pitch, even with the same listeners.
export function hiddenMoves(weeks) {
  if (!weeks) return null
  const trials=allPairs.map(pair=>weekDelta(weeks,pair,3))
  const tied=trials.filter(t=>t.hits[0]===t.hits[1])
  return {total:trials.length,stable:tied.length,different:tied.filter(r=>r.changed>0).length,
    absent:tied.filter(r=>r.rows.length && !r.hits[0]).length}
}
