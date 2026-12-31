import test from 'node:test'
import assert from 'node:assert/strict'
import {sample} from '../public/lib/coffeesample.mjs'
import {cafes} from '../public/lib/coffeestops.mjs'
import {exitWalks,moreCafes} from '../public/lib/exitwalks.mjs'
import {coffeeWeek} from '../public/lib/meet.mjs'
import {initialBreak,withoutService,saveCoffeeChoice,readCoffeeChoice,routesAt,coffeeLink} from '../public/lib/roundtrip.mjs'
import {replyReach,rankReversals,firstChoiceExits,exitAtDelay,replyBoard,replyTarget} from '../public/lib/replytime.mjs'

const data=coffeeWeek(sample)
const plan=initialBreak()
const shops=cafes.concat(moreCafes)

// Check the original answer ranks against a distance limit for each leg,
// independently of route sorting, spare minutes and the selected branches.
function countPaths(week,p,delay) {
  const ranks=new Map()
  for (const {picks} of week.rows) for (const pick of picks) {
    const brand=week.brands.find(b=>b.id===pick.id)
    if (brand.index<0 || brand.ambiguous) continue
    ranks.set(brand.index,Math.min(ranks.get(brand.index) ?? Infinity,pick.rank))
  }
  const limit=wait=>Math.floor((p.minutes-p.order-p.spare-wait)/2)*p.speed
  const result={total:exitWalks.length,firstNow:0,firstLater:0,topLater:0,switched:0,neverFirst:0}
  for (const [,,paths] of exitWalks) {
    const can=(rank,wait)=>paths.some(([store,m])=>m<=limit(wait) && ranks.get(shops[store][0])<=rank)
    const first=can(1,0),later=can(3,delay)
    if (first) result.firstNow++
    if (can(1,delay)) result.firstLater++
    else if (later) result[first?'switched':'neverFirst']++
    if (later) result.topLater++
  }
  return result
}

test('every exit counts once, including single routes and exits without a registered walk',()=>{
  const expected={total:1511,firstNow:458,firstLater:104,topLater:152,switched:10,neverFirst:38}
  assert.deepEqual(replyReach(data,plan),expected)
  const [station,exit]=exitWalks.find(([,,paths])=>!paths.length)
  assert.deepEqual(replyReach(data,{...plan,station,exit}),expected)
  const changed=replyReach(data,plan)
  changed.firstNow=0
  rankReversals(data,plan).pop()
  assert.deepEqual(replyReach(data,plan),expected)
  assert.equal(rankReversals(data,plan).length,expected.switched)
})

test('a third-place mention and a full answer affect different groups of exits',()=>{
  // Simulate a week without one third-place mention using the public example.
  const board=structuredClone(sample)
  board.week='2026-12-20'
  for (const row of board.questions[0].lines) row.stops=row.stops.filter(s=>s.name!=='더리터')
  const otherWeek=coffeeWeek(board)
  assert.deepEqual(replyReach(otherWeek,plan),{
    total:1511,firstNow:458,firstLater:104,topLater:150,switched:10,neverFirst:36
  })
  assert.deepEqual(replyReach(otherWeek,plan),countPaths(otherWeek,plan,2))
  const fewer=withoutService(data,'Google AI Overviews')
  const expected={total:1511,firstNow:186,firstLater:45,topLater:150,switched:13,neverFirst:92}
  assert.deepEqual(replyReach(fewer,plan),expected)
  assert.deepEqual(replyReach(fewer,plan),countPaths(fewer,plan,2))
  assert.equal(replyReach(data,plan).firstNow,458)
})

test('the deadline includes exact fits and responds to each time and walking assumption',()=>{
  for (const [fields,delay] of [[{},1],[{},2],[{},4],[{},9],[{minutes:3},2],[{minutes:11},2],
    [{minutes:11,order:5},2],[{minutes:11,order:5,spare:0},2],
    [{minutes:11,order:5,spare:0,speed:90},2],[{minutes:17,order:4,spare:3,speed:60},3]]) {
    const p={...plan,...fields}
    const rows=rankReversals(data,p,delay)
    const reach=replyReach(data,p,delay)
    assert.deepEqual(reach,countPaths(data,p,delay))
    assert.equal(reach.switched,rows.length)
    assert.equal(reach.topLater,reach.firstLater+reach.switched+reach.neverFirst)
  }
})

test('unmeasured chains, ambiguous brands and lower ranks never create a route',()=>{
  const brands=data.brands.map(b=>b.first?{...b,index:-1}:b.top?{...b,ambiguous:true}:b)
  assert.deepEqual(replyReach({...data,brands},plan),{
    total:1511,firstNow:0,firstLater:0,topLater:0,switched:0,neverFirst:0
  })
})

test('invalid inputs have no comparison and preserve the empty example list',()=>{
  const invalid=(week,p,delay)=>{
    assert.equal(replyReach(week,p,delay),null)
    assert.deepEqual(rankReversals(week,p,delay),[])
  }
  for (const delay of [0,-1,1.5,plan.minutes,Infinity,NaN,'2',null]) invalid(data,plan,delay)
  for (const week of [null,{},{brands:[]},{brands:[null]},{brands:[{}]}]) invalid(week,plan,2)
  for (const fields of [{first:-1},{top:0},{ranks:[{rank:0}]}])
    invalid({brands:[{...data.brands[0],...fields}]},plan,2)
  for (const fields of [{station:-1},{exit:4},{minutes:46},{order:0},{spare:-1},{speed:74}])
    invalid(data,{...plan,...fields},2)
  invalid(data,null,2)
})

test('first-place votes and reachable exits have opposite leaders in this snapshot',()=>{
  const rows=firstChoiceExits(data,plan)
  assert.deepEqual(rows.map(({brand,now,later})=>[brand.name,brand.first,now,later]),
    [['컴포즈커피',4,186,45],['메가커피',1,328,66]])
  for (const p of [plan,{...plan,speed:60,order:2},{...plan,minutes:21}]) {
    for (const {brand,now,later} of firstChoiceExits(data,p)) {
      const count=delay=>exitWalks.filter(([,,paths])=>paths.some(([store,m])=>
        shops[store][0]===brand.index && 2*Math.ceil(m/p.speed)+p.order+p.spare+delay<=p.minutes)).length
      assert.deepEqual([now,later],[count(0),count(2)])
    }
  }
  rows[0].now=999
  assert.equal(firstChoiceExits(data,plan)[0].now,186)
  const without=withoutService(data,'Google AI Overviews')
  assert.deepEqual(firstChoiceExits(without,plan).map(x=>x.now),[186])
  assert.deepEqual(firstChoiceExits(null,plan),[])
})

test('a preview never discards a reachable branch or prefers an expired reply',()=>{
  for (const minutes of [9,10,11,14]) for (const [station,exit] of exitWalks) {
    const p={...plan,station,exit,minutes}
    const route=exitAtDelay(data,p)
    const fits=routesAt(data,{...p,minutes:minutes-2}).find(o=>o.fits)
    assert.equal(route?.need<=minutes-2,!!fits)
    if (fits) assert.equal(route.store,fits.store)
    const {options}=replyBoard(data,p)
    const chosen=replyTarget(options)
    if (options.some(o=>o.wait>2)) assert.ok(chosen.wait>2)
    else if (options.some(o=>o.wait===2)) assert.equal(chosen.wait,2)
    else assert.equal(chosen,undefined)
  }
})


test('fixed-exit favorites round-trip without turning an old link into a restriction',()=>{
  for (const [station,exit] of exitWalks) {
    const p={...plan,station,exit}
    const store=routesAt(data,p)[0]?.store??null
    const route=coffeeLink(p,store)
    assert.deepEqual(readCoffeeChoice(route),{plan:p,store,fixed:false})
    assert.equal(saveCoffeeChoice({plan:p,store}),route)
    const fixed=saveCoffeeChoice({plan:p,store,fixed:true})
    assert.deepEqual(readCoffeeChoice(fixed),{plan:p,store,fixed:true})
    assert.equal(readCoffeeChoice('only:'+fixed),null)
  }
  for (const bad of [null,false,'only:','only:a','']) assert.equal(readCoffeeChoice(bad),null)
})

