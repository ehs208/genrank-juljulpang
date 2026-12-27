// Stable codes belong to the fixed nine-week edition. A link can select a
// service, never supply its counts, a result or an arbitrary display string.
import {sourceService} from './ranks.mjs'

const codes=new Map([
  ['Microsoft Copilot','copilot'],['Google AI Overviews','overview'],
  ['Naver AI Tab','tab'],['Naver AI Briefing','briefing'],
  ['Gemini','gemini'],['Claude Haiku 5.5','claude'],['Google AI Mode','mode']
])
const service=row=>sourceService(row.ai)
const total=rows=>{
  const left=rows.filter(row=>row.x<row.y).length
  return [left,rows.length-left]
}
export const ahead=([a,b])=>a===b?2:Number(b>a)
const groups=rows=>({ais:new Set(rows.map(service)),weeks:new Set(rows.map(r=>r.week))})

export function recount(order,range) {
  const rows=range==='skip'?order?.skip?.rows:range==='all'?order?.shared:null
  if (!rows || rows.length<=order.together.length) return null
  const baseline=groups(order.together)
  const full=groups(rows)
  const counts=total(rows)
  const options=[]
  for (const ai of full.ais) {
    const id=codes.get(ai)
    if (!id) continue
    const removed=rows.filter(row=>service(row)===ai)
    if (removed.length===rows.length) continue
    const minus=total(removed)
    options.push({
      id,ai,removed,minus,counts,extra:removed.filter(r=>Math.abs(r.x-r.y)>1).length,
      remaining:counts.map((n,i)=>n-minus[i])
    })
  }
  // Start with the smallest removal that would change the outcome. For a
  // tie, prefer a service with more additional rows and then the earlier row.
  const changes=o=>ahead(o.counts)!==ahead(o.remaining)
  options.sort((a,b)=>Number(changes(b))-Number(changes(a)) ||
    a.removed.length-b.removed.length || b.extra-a.extra ||
    a.removed[0].week.localeCompare(b.removed[0].week) || a.id.localeCompare(b.id))
  const sameAI=r=>baseline.ais.has(service(r))
  const sameWeek=r=>baseline.weeks.has(r.week)
  return {baseline,full,counts,options,sameAI:total(rows.filter(sameAI)),
    sameWeek:total(rows.filter(sameWeek)),both:total(rows.filter(r=>sameWeek(r)&&sameAI(r)))}
}

export const omitted=(order,range,id)=>id?recount(order,range)?.options.find(o=>o.id===id):undefined
