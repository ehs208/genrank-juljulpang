// A pair counts only when both names occur in the same ranked answer.
// Matching the two weeks requires the same answers except for their order.
export function pairDeck(rows, before = null) {
  if (!Array.isArray(rows) || !rows.length || rows.length > 6) return null
  const apps = new Map(), lanes = new Set()
  for (const row of rows) {
    if (!row || lanes.has(row.lane) || !Number.isInteger(row.lane) || row.lane<0 || row.lane>5 ||
        !Array.isArray(row.stops) || row.stops.length !== 3) return null
    lanes.add(row.lane)
    const used = new Set()
    for (const [i,item] of row.stops.entries()) {
      if (!item?.id || !item.name || item.rank !== i+1 || used.has(item.id) ||
          (apps.has(item.id) && apps.get(item.id).name!==item.name)) return null
      used.add(item.id)
      apps.set(item.id,item)
    }
  }
  if (apps.size<3 || apps.size>9 || new Set([...apps.values()].map(a=>a.name)).size!==apps.size) return null
  const matched = Array.isArray(before) && before.length===rows.length && rows.every((row,i)=>{
    const other=before[i]
    return other?.lane===row.lane && other.stops?.length===3 &&
      other.stops.every((s,j)=>s?.rank===j+1 && row.stops.some(t=>t.id===s.id && t.name===s.name)) &&
      new Set(other.stops.map(t=>t.id)).size===3
  })
  const items=[...apps.values()]
  function find(answers,a,b) {
    const ranks=answers.map(row=>{
      const left=row.stops.find(s=>s.id===a.id)?.rank || 0
      const right=row.stops.find(s=>s.id===b.id)?.rank || 0
      return {lane:row.lane,left,right,depth:left && right ? Math.max(left,right):0}
    })
    const best=ranks.find(r=>r.depth===2)||ranks.find(r=>r.depth===3)
    return {ranks,depth:best?.depth || 0,best}
  }
  const cards=[]
  for (const [i,a] of items.entries()) for(const b of items.slice(i+1)) {
    cards.push({index:cards.length,a,b,now:find(rows,a,b),past:matched?find(before,a,b):null})
  }
  const count=(when,depth)=>cards.filter(c=>c[when]?.depth && c[when].depth<=depth).length
  return {items,cards,total:cards.length,lanes:rows.length,
    two:count('now',2),three:count('now',3),oldTwo:matched?count('past',2):null,
    get(a,b){return cards.find(c=>(c.a.id===a && c.b.id===b)||(c.a.id===b && c.b.id===a))}}
}

// Store only the first guess for each unordered pair on this board.
export function pairProgress(deck,ref,storage) {
  const key=index=>'juljulpang:pairs:'+ref+':'+index
  const marks=Array(deck.total).fill('-')
  let saved=true
  // Keep unrelated guesses in separate keys so two open tabs can both play.
  function refresh() {
    if (!saved) return
    try {
      const data=storage()
      for (let i=0;i<marks.length;i++) {
        if (marks[i]!=='-') continue
        const value=data.getItem(key(i))
        if (value==='0'||value==='2'||value==='3') marks[i]=value
      }
    } catch { saved=false }
  }
  refresh()
  return {
    refresh,
    get saved(){return saved},
    get tried(){return marks.filter(m=>m!=='-').length},
    get hits(){return deck.cards.filter(c=>marks[c.index]===String(c.now.depth)).length},
    next(){refresh();return deck.cards.find(c=>marks[c.index]==='-')},
    seen(card){return marks[card.index]!=='-'},
    mark(card,guess) {
      refresh()
      if (!card || deck.cards[card.index]!==card || ![0,2,3].includes(guess) || marks[card.index]!=='-') return false
      marks[card.index]=String(guess)
      if (saved) {
        try {storage().setItem(key(card.index),String(guess))} catch {saved=false}
      }
      return true
    }
  }
}
