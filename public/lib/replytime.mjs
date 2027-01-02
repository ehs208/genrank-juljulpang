// Each option is a separate round trip. Changing the meeting exit assumes
// friends agree on it before leaving, not that walking between exits is free.
import {availableExits,breakPrefix,coffeeLink,furtherChoice,outAndBack,readCoffeeLink,routesAt,validBreak} from './roundtrip.mjs'
import {exitWalks} from './exitwalks.mjs'

const option=(row,exit)=>({...row,exit,wait:row.spare})
const countBrands=rows=>new Set(rows.map(row=>row.brand.index)).size

// A lower ranked walk changes the decision only when it outlasts every
// earlier one. The last whole minute in each interval still permits departure.
export function exitSchedule(data,plan,store=null) {
  const rows=routesAt(data,plan)
  if (store!==null) {
    const index=rows.findIndex(row=>row.store===store)
    if (index<0) return []
    rows.unshift(...rows.splice(index,1))
  }
  const steps=[]
  let from=0
  for (const row of rows) {
    if (row.spare<from) continue
    steps.push({from,until:row.spare,item:option(row,plan.exit)})
    from=row.spare+1
  }
  return steps
}

// Compare orders on the same walk. A reply and an order spend the same
// minutes. Group whole minutes by the first ranked branch that still fits.
export function orderWindows(data,plan,delay=0,store=null) {
  if (!validBreak(plan) || !Number.isInteger(delay) || delay<0 || delay>=plan.minutes) return []
  const rows=routesAt(data,plan)
  const windows=[]
  let from=1
  for (const row of rows) {
    if (store!==null && row.store!==store) continue
    const until=Math.min(20,plan.minutes-delay-row.walk*2-plan.spare)
    if (until<from) continue
    windows.push({from,until,row})
    from=until+1
  }
  return windows
}

// Count transitions on matched exits. Subtracting two coverage totals
// would mix a change of shop with losing the last available route.
export function orderImpact(data,plan,delay,order) {
  if (!validBreak({...plan,order}) || !validBreak(plan) || !Number.isInteger(delay) ||
      delay<0 || delay>=plan.minutes || order===plan.order) return null
  const shorter=Math.min(plan.order,order),longer=Math.max(plan.order,order)
  const result={shorter,longer,total:exitWalks.length,possible:0,changed:0,lost:0,recovered:[]}
  for (const [station,exit] of exitWalks) {
    const steps=orderWindows(data,{...plan,station,exit},delay)
    const before=steps.find(s=>s.until>=shorter)
    if (!before) continue
    result.possible++
    const after=steps.find(s=>s.until>=longer)
    if (!after) {
      result.lost++
      const trial={...plan,station,exit,minutes:plan.minutes-delay,order:longer}
      const extra=furtherChoice(data,trial)
      if (extra) result.recovered.push({station,exit,row:extra})
    } else if (before.row.store!==after.row.store) result.changed++
  }
  return result
}

// A shop ID can have a different route from the original meeting exit.
// Keep wait relative to the original start so neither route gets extra time.
export function localReply(data,{plan,start,options,id},now) {
  if (!Number.isSafeInteger(now) || now<start || !validBreak(plan)) return null
  const elapsed=now-start
  const rows=routesAt(data,plan).map(row=>({
    ...option(row,plan.exit),fits:row.spare*60000>=elapsed
  }))
  const same=rows.find(row=>row.store===options[id]?.store)
  return {same,pick:rows.find(row=>row.fits),rows}
}

export function replyBoard(data,plan,store=null,fixed=false) {
  const board={options:[],fixedCount:0,topCount:0}
  if (!validBreak(plan) || typeof fixed!=='boolean' || !Array.isArray(data?.brands)) return board
  const {pick,rows}=outAndBack(data,plan)
  const here=rows.filter(row=>row.fits)
  board.fixedCount=countBrands(here)
  board.topCount=countBrands(here.filter(row=>row.brand.first))

  // A saved branch that no longer fits must never turn into a different one.
  const first=store===null?pick:here.find(row=>row.store===store)
  if (!first) return board
  board.options.push(option(first,plan.exit))

  const alternatives=[]
  for (const exit of fixed?[plan.exit]:availableExits(plan.station)) {
    const list=exit===plan.exit?here:routesAt(data,{...plan,exit})
    for (const row of list) {
      if (row.fits && row.brand.index!==first.brand.index) alternatives.push(option(row,exit))
    }
  }
  const [other]=alternatives.sort((a,b)=>b.wait-a.wait ||
    Number(b.exit===plan.exit)-Number(a.exit===plan.exit) ||
    b.brand.first-a.brand.first || b.brand.top-a.brand.top ||
    a.brand.ranks[0].rank-b.brand.ranks[0].rank ||
    a.metres-b.metres || a.store-b.store || (a.exit<b.exit?-1:a.exit>b.exit?1:0))
  if (other) board.options.push(other)
  return board
}

// A reply must arrive before the cutoff. Exactly at the cutoff a person
// already standing at the exit may still leave without waiting for a reply.
export function replyTarget(options,delay=2) {
  return options.find(item=>item.wait>delay) || options.find(item=>item.wait===delay)
}

// Choose within the remaining budget, including a lower-ranked alternative.
// The original list of candidates in a copied link never changes.
export function exitAtDelay(data,plan,delay=2,focus='') {
  const {rows,closest}=outAndBack(data,plan,focus)
  return rows.find(row=>row.spare>=delay) || closest
}

// Hold the exit fixed. A rank reversal requires *every* first choice to
// disappear while at least one lower-ranked brand still fits at that exit.
// Retain only the latest calculation for each immutable weekly data object.
const recent=new WeakMap()
function compareExits(data,plan,delay) {
  if (!validBreak(plan) || !Array.isArray(data?.brands) || !data.brands.length ||
      !Number.isInteger(delay) || delay<1 || delay>=plan.minutes) return null
  const key=[plan.minutes,plan.order,plan.speed,plan.spare,delay].join('/')
  const saved=recent.get(data)
  if (saved?.key===key) return saved
  if (!data.brands.every(b=>Number.isInteger(b?.index) && Number.isInteger(b.first) && b.first>=0 &&
      Number.isInteger(b.top) && b.top>=b.first && Array.isArray(b.ranks) && b.top<=b.ranks.length &&
      b.ranks.length && b.ranks.every(r=>Number.isInteger(r?.rank) && r.rank>=1 && r.rank<=6))) return null
  const reach={total:exitWalks.length,firstNow:0,firstLater:0,topLater:0,switched:0,neverFirst:0}
  // Count each brand once per exit, even if two branches share the exit.
  // Brand counts can overlap. The reach above counts the union only once.
  const firsts=new Map()
  const list=[]
  for (const [station,exit,paths] of exitWalks) {
    // Keep every mapped exit in the denominator. Even one route can qualify.
    if (!paths.length) continue
    const rows=routesAt(data,{...plan,station,exit})
    let counted
    for (const row of rows) {
      if (!row.brand.first) continue
      const key=row.brand.index
      if (!firsts.has(key)) firsts.set(key,{brand:row.brand,now:0,later:0})
      if (!row.fits) continue
      counted??=new Map()
      counted.set(key,Math.max(counted.get(key)??0,row.spare))
    }
    if (counted) for (const [key,wait] of counted) {
      firsts.get(key).now++
      if (wait>=delay) firsts.get(key).later++
    }
    const before=rows.find(row=>row.fits && row.brand.first)
    if (before) reach.firstNow++
    const after=rows.find(row=>row.spare>=delay)
    if (!after) continue
    // routesAt includes only top-three brands and puts all first choices first.
    reach.topLater++
    if (after.brand.first) {
      reach.firstLater++
      continue
    }
    if (!before) {
      reach.neverFirst++
      continue
    }
    const leaders=[]
    for (const row of rows) {
      if (row.fits && row.brand.first && !leaders.some(r=>r.brand.index===row.brand.index))
        leaders.push(option(row,exit))
    }
    list.push({station,exit,before:leaders[0],after:option(after,exit),leaders})
  }
  // Start with the strongest consensus, then the largest drop in rank.
  // Stable sorting preserves the original exit order for remaining ties.
  list.sort((a,b)=>b.before.brand.first-a.before.brand.first ||
    b.after.brand.ranks[0].rank-a.after.brand.ranks[0].rank)
  reach.switched=list.length
  const ranking=[...firsts.values()].sort((a,b)=>b.brand.first-a.brand.first || b.now-a.now)
  const result={key,list,reach,ranking}
  recent.set(data,result)
  return result
}

export function firstChoiceExits(data,plan,delay=2) {
  return compareExits(data,plan,delay)?.ranking.map(row=>({...row})) || []
}

export function rankReversals(data,plan,delay=2) {
  return compareExits(data,plan,delay)?.list.slice() || []
}

export function replyReach(data,plan,delay=2) {
  const result=compareExits(data,plan,delay)
  return result?{...result.reach}:null
}

// Preserve the citywide example order but open the visitor's exit first.
export function localReversals(data,plan,delay=2) {
  const rows=rankReversals(data,plan,delay)
  const index=rows.findIndex(r=>r.station===plan.station && r.exit===plan.exit)
  if (index>0) rows.unshift(...rows.splice(index,1))
  return rows
}

const prefix=breakPrefix+'wait/'
const timeOK=t=>Number.isSafeInteger(t) && t>=0 && t<=8640000000000000

// Catch copying errors, including a changed digit in an otherwise valid time.
// The link is public. This check does not authenticate the sender.
function checkDigits(text) {
  let n=0
  for (const c of text) n=(n*31+c.charCodeAt(0))%65521
  return n.toString(36)
}

function encode(data,plan,start,store,options,fixed,kind='') {
  if (!options.length || !timeOK(start) || !timeOK(start+plan.minutes*60000) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(data.week) || !/^[a-f0-9]{20}$/.test(data.ref)) return ''
  const route=coffeeLink(plan,store)
  if (!route) return ''
  const choices=options.map(o=>[o.exit,o.store,o.need].join('.')).join('_')
  const text=prefix+[data.week,data.ref,start,route.slice(breakPrefix.length),choices].join('/')+(fixed?'/fixed':'')+(kind?'/'+kind:'')
  return text+'/'+checkDigits(text)
}

export function replyHash(data,plan,startMs,store=null,fixed=false) {
  return encode(data,plan,startMs,store,replyBoard(data,plan,store,fixed).options,fixed)
}

// Older links used the same fragment for a single suggestion and the first
// answer to a fixed pair. Identify only newly issued pairs that need it.
export function questionHash(data,plan,start,store=null,fixed=false) {
  const {options}=replyBoard(data,plan,store,fixed)
  const pair=fixed && store!=null && options.length===2
  return encode(data,plan,start,store,options,fixed,pair?'pair':'')
}

// An unsolicited alternative proposes one branch. Do not include a
// second shop from a newly calculated board in the message or address.
export function offerHash(data,plan,start,store) {
  if (store==null) return ''
  const [row]=replyBoard(data,plan,store,true).options
  return row?.wait?encode(data,plan,start,store,[row],true,'offer'):''
}

export function readReply(data,hash,nowMs) {
  if (!timeOK(nowMs) || typeof hash!=='string' || hash.length>160 || !hash.startsWith(prefix)) return null
  const [week,ref,stamp,edition,fields,,mode,kind]=hash.slice(prefix.length).split('/')
  const fixed=mode==='fixed'
  const start=Number(stamp)
  if (data?.week!==week || data.ref!==ref || !timeOK(start) || start>nowMs) return null
  const route=readCoffeeLink(breakPrefix+edition+'/'+fields)
  if (!route || route.other!==undefined) return null
  const {plan,store}=route
  const {options}=replyBoard(data,plan,store,fixed)
  if (fixed && kind==='offer') {
    if (hash!==offerHash(data,plan,start,store)) return null
    return {plan,store,start,options:options.slice(0,1),fixed,offer:true}
  }
  if (fixed && kind==='pair') {
    if (hash!==questionHash(data,plan,start,store,fixed)) return null
    return {plan,store,start,options,fixed,paired:true}
  }
  if (hash!==encode(data,plan,start,store,options,fixed)) return null
  // Preserve expired choices too. The UI must never restart the original clock.
  return {plan,store,start,options,fixed}
}
