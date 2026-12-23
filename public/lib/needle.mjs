// Each row may be skipped or read from rank 1 to rank 1, 2 or 3.
// Compute every way to see all distinct entities. The order of tapping
// between rows makes no difference to coverage, so count depth vectors.
export function sleeve(rows) {
  if (!Array.isArray(rows) || !rows.length || rows.length>6 ||
    new Set(rows.map(r=>r.lane)).size!==rows.length) return null
  const ids=new Map(),pair=new Map()
  const masks=[]
  for (const {lane,stops} of rows) {
    if (!Number.isInteger(lane) || lane<0 || lane>5 || stops.length!==3 ||
      new Set(stops.map(s=>s.id)).size!==3) return null
    const mask=[0]
    for (const [i,item] of stops.entries()) {
      if (!item.id || item.rank!==i+1) return null
      if (!ids.has(item.id)) ids.set(item.id,1<<ids.size)
      if (i<2 && !pair.has(item.id)) pair.set(item.id,item)
      mask.push(mask[i]|ids.get(item.id))
    }
    masks.push(mask)
  }
  const full=(1<<ids.size)-1
  const depths=[],covers=[]
  let scanned=0
  function walk(i,seen,cost) {
    if (i===rows.length) {
      scanned++
      if (seen===full) covers.push({depths:depths.slice(),cost})
      return
    }
    for(let k=0;k<=3;k++) {
      depths[i]=k
      walk(i+1,seen|masks[i][k],cost+k)
    }
  }
  walk(0,0,0)
  covers.sort((a,b)=>a.cost-b.cost)
  const {cost:minimum,depths:best}=covers[0]
  return {rows,scanned,total:ids.size,pair:[...pair.values()],covers,minimum,best,
    ways:covers.filter(r=>r.cost===minimum).length,
    newNames(previous) {
      const known=new Set(previous.pair.map(x=>x.id))
      return this.pair.filter(x=>!known.has(x.id))
    }}
}

// Replay a real path without letting a hint silently undo an earlier tap.
export function listenAt(record,path) {
  const {rows,total,covers}=record
  const depths=rows.map(()=>0),seen=new Map()
  let last
  for (const lane of path) {
    const i=rows.findIndex(r=>r.lane===lane)
    if (i<0 || depths[i]===3 || seen.size===total) return null
    const item=rows[i].stops[depths[i]++]
    last={item,lane,again:seen.has(item.id)}
    if (!last.again) seen.set(item.id,item)
  }
  const plan=covers.find(c=>c.depths.every((k,i)=>k>=depths[i]))
  const next=rows[plan.depths.findIndex((k,i)=>k>depths[i])]?.lane??null
  return {depths,known:[...seen.values()],complete:seen.size===total,finish:plan.cost,last,next}
}
