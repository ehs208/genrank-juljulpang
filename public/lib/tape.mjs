import {apps,allPairs,pairId,validPair,crossings,weekRows} from './ranks.mjs'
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

// Remember the first answer per pair and the last two instrument indices.
// No song, title, URL, model or private identity is stored.
// A distinct record per pair also avoids clobbering another tab's progress.
export function answers(side,storage=()=>globalThis.localStorage,session=new Map()) {
  const prefix='juljulpang:tape:1:'+(side.weekly?'w':'a')+side.last+':'
  const last='juljulpang:tape:last'
  const book=new Map()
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
  function read(key) {
    const value=get(prefix+key)
    if (value==='seen') book.set(key,null)
    else if (value==='1' || value==='0') book.set(key,value==='1')
    else if (/^n[1-9]\d*$/.test(value) && Number(value.slice(1))<=side.rows.length)
      book.set(key,Number(value.slice(1)))
  }
  // The pair key is unordered, but a replay must keep the two players on their original sides.
  function order(pair) {
    const id=pairId(pair)
    const original=readSelection('#apps/'+get(prefix+id+':order'))
    return original && pairId(original)===id?original:pair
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
  return {book,recent,reveal,order,get temporary(){return temporary},mark(pair,answer){
    const id=pairId(pair)
    read(id)
    if (!book.has(id)) {
      book.set(id,answer)
      const value=typeof answer==='number'?'n'+answer:answer?'1':'0'
      put(prefix+id,value)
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

export function giftHash(pair,title='',depth=0,ref='',pick=false) {
  if (ref && !/^[0-9a-f]{20}$/.test(ref)) return ''
  if (!Number.isInteger(depth) || depth!==0 && (depth<2 || depth>6)) return ''
  if (!validPair(pair) || (title && !songText(title))) return ''
  return '#tape/1/'+pair.join('')+(depth?'~'+depth:'')+(ref?'@'+ref:'')+(pick?'!pick':'')+(title ? '/'+encodeURIComponent(songText(title)) : '')
}

export function readSelection(hash) {
  const m=/^#apps\/([0-5]{2})$/.exec(hash)
  const pair=m && Array.from(m[1],Number)
  return validPair(pair)?pair:null
}

export function readGift(hash) {
  if (typeof hash!=='string' || hash.length>1000) return null
  const m=/^#tape\/1\/([0-5]{2})(?:~([2-6]))?(?:@([0-9a-f]{20}))?(!pick)?(?:\/([^/?#]+))?$/.exec(hash)
  if (!m) return null
  const pair=Array.from(m[1],Number)
  if (!validPair(pair)) return null
  try {
    const title=m[5]?songText(decodeURIComponent(m[5])):''
    return m[5] && !title ? null : {pair,title,depth:Number(m[2]||0),...(m[4]?{pick:true}:{}),...(m[3]?{ref:m[3]}:{})}
  } catch {return null}
}
