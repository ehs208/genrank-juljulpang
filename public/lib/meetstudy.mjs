// Repeat one departure gap for every pair of different origins. Count
// (A, B) separately from (B, A). No history, network or live delays.
import {stations,stationName} from './rail.mjs'
import {initial,optionsForMeeting} from './meet.mjs'

export async function study(week,{gap:offset,near}=initial(),active=()=>true) {
  const gap=Math.abs(offset)
  const settings={...initial(),gap,near}
  const count=stations.length
  const top=week.brands[0]?.first
  const candidates=a=>optionsForMeeting(week,{...settings,a}).filter(x=>x.brand.top)
  const pool=candidates(settings.a)
  const leaders=new Set(pool.filter(x=>x.brand.first===top).map(x=>x.station)).size
  const matches=Array.from(new Set(pool.map(x=>x.station)))
  if (!top || !leaders) throw new Error('비교할 1위 지점이 없어요.')

  // Let the dialog close and let other input through even on slow phones.
  let start=performance.now()
  async function yieldIfBusy() {
    if (performance.now()-start>8) {
      await new Promise(resolve=>setTimeout(resolve,0))
      start=performance.now()
    }
    return active()
  }
  const table=[]
  for (let a=0;a<count;a++) {
    if (!await yieldIfBusy()) return
    const items=candidates(a)
    if (items.length!==pool.length) throw new Error('출발역마다 후보 수가 달라요.')
    table.push(items.map((v,i)=>{
      if (v.store!==pool[i].store || v.station!==pool[i].station) throw new Error('출발역마다 후보가 달라요.')
      return v.minutes[0]
    }))
  }
  const singles=week.brands.filter(b=>b.ranks.length===1 && b.top)
  const unique=singles.map(b=>({name:b.name,...b.ranks[0],pairs:0,five:0,max:0,waitMore:0,waitSame:0,waitLess:0,lateOrigins:{}}))
  const without=singles.map(b=>pool.map(c=>b.id!==c.brand.id))
  const first=pool.map(c=>c.brand.first===top)
  const result={week:week.week,gap,walkCap:settings.near?100:420,stations:count,leaderStops:leaders,topThreeStops:matches.length,
    pairs:0,earlier:0,byFiveOrMore:0,equal:0,singleMention:unique}
  for (let a=0;a<count;a++) {
    if (!await yieldIfBusy()) return
    for (let b=0;b<count;b++) {
      if (a===b) continue
      let early=Infinity,leader=Infinity,wait=Infinity
      const omitted=singles.map(()=>({at:Infinity,wait:Infinity}))
      for (let i=0;i<pool.length;i++) {
        const minutes=Math.max(table[a][i],table[b][i]+gap)
        const diff=Math.abs(table[a][i]-(table[b][i]+gap))
        if (minutes<early || minutes===early && diff<wait) {
          early=minutes
          wait=diff
        }
        if (first[i]) leader=Math.min(leader,minutes)
        for (let j=0;j<omitted.length;j++) {
          const next=omitted[j]
          if (without[j][i] && (minutes<next.at || minutes===next.at && diff<next.wait)) {
            next.at=minutes
            next.wait=diff
          }
        }
      }
      result.pairs++
      if (early<leader) result.earlier++
      else result.equal++
      if (leader-early>=5) result.byFiveOrMore++
      for (const [j,other] of omitted.entries()) if (other.at>early && Number.isFinite(other.at)) {
        const row=unique[j]
        row.pairs++
        // Among the pairs where this mention saves time, does someone wait longer?
        if (wait>other.wait) row.waitMore++
        else if (wait===other.wait) row.waitSame++
        else row.waitLess++
        if (other.at-early>=5) {
          row.five++
          const from=stationName(b)
          row.lateOrigins[from]=(row.lateOrigins[from]||0)+1
        }
        // When several pairs save the same time, show the one where
        // the two travellers arrive closest together.
        if (other.at-early>row.max || other.at-early===row.max && wait<row.example.wait) {
          row.max=other.at-early
          row.example={a,b,withMention:early,withoutMention:other.at,wait}
        }
      }
    }
  }
  return result
}
