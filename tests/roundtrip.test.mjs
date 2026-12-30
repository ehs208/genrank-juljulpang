import test from 'node:test'
import assert from 'node:assert/strict'
import {sample} from '../public/lib/coffeesample.mjs'
import {cfDetails,coffeePage} from '../public/lib/coffeeview.mjs'
import {meetData} from '../public/lib/meetview.mjs'
import {coffeeWeek} from '../public/lib/meet.mjs'
import {cafes,chains} from '../public/lib/coffeestops.mjs'
import {stations,stationIndex} from '../public/lib/rail.mjs'
import {exitWalks,moreCafes} from '../public/lib/exitwalks.mjs'
import {validBreak,initialBreak,routesAt,outAndBack,otherExit,availableExits,breakFor,branchName,
  beginWalk,readWalk,remaining,readBreak,breakHash,coffeeLink,readCoffeeLink,exitMessage,sharedStops,pairAt,pairMessage,pairedTrip,oppositeShop,splitPairs,selectedCafe,revisitTime,survey,withoutService,sameServices,byService,furtherChoice} from '../public/lib/roundtrip.mjs'

const data=coffeeWeek(sample)
const plan=initialBreak()
const all=cafes.concat(moreCafes)
const current=outAndBack(data,plan)
const at=(exit,minutes=10)=>({...plan,exit,minutes})
const time=Date.parse('2026-12-30T23:55:00+09:00')
test('a new method ends weekly comparisons but preserves a walk in progress',()=>{
  const past={...sample,reference:'b'.repeat(20),week:'2026-12-20',version:'7.2'}
  const both=meetData(sample,past,'/')
  assert.equal(both.previous.week,past.week)
  assert.equal(both.archive,null)
  const timer=beginWalk(both.previous,plan,current.pick,time)
  assert.ok(timer)
  const changed={...sample,questions:sample.questions.map(q=>({...q,question:'Changed question'}))}
  for (const board of [changed,...['8.0','7.no',null].map(version=>({...sample,version}))]) {
    const split=meetData(board,past,'/')
    assert.equal(split.previous,null)
    assert.equal(split.archive.ref,past.reference)
    const result=readWalk(JSON.stringify(timer),[split.current,split.archive],time+61000)
    assert.deepEqual(result.timer,timer)
    const page=coffeePage(split)
    assert.match(page,/측정 방식이 달라/)
    assert.doesNotMatch(page,/지난주엔|지난번엔|두 주에 공통/)
  }
  assert.equal(meetData(sample,null,'/').archive,null)
})

test('two exits can be sent as a single appointment without sharing local state',()=>{
  const base='https://example.org/site/?unrelated=yes#old'
  for (const exit of ['4','8']) {
    const message=exitMessage(data,at(exit),base)
    assert.match(message,/당산역 8번 출구/)
    assert.match(message,/컴포즈커피 당산중앙점/)
    assert.match(message,/4번은 편도 412m, 총 17분/)
    assert.match(message,/8번은 편도 59m, 총 7분/)
    assert.match(message,/출구 사이 이동은 별도/)
    assert.match(message,/지금 남은 시간은 다시 확인해 줘/)
    assert.ok(message.includes('시간 계산은 행선지, AI 답변 출처: GenRank.com '+data.week))
    assert.ok(!message.includes('unrelated'))
    const url=new URL(message.split('\n').at(-1))
    assert.equal(url.pathname,'/site/')
    assert.deepEqual(readCoffeeLink(url.hash),{plan:at('8'),store:current.leader.store,other:'4'})
  }
  for (const minutes of [6,17,45]) assert.equal(exitMessage(data,at('4',minutes),base),null)
  const focused=exitMessage(data,plan,base,current.pick.brand.id)
  assert.match(focused,/당산역 4번 출구[^]*더리터 당산역점[^]*3번은 편도 418m/)
  assert.deepEqual(readCoffeeLink(new URL(focused.split('\n').at(-1)).hash),{plan,store:current.pick.store,other:'3'})
  assert.equal(exitMessage(data,plan,base,'unknown'),null)
})

test('an exit comparison keeps one branch even when neither or both routes fit',()=>{
  const p={...plan,station:stationIndex('강동구청'),exit:'1'}
  const groups=sharedStops(data,p)
  const id=outAndBack(data,p).leader.store
  assert.equal(pairAt([],id,'1','5'),null)
  const pick=(a,b)=>pairAt(groups,id,a,b)
  const send=x=>pairMessage(data,p,'https://example.org/?drop=1',x)
  const edge=pick('1','5')
  assert.deepEqual([edge.a.metres,edge.a.need,edge.b.metres,edge.b.need],[91,9,239,13])
  assert.equal(edge.best.exit,'1')
  assert.equal(pick('5','1').best.exit,'1')
  assert.equal(send(pick('4','5')),null)
  assert.match(send(pick('1','2')),/2번 출구[^]*둘 다 10분/)
  assert.equal(pick('2','3').best.exit,'2')
  assert.equal(pick('3','2').best.exit,'2')
  assert.equal(pick('5','5').b.exit,'2')
  const dest=readCoffeeLink(new URL(send(edge).split('\n').at(-1)).hash)
  assert.equal(selectedCafe(data,dest.plan,dest.store).store,id)
  assert.equal(dest.plan.exit,'1')
  assert.equal(sharedStops(data,p,'missing').length,0)
})

test('a friend can keep the second exit, change the deadline and answer with either route that fits',()=>{
  const p={...plan,station:stationIndex('강동구청'),exit:'1'}
  const shop=outAndBack(data,p).leader
  const link=coffeeLink(p,shop.store,'5')
  assert.deepEqual(readCoffeeLink(link),{plan:p,store:shop.store,other:'5'})
  const invite=pairedTrip(data,p,shop,'5')
  assert.equal(invite.here.need,9)
  assert.equal(invite.there.need,13)
  const home='https://example.org/'
  assert.equal(pairMessage(data,p,home,invite,invite.there),null)
  const late={...p,exit:'5',minutes:13}
  const fixed=selectedCafe(data,late,shop.store)
  const answer=pairedTrip(data,late,fixed,'1','1')
  assert.deepEqual([answer.a.exit,answer.b.exit,answer.here.exit],['1','5','5'])
  const text=pairMessage(data,late,home,answer,answer.here)
  assert.match(text,/5번 출구에서 볼까[^]*둘 다 13분/)
  assert.ok(text.includes('시간 계산은 행선지, AI 답변 출처: GenRank.com '+data.week))
  assert.deepEqual(readCoffeeLink(new URL(text.split('\n').at(-1)).hash),{plan:late,store:shop.store,other:'1'})
  assert.equal(pairedTrip(data,p,null,'5'),null)
  assert.equal(pairedTrip(data,p,shop,'1'),null)
  assert.equal(pairedTrip(data,p,shop,'99'),null)
  const clean=coffeeLink(p,shop.store)
  assert.equal(coffeeLink(p,null,'5'),'')
  assert.equal(coffeeLink(p,shop.store,'1'),'')
  for (const bad of ['_','_0','_1','_05','_99','_5_','_5~1','_5_6','_5%20','_5<script>']) {
    assert.equal(readCoffeeLink(clean+bad),null)
  }
})

test('changing the café can reverse which of the original exits works',()=>{
  const p=at('8')
  const shop=outAndBack(data,p).leader
  const invite=pairedTrip(data,p,shop,'4')
  const swap=oppositeShop(data,p,invite)
  assert.deepEqual([branchName(swap),swap.exit,swap.need],['더리터 당산역점','4',9])
  const reply=pairedTrip(data,plan,swap,'8','8')
  assert.equal(reply.there.need,13)
  assert.equal(oppositeShop(data,plan,reply).store,shop.store)
  const reduced=withoutService(data,'Google AI Overviews')
  assert.equal(oppositeShop(reduced,p,invite),null)
  assert.equal(oppositeShop(data,p,pairedTrip(data,p,shop,'9')),null)
  const now=splitPairs(data,plan)
  const missing=splitPairs(reduced,plan)
  assert.equal(now.stations,44)
  assert.equal(now.pairs.size,154)
  const absent=[...now.pairs].filter(key=>!missing.pairs.has(key)).sort()
  const cases=['4','5'].flatMap(a=>['6','7','8'].map(b=>[plan.station,a,b].join('/')))
  assert.deepEqual(absent,cases)
})

test('shared stops include only verified paths to the very same shop',()=>{
  for (const station of new Set(exitWalks.map(([s])=>s))) {
    const p={...plan,station}
    for (const rows of sharedStops(data,p)) {
      assert.ok(rows.length>=2)
      assert.equal(new Set(rows.map(r=>r.exit)).size,rows.length)
      for (const row of rows) {
        const pair=pairAt([rows],row.store,row.exit)
        assert.equal(pair.a.store,pair.b.store)
        assert.equal(pair.a.exit,row.exit)
        assert.notEqual(pair.a.exit,pair.b.exit)
        const expected=Math.min(pair.a.need,pair.b.need)
        assert.equal(pair.best?.need,expected<=p.minutes?expected:undefined)
        if (pair.best) {
          const msg=pairMessage(data,p,'https://example.org/',pair)
          const result=readCoffeeLink(new URL(msg.split('\n').at(-1)).hash)
          const pick=selectedCafe(data,result.plan,result.store)
          assert.equal(pick.store,row.store)
          assert.equal(pick.need,expected)
          const reopened=pairedTrip(data,result.plan,pick,result.other)
          assert.equal(reopened.here.need,expected)
          assert.equal(reopened.there.exit,row.exit===pair.best.exit?pair.b.exit:row.exit)
        }
      }
    }
  }
})

test('weekly comparison keeps a second count with the same services',()=>{
  const subset=withoutService(data,'Google AI Overviews')
  const pair=sameServices(data,subset)
  assert.equal(pair.count,subset.rows.length)
  assert.equal(sameServices(data,null),null)
  assert.equal(sameServices(data,{...data,rows:[...data.rows].reverse()}),null)
  assert.equal(outAndBack(pair.current,plan).pick,undefined)
  assert.ok(survey(data,subset,plan).appeared>0)
  assert.deepEqual(survey(data,subset,plan).common,{count:subset.rows.length,appeared:0,changed:0,disappeared:0})
  const onlyOther=subset.rows.reduce((d,row)=>withoutService(d,row.name),data)
  assert.deepEqual(survey(onlyOther,subset,plan).common,{count:0})
})

test('one eligible path per chain and exit, geometry agrees with the walked length',()=>{
  assert.equal(exitWalks.length,1511)
  assert.equal(new Set(exitWalks.map(([s,e])=>s+':'+e)).size,exitWalks.length)
  assert.equal(new Set(exitWalks.map(([s])=>s)).size,240)
  let count=0
  for (const [s,e,paths] of exitWalks) {
    assert.ok(stations[s] && availableExits(s).includes(e))
    assert.match(e,/^[1-9][0-9]?(-[0-9])?$/)
    const seen=new Set()
    for (const [store,walk,points] of paths) {
      const [index,,address]=all[store]
      assert.ok(chains[index] && address && !seen.has(index))
      seen.add(index)
      assert.ok(Number.isInteger(walk) && walk>0 && walk<=420)
      assert.ok(points.length>=2 && points.length%2===0 && points.every(Number.isInteger))
      let m=0
      for (let i=0;i<points.length;i+=2) m+=Math.hypot(points[i]-(points[i-2]||0),points[i+1]-(points[i-1]||0))
      assert.ok(Math.abs(m-walk)<=Math.max(6,walk*.035),JSON.stringify([s,e,store,m,walk]))
      count++
    }
  }
  assert.equal(count,3445)
})

test('the starting exit controls the whole round trip, including the return leg',()=>{
  assert.equal(plan.station,stationIndex('당산'))
  assert.deepEqual(current.rows.map(c=>[branchName(c),c.metres,c.walk,c.need,c.turn,c.fits]),[
    ['컴포즈커피 당산중앙점',412,6,17,2,false],
    ['빽다방 당산역점',282,4,13,4,false],
    ['더리터 당산역점',91,2,9,6,true]
  ])
  const other=otherExit(data,plan,current)
  assert.equal(other.exit,'8')
  assert.equal(other.item.store,current.leader.store)
  assert.equal(other.item.metres,59)
  assert.equal(other.item.need,7)
  assert.ok(other.item.fits)
  assert.equal(outAndBack(data,at('8')).pick.store,current.leader.store)
  assert.equal(otherExit(data,at('8'),outAndBack(data,at('8'))).exit,'4')
  assert.equal(outAndBack(data,at('4',8)).pick,undefined)
  assert.equal(outAndBack(data,at('4',9)).pick.store,current.pick.store)
  assert.equal(outAndBack(data,at('4',13)).pick.brand.name,'빽다방')
  assert.equal(outAndBack(data,at('4',17)).pick.store,current.leader.store)
  assert.equal(outAndBack(data,{...plan,order:5}).pick,undefined)
  assert.equal(outAndBack(data,{...plan,spare:4}).pick,undefined)
  assert.equal(routesAt(data,{...plan,speed:60})[0].need,19)
})

test('a single answer changes the decision without changing any store',()=>{
  const source=current.pick.brand.ranks
  assert.deepEqual(source,[{service:'Google AI Overviews',rank:3}])
  const isolated=byService(data,plan)
  assert.equal(isolated.length,5)
  assert.deepEqual(isolated.filter(x=>x.pick).map(x=>[x.name,x.pick.store]),[['Google AI Overviews',current.pick.store]])
  assert.ok(isolated.every(r=>r.ranks.every(h=>h.rank<=3)))
  const reduced=withoutService(data,source[0].service)
  assert.equal(outAndBack(reduced,plan).pick,undefined)
  assert.equal(outAndBack(data,plan).pick.store,current.pick.store)
  const stats=survey(data,reduced,plan)
  assert.deepEqual([stats.stationCount,stats.mixedStations,stats.mixedExits],[240,148,938])
  assert.deepEqual([stats.exits,stats.compared,stats.fits,stats.present,stats.late,stats.backup,stats.split],
    [1511,1281,575,832,646,245,39])
  assert.equal(stats.held+stats.appeared+stats.disappeared+stats.changed,stats.exits)
  assert.ok(stats.appeared>0)
  assert.equal(stats.extended,20)
  assert.equal(furtherChoice(data,plan,current),null)
  for (const {station,exit,pick} of stats.furtherExamples) {
    const p={...plan,station,exit}
    assert.ok(!outAndBack(data,p).pick)
    assert.equal(pick.brand.top,0)
    assert.ok(pick.brand.ranks[0].rank>=4 && pick.fits)
    assert.ok(beginWalk(data,p,pick,time,pick.brand.id))
  }
  assert.equal(outAndBack(data,plan,'ffffffffffff').rows.length,0)
  assert.equal(routesAt({brands:[]},plan).length,0)
  assert.equal(routesAt(data,{...plan,exit:'100'}).length,0)
  const tied={...data,brands:data.brands.map(b=>({...b,first:1}))}
  assert.equal(survey(tied,null,plan).top,null)
})

test('the same departure budget is applied at every exit, including missing coverage',()=>{
  let noShop=0
  for(const [station,exit,paths] of exitWalks) {
    const local={...plan,station,exit}
    for (const p of [local,{...local,speed:60,order:5,spare:4,minutes:17}]) {
      const {rows,pick}=outAndBack(data,p)
      assert.ok(rows.every(x=>x.brand.top && paths.some(([shop])=>shop===x.store)))
      const result=outAndBack(data,p)
      const switchTo=otherExit(data,p,result)
      if (switchTo) {
        const q=outAndBack(data,{...p,exit:switchTo.exit})
        assert.ok([q.pick || q.closest,q.pick && q.leader].some(x=>x?.store===switchTo.item.store))
        if (switchTo.same) {
          assert.ok([result.pick || result.closest,result.pick && result.leader].some(x=>x?.store===switchTo.item.store))
          assert.notEqual(switchTo.item.fits,result.leader.fits)
        } else assert.ok(!result.pick && q.pick)
      }
      const accepted=rows.filter(x=>2*Math.ceil(x.metres/p.speed)<=p.minutes-p.order-p.spare)
      assert.equal(accepted.length===0,pick===undefined)
      if (!paths.length) noShop++
      if (!pick) continue
      assert.ok(pick.turn>=pick.walk+p.order && pick.turn+pick.walk+p.spare===p.minutes)
      assert.equal(pick.brand.first,Math.max(...accepted.map(c=>c.brand.first)))
    }
  }
  assert.equal(noShop,452)
  for (const b of data.brands) {
    const p=breakFor(data,b.id)
    const list=routesAt(data,p,b.id)
    assert.equal(list.length,b.name==='어반더치'?0:1)
    if (list.length) assert.equal(list[0].brand.id,b.id)
  }
})

test('a chosen shop remains distinct from the moving default, and a pin cannot change exits',()=>{
  const p={...plan,station:stationIndex('성수'),exit:'2'}
  const r=outAndBack(data,p)
  const choice=r.rows.find(x=>x.fits && x!==r.pick)
  const link=coffeeLink(p,choice.store)
  assert.deepEqual(readCoffeeLink(breakHash(p)),{plan:p,store:null})
  assert.deepEqual(readCoffeeLink(link),{plan:p,store:choice.store})
  assert.equal(branchName(selectedCafe(data,p,choice.store)),'빽다방 성수역점')
  assert.ok(!selectedCafe(data,{...p,minutes:8},choice.store).fits)
  assert.equal(selectedCafe(data,p,choice.store,r.pick.brand.id),null)
  assert.equal(selectedCafe({...data,brands:[]},p,choice.store),null)
  assert.equal(coffeeLink(plan,choice.store),'')
  for (const hash of [null,'',link+'~7',link+'.',link.replace('~','~0'),breakHash(plan)+'~'+choice.store])
    assert.equal(readCoffeeLink(hash),null)
})
test('checking directions cannot silently move the estimated meeting time',()=>{
  const start=100000,end=start+10*60000
  assert.equal(revisitTime(plan,start,start+29999).check,false)
  assert.deepEqual(revisitTime(plan,start,start+120000),{deadline:end,minutes:8,check:true})
  assert.equal(beginWalk(data,plan,current.pick,start+120000,'',end),null)
  assert.equal(beginWalk(data,plan,current.pick,start,'',end+1),null)
  const timer=beginWalk(data,plan,current.pick,start+60000,'',end)
  assert.equal(timer.turn,start+360000)
  assert.equal(readWalk(JSON.stringify(timer),[data],start+60000).timer.end,end)
  assert.equal(beginWalk(data,plan,current.pick,start+60001,'',end),null)
  assert.equal(revisitTime(plan,start,end+1).minutes,0)
})
test('saved exits and clock restore reject foreign or inconsistent inputs',()=>{
  for(const [station,exit] of exitWalks) {
    const p={...plan,station,exit}
    assert.deepEqual(readBreak(breakHash(p)),p)
  }
  for(const fields of [{station:-1},{exit:4},{exit:'04'},{minutes:1},{minutes:13.25},{order:21},{spare:11},{speed:0}]) {
    const p={...plan,...fields}
    assert.equal(validBreak(p),false)
    assert.equal(breakHash(p),'')
    assert.deepEqual(routesAt(data,p),[])
  }
  for (const text of [null,'','#trip',breakHash(plan)+'x',breakHash(plan)+'.',breakHash(plan).replace('.4.','.04.')])
    assert.equal(readBreak(text),null)
  const timer=beginWalk(data,plan,current.pick,time)
  assert.ok(timer)
  assert.equal(beginWalk(data,plan,current.leader,time),null)
  assert.equal(remaining(timer,time).label,'06:00')
  assert.equal(remaining(timer,time+359999).label,'00:01')
  assert.deepEqual(remaining(timer,time+360000),{stage:'return',seconds:240,label:'04:00'})
  assert.equal(remaining(timer,time+600000).stage,'over')
  assert.deepEqual(readWalk(JSON.stringify(timer),[data],time+501000)?.timer,timer)
  assert.equal(readWalk(JSON.stringify(timer),[data],time+900000),null)
  for(const fields of [{turn:timer.turn+1},{start:time+5},{ref:'broken'},{store:current.leader.store},{focus:'wrong'},{version:'old'}])
    assert.equal(readWalk(JSON.stringify({...timer,...fields}),[data],time+1),null)
  assert.equal(readWalk('x',[data],time),null)
})


test('an exit calls out a change only when the same time budget produces a different first choice',()=>{
  const prev=withoutService(data,'Google AI Overviews')
  const draw=(d,before,p=plan)=>cfDetails({current:d,previous:before,landing:{kind:'home'},root:'/'},p,outAndBack(d,p))
  const old={...prev,week:'2026-12-20'}
  const unchanged={...data,week:'2026-12-20'}
  const next=draw(data,old)
  assert.match(next,/지난주엔 없던 10분 내 추천/)
  assert.ok(next.indexOf('data-cf-panel="week"')<next.indexOf('data-cf-panel="why"'))
  assert.match(draw({...prev,week:data.week},unchanged),/지난주엔 가능했던 10분 내 추천/)
  assert.match(draw(data,{...old,week:'2026-12-13'}),/지난번엔 없던/)
  assert.doesNotMatch(draw(data,old,{...plan,minutes:8}),/지난주엔 없던/)
  assert.doesNotMatch(draw(data,unchanged),/지난주엔 없던/)
  assert.doesNotMatch(draw(data,null),/지난주엔 없던/)
})
