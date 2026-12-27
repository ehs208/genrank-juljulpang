import { finishFrom, initial, solver, summarize, play, replay } from './game.mjs'
import { topicsKO } from './levels.mjs'

export function finding({counts,byTopic={},flipShapes}) {
  const {flip,partial,total}=counts
  if (!total) return ''
  if (!flip) return partial ? '완전히 뒤집힌 쌍은 없지만 '+partial+'쌍은 최선의 첫 수가 일부만 겹쳐요.' :
    '이번에는 AI를 한 곳 바꿔도 가장 빠른 첫 이름이 전부 같았어요.'
  const topics=Object.keys(byTopic).filter(k=>byTopic[k].flip)
  const note=flipShapes && flipShapes<flip?' AI 이름과 줄 위치를 빼면 '+flipShapes+'가지 배열이에요.':''
  if (topics.length===1) return '첫 수가 뒤집힌 '+flip+'쌍 모두 '+topicsKO[topics[0]]+' 질문에서 나왔어요.'+note
  return topics.length ? '반전 '+flip+'쌍은 '+topics.length+'가지 질문에서 나왔어요.'+note : ''
}

const pattern=b=>b.rows.map(r=>r.stops.map(t=>t.id).join(',')).sort().join('/')
export const shape=(a,b)=>a.topic+':'+[pattern(a),pattern(b)].sort().join('|')

// Keep every selectable AI pairing. In automatic play exhaust different
// puzzles before using the same sequences from another combination of AIs.
function rotation(games) {
  const seen=new Set(), groups=[new Map(),new Map()]
  for (const [i,{a,b}] of games.entries()) {
    const id=shape(a,b)
    const group=groups[Number(seen.has(id))]
    seen.add(id)
    if (!group.has(a.topic)) group.set(a.topic,[])
    group.get(a.topic).push(i)
  }
  const order=[]
  for (const group of groups) {
    while (group.size) {
      const last=games[order.at(-1)]?.a.topic
      // Keep the featured opener and rotate among the other topics.
      const topic=[...group.keys()].find(k=>k!==last)??last
      const pending=group.get(topic)
      order.push(pending.shift())
      group.delete(topic)
      if (pending.length) group.set(topic,pending)
    }
  }
  const next=[]
  for(const [i,index] of order.entries()) next[index]=order[(i+1)%order.length]
  return {next,variety:seen.size}
}

// Each unordered pair differs in exactly one answer. Only count pairs that
// preserve every starting name and multiplicity and offer a real choice.
// Count all comparisons, but only play pairs with the same shortest length.
export function duetBook(pool) {
  const groups=new Map()
  const counts={total:0,flip:0,partial:0,same:0}
  const flips=new Set()
  const byTopic=Object.create(null)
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
        if (kind==='flip') flips.add(shape(a,b))
        const topic=byTopic[a.topic]??={total:0,flip:0,partial:0,same:0}
        topic.total++
        topic[kind]++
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
  return {counts,byTopic,flipShapes:flips.size,games,...rotation(games)}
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
  return match ? {match,counts:book.counts,byTopic:book.byTopic,flipShapes:book.flipShapes} : null
}

export function changedRank({boards,changed}) {
  if (changed<0) return 0
  const [a,b]=boards.map(level=>level.rows[changed].stops)
  return a.find((stop,i)=>stop.id!==b[i].id)?.rank??0
}

export function firstMoves(level) {
  const solve=solver(level.rows)
  return solve().choices.map(({lane,count})=>({
    count,...finishFrom(level,solve,initial(level),lane)
  }))
}

// Compare the same first tap on both boards, even when another tap ties it.
export function openingChange({boards,kind},proof=boards.map(firstMoves)) {
  if (kind!=='partial' && kind!=='flip') return null
  for (const option of proof[0]) {
    const other=proof[1].find(x=>x.item.id===option.item.id)
    if (!other || (option.moves===boards[0].par)===(other.moves===boards[1].par)) continue
    return {name:option.item.name,moves:[option.moves,other.moves]}
  }
  return null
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

// 1P starts on A, then 2P plays B and A. Pass back to 1P for B.
// Everyone plays the exact same two boards. Keep both scores private until the end.
const players=[1,2,2,1]
export function finalScore(match,paths) {
  if (!Array.isArray(paths) || paths.length!==4) return null
  const first=resultOf(match,paths.slice(0,2)), second=resultOf(match,paths.slice(2))
  if (!first || !second) return null
  const rounds=first.taps.map((n,i)=>[n,second.taps[1-i]])
  const taps=rounds.map(([a,b])=>a+b)
  return {winner:taps[0]===taps[1]?0:taps[0]<taps[1]?1:2,taps,rounds}
}

// Detect the first choice that costs a tap. Solo citation bonuses never decide a duel.
export function lostTurn(level,path) {
  const solve=solver(level.rows)
  let position=initial(level)
  for (const [i,column] of path.entries()) {
    const turn=play(level,position,column)
    if (!turn) return null
    const {moves,choices}=solve(position.at)
    const best=choices[0]
    const lost=1+solve(turn.state.at).moves-moves
    if (lost>0) return {i,lost,chosen:turn.step.item.name,
      alternate:level.rows[best.lane].stops[position.at[best.lane]].name}
    position=turn.state
  }
  return null
}

// Practice keeps three rounds intact. It can never commit a tap to the match.
export function practiceTurn(match,paths) {
  const original=finalScore(match,paths)
  if (!original) return null
  const turns=paths.flatMap((path,slot)=>{
    const level=match.boards[slot%2]
    if (path.length===level.par) return []
    const miss=lostTurn(level,path)
    return miss?[{player:players[slot],slot,level,record:path.length,start:miss.i,chosen:miss.chosen}]:[]
  })
  const turn=turns.find(t=>t.player!==original.winner)
  if (!turn) return null
  const {level,slot,start}=turn
  const rounds=paths.map(path=>path.slice())
  const opening=replay(level,rounds[slot].slice(0,start))
  let state=opening
  return {
    ...turn,
    get pick(){
      const lane=state.path[start]
      return lane===undefined?null:level.rows[lane].stops[opening.at[lane]].name
    },
    get state(){return state},
    get result(){
      if (state.removed!==level.total) return null
      return finalScore(match,rounds.map((path,i)=>i===slot?state.path:path))
    },
    tap(column){
      const advance=play(level,state,column)
      if (!advance) return false
      state=advance.state
      return true
    },
    reset(){state=opening}
  }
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
  const key='juljulpang:duet:2:'+reference
  const empty=()=>players.map(()=>[])
  let index=0, stage=0, paths=empty(), past=[], picks=['','']
  let match=matchup(book), previous=null, first=0
  if (!match) return null
  const validPicks=(result,values)=>[1,2].map(n=>result.winner && n!==result.winner ?
    '' : trackName(values?.[n-1]))
  const validFirst=(tracks,n)=>tracks.every(Boolean) && [1,2].includes(n) ? n : 0
  function ordered(values,lead) {
    const list=values.flatMap((title,i)=>title?[{player:i+1,title}]:[])
    return lead===2 ? list.reverse() : list
  }
  function lastResult(item) {
    if (!Number.isInteger(item?.index)) return null
    const pair=matchup(book,item.index)
    const result=pair && finalScore(pair,item.paths)
    if (!result) return null
    const saved=validPicks(result,item.picks)
    const lead=validFirst(saved,item.first)
    const tracks=ordered(saved,lead)
    if (tracks.some(({player,title},i)=>{
      const last=past.at(i-tracks.length)
      return last?.player!==player||last.title!==title
    })) return null
    return {index:item.index,paths:item.paths,picks:saved,first:lead}
  }
  let temporary=false,erasePending=false
  try {
    const x=JSON.parse(storage().getItem(key))
    if (x && Number.isInteger(x.index) && x.index>=0 && x.index<book.games.length &&
        Number.isInteger(x.stage) && x.stage>=0 && x.stage<players.length &&
        Array.isArray(x.paths) && x.paths.length===players.length) {
      const next=matchup(book,x.index)
      if (x.paths.every((path,i)=>{
        const level=next.boards[i%2]
        const run=replay(level,path)
        return run && (i<x.stage?run.removed===level.total:i===x.stage||!run.path.length)
      })) {
        match=next
        index=x.index
        stage=x.stage
        paths=x.paths
        if (Array.isArray(x.past)) past=x.past.filter(t=>[1,2].includes(t?.player)&&trackName(t.title))
          .slice(-30).map(t=>({player:t.player,title:trackName(t.title)}))
        const result=finalScore(match,paths)
        if (result) {
          picks=validPicks(result,x.picks)
          first=validFirst(picks,x.first)
        }
        if (!stage&&!paths[0].length) previous=lastResult(x.previous)
      }
    }
  } catch { temporary=true }
  let state=replay(match.boards[stage%2],paths[stage])
  function save() {
    try {
      storage().setItem(key,JSON.stringify({index,stage,paths,past,picks,first,previous}))
      temporary=false
      erasePending=false
    } catch { temporary=true }
  }
  function additions() {
    return ordered(picks,first)
  }
  return {
    get temporary(){return temporary},
    get erasePending(){return erasePending},
    retryErase(){
      if (!erasePending) return false
      save()
      return !erasePending
    },
    get match(){return match},
    get index(){return index},
    get player(){return players[stage]},
    get stage(){return stage},
    get level(){return match.boards[stage%2]},
    get state(){return state},
    get phase(){return state.removed<this.level.total?'play':stage===players.length-1?'done':'pass'},
    get result(){return stage===players.length-1?finalScore(match,paths):null},
    get paths(){return paths.map(path=>path.slice())},
    get tracks(){return [...past,...additions()]},
    get currentTracks(){return additions()},
    get firstTrack(){return first},
    orderTracks(player){
      if (!validFirst(picks,player)) return false
      first=player
      save()
      return true
    },
    get canReturn(){return !!previous},
    back(){
      if (!previous) return false
      index=previous.index
      paths=previous.paths
      picks=previous.picks
      first=previous.first
      past=past.slice(0,past.length-additions().length)
      previous=null
      stage=players.length-1
      match=matchup(book,index)
      state=replay(this.level,paths[stage])
      save()
      return true
    },
    get remaining(){
      const r=this.result
      return r?(r.winner?[r.winner]:[1,2]).filter(n=>!picks[n-1]):[]
    },
    tap(lane){
      if (this.phase!=='play') return null
      const turn=play(this.level,state,lane)
      if (turn) {
        previous=null
        state=turn.state
        paths[stage]=state.path
        save()
      }
      return turn
    },
    pass(){
      if (this.phase!=='pass') return false
      stage++
      state=initial(this.level)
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
      previous=null
      if (i<past.length) past.splice(i,1)
      else {
        picks[this.tracks[i].player-1]=''
        first=0
      }
      save()
      erasePending=temporary
      return true
    },
    // Discard the first board only with explicit confirmation. If the old
    // taps can still be restored, keep the solution closed.
    leave(){
      if (temporary || stage || !state.path.length || this.phase!=='play') return false
      try { storage().setItem(key,JSON.stringify({index,stage,paths:empty(),past})) }
      catch { return false }
      paths=empty()
      state=initial(this.level)
      return true
    },
    next(target=book.next[index]){
      if (!Number.isInteger(target) || target<0 || target>=book.games.length) return false
      if (this.phase==='done') previous={index,paths,picks,first}
      past=this.tracks.slice(-30)
      picks=['','']
      first=0
      stage=0
      paths=empty()
      index=target
      match=matchup(book,index)
      state=initial(match.boards[0])
      save()
      return true
    }
  }
}

// A recording link contains four tap sequences. Never read a score or a track
// name from it. A dated encore can outlive the rolling two-week course cache.
export function mixHash(board,duo,edition) {
  if (!duo.result) return null
  const tag=board.reference===edition ? board.week : board.reference
  return '#mix/'+tag+'/'+duo.index+'/'+duo.paths.map(path=>path.join('')).join('.')
}

export function mixRequest(hash,edition) {
  const fields=/^#mix\/(\d{4}-\d\d-\d\d|[a-f0-9]{20})\/(0|[1-9]\d{0,4})\/((?:[0-3]{4,16}\.){3}[0-3]{4,16})$/.exec(hash)
  if (!fields) return null
  const encore=fields[1].length===10 ? fields[1] : ''
  if (encore && encore!==edition) return null
  return {encore,ref:encore?'':fields[1],index:Number(fields[2]),paths:fields[3].split('.').map(p=>Array.from(p,Number))}
}

export function replayMix(book,request) {
  if (!request || !Number.isInteger(request.index)) return null
  const {index,paths}=request
  const match=matchup(book,index)
  const result=match && finalScore(match,paths)
  if (!result) return null
  return {album:true,index,paths,result,match,tracks:[],phase:'done',stage:3,player:1,level:match.boards[1]}
}
