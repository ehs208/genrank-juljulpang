import test from 'node:test'
import assert from 'node:assert/strict'
import {sample} from '../public/lib/coffeesample.mjs'
import {coffeeWeek} from '../public/lib/meet.mjs'
import {exitWalks,routeEdition} from '../public/lib/exitwalks.mjs'
import {stationIndex} from '../public/lib/rail.mjs'
import {initialBreak,branchName,placeName,coffeeLink,readCoffeeLink,routesAt,withoutService} from '../public/lib/roundtrip.mjs'
import {localReversals,rankReversals,replyBoard,replyHash,readReply} from '../public/lib/replytime.mjs'

const data=coffeeWeek(sample)
const start=Date.parse('2026-12-31T23:59:10+09:00')
const at=(name,exit,minutes=10)=>({...initialBreak(),station:stationIndex(name),exit,minutes})
const plan=at('당산','4')
const short=o=>[o.exit,branchName(o),o.need,o.wait]

test('the first route keeps the selected exit and the other brand maximizes time to reply',()=>{
  const {options,fixedCount,topCount}=replyBoard(data,plan)
  assert.deepEqual(options.map(short),[
    ['4','더리터 당산역점',9,1],['8','컴포즈커피 당산중앙점',7,3]
  ])
  assert.deepEqual([fixedCount,topCount],[1,0])
  assert.equal(replyBoard(data,{...plan,minutes:8}).options.length,0)
  assert.equal(replyBoard(data,{...plan,minutes:9}).options[0].wait,0)
  assert.equal(replyBoard(data,at('개롱','1')).options.length,1)
})

test('manual selection is stable and cannot switch to a different shop after a menu change',()=>{
  const p=at('구산','3')
  const {options}=replyBoard(data,p)
  assert.deepEqual(options.map(short),[
    ['3','컴포즈커피 구산역점',9,1],['3','메가커피 구산역점',7,3]
  ])
  const store=options[1].store
  assert.equal(replyBoard(data,p,store).options[0].store,store)
  const h=replyHash(data,p,start,store)
  assert.deepEqual(readReply(data,h,start),{plan:p,start,store,options:replyBoard(data,p,store).options,fixed:false})
  const shorter={...p,minutes:8}
  assert.deepEqual(replyBoard(data,shorter,options[0].store),{options:[],fixedCount:1,topCount:1})
  assert.equal(replyHash(data,shorter,start,options[0].store),'')
  assert.equal(replyBoard(data,p,String(store)).options.length,0)
  assert.equal(replyBoard(data,p,-1).options.length,0)
})

test('a link keeps both original deadlines across midnight and after both choices expire',()=>{
  const h=replyHash(data,plan,start)
  assert.ok(h.startsWith('#trip/coffee/wait/'))
  assert.equal(new URL(h,'https://example.org/').hash,h)
  assert.equal(readCoffeeLink(h),null)
  const {options}=replyBoard(data,plan)
  for (const elapsed of [0,59999,60001,120000,180001,86400000]) {
    const opened=readReply(data,h,start+elapsed)
    assert.deepEqual(opened,{plan,start,store:null,options,fixed:false})
    assert.equal(opened.options[1].wait*60000+opened.start,start+180000)
  }
  const p=at('강남구청','3-1',9)
  const tied=readReply(data,replyHash(data,p,start),start)
  assert.deepEqual(tied.options.map(o=>[o.exit,o.wait]),[['3-1',0],['3-1',0]])
})

test('a fixed meeting exit survives sharing even when both modes offer the same two shops',()=>{
  const old='#trip/coffee/wait/2026-12-27/b93b1bc75b56f0e8b459/1798729150000/3563cb9a90/49.4.10.3.2.75/4.176.9_8.171.7/17ii'
  assert.equal(replyHash(data,plan,start),old)
  assert.equal(replyHash(data,plan,start,null,false),old)
  assert.equal(readReply(data,old,start).fixed,false)
  const one=replyBoard(data,plan,null,true)
  assert.deepEqual(one.options.map(short),[['4','더리터 당산역점',9,1]])
  const only=replyHash(data,plan,start,null,true)
  assert.deepEqual(readReply(data,only,start+120000),{plan,start,store:null,options:one.options,fixed:true})
  const p=at('길동','1')
  const store=replyBoard(data,p).options[0].store
  const free=replyHash(data,p,start,store,false)
  const fixed=replyHash(data,p,start,store,true)
  assert.notEqual(free,fixed)
  const opened=readReply(data,fixed,start)
  assert.deepEqual(opened.options,readReply(data,free,start).options)
  assert.ok(opened.fixed && opened.options.every(o=>o.exit===p.exit))
  assert.equal(readReply(data,fixed.replace('/fixed/','/'),start),null)
  assert.equal(replyHash(data,p,start,store,'false'),'')
})

test('the same coffee plan alone, stale source, changed start and malformed links are rejected',()=>{
  const h=replyHash(data,plan,start)
  for (const value of ['',null,[],coffeeLink(plan),h+'/',h+'\n',h.slice(0,-1),h+'a'.repeat(180),
    h.replace(String(start),String(start-1)),h.replace('4.10.3','4.11.3'),h.replace(routeEdition,'stale'),
    h.replace('8.171.7','9.171.7'),h.replace('4.176.9','4.176.3')]) {
    assert.notEqual(value,h)
    assert.equal(readReply(data,value,start),null)
  }
  assert.equal(readReply(data,h,start-1),null)
  assert.equal(readReply({...data,week:'2026-12-20'},h,start),null)
  assert.equal(readReply({...data,ref:'a'.repeat(20)},h,start),null)
  assert.equal(readReply(withoutService(data,'Google AI Overviews'),h,start),null)
  for (const bad of [-1,NaN,Infinity,'2000',0.5,Number.MAX_SAFE_INTEGER]) {
    assert.equal(replyHash(data,plan,bad),'')
    assert.equal(readReply(data,h,bad),null)
  }
  for (const bad of [null,{}, {...plan,speed:74}, {...plan,minutes:9.8}]) {
    assert.deepEqual(replyBoard(data,bad),{options:[],fixedCount:0,topCount:0})
    assert.equal(replyHash(data,bad,start),'')
  }
  assert.equal(readReply(null,h,start),null)
})

test('the first-ranked brands can both time out at one exit before a third-place choice',()=>{
  const rows=rankReversals(data,plan)
  const first=rows[0]
  assert.equal(placeName(first),'길동역 1번 출구')
  assert.deepEqual(short(first.before),['1','컴포즈커피 길동중앙점',9,1])
  assert.deepEqual(short(first.after),['1','빽다방 길동역점',7,3])
  assert.equal(first.before.brand.first,4)
  assert.equal(first.after.brand.ranks[0].rank,3)
  assert.deepEqual(first.leaders.map(short),[['1','컴포즈커피 길동중앙점',9,1],['1','메가커피 길동역점',9,1]])
  assert.equal(placeName(rows[1]),'길동역 3번 출구')
  for (const [i,row] of rows.entries()) {
    const {station,exit,leaders}=row
    const eligible=routesAt(data,{...plan,station,exit}).filter(r=>r.fits && r.brand.first)
    assert.deepEqual(leaders.map(r=>r.brand.index),[...new Set(eligible.map(r=>r.brand.index))])
    assert.ok(leaders.every(o=>o.exit===exit && o.wait<2))
    if (!i) continue
    const prev=rows[i-1]
    assert.ok(prev.before.brand.first>row.before.brand.first ||
      (prev.before.brand.first===row.before.brand.first && prev.after.brand.ranks[0].rank>=row.after.brand.ranks[0].rank))
  }
  assert.equal(new Set(rows.map(placeName)).size,10)
  assert.equal(new Set(rows.map(x=>x.station)).size,8)
  assert.ok(!rows.some(x=>x.station===plan.station && x.exit===plan.exit))
  assert.equal(rankReversals(data,plan,1).length,0)
  assert.equal(rankReversals(data,plan,4).length,0)
  assert.equal(rankReversals(data,{...plan,minutes:11}).length>0,true)
  assert.equal(rankReversals(withoutService(data,'Google AI Overviews'),plan).length,13)
})

test('every timed offer is based on a measured walk and a distinct brand on the same weekly board',()=>{
  const counts={now:0,first:0,two:0,oneLeft:0,both:0,neither:0}
  const reversed=rankReversals(data,plan)
  for (const [station,exit] of exitWalks) {
    const p={...plan,station,exit}
    const {options,fixedCount,topCount}=replyBoard(data,p)
    const here=routesAt(data,p).filter(r=>r.fits)
    const fixed=replyBoard(data,p,null,true)
    assert.equal(fixed.options.length,Math.min(fixedCount,2))
    assert.ok(fixed.options.every(o=>o.exit===exit))
    const hasTopLater=here.some(r=>r.brand.first && r.need<=8)
    assert.equal(!!reversed.find(r=>r.station===station && r.exit===exit),
      !!topCount && !hasTopLater && here.some(r=>r.need<=8))
    assert.equal(!!fixedCount,!!options.length)
    if (topCount) counts.first++
    if (!options.length) continue
    counts.now++
    assert.equal(options[0].exit,exit)
    assert.deepEqual(readReply(data,replyHash(data,p,start),start+120000).options,options)
    if (options.length===1) continue
    counts.two++
    assert.notEqual(options[0].brand.index,options[1].brand.index)
    const left=options.filter(o=>o.wait>=2)
    counts[['neither','oneLeft','both'][left.length]]++
  }
  assert.deepEqual(counts,{now:575,first:458,two:398,oneLeft:173,both:54,neither:171})
})

test('the selected exit opens first without changing the cached city comparison',()=>{
  const local=at('공릉','4')
  const all=rankReversals(data,plan)
  const rows=localReversals(data,local)
  assert.equal(rows[0].station,local.station)
  assert.equal(rows[0].exit,local.exit)
  assert.deepEqual(rows.slice(1),all.filter(x=>x!==rows[0]))
  assert.deepEqual(localReversals(data,plan),all)
  assert.equal(rows[0].before.brand.ranks[0].service,'Google AI Overviews')
  assert.equal(rows[0].after.brand.ranks[0].service,'GPT-6 Luna')
})
