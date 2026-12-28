import test from 'node:test'
import assert from 'node:assert/strict'
import {
  cleanSlate,inviteHash,mapLink,nextChoice,pinEntry,pollMessage,readInvite,slate,
  together,tripMeta,tripWeeks,islandWeek,voteMessage,islandLanding,draft,readDraft,replacement,shareFact,singleSlot,optionsFor,limitBallot
} from '../public/lib/trip.mjs'
import {catalog} from '../public/lib/catalog.mjs'
import {tripShell,tripData,startBallot,tripView} from '../public/lib/tripview.mjs'
import {examples} from '../public/lib/tripweeks.mjs'
import {comparePopularity,compareWeeks,oneAnswerChange} from '../public/lib/contrast.mjs'
import {ferry,pennant} from '../public/lib/ferry.mjs'

const [week,previous]=examples
const get=(label,w=week)=>w.rows.flatMap(r=>r.stops).find(s=>s.name===label).id
const names=r=>r.picks.map(s=>s.name)
const solve=(values={},w=week)=>slate(w,{...cleanSlate(),...values})
function published(w) {
  const answers=w.rows.map(({stops},lane)=>({lane,stops,domains:[]}))
  return {week:w.week,reference:'b'.repeat(20),version:w.version,services:w.rows.map(r=>r.service),
    questions:[{topic:'island',slug:catalog.island,question:w.question,answers,
      lines:answers.map(r=>({...r,stops:r.stops.filter((s,i)=>s.rank===i+1)})).filter(r=>r.stops.length>=2)}]}
}
test('섬 순위에 빈칸이 있어도 실제 위치를 유지하고 그 주의 이름을 한 번씩 모은다',()=>{
  const found=solve()
  assert.equal(found.places.length,23)
  assert.deepEqual(found.week.rows[0].stops.map(s=>s.rank),[1,3,5])
  assert.equal(found.top,17)
  assert.equal(found.noOverlap,true)
  assert.deepEqual(found.steps.map(s=>s.size),[6,5,3,3])
  assert.deepEqual(names(found),['제주','몰디브','세인트루시아'])
  assert.deepEqual(found.fixed.map(s=>s.name),['제주','몰디브'])
  assert.deepEqual(found.picks.map(s=>s.hits.length),[3,2,1])
  assert.equal(found.count,5)
  assert.equal(found.rankSum,17)
  assert.equal(found.depth,5)
  assert.equal(found.trace.length,6)
  assert.equal(solve({},previous).count,26)
})

test('많이 나온 순과 최소 후보를 같은 순위에서 대조한다',()=>{
  const {cutoff,total,complete,minMissed,maxMissed,absent}=comparePopularity(solve())
  assert.equal(cutoff,2)
  assert.equal(total,6)
  assert.equal(complete,0)
  assert.deepEqual([minMissed,maxMissed],[1,2])
  assert.deepEqual(absent,['Claude Haiku 5.5'])
  assert.equal(comparePopularity(solve({pin:get('강화도')})),null)
})
test('두 주에 공통인 최소 세 칸은 없지만 첫 세 곳에 하나를 더하면 된다',()=>{
  const current=solve(),prior=solve({},previous)
  const comparison=compareWeeks(current,prior)
  assert.deepEqual(comparison,{size:4,count:25,overlap:0,add:[get('우도')],missed:['Naver AI Briefing']})
  const both=together(current,prior)
  assert.equal(both.rows.length,12)
  assert.deepEqual(names(both),['제주','몰디브','세인트루시아','우도'])
  assert.ok(both.rows.every(r=>r.stops.some(s=>s.rank<=5 && both.ids.includes(s.id))))
  const hash=inviteHash(both)
  assert.deepEqual(readInvite(hash,examples).ids,both.ids)
  assert.equal(readInvite(hash,[week]),null)
  assert.equal(readInvite(hash.slice(0,-1)+'q',examples),null)
  assert.equal(together(solve({local:true}),prior),null)
  assert.equal(together(prior,current),null)
})
test('국내만, 특정 섬 제외와 고정은 후보뿐 아니라 분모와 지도 주소도 바꾼다',()=>{
  const local=solve({local:true})
  assert.deepEqual(names(local),['제주','강화도'])
  assert.equal(local.rows.length,4)
  assert.equal(local.missing.length,2)
  assert.equal(local.steps[0].size,undefined)
  assert.deepEqual(names(solve({local:true},previous)),['제주','우도'])
  const missing=solve({skip:[get('제주')]})
  assert.deepEqual(names(missing),['발리','몰디브','강화도'])
  assert.equal(missing.depth,6)
  assert.equal(missing.rows.length,6)
  assert.ok(solve({pin:get('남이섬')}).ids.includes(get('남이섬')))
  assert.equal(solve({pin:get('몰디브'),local:true}),null)
  assert.equal(solve({skip:solve().places.map(s=>s.id)}),null)
  assert.equal(decodeURIComponent(mapLink('제주')),'https://map.naver.com/p/search/제주특별자치도')
  assert.equal(new URL(mapLink('A&B?#/')).searchParams.get('query'),'A&B?#/')
})
test('고정과 제외를 조합한 링크는 다른 기기에서도 같은 순서와 같은 근거를 만든다',()=>{
  for (const w of examples) for (const local of [false,true]) {
    const original=solve({local},w)
    for (const {id:pin} of original.places) for (const item of original.places) {
      if (pin===item.id) continue
      const a=solve({pin,skip:[item.id],local},w)
      const hash=inviteHash(a)
      assert.match(hash,/^#trip\/[A-Za-z0-9/-]+$/)
      assert.ok(hash.length<100)
      const b=readInvite(hash,examples)
      assert.deepEqual(b.ids,a.ids)
      assert.deepEqual(b.trace,a.trace)
      assert.ok(b.ids.includes(pin) && !b.ids.includes(item.id))
    }
  }
})
test('조작된 링크, 이미 지난 측정, 알 수 없는 고정 후보는 새 표로 조용히 바뀌지 않는다',()=>{
  const hash=inviteHash(solve({skip:[get('제주')]}))
  for (const bad of [undefined,null,{},'',hash+'x',hash+'?x',hash+'/',hash.replace('/a/','/unknown/'),
    hash.replace('/-/','/Z/'),hash.replace(/\/[^/]+$/,'/000'),hash.replace('/-/','/-X/'),hash.repeat(3),
    '#trip/both/','__proto__','#trip/../../domain','<script>','#trip/1/%0d%0a']) {
    assert.equal(readInvite(bad,examples),null)
  }
  assert.equal(readInvite(hash,[previous]),null)
  const first=islandWeek(published(week))
  const entry='#trip/pick/'+first.issue+'/'+get('오키나와')
  assert.ok(pinEntry(entry,[first]).ids.includes(get('오키나와')))
  assert.equal(pinEntry(entry+'0',[first]),null)
  assert.equal(pinEntry(entry,[previous]),null)
})
test('자료가 바뀌면 해당 질문 링크만 바뀌고 알려지지 않은 섬을 지어내지 않는다',()=>{
  const full=published(week)
  const projected=islandWeek(full)
  assert.equal(projected.reference,week.reference)
  assert.equal(tripWeeks(projected,null).length,2)
  assert.equal(islandWeek({...full,reference:'e'.repeat(20)}).reference,projected.reference)
  const fresh=structuredClone(full)
  fresh.questions[0].answers[0].stops[0].name+=' 다른 이름'
  assert.notEqual(islandWeek(fresh).reference,projected.reference)
  assert.equal(islandWeek({questions:[]}),null)
  assert.equal(islandWeek(null),null)
  assert.equal(islandWeek({...full,questions:[{...full.questions[0],answers:[]}]}),null)
  assert.deepEqual(nextChoice(previous,{local:false,pin:get('프라슬린(Praslin)'),skip:[get('제주')]}),
    {local:false,pin:'',skip:[get('제주')],away:{pin:get('프라슬린(Praslin)'),skip:[]}})
})
test('원문을 찾는 데 필요한 내역과 비교는 첫 HTML에서 열리고 사라진 주에는 예시 날짜를 밝힌다',()=>{
  const html=tripShell(published(week),published(previous),'/')
  for (const s of ['한 명이 못 가면 1등도 빼고 골라요.','AI 2곳이 추천한 강화도, 왜 빠졌을까?','후보 새로 고르기','제주','세인트루시아','추천 근거','GenRank.com','12/13','12/20',
    '지난주 26가지','이번에도 통하는 건 0가지','두 주를 담은 4곳','AI별 추천 1~6위','미확인','제주 이름별 최신 원문','출처: GenRank.com 최신','5위 안에서 빈도순이면']) assert.ok(html.includes(s),s)
  assert.ok(html.includes('/ko-kr/q/'+catalog.island))
  assert.match(tripMeta(published(week)).description,/섬 23곳에서 3곳/)
  assert.match(tripShell({questions:[],week:'2026-11-22'},null,'/'),/이번 섬 자료가 부족/)
  const unsafe=structuredClone(published(week))
  unsafe.questions[0].answers[4].stops[0].name='</strong><img onerror="bad">'
  assert.doesNotMatch(tripShell(unsafe,null,'/'),/<img onerror=/)
  assert.doesNotMatch(ferry+pennant,/<script|<foreignObject|(?:href|onload)=/i)
})
test('단톡방에 붙일 글과 한 사람의 답장은 전달할 정보만 담는다',()=>{
  const found=solve({local:true})
  const url='https://example.org/'+inviteHash(found)
  const text=pollMessage(found,url)
  assert.ok(text.includes('국내만') && text.includes('1. 제주\n2. 강화도') && text.endsWith(url))
  assert.equal(voteMessage(found,found.ids[1]),'2번 강화도에 한 표!')
  assert.equal(voteMessage(found,'bogus'),'')
})

test('같은 순위까지로 비교하면 지난주 어느 세 곳을 골라도 이번 주 특정 답을 담을 수 없다',async()=>{
  const {alwaysMissing,separateRows}=await import('../public/lib/contrast.mjs')
  const now=solve(),before=solve({},previous)
  const rows=alwaysMissing(now,before)
  const every=new Set()
  for (const x of before.places) for (const y of before.places) for (const z of before.places) {
    if (!(x.id<y.id && y.id<z.id)) continue
    const ids=[x.id,y.id,z.id]
    if (before.rows.every(r=>r.stops.some(s=>s.rank<=before.depth && ids.includes(s.id)))) {
      every.add(ids.join('-'))
      assert.ok(rows.every(r=>r.stops.every(s=>s.rank>now.depth || !ids.includes(s.id))))
    }
  }
  assert.equal(every.size,26)
  assert.deepEqual(rows.map(r=>r.service),['Claude Haiku 5.5'])
  const pair=together(now,before)
  const proof=separateRows(pair.rows,pair.depth,pair.size)
  assert.equal(proof.length,4)
  const stops=proof.flatMap(r=>r.stops.map(s=>s.id))
  assert.equal(new Set(stops).size,stops.length)
  assert.deepEqual(separateRows(pair.rows,pair.depth,5),[])
  assert.deepEqual(alwaysMissing(solve({local:true}),before),[])
})
test('답장을 세어 가장 많이 고른 섬과 지도를 알리고 공동 1위는 모두 남긴다',async()=>{
  const {summary}=await import('../public/lib/tripcount.mjs')
  const found=solve()
  for (const counts of [[0,0,-1],[5],['3',1,1],[0,NaN,0],[1,2,0.5],[0,0,1000],null]) {
    assert.equal(summary(found,counts),null)
  }
  assert.equal(summary(found,[0,0,0]).message,'')
  assert.equal(summary(found,[4,1,2]).total,7)
  assert.match(summary(found,[4,1,2]).message,/1위 제주 4표[^]*map.naver.com/)
  assert.match(summary(found,[0,2,1]).message,/1위 몰디브 2표[^]*google.com/)
  const tie=summary(found,[2,2,1])
  assert.equal(tie.line,'공동 1위 제주, 몰디브 2표')
  assert.doesNotMatch(tie.message,/https?:/)
})

test('두 주를 합칠 때 이번 표를 지키거나 더 짧게 다시 고른 결과를 다른 기기에서 복원한다',()=>{
  const sample=(date,tag,opts)=>({week:date,question:'어느 섬?',version:'7.1',reference:tag.repeat(20),
    rows:opts.map((list,i)=>({service:'source'+i,stops:list.map((name,k)=>({
      id:String('가나다'.indexOf(name)+1).repeat(12),name,rank:k+1
    }))}))})
  const now=sample('2027-01-10','c',[['가','다'],['나']])
  const old=sample('2027-01-03','b',[['다'],['다','나']])
  const a=slate(now),b=slate(old)
  const kept=together(a,b),short=together(a,b,true)
  assert.deepEqual([kept.depth,kept.ids.length,kept.paired.pair.count],[1,3,1])
  assert.deepEqual([short.depth,short.ids.length,short.paired.pair.count],[2,2,1])
  assert.deepEqual(names(kept),['가','나','다'])
  assert.deepEqual(names(short),['나','다'])
  for (const ballot of [kept,short]) {
    const address=inviteHash(ballot)
    const opened=readInvite(address,structuredClone([old,now]))
    assert.deepEqual(names(opened),names(ballot))
    assert.equal(opened.paired.short,ballot.paired.short)
    assert.equal(opened.rows.length,4)
    assert.ok(opened.rows.every(row=>row.stops.some(s=>opened.ids.includes(s.id)&&s.rank<=opened.depth)))
    assert.equal(readInvite(address,[now]),null)
    assert.equal(readInvite(address.replace(ballot===short?'short':'both',ballot===short?'both':'short'),[old,now]),null)
  }
  assert.equal(together(solve(),solve({},previous),true),null)
})

test('새 국내 후보의 지도에서 거제와 여수를 구분한다',()=>{
  for (const name of ['외도','내도','지심도','거제 해금강']) assert.ok(decodeURIComponent(mapLink(name)).includes('거제'))
  assert.ok(decodeURIComponent(mapLink('거문도')).includes('여수 거문도'))
})

test('투표에는 등대 한 점만 쓰고 각 후보에는 번호와 이름을 붙인다',()=>{
  const home=tripShell(published(week),published(previous),'/')
  assert.equal(home.split(ferry).length-1,1)
  assert.equal(home.split(pennant).length-1,1)
  const list=home.match(/<ol class="tr-list">([\s\S]+?)<\/ol>/)[1]
  for (const [i,name] of names(slate(week)).entries()){
    assert.ok(list.includes('aria-label="'+(i+1)+'번 '+name+' 추천 이유와 지도'))
  }
  assert.doesNotMatch(list,/trip-place-art|<img\b/)
})

test('섬 이름으로 찾으면 첫 HTML부터 그 섬을 고정하고 여행 투표를 연다',()=>{
  const board=published(week)
  const question=board.questions[0]
  const data=tripData(board,null,'/')
  const items=new Map(question.answers.flatMap(r=>r.stops.map(s=>[s.id,s])))
  assert.equal(items.size,23)
  for (const [id,item] of items) {
    const path='brand/island/'+id+'/'
    const {landing,title,description}=islandLanding(board,{kind:'brand',question,path,item})
    assert.ok(title.includes(item.name) && description.includes(item.name))
    const first=startBallot({...data,landing})
    assert.equal(first.choice.pin,id)
    assert.ok(first.ids.includes(id))
    const html=tripShell(board,null,'/',landing)
    const previous={again:'원래 투표로 답장 세기',details:'12/13 추천, 제주, 우도, 발리',archived:true}
    const revisit=tripView({...data,landing},first,{...previous,fromSearch:true})
    assert.ok(revisit.indexOf('id="tr-pin"')<revisit.indexOf('data-tr-exact'))
    const home=tripView(data,solve(),previous)
    assert.ok(home.indexOf('data-tr-exact')>0 && home.indexOf('data-tr-exact')<home.indexOf('id="tr-pin"'))
    assert.ok(html.includes('value="'+id+'" selected'))
    assert.ok(html.includes('href="/'+path+'?play"'))
    assert.ok(html.includes('data-tr-why="'+id+'"'))
    assert.deepEqual(readInvite(inviteHash(first),[data.current]).ids,first.ids)
  }
  const page={kind:'question',question,path:'question/island/'}
  const open=islandLanding(board,page)
  assert.ok(open.title.includes(question.question))
  assert.equal(open.landing.pin,'')
  assert.equal(islandLanding(board,{...page,kind:'brand',item:{id:'0123456789ab'}}),null)
  assert.equal(islandLanding(board,{...page,question:{topic:'city'}}),null)
  assert.equal(islandLanding({questions:[]},page),null)
})

test('국내만 볼 때 잠시 숨긴 해외 조건은 이 기기에만 남는다',()=>{
  const pin=get('발리')
  const skip=[get('몰디브'),get('제주')]
  const start=solve({pin,skip})
  const local=slate(week,nextChoice(week,{...start.choice,local:true}))
  assert.deepEqual(local.choice.paused,{pin,skip:[skip[0]]})
  assert.deepEqual(local.choice.skip,[skip[1]])
  assert.equal(local.choice.pin,'')
  const shared=readInvite(inviteHash(local),examples)
  assert.deepEqual(shared.ids,local.ids)
  assert.equal(shared.choice.paused,undefined)
  assert.equal(inviteHash(shared),inviteHash(solve({local:true,skip:[skip[1]]})))
  const reopen=readDraft(draft(local),examples)
  assert.deepEqual(reopen.ids,local.ids)
  assert.equal(inviteHash(slate(week,nextChoice(week,{...reopen.choice,local:false}))),inviteHash(start))
  assert.equal(readInvite(draft(local),examples),null)
  assert.equal(readDraft('local:'+inviteHash(shared),examples),null)
  assert.equal(readDraft(draft(start),[previous]),null)
  assert.equal(readDraft('local:bad',examples),null)
  const both=together(solve(),solve({},previous))
  assert.deepEqual(readDraft(draft(both),examples).ids,both.ids)
  assert.equal(readDraft('local:'+draft(both),examples),null)
})

test('여러 섬이 바뀐 이유는 실제 대체 후보와 그 후보를 언급한 답에서 나온다',()=>{
  const found=solve()
  const id=get('제주')
  const next=solve({skip:[id]})
  const detail=replacement(found,next,id)
  assert.match(detail,/세인트루시아 대신 발리/)
  assert.match(detail,/AI 3곳/)
  assert.equal(replacement(found,solve({skip:[get('몰디브')]}),get('몰디브')),'')
  assert.equal(replacement(found,solve({},previous),id),'')
  assert.equal(replacement(found,null,id),'')
})

test('섬이 한 곳이면 참여와 불참을 모두 답할 수 있고 1위를 정하지 않는다',async()=>{
  const {summary}=await import('../public/lib/tripcount.mjs')
  const only=solve({local:true,skip:[get('제주',previous)]},previous)
  assert.deepEqual(names(only),['울릉도'])
  assert.match(pollMessage(only,'link'),/같이 갈지/)
  assert.equal(voteMessage(only,only.ids[0]),'울릉도, 나도 갈게!')
  assert.equal(voteMessage(only,'pass'),'울릉도, 이번엔 어려워.')
  assert.equal(voteMessage(solve(),'pass'),'')
  assert.equal(summary(only,[1]),null)
  assert.doesNotMatch(summary(only,[0,3]).message,/1위|https:/)
  assert.match(summary(only,[2,3]).message,/갈게 2명, 이번엔 어려워 3명[^]*naver.com/)
  assert.doesNotMatch(summary(only,[2,2]).message,/1위/)
})

test('같은 표의 숫자는 최근 다섯 건까지 보존하고 다른 조합과 과거 초대는 구별한다',async()=>{
  const {counterBook}=await import('../public/lib/tripcount.mjs')
  let cache=null
  const store=()=>({getItem:()=>cache,setItem:(k,v)=>{cache=v},removeItem:()=>{cache=null}})
  const a=counterBook(store),b=counterBook(store)
  const one=solve(),two=together(one,solve({},previous))
  a.put(one,[2,1,0])
  a.put(two,[0,0,0,1])
  assert.deepEqual(b.get(one),[2,1,0])
  assert.deepEqual(b.latest(examples).ids,two.ids)
  assert.deepEqual(b.latest([week]).ids,one.ids)
  assert.doesNotMatch(cache,/제주|몰디브|한 표|답장/)
  b.put(two,[0,0,0,0])
  assert.deepEqual(a.latest(examples).ids,one.ids)
  a.put(one,[0,0,0])
  assert.equal(cache,null)
  const batch=one.places.slice(0,6).map(item=>solve({pin:item.id}))
  for (const found of batch) a.put(found,found.ids.map(()=>1))
  assert.equal(JSON.parse(cache).length,5)
  assert.ok(b.get(batch[0]).every(n=>n===0))
  assert.ok(b.get(batch[1]).every(n=>n===1))
  assert.equal(b.latest([previous]),null)
  const blocked=counterBook(()=>{throw Error('blocked')})
  blocked.put(one,[3,0,0])
  assert.deepEqual(blocked.get(one),[3,0,0])
  assert.ok(blocked.temporary)
  cache='bad'
  assert.deepEqual(counterBook(store).get(one),[0,0,0])
})

test('꼭 넣은 섬이 나오는 첫 순위와 계산표가 일치한다',async()=>{
  const {evidence}=await import('../public/lib/tripevidence.mjs')
  for (const w of [week,previous]) {
    for (const item of solve({},w).places) {
      const found=solve({pin:item.id},w)
      const ranks=w.rows.flatMap(row=>row.stops.filter(s=>s.id===item.id).map(s=>s.rank))
      const first=Math.min(...ranks)
      const proof=evidence(found,examples)
      const finding=proof.match(/<div class="tr-finding">(.+?)<div class="tr-source">/s)[1]
      if(first>3) {
        assert.ok(finding.includes(item.name+' 고정'))
        assert.ok(finding.includes(first+'위부터'))
        assert.doesNotMatch(finding,/3위 안에서 확인한 이름 .*?답 \d+개를 담으려면 \d+곳이 필요해요/s)
      }
      for (const {limit,size} of found.steps) {
        const possible=first<=limit && w.rows.every(row=>row.stops.some(s=>s.rank<=limit))
        assert.equal(Boolean(size),possible)
        assert.ok(proof.includes('<dt>'+limit+'위까지</dt><dd>'+(possible?size+'곳':'불가')+'</dd>'))
      }
    }
  }
})

test('제주를 빼면 나머지 두 칸까지 달라진 각각의 이유를 확인할 수 있다',()=>{
  const start=solve(),next=solve({skip:[get('제주')]})
  const detail=replacement(start,next,get('제주'))
  for(const s of ['세인트루시아 대신 발리','AI 3곳','강화도','네이버 브리핑'])assert.ok(detail.includes(s),detail)
})
test('단톡방에 보여 주는 이유는 그 주의 표가 입증할 수 있는 범위로 제한한다',()=>{
  const found=solve()
  const both=together(found,solve({},previous))
  const poll=pollMessage(both,'LINK')
  assert.match(poll,/우도.*(지난주|네이버 브리핑).*12개/)
  assert.ok(poll.endsWith('LINK'))
  assert.doesNotMatch(pollMessage(both,'LINK',''),/12개/)
  assert.doesNotMatch(pollMessage(solve({local:true}),'LINK'),/세인트루시아|26가지/)
  assert.match(pollMessage(solve({skip:[get('제주')]}),'LINK'),/제주 빼니까 발리, 강화도 두 곳/)
})
test('같은 섬 순서라도 새 모임 집계와 이전 모임을 나눠 열고 지운다',async()=>{
  const {counterBook}=await import('../public/lib/tripcount.mjs')
  let cache=null
  const store=()=>({getItem:()=>cache,setItem:(k,v)=>{cache=v},removeItem:()=>{cache=null}})
  const a=counterBook(store),b=counterBook(store)
  const found=solve({local:true})
  a.put(found,[1,2],1)
  b.put(found,[2,1],2)
  assert.deepEqual(a.get(found,1),[1,2])
  assert.deepEqual(b.get(found,2),[2,1])
  assert.deepEqual(a.get(found,3),[0,0])
  assert.deepEqual(a.recent(examples).map(r=>r.group),[2,1])
  a.put(found,[0,0],2)
  assert.deepEqual(b.recent(examples).map(r=>r.group),[1])
  assert.deepEqual(b.get(found,1),[1,2])
  assert.doesNotMatch(cache,/제주|강화도|국내만|모임/)
  cache=JSON.stringify([{hash:inviteHash(found),counts:[1,0]}])
  assert.deepEqual(b.get(found,1),[1,0])
})

test('두 주 투표에서 빼기와 고정 및 국내만을 조합하고 같은 순서로 다시 연다',async()=>{
  const {reshapePair}=await import('../public/lib/trip.mjs')
  const both=together(solve(),solve({},previous))
  const noUdo=reshapePair(both,{...cleanSlate(),skip:[get('우도')]})
  assert.equal(noUdo.size,4)
  assert.ok(!names(noUdo).includes('우도'))
  assert.equal(noUdo.rows.length,12)
  const go=reshapePair(noUdo,{...noUdo.choice,pin:get('강화도')})
  assert.ok(names(go).includes('강화도'))
  const home=reshapePair(go,{...go.choice,local:true})
  assert.ok(names(home).every(name=>mapLink(name).includes('naver.com')))
  assert.equal(home.missing.length+home.rows.length,12)
  for (const view of [noUdo,go,home]) {
    const link=inviteHash(view)
    assert.equal(readInvite(link+'a',examples),null)
    assert.equal(readInvite(link,[week]),null)
    assert.deepEqual(readInvite(link,examples).ids,view.ids)
    assert.deepEqual(readDraft(draft(view),examples).ids,view.ids)
    assert.ok(view.rows.every(r=>r.stops.some(s=>s.rank<=view.depth&&view.ids.includes(s.id))))
  }
  assert.deepEqual(reshapePair(home,cleanSlate()).ids,both.ids)
  assert.equal(reshapePair(both,{...cleanSlate(),skip:both.places.map(p=>p.id)}),null)
  assert.equal(reshapePair(both,{...cleanSlate(),pin:'missing'}),null)
  assert.equal(reshapePair(go,{...go.choice,skip:[go.choice.pin]}),null)
})

test('두 주 후보 62곳의 맨 끝을 제외해도 앞쪽의 선택을 잃지 않는다',async()=>{
  const {reshapePair}=await import('../public/lib/trip.mjs')
  const made=(week,key)=>({week,version:'7.2',question:'섬 여행',reference:key.repeat(20),
    rows:[5,5,5,5,5,4,1,1].map((n,i)=>({service:'AI'+i,
      stops:Array.from({length:n},(_,j)=>({name:'섬'+key+i+j,id:key+i+j,rank:n===1?5:j+1}))}))})
  const a=made('2027-01-03','a'),b=made('2026-12-27','b')
  const base=together(slate(a),slate(b))
  assert.equal(base.places.length,62)
  assert.equal(base.ids.length,16)
  const pin=base.places[0].id
  const drop=base.places.at(-1).id
  const edited=reshapePair(base,{local:false,pin,skip:[drop]})
  assert.equal(edited.missing.length,1)
  const hash=inviteHash(edited)
  assert.equal(hash.split('/')[6],'2000000000000000')
  assert.deepEqual(readInvite(hash,[a,b]).choice,{pin,local:false,skip:[drop]})
  for (const mask of ['0','00000000000000000','4000000000000000','2000000000000001','+1']) {
    assert.equal(readInvite(hash.replace('2000000000000000',mask),[a,b]),null)
  }
})

test('지난주 첫 답장을 기다리는 모임은 날짜와 번호를 지키며 이미 센 다섯 표를 밀어내지 않는다',async()=>{
  const {counterBook}=await import('../public/lib/tripcount.mjs')
  let cache=null
  const store=()=>({getItem:()=>cache,setItem:(k,v)=>{cache=v},removeItem:()=>{cache=null}})
  const book=counterBook(store)
  const old=solve({},previous),now=solve()
  for (let group=1;group<=5;group++) book.put(now,[1,group,0],group)
  for (let group=1;group<=6;group++) assert.equal(book.reserve(old),group)
  const again=counterBook(store)
  assert.equal(again.recent(examples).length,10)
  assert.equal(again.has(old,1),false)
  assert.equal(again.has(old,6),true)
  assert.deepEqual(again.get(now,1),[1,1,0])
  assert.deepEqual(again.latest(examples).picks.map(s=>s.name),['제주','우도','발리'])
  assert.equal(again.latestGroup(old),6)
  assert.deepEqual(again.get(old,6),[0,0,0])
  again.put(old,[0,1,0],6)
  assert.equal(again.reserve(old,6),6)
  assert.match(again.recent(examples)[0].line,/우도 1표/)
  assert.equal(again.has(old,5),true)
  assert.equal(again.has(now,1),false)
  assert.equal(again.has(now,2),true)
  assert.doesNotMatch(cache,/우도|몰디브|답장/)
})

test('추천 이유를 빼도 초대장에 측정 주와 출처를 남긴다',()=>{
  assert.match(pollMessage(solve({},previous),'LINK',''),/GenRank\.com 2026-12-13 측정/)
  const both=together(solve(),solve({},previous))
  assert.match(pollMessage(both,'LINK',''),/GenRank\.com 2026-12-13, 2026-12-20 측정/)
})

test('측정 방식이 달라지면 순위 변화와 주간 합산, 두 주 초대를 중단한다',async()=>{
  const {previousWeek,weeklyLead}=await import('../public/lib/trip.mjs')
  const {bridgeWeeks,sameSeries}=await import('../public/lib/contrast.mjs')
  const now=solve(),old=solve({},previous)
  assert.ok(sameSeries(week,previous))
  assert.ok(weeklyLead(now,examples))
  const link=inviteHash(together(now,old))
  for (const version of ['8.0','8','',undefined,null,'7.beta']) {
    const fresh={...week,version}
    const found=solve({},fresh)
    assert.equal(previousWeek(found,[fresh,previous]),undefined)
    assert.equal(weeklyLead(found,[fresh,previous]),null)
    assert.equal(bridgeWeeks(found,old),null)
    assert.equal(compareWeeks(found,old),null)
    assert.equal(together(found,old),null)
    assert.equal(readInvite(link,[fresh,previous]),null)
    assert.deepEqual(readInvite(inviteHash(found),[fresh,previous]).ids,now.ids)
  }
  const changed=tripShell(published({...week,version:'8.0'}),published(previous),'/')
  assert.match(changed,/측정 방식이 바뀌어/)
  assert.doesNotMatch(changed,/26개 조합|1위에서 6위로|data-tr-join|data-tr-both/)
  assert.equal(previousWeek(now,[week,{...previous,version:'8.0'},previous]),undefined)
})

test('주간 비교의 기준과 한계가 추천 근거와 공유 문장에 남는다',()=>{
  const local=solve({local:true},previous)
  assert.equal(local.depth,1)
  assert.equal(local.picks.find(p=>p.name==='우도').hits.length,1)
  const view=tripView({current:previous,labels:[],root:'/'},local)
  assert.match(view,/tr-list[^]*?tr-why[^]*?1위 안에/)
  const html=tripShell(published(week),published(previous),'/')
  assert.match(html,/tr-list[^]*?tr-why[^]*?5위 안에/)
  const letter=shareFact(solve(),examples)
  assert.match(letter,/5위까지.*강화도 대신 세인트루시아를 넣으면 Claude 추천까지/)
  assert.doesNotMatch(letter,/다 빗나/)
})

test('국내에서 제주를 빼면 남은 세 답 중 강화도와 청산도를 꼽은 수를 같은 순위에서 비교한다',()=>{
  const before=solve({local:true})
  const after=solve({local:true,skip:[get('제주')]})
  assert.deepEqual(names(before),['제주','강화도'])
  assert.deepEqual(names(after),['청산도','울릉도'])
  assert.equal(after.depth,4)
  assert.equal(after.rows.length,3)
  assert.match(replacement(before,after,get('제주')),/강화도 대신 청산도 .AI 1곳 → 2곳.*구글 AI 개요.*울릉도/)
})

test('한 칸만 바꾸면 순서와 범위와 여섯 답을 모두 지키고 바꾼 섬의 근거를 전달한다',()=>{
  const home=solve()
  const slot=singleSlot(home)
  assert.equal(slot.index,2)
  assert.equal(slot.service,'Claude')
  assert.equal(slot.rank,1)
  assert.deepEqual(slot.choices.map(s=>s.name),['아루바','푸껫','프라슬린(Praslin)','마데이라'])
  for (const stop of slot.choices) {
    const pinned=solve({pin:stop.id})
    assert.deepEqual(pinned.ids,home.ids.with(slot.index,stop.id))
    assert.equal(pinned.depth,home.depth)
    assert.ok(week.rows.every(row=>row.stops.some(s=>s.rank<=pinned.depth && pinned.ids.includes(s.id))))
    assert.deepEqual(readInvite(inviteHash(pinned),examples).ids,pinned.ids)
    const again=singleSlot(pinned)
    assert.equal(again?.rank,stop.rank)
    assert.ok(shareFact(pinned).includes('Claude 추천 '+stop.rank+'위가 '+stop.name))
  }
  assert.equal(singleSlot(solve({pin:get('제주')})),null)
  assert.equal(singleSlot(together(home,solve({},previous))),null)
  const skip=get('아루바')
  assert.equal(singleSlot(solve({skip:[skip]}))?.choices.some(s=>s.id===skip),false)
})

test('국내만으로 같은 투표가 된 두 모임의 해외 조건을 각각 보존하고 초대에는 섞지 않는다',async()=>{
  const {counterBook}=await import('../public/lib/tripcount.mjs')
  let cache=null
  const store=()=>({getItem:()=>cache,setItem:(k,v)=>{cache=v}})
  const a=solve(nextChoice(week,{...cleanSlate(),local:true,pin:get('발리')}))
  const b=solve(nextChoice(week,{...cleanSlate(),local:true,skip:[get('세인트루시아')]}))
  const link=inviteHash(a)
  assert.equal(link,inviteHash(b))
  assert.equal(readInvite(link,examples).choice.paused,undefined)
  assert.notEqual(draft(a),draft(b))
  const book=counterBook(store)
  book.put(a,[1,0],1)
  assert.equal(book.reserve(b),2)
  const again=counterBook(store)
  assert.equal(again.latestGroup(a),1)
  assert.equal(again.latestGroup(b),2)
  assert.deepEqual(again.recent(examples).map(row=>row.found.choice),[b.choice,a.choice])
  const records=JSON.parse(cache)
  delete records[1].local
  const other=solve(nextChoice(week,{...a.choice,skip:[get('제주')]}))
  assert.notEqual(inviteHash(other),link)
  records[0].local=draft(other)
  cache=JSON.stringify(records)
  for (const row of counterBook(store).recent(examples)) {
    assert.equal(row.found.choice.paused,undefined)
    assert.equal(inviteHash(row.found),link)
  }
  assert.deepEqual(counterBook(store).get(a,1),[1,0])
})

test('갈 수 있는 섬만 고르면 다른 섬이 들어오지 않고 고정과 지역과 공유 순서를 지킨다',()=>{
  const a=solve()
  const list=['제주','울릉도','강화도','청산도'].map(name=>get(name))
  const pick=limitBallot(a,list)
  assert.deepEqual(names(pick),['제주','강화도'])
  assert.equal(pick.missing.length,2)
  assert.equal(pick.rows.length,4)
  assert.equal(pick.depth,5)
  assert.deepEqual(readInvite(inviteHash(pick),examples).ids,pick.ids)
  assert.deepEqual(limitBallot(pick,optionsFor(pick).map(p=>p.id)).ids,a.ids)
  assert.equal(limitBallot(a,[]),null)
  assert.equal(limitBallot(a,[...list,'missing']),null)
  assert.equal(limitBallot(a,[...list,list[0]]),null)
  assert.equal(limitBallot(solve({pin:get('발리')}),list),null)
  assert.equal(limitBallot(solve({local:true}),[get('몰디브')]),null)
  assert.equal(limitBallot(a,[get('제주')]).size,1)
  const pinned=limitBallot(solve({pin:get('울릉도')}),list)
  assert.ok(pinned.ids.includes(get('울릉도')))
  assert.deepEqual(limitBallot(a,list.slice().reverse()).ids,pick.ids)
  const shared=readInvite(inviteHash(pick),examples)
  assert.deepEqual(new Set(shared.active.map(a=>a.id)),new Set(list))
})

test('두 주의 갈 곳만 골라도 초대장과 고정, 남은 답 수가 일치한다',()=>{
  const paired=together(solve(),solve({},previous))
  for(const all of [paired,limitBallot(paired,paired.ids)]){
    for (const end of [1,3,7,12,optionsFor(all).length]){
      const ids=optionsFor(all).slice(0,end).map(p=>p.id)
      const next=limitBallot(all,ids)
      assert.ok(next.ids.every(id=>ids.includes(id)))
      assert.equal(next.missing.length+next.rows.length,12)
      const back=readInvite(inviteHash(next),examples)
      assert.deepEqual(back.ids,next.ids)
      assert.equal(back.rows.length,next.rows.length)
    }
  }
})

test('발리의 순위 변화만으로 지난주 스물여섯 조합이 모두 달라졌다고 설명하지 않는다',()=>{
  const a=solve(),b=solve({},previous)
  const service=a.rows.find(r=>r.service.startsWith('Claude')).service
  assert.deepEqual(oneAnswerChange(a,b,service,get('발리')),{included:13,possible:0})
  assert.equal(oneAnswerChange(a,b,service,get('아루바')),null)
  assert.equal(oneAnswerChange(a,b,'없는 서비스',get('발리')),null)
  assert.match(tripView({current:week,previous,labels:[],root:'/'},a),/발리 포함은 13가지[^]*모두 담는 조합은 0개/)
})

test('갈 수 있는 섬으로 고른 모든 한 곳과 두 곳을 주간 비교에 넣어도 새 후보가 섞이지 않는다',()=>{
  const home=solve()
  const old=new Set(slate(previous).places.map(p=>p.id))
  for (const [index,p] of home.places.entries()) for (const other of [null,...home.places.slice(index+1)]) {
    const chosen=other?[p.id,other.id]:[p.id]
    const a=limitBallot(home,chosen)
    const expected=chosen.filter(id=>old.has(id))
    const b=slate(previous,nextChoice(previous,a.choice))
    if (!expected.length) {
      assert.equal(b,null)
      continue
    }
    assert.deepEqual(new Set(b.active.map(s=>s.id)),new Set(expected))
    assert.ok(b.ids.every(id=>expected.includes(id)))
    const friend=readInvite(inviteHash(b),examples)
    assert.deepEqual(friend.ids,b.ids)
    assert.deepEqual(new Set(friend.choice.only),new Set(expected))
    const restored=readDraft(draft(b),examples)
    const back=slate(week,nextChoice(week,restored.choice))
    assert.equal(inviteHash(back),inviteHash(a))
  }
})

test('같은 조건으로 돌아와도 다른 모임이 고른 섬과 섞이지 않는다',async()=>{
  const {counterBook}=await import('../public/lib/tripcount.mjs')
  let cache=null
  const store=()=>({getItem:()=>cache,setItem:(k,v)=>{cache=v}})
  const ballots=['강화도','선재도'].map(name=>{
    const only=limitBallot(solve({pin:get(name)}),[get('제주'),get(name)])
    return slate(previous,nextChoice(previous,only.choice))
  })
  const [a,b]=ballots
  assert.deepEqual(names(a),['제주'])
  assert.equal(inviteHash(a),inviteHash(b))
  assert.notEqual(draft(a),draft(b))
  const book=counterBook(store)
  book.put(a,[2,1],1)
  book.put(b,[1,0],2)
  const records=counterBook(store).recent(examples)
  assert.equal(records.length,2)
  for(const {group,found,counts} of records){
    const back=slate(week,nextChoice(week,found.choice))
    assert.equal(back.choice.pin,get(group===1?'강화도':'선재도'))
    assert.deepEqual(counts,group===1?[2,1]:[1,0])
    assert.equal(back.active.length,2)
  }
})

test('선택과 빼기를 구분하고 국내만을 해제해도 직접 고른 섬만 되살린다',async()=>{
  const {filterChoice}=await import('../public/lib/trip.mjs')
  const a=limitBallot(solve({pin:get('발리')}),[get('제주'),get('발리'),get('교동도')])
  const local=slate(week,filterChoice(a,true))
  assert.deepEqual(local.active.map(s=>s.name).sort(),['교동도','제주'])
  const friend=readInvite(inviteHash(local),examples)
  assert.equal(friend.choice.only.length,2)
  const saved=readDraft(draft(local),examples)
  assert.equal(inviteHash(slate(week,filterChoice(saved,false))),inviteHash(a))
  const removed=nextChoice(previous,{...cleanSlate(),skip:[get('제주')]})
  assert.ok(slate(previous,removed).active.some(s=>s.name==='하와이'))
  assert.equal(readDraft('only:[]',examples),null)
  assert.equal(readInvite(inviteHash(a).replace('/i/','/a/'),examples),null)
  assert.equal(readInvite(inviteHash(a).replace('/i/','/d/'),examples),null)
})
