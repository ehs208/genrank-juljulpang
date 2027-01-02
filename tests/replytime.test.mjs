import test from 'node:test'
import assert from 'node:assert/strict'
import {replyRoute} from '../public/lib/replyplay.mjs'
import {surprises,voteBasis,voteReach,homeDecision,decisionCard} from '../public/lib/replyview.mjs'
import {questionPages} from '../public/lib/catalog.mjs'
import {coffeePage,cfResult} from '../public/lib/coffeeview.mjs'
import {sample} from '../public/lib/coffeesample.mjs'
import {coffeeWeek} from '../public/lib/meet.mjs'
import {exitWalks,routeEdition} from '../public/lib/exitwalks.mjs'
import {stationIndex} from '../public/lib/rail.mjs'
import {initialBreak,outAndBack,branchName,placeName,coffeeLink,readCoffeeLink,routesAt,withoutService} from '../public/lib/roundtrip.mjs'
import {orderWindows,orderImpact,exitSchedule,localReply,localReversals,rankReversals,replyBoard,replyHash,questionHash,offerHash,readReply} from '../public/lib/replytime.mjs'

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

test('a new fixed pair keeps its second store when the first answer arrives late',()=>{
  const p=at('경복궁','1',12)
  const {store}=replyBoard(data,p).options[0]
  const pair=questionHash(data,p,start,store,true)
  const legacy=replyHash(data,p,start,store,true)
  const single=offerHash(data,p,start,store)
  const open=h=>replyRoute(data,h+'/pick/0',start+65000)
  assert.match(pair,/\/fixed\/pair\//)
  assert.deepEqual(open(pair).options.map(o=>o.wait),[1,3])
  for (const h of [legacy,single]) assert.deepEqual(open(h).options.map(o=>o.wait),[1])
  assert.equal(open(pair.replace('/pair/','/offer/')),null)
  assert.equal(questionHash(data,p,start,null,true),replyHash(data,p,start,null,true))
  assert.equal(questionHash(data,p,start,store,false),replyHash(data,p,start,store,false))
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

test('a counterproposal carries only the offered branch and cannot become a two-shop question',()=>{
  const p=at('경복궁','1',12)
  const [first,other]=replyBoard(data,p,35,true).options
  assert.ok(other)
  const previous=replyHash(data,p,start,first.store,true)
  const offer=offerHash(data,p,start,first.store)
  assert.notEqual(offer,previous)
  assert.deepEqual(readReply(data,offer,start+120000),{plan:p,store:first.store,start,fixed:true,offer:true,options:[first]})
  assert.deepEqual(readReply(data,previous,start).options,[first,other])
  assert.equal(readReply(data,offer.replace('/offer/','/'),start),null)
  assert.equal(readReply(data,previous.replace('/fixed/','/fixed/offer/'),start),null)
  assert.equal(offerHash(data,p,start,null),'')
  assert.equal(offerHash(data,p,start,-1),'')
  assert.equal(offerHash(data,{...p,minutes:first.need},start,first.store),'')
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

test('the same exit has its own sequence of last departures, distinct from the invitation',()=>{
  const palace=at('경복궁','1',12)
  const steps=(p,store)=>exitSchedule(data,p,store).map(({from,until,item})=>
    [from,until,item.exit,branchName(item),item.need])
  assert.deepEqual(steps(palace),[
    [0,1,'1','컴포즈커피 경복궁점',11],[2,3,'1','메가커피 경복궁역점',9]
  ])
  assert.deepEqual(steps(at('공릉','4')),[
    [0,1,'4','메가커피 공릉신도브래뉴점',9],[2,3,'4','더벤티 공릉역점',7]
  ])
  assert.deepEqual(steps(at('건대입구','4')),[[0,1,'4','컴포즈커피 건대스타시티몰점',9]])
  assert.deepEqual(steps(at('강남구청','1',8)),[])
  assert.deepEqual(steps(at('강남구청','3-1',9)),[[0,0,'3-1','메가커피 강남구청역점',9]])
  assert.deepEqual(steps({...palace,exit:'없는 출구'}),[])
  const chosen=replyBoard(data,palace).options[1].store
  assert.deepEqual(steps(palace,chosen),[[0,3,'1','빽다방 경복궁역점',9]])
  assert.deepEqual(steps({...palace,minutes:16,order:4,speed:60,spare:1}).map(r=>r.slice(0,2)),[[0,3],[4,5]])
})

test('a late answer keeps the store identity, original exit and exact millisecond budget separate',()=>{
  const palace=at('경복궁','1',12)
  const question=readReply(data,replyHash(data,palace,start),start)
  const saved=structuredClone(question)
  const choice=(id,ms)=>localReply(data,{...question,id},start+ms)
  const reply=choice(1,120000)
  assert.equal(reply.same.store,question.options[1].store)
  assert.deepEqual([reply.same.exit,reply.same.metres,reply.same.need,reply.same.wait],['1',124,9,3])
  assert.equal(branchName(reply.pick),'메가커피 경복궁역점')
  assert.equal(choice(0,60001).same.fits,false)
  assert.equal(choice(0,60000).same.fits,true)
  assert.equal(choice(1,180000).same.fits,true)
  assert.equal(choice(1,180001).pick,undefined)
  assert.equal(choice(1,180001).same.fits,false)
  assert.equal(choice(1,-1),null)
  assert.deepEqual(question,saved)
})


test('waiting at every exit agrees with recalculating each route for the remaining minutes',()=>{
  function survey(week,minutes,delay,conditions={}) {
    let saved=0,same=0
    for (const [station,exit] of exitWalks) {
      const p={...plan,...conditions,station,exit,minutes}
      const remaining=minutes-delay
      const rows=routesAt(week,{...p,minutes:remaining}).filter(row=>row.fits)
      const fresh=exitSchedule(week,p).find(row=>row.from<=delay && delay<=row.until)
      assert.equal(fresh?.item.store,rows[0]?.store,station+'/'+exit+' after '+delay)
      if (!rows.length) continue
      assert.equal(fresh.item.exit,exit)
      assert.equal(fresh.until-delay,rows[0].spare)
      const [a,b]=replyBoard(week,p).options
      if (!b || b.exit===exit || a.need<=remaining || b.need>remaining) continue
      saved++
      if (rows.some(row=>row.store===b.store)) same++
    }
    return [saved,same]
  }
  assert.deepEqual(survey(data,12,2),[41,30])
  assert.equal(survey(withoutService(data,'Google AI Overviews'),12,2)[0],34)
  assert.equal(survey(data,10,2)[0],0)
  assert.equal(survey(data,14,2)[0],126)
  assert.equal(survey(data,11,3)[0],0)
  survey(data,16,5,{speed:60,order:4,spare:1})
  survey(data,19,7,{speed:90,order:6,spare:0})
})

test('ties prefer the shorter walk and a stable shop number, even with reversed input',()=>{
  const p=at('경복궁','1',12)
  const week=structuredClone(data)
  for (const b of week.brands) {
    b.first=b.top=1
    b.ranks=[{rank:1,service:'AI'}]
  }
  const sorted=routesAt(week,p).sort((a,b)=>a.metres-b.metres || a.store-b.store)
  assert.equal(exitSchedule(week,p)[0].item.store,sorted[0].store)
  week.brands.reverse()
  assert.equal(exitSchedule(week,p)[0].item.store,sorted[0].store)
  assert.deepEqual(exitSchedule(week,p,-1),[])
})

test('each change of shop is a route with its own reply time in the first document',()=>{
  const html=coffeePage({current:data,landing:{kind:'home'},root:'/'},at('군자','4',15))
  const rows=html.slice(html.indexOf('class="rt-local"'),html.indexOf('class="rt-slip"'))
  const button=rows.match(/<button [^>]*data-cf="here-route"[^>]*>[^]*?<\/button>/g)
  assert.equal(button.length,2)
  assert.match(button[0],/지금[^]*컴포즈커피/)
  assert.match(button[1],/답장 2분 초과, 답이 3분 뒤면[^]*빽다방[^]*중곡가구거리점/)
  assert.match(html,/<h2[^>]*>컴포즈커피 <small>군자점<\/small><\/h2>/)
  assert.match(html,/id="rt-delay"/)
  assert.doesNotMatch(html,/type="range"/)
})

test('a ranked answer without a clear first place stays out of the vote denominator',()=>{
  const source=structuredClone(sample)
  const question=source.questions.find(q=>q.topic==='cafe')
  const answer=(question.answers || question.lines).find(row=>row.lane===0)
  answer.stops=answer.stops.filter(x=>x.rank!==1)
  const week=coffeeWeek(source)
  const html=coffeePage({current:week,landing:{kind:'home'},root:'/'},at('경복궁','1',12))
  assert.match(html,/AI 4곳 중 3곳 1위/)
  assert.match(html,/답 5개만 비교해요. 1위 표는 4개예요/)
  assert.doesNotMatch(html,/답 5개의 1위 표는/)
  assert.doesNotMatch(html,/원문 6개/)
  assert.match(html,/네이버 AI탭[^]*1위가 불분명해 표에서 뺐어요/)
})

test('the assumed reply time changes the comparison and the budget at another exit',()=>{
  const p=at('강동','2',15)
  const [first,next]=exitSchedule(data,p)
  assert.deepEqual([first.item.metres,first.item.need,first.until,next.item.metres,next.item.need,next.from],
    [294,13,2,197,11,3])
  for (const delay of [1,3,4]) {
    const flips=localReversals(data,p,delay)
    assert.deepEqual(flips.some(x=>x.station===p.station && x.exit===p.exit),delay>=3)
    if (delay>=3) assert.equal(flips[0].after.store,next.item.store)
  }
})

test('one waiting interval uses one time origin and unchanged walking distance stays equal',()=>{
  const p=at('경복궁','1',14)
  const board=cfResult({current:data,landing:{kind:'home'},root:'/'},p,outAndBack(data,p),null,null,true,2)
  assert.match(board,/추가 1분까지 출발[^]*추가 1분 초과[^]*메가커피[^]*추가 3분까지 출발[^]*추가 3분 넘으면/)
  assert.match(board,/추가 1분 초과, 추가 2분 뒤면/)
  const now={...p,minutes:9}
  const urgent=cfResult({current:data,landing:{kind:'home'},root:'/'},now,outAndBack(data,now),null,null,true)
  assert.match(urgent,/1번 왕복 시간 부족/)
  assert.match(urgent,/<button[^>]*data-cf="ask"[^>]*disabled>지금 출발만 가능<\/button>/)
  const reach=surprises(data,{...p,minutes:12},()=>'',1)
  assert.match(reach,/225m[^<]*같아요/)
  assert.doesNotMatch(reach,/225m에서 225m/)
})

test('the dated question supplements the original vote count only for the verified comparison',()=>{
  const render=d=>surprises(d,plan,b=>b.name)
  const html=render(data)
  assert.match(html,/원문 6개[^]*컴포즈커피 4표[^]*메가커피 2표/)
  assert.match(html,/비교한 답 5개[^]*4 대 1/)
  assert.match(html,/네이버 AI탭[^]*메가커피 1위[^]*브랜드/)
  assert.match(html,/1~6위[^]*서로 다른 브랜드/)
  assert.doesNotMatch(html,/1위를 확인한 답/)
  for (const variant of [{week:'2027-01-03'},{version:'7.4'},{omitted:['Other']},{question:'다른 질문'}]) {
    assert.doesNotMatch(render({...data,...variant}),/원문 6개|메가커피 2표/)
  }
  assert.doesNotMatch(render(withoutService(data,'Gemini 3.5 Flash-Lite')),/원문 6개/)
  const correction=structuredClone(sample)
  correction.questions[0].lines[0].stops.pop()
  assert.doesNotMatch(render(coffeeWeek(correction)),/원문 6개/)
  const changed=structuredClone(sample)
  const q=changed.questions[0]
  q.answers=structuredClone(q.lines)
  q.lines=q.lines.slice(0,3)
  assert.match(render(coffeeWeek(changed)),/원문 6개/)
  const direct=structuredClone(changed)
  const extra=direct.questions[0].answers
  extra.push({lane:direct.services.indexOf('Naver AI Tab'),stops:[extra[0].stops[0]]})
  const measured=render(coffeeWeek(direct))
  assert.match(measured,/원문 6개[^]*컴포즈커피 5표[^]*메가커피 1표/)
  assert.doesNotMatch(measured,/메가커피 2표/)
  q.answers[0].stops[0].name='새 카페'
  q.answers[0].stops[0].id='112233445566'
  const revised=render(coffeeWeek(changed))
  assert.doesNotMatch(revised,/원문 6개|출구 수는 반대/)
  assert.match(revised,/새 카페 1표[^]*경로 없음/)
})

test('the initial page and exit counts share a question link beside the first figures',()=>{
  const home=coffeePage({current:data,landing:{kind:'home'},root:'/'},at('경복궁','1',12))
  assert.match(home,/data-cf="usual"[^]*>12분 저장[^]*data-cf="saved"[^]*>내 출구</)
  assert.match(home,/<h1>약속 전 커피 사 올 수 있을까\?<\/h1>[^]*data-cf="later" data-wait="2"[^]*메가커피/)
  const why=home.slice(home.indexOf('data-cf-panel="why"'))
  for (const [html,first] of [[why,'class="rt-votes"'],[surprises(data,plan,b=>b.name),'class="rt-reach-row"']]) {
    const top=html.slice(0,html.indexOf(first))
    const source=top.match(/<a class="cf-question"[^]*?<\/a>/)?.[0]
    assert.ok(source && source.includes('href="'+questionPages.cafe+'"'))
    assert.ok(source.includes(data.question) && source.includes(data.week))
    assert.match(source,/출처: GenRank.com/)
    assert.doesNotMatch(top,/<table|class="rt-evidence"/)
    assert.match(html,/원문 6개[^]*메가커피 2표[^]*네이버 AI탭/)
  }
})

test('a single brand, an empty answer and an absent service cannot supply comparison votes',()=>{
  const board=structuredClone(sample),q=board.questions[0]
  const single=q.lines[0].stops[0]
  q.lines[0].stops=[single,{...single,rank:3}]
  q.lines[1].stops=[]
  const d=coffeeWeek(board)
  assert.equal(d.rows.length,3)
  assert.equal(d.brands.find(b=>b.name===single.name).first,2)
  const html=surprises(d,plan,b=>b.name)
  assert.match(html,/GPT[^]*브랜드 하나/)
  assert.match(html,/네이버 브리핑[^]*순위 없음/)
  assert.match(html,/네이버 AI탭[^]*자료 없음/)
  assert.doesNotMatch(html,/원문 6개|메가커피 2표/)
})

test('the home question summarizes the scope and the comparison retains each original invitation',()=>{
  const meta={current:data,landing:{kind:'home'},root:'/'}
  for (const [name,exit,minutes,fixed,scope,expected] of [
    ['경복궁','1',12,false,'지금, 다른 출구 포함',['1번 컴포즈커피','4번 빽다방']],
    ['경복궁','1',12,true,'지금, 1번 출구만',['1번 컴포즈커피','1번 메가커피']],
    ['군자','4',15,false,'지금, 다른 출구 포함',['4번 컴포즈커피','6번 메가커피']],
    ['군자','4',15,true,'지금, 4번 출구만',['4번 컴포즈커피','4번 빽다방']],
    ['구산','3',10,false,'지금, 3번 출구',['3번 컴포즈커피','3번 메가커피']],
    ['지축','1',12,true,'지금, 1번 출구만',['1번 메가커피','1번 더리터']],
    ['강남','3',12,true,'지금, 3번 출구만',['3번 메가커피']],
    ['당산','4',10,true,'지금, 4번 출구만',['4번 더리터']],
    ['당산','4',10,false,'지금, 다른 출구 포함',['4번 더리터','8번 컴포즈커피']],
    ['당산','4',9,false,'질문은 8번 출구만 가능',['8번 컴포즈커피']]
  ]) {
    const p=at(name,exit,minutes)
    const html=coffeePage(meta,p,undefined,null,null,fixed)
    const ask=html.match(/<button [^>]*data-cf="ask"[^]*?<\/button>/)?.[0]
    const link=readReply(data,replyHash(data,p,start,null,fixed),start)
    const open=link.options.filter(o=>o.wait>0)
    assert.deepEqual(open.map(o=>o.exit+'번 '+o.brand.name),expected,name)
    const routes=Array.from(html.matchAll(/data-cf="reply-route" data-store="(\d+)"/g),m=>+m[1])
    assert.deepEqual(routes,link.options.map(o=>o.store))
    assert.match(ask,new RegExp('<small>'+scope+'</small>'))
    for (const option of open) assert.ok(!ask.includes(option.brand.name))
  }
})

test('a selected brand shows its place and the comparison votes before the original vote totals',()=>{
  const brand=(week,name)=>week.brands.find(item=>item.name===name)
  const mega=voteBasis(data,brand(data,'메가커피'))
  assert.match(mega,/메가커피<\/b> 1위 1표[^]*비교한 답 5개[^]*컴포즈커피 4표, 메가커피 1표[^]*원문 6개[^]*컴포즈커피 4표, 메가커피 2표/)
  const lower=data.brands.find(item=>item.ranks[0].rank===3)
  assert.match(voteBasis(data,lower),new RegExp(lower.name+'[^<]*<\\/b> [^<]*3위'))
  const fewer=withoutService(data,'Google AI Overviews')
  const revised=voteBasis(fewer,brand(fewer,'메가커피'))
  assert.match(revised,/비교한 답 4개/)
  assert.doesNotMatch(revised,/원문 6개/)
})

test('the one minute change at this exit follows the chosen times and the measured ranks',()=>{
  const meta={current:data,landing:{kind:'home'},root:'/'}
  for (const [name,exit,minutes,before,after,shop] of [
    ['경복궁','1',12,1,2,'메가커피'],['군자','4',15,2,3,'빽다방'],
    ['강동','2',15,2,3,'빽다방'],['경복궁','1',20,9,10,'메가커피']
  ]) {
    const p=at(name,exit,minutes)
    const html=coffeePage(meta,p)
    assert.match(html,/<h1>약속 전 커피 사 올 수 있을까\?<\/h1>/)
    for (const time of [0,2,before,after]) assert.ok(html.includes('data-wait="'+time+'"'))
    const later=cfResult(meta,p,outAndBack(data,p),null,null,true,after)
    assert.match(later,/1분 안에 출발/)
    assert.match(later,new RegExp('data-decision-store="\\d+"[^>]*><h2[^>]*>'+shop))
    assert.match(later,/대기 줄과 신호 미반영/)
    assert.match(later,new RegExp((name==='강동'?'메가커피':'컴포즈커피')+' 1분 부족'))
    assert.match(later,/전체 출구/)
    if (name==='경복궁') assert.match(later,/빽다방[^]*21m[^]*9분[^]*메가커피[^]*1위 표/)
  }
  const late=at('경복궁','1',12)
  const expired=cfResult(meta,late,outAndBack(data,late),null,null,true,11)
  assert.match(expired,/AI 3위 안에선 시간이 부족해요[^]*전체 출구 집계/)
  assert.match(surprises(data,late,()=>'',11),/출구 794곳에서 1위 카페를 놓쳐요/)
  assert.doesNotMatch(expired,/data-cf="here-route"/)
  const none=coffeePage(meta,at('합정','3',12))
  assert.match(none,/3번[^]*13분이면 컴포즈커피/)
  assert.match(none,/5번에서 비교/)
  assert.doesNotMatch(none,/data-wait=/)
  const same=coffeePage(meta,at('당산','4',10))
  assert.match(same,/<h1>약속 전 커피 사 올 수 있을까\?<\/h1>/)
})

test('a nearby count never borrows supplemental votes from a different comparison',()=>{
  const guide=current=>coffeePage({current,landing:{kind:'home'},root:'/'},at('경복궁','1',12)).match(/<div class="rt-guide">[^]*?<\/div>/)[0]
  assert.match(guide(data),/data-cf="sample"[^]*원문 6개 중 5개 비교/)
  for (const change of [{week:'2027-01-03'},{version:'8'},{omitted:['unknown']},{question:'다른 질문'}]) {
    assert.doesNotMatch(guide({...data,...change}),/원문 6개/)
  }
  const correction=structuredClone(data)
  correction.rows[1].picks[0].rank=2
  assert.doesNotMatch(guide(correction),/원문 6개/)
  assert.doesNotMatch(guide(withoutService(data,'Google AI Overviews')),/원문 6개/)
})

test('the ranking panel compares mapped exits for the time left after waiting',()=>{
  const p=at('경복궁','1',12)
  assert.match(voteReach(data,p),/12분 안에[^]*컴포즈커피[^]*4표[^]*355곳[^]*메가커피[^]*1표[^]*652곳[^]*297곳 더/)
  assert.match(voteReach(data,p,2),/2분 기다린 뒤, 10분 안에[^]*186곳[^]*328곳[^]*142곳 더/)
  assert.equal(voteReach(data,p,12),'')
  assert.equal(voteReach(data,{...p,minutes:3}),'')
  assert.equal(voteReach({...data,brands:[]},p),'')
})

test('a decision links the current brand directly and labels a missing brand link honestly',()=>{
  const p=at('경복궁','1',12)
  const schedule=exitSchedule(data,p)
  for (const delay of [0,2]) {
    const left=(12-delay)*60000
    const decision=homeDecision(schedule,null,delay,left,false)
    const row=decision.step.item
    for (const page of ['https://www.genrank.com/ko-kr/e/'+row.brand.name,'']) {
      const item={...row,brand:{...row.brand,page}}
      const html=decisionCard(data,p,{...decision,step:{item}},left)
      assert.ok(html.includes('href="'+(page||questionPages.cafe)+'"'))
      assert.ok(html.includes(page?'브랜드 원문':'질문 원문'))
      assert.ok(html.includes('편도 '+row.metres+'m'))
      assert.match(html,/data-cf="sample"[^]*data-cf-link="source"[^]*rel="noopener noreferrer"/)
    }
  }
})

test('minutes in the queue and minutes spent waiting for a reply use the same budget',()=>{
  const palace=at('경복궁','1',12)
  const ranges=delay=>orderWindows(data,palace,delay).map(({from,until,row})=>[from,until,branchName(row)])
  assert.deepEqual(ranges(0),[[1,4,'컴포즈커피 경복궁점'],[5,6,'메가커피 경복궁역점']])
  assert.deepEqual(ranges(2),[[1,2,'컴포즈커피 경복궁점'],[3,4,'메가커피 경복궁역점']])
  for (const n of [-1,1.1,6,12,NaN]) assert.deepEqual(ranges(n),[])
  assert.deepEqual(orderWindows(data,{...palace,order:0}),[])
  assert.equal(orderImpact(data,palace,0,21),null)
  assert.equal(orderImpact(data,palace,0,3),null)
  assert.equal(orderImpact(data,palace,-1,5),null)
})

test('count shop replacements separately from losing all options at a particular exit',()=>{
  const p=at('경복궁','1',12)
  const expected={shorter:3,longer:5,total:1511,possible:921,changed:100,lost:346}
  const measure=(plan,delay,order)=>{
    const {recovered,...counts}=orderImpact(data,plan,delay,order)
    assert.equal(recovered.length,14)
    const station=stationIndex('둔촌동')
    const found=recovered.find(item=>item.station===station && item.exit==='1')
    assert.equal(found.row.brand.ranks[0].rank,5)
    assert.equal(found.row.need,11)
    return counts
  }
  assert.deepEqual(measure(p,0,5),expected)
  assert.deepEqual(measure({...p,order:5},0,3),expected)
  assert.deepEqual(measure({...p,minutes:14},2,5),expected)
  for (const [minutes,spare,speed,delay] of [[12,2,75,0],[17,3,60,3],[45,0,90,1]]) {
    const plan={...p,minutes,spare,speed}
    let possible=0,changed=0,lost=0
    for (const [station,exit] of exitWalks) {
      const trial={...plan,station,exit}
      const windows=orderWindows(data,trial,delay)
      const direct=order=>outAndBack(data,{...trial,minutes:minutes-delay,order}).pick?.store
      const before=direct(3),after=direct(5)
      if (before!=null) {
        possible++
        if (after==null) lost++
        else if (before!==after) changed++
      }
      for (const order of [1,3,4,5,6,7,20]) {
        const shown=windows.find(w=>w.from<=order && order<=w.until)
        assert.equal(shown?.row.store,direct(order))
      }
    }
    const {recovered,...measured}=orderImpact(data,plan,delay,5)
    assert.deepEqual(measured,{...expected,possible,changed,lost})
    assert.ok(recovered.every(item=>item.row.fits && !item.row.brand.top))
  }
})
