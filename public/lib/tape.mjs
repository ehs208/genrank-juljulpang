import {apps,allPairs,pairId,validPair,crossings,weekRows,ranksFor,countChallenge,correctGuess,neighbors} from './ranks.mjs'
import {omitted} from './recount.mjs'
import {pressing} from './pressing.mjs'
import {trackName} from './duet.mjs'
import {catalog} from './catalog.mjs'

export const archive = pressing.cuts.flatMap(({week,version,rows})=>
  rows.map(([ai,length,...ranks])=>({week,version,ai,length,ranks})))
export const fixed = {rows:archive,question:pressing.text,slug:catalog.music,
  first:archive[0].week,last:archive.at(-1).week,weekly:false,
  excluded:pressing.cuts.reduce((n,c)=>n+c.excluded,0)}
export const labelPair=pair=>pair.map(n=>apps[n].short).join(' + ')

export function liveSide(board) {
  const q=board?.questions.find(q=>q.topic==='music')
  const rows=weekRows(board)
  if (!q || !rows.length) return null
  // A puzzle can reorder its lanes. The same recording on either side
  // must play each model in the same slot, even after that shuffle.
  const cut=pressing.cuts.find(c=>c.week===board.week && c.version===board.version)
  if (cut) {
    const position=new Map(cut.rows.map(([ai],i)=>[ai,i]))
    const slot=r=>position.get(r.ai) ?? rows.length
    rows.sort((a,b)=>slot(a)-slot(b))
  }
  return {rows,question:q.question,slug:q.slug,first:board.week,last:board.week,reference:board.reference,
    weekly:true,excluded:q.lines.length-rows.length}
}

// Keep earlier counting rounds playable on their original terms. A choice of
// app is stored by its stable ID, so swapping the reels cannot change a winner.
export function orderGame(side,pair,stats,previous) {
  if (side.weekly || countChallenge(stats) || (previous!=null && typeof previous!=='string')) return null
  return neighbors(stats,pair)
}

export function wonRound(answer,stats,pair) {
  if (typeof answer==='string') {
    const game=neighbors(stats,pair)
    return !!game && answer==='app'+game.leader
  }
  return correctGuess(answer,stats.counts[3])
}

// Do not offer a weekly round where a player could answer every pair the same way.
export function mixFor(side) {
  const available=allPairs.filter(pair=>crossings(side.rows,pair).solo.every(n=>n>0))
  const hits=available.filter(pair=>crossings(side.rows,pair).counts[3]>0)
  const misses=available.filter(pair=>!crossings(side.rows,pair).counts[3])
  if (!hits.length || !misses.length) return []
  const sequence=[]
  const take=list=>{if (list.length) sequence.push(list.shift())}
  // Lead with an unexpected absence, then vary the order with the measurement.
  const start=misses.slice().sort((a,b)=>crossings(side.rows,b).counts[4]-crossings(side.rows,a).counts[4])[0]
  misses.splice(misses.indexOf(start),1)
  sequence.push(start)
  let i=Number(side.last.slice(-2))+1
  while (hits.length || misses.length) {
    if (!hits.length || (misses.length && i%5===0)) take(misses)
    else take(hits)
    i++
  }
  return sequence
}

export function newGame(side,book) {
  const sequence=mixFor(side)
  return sequence.find(p=>!book.has(pairId(p))) || sequence[0] || [0,1]
}

// A dated column on the long tape can give away the whole weekly round.
// Ignore a date match unless it is also the same question, models and top three.
export function sameWeek(long,week) {
  if (!week?.weekly || week.slug!==long.slug || week.question!==long.question) return false
  const rows=long.rows.filter(row=>row.week===week.last)
  const byModel=new Map(rows.map(row=>[row.ai,row]))
  const firstThree=n=>n<=3?n:0
  return rows.length>0 && rows.length===week.rows.length && byModel.size===rows.length &&
    week.rows.every(row=>{
      const prior=byModel.get(row.ai)
      return prior && prior.version===row.version &&
        prior.ranks.every((n,i)=>firstThree(n)===firstThree(row.ranks[i]))
    })
}

// A clip shows just a few rows. Only retire a question if those observations
// settle it. The exact-count challenge may still have several possible answers.
export function revealedBy(weekly,pair,clips) {
  const stats=crossings(weekly.rows,pair)
  const visible=stats.samples.filter(r=>clips.has(r.ai))
  const together=visible.filter(r=>r.meet && r.meet<=3).length
  const highest=together+stats.total-visible.length
  const count=countChallenge(stats)
  if (!count) return together>0 || highest===0
  return count.options.filter(n=>n>=together && n<=highest).length===1
}

// A puzzle may display only a slice or a different order of the source.
// A lane counts only when its first three ranks really are on this week's tape.
export function puzzleClips(week,services,level) {
  const seen=new Set()
  if (level?.topic!=='music' || !week?.weekly) return seen
  for (const {lane,stops} of level.rows) {
    const actual=week.rows.find(r=>r.ai===services[lane])
    const shown=ranksFor(stops)
    if (!actual || !shown) continue
    const top=n=>n>3?0:n
    if (actual.ranks.every((rank,i)=>top(rank)===top(shown.ranks[i]))) seen.add(actual.ai)
  }
  return seen
}

// Remember the first answer per pair and the last two instrument indices.
// No song, title, URL, model or private identity is stored.
// A distinct record per pair also avoids clobbering another tab's progress.
export function answers(side,storage=()=>globalThis.localStorage,session=new Map()) {
  // Weekly listening and weekly counts settle different questions.
  const prefix='juljulpang:tape:1:'+(side.beat?'b':side.weekly?'w':'a')+side.last+':'
  const last='juljulpang:tape:last'
  const book=new Map(),orders=new Map()
  let temporary=false
  function get(key) {
    if (session.has(key)) {
      temporary=true
      return session.get(key)
    }
    try {return storage().getItem(key)} catch {temporary=true}
  }
  function put(key,value) {
    try {
      storage().setItem(key,value)
      session.delete(key)
    } catch {
      temporary=true
      session.set(key,value)
    }
  }
  function recent() {return readSelection('#apps/'+get(last))}
  function read(key,value=get(prefix+key)) {
    if (value==='seen') book.set(key,null)
    else if (value==='1' || value==='0') book.set(key,value==='1')
    else if (side.beat) return
    else if (!side.weekly && /^app[0-5]$/.test(value) && key.includes(value[3])) {
      const pair=Array.from(key,Number)
      if (orderGame(side,pair,crossings(side.rows,pair),value)) book.set(key,value)
    }
    else if (/^n[1-9]\d*$/.test(value) && Number(value.slice(1))<=side.rows.length)
      book.set(key,Number(value.slice(1)))
  }
  // The pair key is unordered, but a replay must keep the two players on their original sides.
  function order(pair) {
    const id=pairId(pair)
    const original=orders.get(id) || readSelection('#apps/'+get(prefix+id+':order'))
    if (original && pairId(original)===id) return original
    return book.has(id)?Array.from(id,Number):pair
  }
  for (const pair of allPairs) read(pairId(pair))
  // A period comparison reveals the other answer. Keep it separate from a win or a loss.
  function reveal(pair) {
    const id=pairId(pair)
    read(id)
    if (book.has(id)) return
    book.set(id,null)
    put(prefix+id,'seen')
    if (id!==pair.join('')) put(prefix+id+':order',pair.join(''))
  }
  function refresh(key,pair) {
    const id=pairId(pair)
    if (key!==prefix+id || book.has(id)) return false
    read(id)
    return book.has(id)
  }
  function choice(pair) {
    const id=pairId(pair)
    if (temporary) return
    let known=book.has(id)
    return {
      key:prefix+id,
      restore(data) {
        if (typeof data?.value!=='string' || typeof data.order!=='string') return
        const first=readSelection('#apps/'+data.order)
        if (!first || pairId(first)!==id) return
        if (!book.has(id)) read(id,data.value)
        if (!book.has(id) || encode(book.get(id))!==data.value) return
        known=true
        orders.set(id,first)
      },
      snapshot() {
        if (known || temporary || !book.has(id)) return
        return {value:encode(book.get(id)),order:order(pair).join('')}
      }
    }
  }
  function encode(answer) {
    if (answer===null) return 'seen'
    if (typeof answer==='string') return answer
    return typeof answer==='number'?'n'+answer:answer?'1':'0'
  }
  return {book,recent,reveal,order,refresh,choice,get temporary(){return temporary},mark(pair,answer){
    const id=pairId(pair)
    read(id)
    if (!book.has(id)) {
      book.set(id,answer)
      put(prefix+id,encode(answer))
      if (id!==pair.join('')) put(prefix+id+':order',pair.join(''))
    }
    put(last,pair.join(''))
    return book.get(id)
  }}
}

export function songText(raw) {
  const name=trackName(raw)
  return name && !/^\.{1,2}$/.test(name) && !/[\p{Cf}\u2028\u2029]/u.test(name) ? name : ''
}

// !near keeps the original question. An optional comparison selects a subset
// of the fixed recording, never a player's guess, winner or supplied totals.
function validComparison(pair,ref,order,range,omit,round,title,pick,second) {
  if (!order) return range==='near' && !omit && !round
  if (ref || (round && (!omit || pick || second))) return false
  if (round && !(round==='bet' || round==='turn' || round==='track' && title)) return false
  const game=orderGame(fixed,pair,crossings(fixed.rows,pair))
  if (omit) return !!omitted(game,range,omit)
  return !!game && (range==='near' || range==='skip' && !!game.skip ||
    range==='all' && game.shared.length>game.together.length)
}
export function giftHash(pair,title='',depth=0,ref='',pick=false,second='',order=false,range='near',omit='',round='') {
  if (ref && !/^[0-9a-f]{20}$/.test(ref)) return ''
  if (!Number.isInteger(depth) || depth!==0 && (depth<2 || depth>6)) return ''
  if (!validPair(pair) || (title && !songText(title))) return ''
  if (!validComparison(pair,ref,order,range,omit,round,title,pick,second)) return ''
  const mark=pair.join('')+(depth?'~'+depth:'')+(ref?'@'+ref:'')+(order?'!near':'')+(range==='near'?'':'!'+range)+
    (omit?'!minus-'+omit:'')+(round?'!'+round:'')
  const track=title?'/'+encodeURIComponent(songText(title)):''
  if (!second) return '#tape/1/'+mark+(pick?'!pick':'')+track
  if (pick || !track || !songText(second)) return ''
  return '#tape/2/'+mark+track+'/'+encodeURIComponent(songText(second))
}

export function readSelection(hash) {
  const m=/^#apps\/([0-5]{2})$/.exec(hash)
  const pair=m && Array.from(m[1],Number)
  return validPair(pair)?pair:null
}

export function readGift(hash) {
  if (typeof hash!=='string') return null
  if (hash.startsWith('#tape/2/')) {
    if (hash.length>1800) return null
    const parts=hash.slice(8).split('/')
    if (parts.length!==3 || /[?#]/.test(parts[2])) return null
    const first=readGift('#tape/1/'+parts[0]+'/'+parts[1])
    if (!first || first.pick || first.round || !first.title) return null
    try {
      const second=songText(decodeURIComponent(parts[2]))
      return second?{...first,second}:null
    } catch {return null}
  }
  if (hash.length>1000) return null
  const m=/^#tape\/1\/([0-5]{2})(?:~([2-6]))?(?:@([0-9a-f]{20}))?(?:(!near)(?:!(skip|all)(?:!minus-([a-z]{2,12})(?:!(bet|turn|track))?)?)?)?(!pick)?(?:\/([^/?#]+))?$/.exec(hash)
  if (!m) return null
  const [,id,depth,ref,order,range,omit,round,pick,track]=m
  const pair=Array.from(id,Number)
  if (!validPair(pair) || !validComparison(pair,ref,order,range || 'near',omit,round,track,pick)) return null
  try {
    const title=track?songText(decodeURIComponent(track)):''
    return track && !title ? null : {pair,title,depth:Number(depth||0),
      ...(ref?{ref}:{}),...(order?{order:true}:{}),...(range?{range}:{}),
      ...(omit?{omit}:{}),...(round?{round}:{}),...(pick?{pick:true}:{})}
  } catch {return null}
}
