// Each option is a separate round trip. Changing the meeting exit assumes
// friends agree on it before leaving, not that walking between exits is free.
import {availableExits,breakPrefix,coffeeLink,outAndBack,readCoffeeLink,routesAt,validBreak} from './roundtrip.mjs'
import {exitWalks} from './exitwalks.mjs'

const option=(row,exit)=>({...row,exit,wait:row.spare})
const countBrands=rows=>new Set(rows.map(row=>row.brand.index)).size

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

// Hold the exit fixed. A rank reversal requires *every* first choice to
// disappear while at least one lower-ranked brand still fits at that exit.
// Retain only the latest calculation for each immutable weekly data object.
const recent=new WeakMap()
export function rankReversals(data,plan,delay=2) {
  if (!validBreak(plan) || !Array.isArray(data?.brands) ||
      !Number.isInteger(delay) || delay<1 || delay>=plan.minutes) return []
  const key=[plan.minutes,plan.order,plan.speed,plan.spare,delay].join('/')
  const saved=recent.get(data)
  if (saved?.key===key) return saved.list.slice()
  const list=[]
  for (const [station,exit,paths] of exitWalks) {
    if (paths.length<2) continue
    const rows=routesAt(data,{...plan,station,exit})
    const before=rows.find(row=>row.fits && row.brand.first)
    if (!before || before.spare>=delay) continue
    const after=rows.find(row=>row.spare>=delay)
    // routesAt orders all brands with a first-place vote before other brands.
    if (!after || after.brand.first) continue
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
  recent.set(data,{key,list})
  return list.slice()
}

// Preserve the citywide example order but open the visitor's exit first.
export function localReversals(data,plan) {
  const rows=rankReversals(data,plan)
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

function encode(data,plan,start,store,options,fixed) {
  if (!options.length || !timeOK(start) || !timeOK(start+plan.minutes*60000) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(data.week) || !/^[a-f0-9]{20}$/.test(data.ref)) return ''
  const route=coffeeLink(plan,store)
  if (!route) return ''
  const choices=options.map(o=>[o.exit,o.store,o.need].join('.')).join('_')
  const text=prefix+[data.week,data.ref,start,route.slice(breakPrefix.length),choices].join('/')+(fixed?'/fixed':'')
  return text+'/'+checkDigits(text)
}

export function replyHash(data,plan,startMs,store=null,fixed=false) {
  return encode(data,plan,startMs,store,replyBoard(data,plan,store,fixed).options,fixed)
}

export function readReply(data,hash,nowMs) {
  if (!timeOK(nowMs) || typeof hash!=='string' || hash.length>160 || !hash.startsWith(prefix)) return null
  const [week,ref,stamp,edition,fields,,mode]=hash.slice(prefix.length).split('/')
  const fixed=mode==='fixed'
  const start=Number(stamp)
  if (data?.week!==week || data.ref!==ref || !timeOK(start) || start>nowMs) return null
  const route=readCoffeeLink(breakPrefix+edition+'/'+fields)
  if (!route || route.other!==undefined) return null
  const {plan,store}=route
  const {options}=replyBoard(data,plan,store,fixed)
  if (hash!==encode(data,plan,start,store,options,fixed)) return null
  // Preserve expired choices too. The UI must never restart the original clock.
  return {plan,store,start,options,fixed}
}
