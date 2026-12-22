import { solver, position, take } from './game.mjs'

const unique=rows=>[...new Map(rows.flatMap(r=>r.stops.map(s=>[s.id,s]))).values()]
const key=rows=>rows.map(r=>r.lane).sort((a,b)=>a-b).join('')

// A service must actually have named a first, second and third choice. Count
// the source's entity IDs, including repeated names only once per ensemble.
export function trios(board) {
  const groups=[]
  for (const q of board.questions) {
    const rows=(q.answers||q.lines).flatMap(row=>{
      const stops=row.stops.slice(0,3)
      if (stops.length!==3 || !stops.every((s,i)=>s.rank===i+1) || new Set(stops.map(s=>s.id)).size!==3) return []
      return [{lane:row.lane,stops,domains:[]}]
    })
    if (rows.length<4) continue
    const sets=new Map(),choices=[]
    for (const [i,a] of rows.entries()) {
      const signature=JSON.stringify(a.stops.map(s=>s.id).sort())
      if (!sets.has(signature)) sets.set(signature,[])
      sets.get(signature).push(a)
      for (let j=i+1;j<rows.length;j++) for (const c of rows.slice(j+1)) {
        const part=[a,rows[j],c]
        choices.push({rows:part,key:key(part),count:unique(part).length})
      }
    }
    const counts=choices.map(c=>c.count)
    const max=Math.max(...counts),min=Math.min(...counts)
    if (max===min) continue
    const winners=choices.filter(c=>c.count===max)
    const common=[...sets.values()].sort((a,b)=>b.length-a.length)[0]
    const required=rows.filter(r=>winners.every(c=>c.rows.includes(r)))
    groups.push({topic:q.topic,q,rows,total:unique(rows).length,choices,common,required,max,min,wins:winners.length})
  }
  return groups.sort((a,b)=>Number(b.topic==='music')-Number(a.topic==='music')||(b.max-b.min)-(a.max-a.min))
}

export function inspectTrio(group,lanes,pool=[]) {
  if (!Array.isArray(lanes)||lanes.length>3||new Set(lanes).size!==lanes.length) return null
  const rows=lanes.map(l=>group.rows.find(r=>r.lane===l))
  if (rows.some(r=>!r)) return null
  const names=unique(rows),won=names.length===group.max && rows.length===3
  let code=null,better=null
  if (rows.length===3) {
    const id=key(rows)
    const i=pool.findIndex(l=>l.topic===group.topic && l.rows.length===3 && l.rows[0].stops.length===3 &&
      key(l.rows)===id && rows.every(r=>r.stops.every((s,k)=>s.id===l.rows.find(v=>v.lane===r.lane).stops[k].id)))
    if (i>=0) code='m'+(i+1)
    if (!won) for (const c of group.choices) {
      const gain=c.count-names.length
      const out=rows.filter(r=>!c.rows.includes(r))
      if (out.length!==1||gain<=(better?.gain||0)) continue
      const add=c.rows.find(r=>!rows.includes(r)).lane
      better={out:out[0].lane,add,gain,lanes:lanes.map(l=>l===out[0].lane?add:l)}
    }
  }
  return {names,rows,code,won,better}
}

// Three rows have at most 64 positions. A combination is unsuited to a
// speed puzzle if every permitted route has the same length.
export function fixedLength(rows) {
  const solve=solver(rows),seen=new Set()
  function fixed(at) {
    const {moves,choices}=solve(at)
    if (!moves || seen.has(choices)) return true
    seen.add(choices)
    return choices.every(c=>c.moves===moves && fixed(take(rows,at,c.lane).at))
  }
  return fixed(position(rows)) ? solve().moves : null
}

// Two performances can have the same cast and the same names but a different
// number of beats. Use the complete, matched rows only, never missing answers.
export function priorRows(group,story) {
  if (!story?.all || story.rows.length!==group.rows.length || story.same!==group.rows.length) return null
  const out=[]
  for (const row of group.rows) {
    const pair=story.rows.find(r=>r.lane===row.lane)
    if (!pair || !row.stops.every((s,i)=>pair.after[i]===s.name)) return null
    const order=pair.before.map(name=>row.stops.find(s=>s.name===name))
    if (order.some(s=>!s) || new Set(order).size!==3) return null
    out.push({...row,stops:order.map((s,i)=>({...s,rank:i+1}))})
  }
  return out
}

// The previous names are already present in the replay. Preserve only their order.
export function priorOrder(rows,before) {
  return before?before.map((row,i)=>row.stops.map(s=>rows[i].stops.findIndex(r=>s.id===r.id)).join('')).join('.'):''
}

// At most six voices with three recommendations each, so at most 4^6 states.
// Use exactly the same pop rule as the game. No citation tiebreak here.
export function phrase(rows) {
  const solve=solver(rows),plan=[]
  let at=position(rows)
  while (solve(at).moves) {
    const next=take(rows,at,solve(at).choices[0].lane)
    const voices=next.lanes.map((i,k)=>({lane:rows[i].lane,rank:next.ranks[k]}))
    plan.push({item:next.item,voices})
    at=next.at
  }
  return plan
}

export function arrange(rows,earlier) {
  return [...(earlier?[...phrase(earlier),null]:[]),...phrase(rows)]
}

// A short marimba phrase. Each service has its own tone colour and position
// in the chord. Use the same note for an entity in both weeks.
export function renderTrioSong(plan) {
  const rate=24000,stride=10200,tail=14400
  const samples=new Float32Array(stride*plan.length+tail)
  const names=[...new Set(plan.filter(Boolean).map(b=>b.item.id))].sort()
  const keys=[0,2,4,7,9,12,14,16,19,21,24,26,28,31,33,36,38,40]
  let clock=0
  for (const [beat,step] of plan.entries()) {
    if (!step) { clock=0; continue }
    const note=keys[names.indexOf(step.item.id)]
    const start=beat*stride
    for (const {lane,rank} of step.voices) {
      const hz=220*2**((note+(rank-2)*12)/12)
      const w=Math.PI*2*hz/rate
      const gain=(clock%2?.78:1)/Math.sqrt(step.voices.length)
      for (let i=0;i<tail;i++) {
        const t=i/rate
        const env=Math.min(1,t*230)*Math.exp(-8*t)*Math.min(1,(tail-i)/480)
        const colour=.27*Math.sin(w*i*(2.001+lane*.002))+.13*Math.sin(w*i*(3+lane%3))
        samples[start+i]+=gain*env*(Math.sin(w*i)+colour*Math.exp(-5*t))
      }
    }
    for(let i=0;i<4200;i++) {
      const t=i/rate
      samples[start+i]+=(clock%2?.13:.27)*Math.exp(-31*t)*Math.sin(2*Math.PI*(77*t+1.6*(1-Math.exp(-38*t))))
    }
    clock++
  }
  let peak=0
  for(const v of samples) peak=Math.max(peak,Math.abs(v))
  if (peak) for(let i=0;i<samples.length;i++) samples[i]*=.82/peak
  return {rate,stride,samples}
}
