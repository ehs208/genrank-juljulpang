import { finishFrom, initial, solver, summarize, play, replay } from './game.mjs'

// Each unordered pair differs in exactly one answer. Only count pairs that
// preserve every starting name and multiplicity and offer a real choice.
// Count all comparisons, but only play pairs with the same shortest length.
export function duetBook(pool) {
  const groups=new Map()
  const counts={total:0,flip:0,partial:0,same:0}
  const priority={flip:0,partial:1,same:2,swap:3,repeat:4}
  const games=[]
  for (const b of pool) {
    const group=[b.topic,b.rows.length,b.total].join('/')
    if (!groups.has(group)) groups.set(group,[])
    const peers=groups.get(group)
    const lanes=new Set(b.rows.map(r=>r.lane))
    const choice=b.starts>1
    for (const a of peers) {
      const removed=a.rows.filter(r=>!lanes.has(r.lane))
      if (removed.length!==1) continue
      const added=b.rows.find(r=>a.rows.every(s=>s.lane!==r.lane))
      let kind='swap'
      if (choice && removed[0].stops[0].id===added.stops[0].id) {
        const x=a.fastStarts,y=b.fastStarts
        kind=x.length===y.length && x.every((id,i)=>id===y[i]) ? 'same' :
          x.some(id=>y.includes(id)) ? 'partial' : 'flip'
        counts.total++
        counts[kind]++
      }
      const different=removed[0].stops.some((s,i)=>s.id!==added.stops[i].id)
      if (different && a.par===b.par && (kind!=='swap'||(a.starts>1 && choice))) games.push({a,b,kind})
    }
    peers.push(b)
  }
  // A sparse edition can still offer the identical puzzle in reversed columns.
  if (!games.length) for (const a of pool) games.push({a,b:a,kind:'repeat'})
  games.sort((x,y)=>priority[x.kind]-priority[y.kind] ||
    Number(y.a.topic==='music')-Number(x.a.topic==='music') || x.a.total-y.a.total ||
    x.a.par-y.a.par)
  return {counts,games}
}

export function matchup(book, index=0) {
  const pair=book.games[index]
  if (!pair) return null
  const {a,b,kind}=pair
  const changed=a.rows.findIndex(r=>!b.rows.some(s=>s.lane===r.lane))
  const added=b.rows.find(r=>!a.rows.some(s=>s.lane===r.lane))
  // Common answers stay in place. Only columns move, never the order inside one.
  const rows=changed<0 ? [...a.rows].reverse() : a.rows.map((r,i)=>i===changed?added:r)
  return {kind,changed,boards:[a,{...b,rows}]}
}

export function openingDuel(pool) {
  const book=duetBook(pool)
  const match=matchup(book)
  return match ? {match,counts:book.counts} : null
}

export function firstMoves(level) {
  const solve=solver(level.rows)
  return solve().choices.map(({lane,count})=>({
    count,...finishFrom(level,solve,initial(level),lane)
  }))
}

// Compare real answers once per service pair, independently of how many
// puzzles a question generated. Missing ranks are never shifted forward.
export function alternatives(q,{first,lanes=[]}={}) {
  const rows=q.lines.filter(r=>r.stops.length>=3 && (!first || r.stops[0].id===first) &&
    r.stops.slice(0,3).every((s,i)=>s.rank===i+1))
  const out={pairs:0,apart:0,example:null}
  for (let i=0;i<rows.length;i++) for (const b of rows.slice(i+1)) {
    const a=rows[i]
    if (a.stops[0].id!==b.stops[0].id) continue
    out.pairs++
    const other=[a.stops[1].id,a.stops[2].id,b.stops[1].id,b.stops[2].id]
    if (new Set(other).size!==4) continue
    out.apart++
    if (!out.example || (lanes.includes(a.lane) && lanes.includes(b.lane))) {
      out.example=[a,b].map(({lane,stops})=>({lane,stops:stops.slice(0,3)}))
    }
  }
  return out
}

export function resultOf(match, paths) {
  if (!Array.isArray(paths)||paths.length!==2) return null
  const result=summarize(match.boards,paths)
  if (!result) return null
  const taps=result.records.map(r=>r.path.length)
  return {winner:taps[0]===taps[1]?0:taps[0]<taps[1]?1:2,taps}
}

export function trackName(raw) {
  if (typeof raw!=='string' || /[\p{Cc}\p{Cs}\u202a-\u202e\u2066-\u2069]/u.test(raw)) return ''
  const title=raw.trim().replace(/\s+/gu,' ')
  return title.length<=80 ? title : ''
}

export function searches(raw) {
  const title=trackName(raw)
  if (!title) return []
  return [
    {label:'멜론',href:'https://www.melon.com/search/total/index.htm?'+new URLSearchParams({q:title})},
    {label:'YouTube',href:'https://www.youtube.com/results?'+new URLSearchParams({search_query:title})}
  ]
}

// Only this tab holds a playlist. A reload reconstructs the game by replaying
// both players' inputs. No title, time, name or score is sent to a game server.
export function session(book, reference, storage=()=>globalThis.sessionStorage) {
  const key='juljulpang:duet:1:'+reference
  let index=0, stage=0, paths=[[],[]], past=[], picks=['','']
  let match=matchup(book)
  if (!match) return null
  try {
    const x=JSON.parse(storage().getItem(key))
    if (x && Number.isInteger(x.index) && x.index>=0 && x.index<book.games.length &&
        [0,1].includes(x.stage) && Array.isArray(x.paths) && x.paths.length===2) {
      const next=matchup(book,x.index)
      const [a,b]=next.boards.map((l,i)=>replay(l,x.paths[i]))
      if (a && b && (x.stage ? a.removed===next.boards[0].total : !b.path.length)) {
        match=next
        index=x.index
        stage=x.stage
        paths=x.paths
        if (Array.isArray(x.past)) past=x.past.filter(t=>[1,2].includes(t?.player)&&trackName(t.title))
          .slice(-30).map(t=>({player:t.player,title:trackName(t.title)}))
        const result=resultOf(match,paths)
        if (result) picks=[1,2].map(player=>result.winner && player!==result.winner ?
          '' : trackName(x.picks?.[player-1]))
      }
    }
  } catch { /* A new round also works with disabled or damaged storage. */ }
  let state=replay(match.boards[stage],paths[stage])
  function save() {
    try { storage().setItem(key,JSON.stringify({index,stage,paths,past,picks})) }
    catch { /* Continue in memory for this page. */ }
  }
  function additions() {
    return picks.flatMap((title,i)=>title?[{player:i+1,title}]:[])
  }
  return {
    get match(){return match},
    get index(){return index},
    get player(){return stage+1},
    get state(){return state},
    get phase(){return state.removed<match.boards[stage].total?'play':stage?'done':'pass'},
    get result(){return resultOf(match,paths)},
    get paths(){return paths.map(path=>path.slice())},
    get tracks(){return [...past,...additions()]},
    get remaining(){
      const r=this.result
      return r?(r.winner?[r.winner]:[1,2]).filter(n=>!picks[n-1]):[]
    },
    tap(lane){
      if (this.phase!=='play') return null
      const turn=play(match.boards[stage],state,lane)
      if (turn) {
        state=turn.state
        paths[stage]=state.path
        save()
      }
      return turn
    },
    pass(){
      if (this.phase!=='pass') return false
      stage=1
      state=initial(match.boards[stage])
      save()
      return true
    },
    record(raw){
      const player=this.remaining[0], title=trackName(raw)
      if (!player || !title) return false
      picks[player-1]=title
      save()
      return true
    },
    erase(i){
      if (!Number.isInteger(i) || i<0 || i>=this.tracks.length) return false
      if (i<past.length) past.splice(i,1)
      else picks[this.tracks[i].player-1]=''
      save()
      return true
    },
    next(target=(index+1)%book.games.length){
      if (!Number.isInteger(target) || target<0 || target>=book.games.length) return false
      past=this.tracks.slice(-30)
      picks=['','']
      stage=0
      paths=[[],[]]
      index=target
      match=matchup(book,index)
      state=initial(match.boards[0])
      save()
      return true
    }
  }
}
