import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { SLUGS, HOUR, DAY, sunday } from '../server/source/edition.mjs'
import { candidates, buildRun } from '../public/lib/levels.mjs'
import { emptyBudget } from '../server/source/transport.mjs'
import { validBoard } from '../public/lib/http.mjs'

import { now, current, prior, token, meta, replies } from './cloud-fixture.mjs'

const service=()=>import('../server/cloud/weekly.mjs')

function database(t) {
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  return {prepare(sql){
    const s=db.prepare(sql)
    return {bind(...args){return {first:async()=>s.get(...args),run:async()=>({meta:{changes:s.run(...args).changes}})}}}
  }}
}

async function setup(t){
  const {prepare,collect}=await service()
  const db=database(t)
  const base=await collect({key:token,budget:emptyBudget(now-7*DAY),now:()=>now-7*DAY,fetchImpl:replies({week:prior})})
  await prepare(db,base,null)
  return {db,base}
}

test('지점과 맞는 추천이 사라진 주에 직전 약속 자료를 지키고 다음 확인에서 복구한다',async t=>{
  const {prepare,collect,read,refresh}=await service()
  const {meetingPage}=await import('../public/lib/meet.mjs')
  const match=week=>{
    const send=replies({week})
    return async(...args)=>{
      const data=await (await send(...args)).json()
      if (data.entities) data.entities[0].name='메가커피'
      return Response.json(data)
    }
  }
  const db=database(t)
  const base=await collect({key:token,budget:emptyBudget(now-7*DAY),now:()=>now-7*DAY,fetchImpl:match(prior)})
  await prepare(db,base,null)
  assert.ok(meetingPage(base,{kind:'home'}).meeting)
  assert.equal(await refresh({db,key:token,now:()=>now,fetchImpl:replies()}),'no-game')
  const held=await read(db)
  assert.equal(held.current.reference,base.reference)
  assert.equal(await refresh({db,key:token,now:()=>now+4*HOUR,fetchImpl:match(current)}),'updated')
  const next=await read(db)
  assert.equal(next.current.week,current)
  assert.equal(next.previous.reference,base.reference)
  assert.ok(meetingPage(next.current,{kind:'home'}).meeting)
})

test('새 한 주는 한국시간 월요일 오전 아홉 시부터 확인한다',async()=>{
  const {targetWeek}=await service()
  assert.equal(targetWeek(now-1),prior)
  assert.equal(targetWeek(now),current)
  assert.equal(targetWeek(now+6*DAY),current)
  assert.equal(targetWeek(now+7*DAY),sunday(now+7*DAY))
  assert.equal(targetWeek(Date.parse('2027-01-04T08:59:59+09:00')),'2026-12-27')
  assert.equal(targetWeek(Date.parse('2027-01-04T09:00:00+09:00')),'2027-01-03')
})

test('전국판이 바뀔 때 동시 접속 20명은 한 번의 수집과 단일 공개본을 공유한다',async t=>{
  const {refresh,read}=await service()
  const {db,base}=await setup(t)
  let clock=now-1
  const calls=[]
  const update=()=>refresh({db,key:token,now:()=>clock,fetchImpl:replies({calls})})
  await update()
  assert.deepEqual(calls,[])
  clock=now
  await Promise.all(Array.from({length:20},update))
  await update()
  assert.deepEqual(calls,['runs',...SLUGS])
  const row=await read(db)
  assert.equal(row.current.week,current)
  assert.equal(row.previous.week,prior)
  assert.equal(row.previous.state,'archive')
  assert.equal(row.previous.reference,base.reference)
  assert.ok(validBoard(row.current,'',now))
  assert.ok(buildRun(row.current,0,candidates(row.current)))
  assert.ok(!JSON.stringify(row).includes(token))
  assert.doesNotMatch(JSON.stringify(row),/DO_NOT_STORE|model_id|00000000-0000-4000/)
})

test('집계 중에는 기존 판을 남기고 한 시간 뒤 이어서 갱신한다',async t=>{
  const {refresh,read}=await service()
  const {db,base}=await setup(t)
  let clock=now
  const calls=[]
  let pending=true
  const update=()=>refresh({db,key:token,now:()=>clock,fetchImpl:replies({calls,overrides:slug=>
    pending&&!slug?Response.json({meta,runs:[{...meta,week_start:current,status:'running'}]}):null})})
  await update()
  assert.equal((await read(db)).current.reference,base.reference)
  pending=false
  clock+=HOUR-1
  await update()
  assert.deepEqual(calls,['runs'])
  clock++
  await update()
  assert.equal(calls.length,10)
  assert.equal((await read(db)).current.week,current)
})

test('오류, 순위 부족, 응답 주 불일치와 요청 제한은 일부만 공개하지 않는다',async t=>{
  const {refresh,read}=await service()
  for(const override of [
    ()=>new Response(null,{status:403}),
    slug=>slug===SLUGS.at(-1)?Response.json({}):null,
    slug=>slug?Response.json({code:'NOT_FOUND'},{status:404}):null,
    slug=>slug===SLUGS[1]?new Response(null,{status:429,headers:{'Retry-After':'14400'}}):null,
    ()=>Response.json({meta,runs:[{...meta,week_start:prior,status:'completed'}]})
  ]) {
    const {db,base}=await setup(t)
    const calls=[]
    const invoke=()=>refresh({db,key:token,now:()=>now,fetchImpl:replies({calls,overrides:override})})
    await invoke()
    const before=calls.length
    assert.ok(before>=1&&before<=9)
    await invoke()
    const row=await read(db)
    assert.equal(calls.length,before)
    assert.equal(row.current.reference,base.reference)
    assert.equal(row.previous,null)
    assert.ok(row.retry>=now+HOUR)
  }
})

test('다음 주의 모든 새 주소는 실측 이름과 날짜, 질문, 원문과 공유 이미지가 있는 HTML이다',async t=>{
  const {db,base}=await setup(t)
  const {refresh,read}=await service()
  await refresh({db,key:token,now:()=>now,fetchImpl:replies()})
  const b=(await read(db)).current
  const {directory,routePage}=await import('../server/cloud/routes.mjs')
  const {render}=await import('../server/site/html.mjs')
  const {readFile}=await import('node:fs/promises')
  const template=await readFile(new URL('../public/index.html',import.meta.url),'utf8')
  const pages=directory(b)
  assert.equal(pages.length,60)
  const titles=new Set(),images=new Set()
  for (const p of pages) {
    const page=routePage(b,p)
    const html=render(template,'https://example.org/',b,page)
    assert.match(html,/가상 질문/)
    assert.match(html,/서비스 0/)
    assert.match(html,/항목 /)
    assert.ok(html.includes(current)&&html.includes(b.reference))
    assert.ok(!html.includes(base.reference))
    assert.ok(html.includes('href="https://www.genrank.com/ko-kr/q/'+page.question.slug+'"'))
    assert.ok(html.includes('href="https://example.org/'+p.path+'"'))
    const travel=p.kind==='home'||/^(?:question|brand)\/island\//.test(p.path)
    assert.ok(html.includes('property="og:image" content="https://example.org/'+page.image+(travel?'?v=sail':'')+'"'))
    const brand=travel?'행선지':'줄줄팡!'
    assert.ok(page.title.includes(brand),p.path)
    assert.ok(html.includes('property="og:site_name" content="'+brand+'"'),p.path)
    assert.ok(html.includes('rel="icon" href="/'+(travel?'sail':'icon')+'.svg"'),p.path)
    assert.doesNotMatch(html,/noindex|data-record="yes"|DO_NOT_STORE/)
    if (page.item) assert.ok(html.includes('data-focus="'+page.item.id+'"'))
    titles.add(page.title)
    images.add(page.image)
  }
  assert.equal(titles.size,pages.length)
  assert.equal(images.size,pages.length)
})

test('오래된 판은 공개 HTML에서 주와 식별자가 일치할 때만 기록으로 읽는다',async t=>{
  const {base}=await setup(t)
  const {getBoard}=await import('../public/lib/http.mjs')
  const old={...base,week:sunday(Date.now()-35*DAY)}
  const page={issue:old.reference,week:old.week,site:'/'}
  const respond=async()=>Response.json(old)
  await assert.rejects(getBoard('',respond,''),/invalid-data/)
  await assert.rejects(getBoard('',respond,'/',{...page,issue:'d'.repeat(20)}),/invalid-data/)
  await assert.rejects(getBoard('',respond,'/',{...page,week:current}),/invalid-data/)
  assert.equal((await getBoard('',respond,'/',page)).week,old.week)
  await assert.rejects(getBoard('',async()=>Response.json({...old,services:[]}), '/',page),/invalid-data/)
  await assert.rejects(getBoard('',async()=>Response.json({...old,state:'archive'}),'/',page),/invalid-data/)
})

test('주간 공유 그림은 1200 x 630 PNG이고 날짜와 답변별 순번에 따라 바뀐다',async()=>{
  const {deflateSync,inflateSync,crc32}=await import('node:zlib')
  const {drawCard}=await import('../server/cloud/card.mjs')
  const sheet={background:deflateSync(new Uint8Array(1201*630)).toString('base64'),
    palette:Buffer.alloc(768).toString('base64'),labels:{}}
  const page={kind:'brand',label:'새 이름',question:{topic:'pizza'},visits:[
    {lane:0,stop:{rank:2}},{lane:3,stop:{rank:4}}]}
  const a=drawCard(sheet,page,current)
  const b=drawCard(sheet,page,prior)
  const c=drawCard(sheet,{...page,visits:[]},current)
  assert.notDeepEqual(a,b)
  assert.notDeepEqual(a,c)
  assert.equal(a.toString('hex',0,8),'89504e470d0a1a0a')
  assert.equal(a.readUInt32BE(16),1200)
  assert.equal(a.readUInt32BE(20),630)
  let index=8
  while(index<a.length) {
    const bytes=a.readUInt32BE(index)
    const body=a.subarray(index+4,index+8+bytes)
    assert.equal(crc32(body),a.readUInt32BE(index+8+bytes))
    if (body.toString('ascii',0,4)==='IDAT') assert.equal(inflateSync(body.subarray(4)).length,1201*630)
    index+=12+bytes
  }
  assert.equal(index,a.length)
})

test('접속 요청으로 갱신한 뒤 HTML, 지도, 새 판과 직전 판의 출처가 한꺼번에 바뀐다',async t=>{
  const {db,base}=await setup(t)
  const {pages}=await import('../server/cloud/pages.mjs')
  const {readFile}=await import('node:fs/promises')
  const template=await readFile(new URL('../public/index.html',import.meta.url),'utf8')
  const site='https://example.org/'
  const env={EDITION:db,GENRANK_API_KEY:token,ASSETS:{fetch:async()=>new Response('original')}}
  const jobs=[],calls=[]
  let clock=now-1
  const ctx={waitUntil(work){jobs.push(work)}}
  const handler=pages({site,template,baseline:base.reference,now:()=>clock,fetchImpl:replies({calls})})
  const open=(path,method='GET')=>handler.fetch(new Request(site+path,{method}),env,ctx)
  assert.equal(await (await open('')).text(),'original')
  assert.equal(calls.length,0)
  clock=now
  assert.equal((await open('', 'POST')).status,405)
  const notFound=await open('not-here/')
  assert.equal(notFound.status,404)
  const missing=await notFound.text()
  assert.match(missing,/<title>페이지를 찾을 수 없어요 \| 행선지<\/title>/)
  assert.ok(missing.includes('href="/sail.svg"') && missing.includes('href="/">커피 왕복 시간 계산하기') && missing.includes('href="/#trip/meet">만날 역과 카페 찾기') && missing.includes('href="/#trip">섬 여행 투표 열기'))
  assert.equal(jobs.length,0)
  assert.equal(await (await open('question/pizza/')).text(),'original')
  await Promise.all(jobs)
  assert.equal(calls.length,9)
  const b=await (await open('data/current.json')).json()
  assert.equal(b.week,current)
  assert.equal('opener' in b,false)
  const start=await (await open('')).text()
  const play=await (await open('?play')).text()
  assert.ok(start.includes('<title>행선지 | 친구들과 떠날 섬 여행 투표</title>'))
  assert.ok(play.includes('<title>첫 곡 내기 | 줄줄팡!</title>'))
  assert.ok(play.includes('property="og:site_name" content="줄줄팡!"'))
  assert.ok(play.includes('rel="icon" href="/icon.svg"'))
  assert.ok(play.includes('content="'+site+'og/first-song.png"'))
  assert.equal(await (await open('?replay')).text(),start)
  assert.equal(await (await open('?play','HEAD')).text(),'')
  assert.equal(await (await open('og/first-song.png')).text(),'original')
  assert.equal((await open('og/first-song2.png')).status,404)
  const staticEnv={EDITION:db,ASSETS:{fetch:async()=>new Response(start)}}
  const cached=pages({site,template,baseline:b.reference,now:()=>clock})
  assert.equal(await (await cached.fetch(new Request(site+'?play'),staticEnv,ctx)).text(),play)
  const offline={...staticEnv,EDITION:null}
  const backup=await (await cached.fetch(new Request(site+'?play'),offline,ctx)).text()
  assert.match(backup,/첫 곡 내기/)
  assert.ok(backup.includes('content="'+site+'og/first-song.png"') && backup.includes('예비판'))
  const first=buildRun(b)[0]
  assert.ok(start.includes(b.questions.find(q=>q.topic===first.topic).question))
  assert.doesNotMatch(start,/class="fork-paths"|누르는 순서 보기|부터 최소 [0-9]+번/)
  assert.match(start,/질문별 비교와 원문|대결을 마치면/)
  assert.match(start,/선곡전/)
  assert.match(start,/두 판 모두 최소/)
  assert.match(start,/id="monday"/)
  assert.ok(!('opener' in b) && !('weekly' in b))
  const issued=await (await service()).read(db)
  assert.ok(issued.opener.weekly?.level)
  assert.equal(issued.opener.weekly.past,null)
  const html=await (await open('question/pizza/')).text()
  assert.ok(html.includes(b.reference)&&html.includes('data-live="question"'))
  assert.equal((await open('question/pizza')).status,308)
  assert.equal((await open('question/pizza/','HEAD')).headers.get('content-type'),'text/html; charset=utf-8')
  const old=await (await open('data/'+base.reference+'.json')).json()
  assert.equal(old.week,prior)
  assert.equal(old.state,'archive')
  assert.equal((await open('data/'+'d'.repeat(20)+'.json')).status,404)
  const map=await (await open('sitemap.xml')).text()
  assert.ok(map.includes(site+'question/pizza/')&&map.includes(site+'brand/pizza/'))
  assert.equal(calls.length,9)
})

test('지난주에 없던 이름도 같은 답변 수와 같은 주제에서 PNG 화소가 다르다',async()=>{
  const {deflateSync,inflateSync}=await import('node:zlib')
  const {drawCard}=await import('../server/cloud/card.mjs')
  const sheet={background:deflateSync(new Uint8Array(1201*630)).toString('base64'),
    palette:Buffer.alloc(768).toString('base64'),labels:{}}
  const items=['새봄 음악','여름 소리','Hi-Fi Mix 01','Hi-Fi Mix 02','가을의 밤','가을의 봄','新曲','春春'].map((name,i)=>({name,id:String(i)}))
  const samples=items.map(item=>{
    const png=drawCard(sheet,{kind:'brand',label:item.name,item,items,question:{topic:'music'},visits:[{}]},current)
    const pos=png.indexOf('IDAT'),n=png.readUInt32BE(pos-4)
    const pixels=inflateSync(png.subarray(pos+4,pos+4+n))
    for (let y=0;y<630;y++) assert.equal(pixels[1201*y],0)
    const ink=pixels.subarray(1201*235,1201*347)
    assert.ok(ink.includes(1))
    return ink.toString('base64')
  })
  assert.equal(new Set(samples).size,items.length)
})

test('새 측정 확인, 지연, 오류와 새 판 준비를 구별하고 직전 판과 비밀값은 지킨다',async t=>{
  const {db,base}=await setup(t)
  const {pages}=await import('../server/cloud/pages.mjs')
  let clock=now-1,kind='pending'
  const jobs=[],calls=[]
  const client=pages({site:'https://example.org/',template:'',baseline:base.reference,now:()=>clock,fetchImpl:replies({calls,
    overrides:slug=>slug||!kind?null:kind==='pending'?Response.json({meta,runs:[{...meta,week_start:current,status:'running'}]}):
      new Response('PRIVATE',{status:502})})})
  const open=async(ref='current')=>{
    const res=await client.fetch(new Request('https://example.org/data/'+ref+'.json'),{EDITION:db,GENRANK_API_KEY:token},
      {waitUntil:p=>jobs.push(p)})
    const text=await res.text()
    assert.ok(!text.includes('PRIVATE') && !text.includes(token) && !text.includes('"budget"') && !text.includes('"ticket"'))
    return JSON.parse(text)
  }
  assert.equal((await open()).update,undefined)
  clock=now
  assert.deepEqual((await open()).update,{state:'checking'})
  await Promise.all(jobs)
  const wait=await open()
  assert.equal(wait.reference,base.reference)
  assert.deepEqual(wait.update,{state:'waiting',retryAt:now+HOUR})
  assert.equal(calls.length,1)
  kind='fail'
  clock+=HOUR
  await open()
  await Promise.all(jobs)
  const retained=await open()
  assert.equal(retained.reference,base.reference)
  assert.equal(retained.update.state,'failed')
  assert.ok(retained.update.retryAt>clock)
  kind=''
  clock=retained.update.retryAt
  await open()
  await Promise.all(jobs)
  assert.equal((await open()).update,undefined)
  const old=await open(base.reference)
  assert.equal(old.state,'archive')
  assert.deepEqual(old.update,{state:'ready'})
})

test('완료된 측정의 답 부족과 수집 시간 초과를 구별하고 두 판을 그대로 보존한다',async t=>{
  const {refresh,read}=await service()
  const {pages}=await import('../server/cloud/pages.mjs')
  const {db,base}=await setup(t)
  await refresh({db,key:token,now:()=>now,fetchImpl:replies()})
  const saved=await read(db)
  const week=sunday(now+7*DAY)
  let clock=now+7*DAY
  const calls=[],jobs=[]
  const site='https://example.org/'
  const env={EDITION:db,GENRANK_API_KEY:token}
  const open=async(ref='current')=>{
    const response=await pages({site,now:()=>clock,fetchImpl}).fetch(
      new Request(site+'data/'+ref+'.json'),env,{waitUntil:p=>jobs.push(p)})
    return response.json()
  }
  const retained=async(state,retryAt)=>{
    await Promise.all(jobs.splice(0))
    const before=calls.length
    for (const ref of ['current',saved.current.reference]) {
      assert.deepEqual(await open(ref),{...saved.current,update:{state,retryAt}})
    }
    assert.deepEqual(await open(base.reference),{...saved.previous,update:{state:'ready'}})
    const row=await read(db)
    assert.deepEqual(row.opener,saved.opener)
    assert.equal(row.checking,false)
    assert.equal(calls.length,before)
    assert.equal(jobs.length,0)
    clock=retryAt
  }
  // The run completed, but only two of the eight questions have results.
  let fetchImpl=replies({calls,week,overrides:slug=>SLUGS.indexOf(slug)>=2?
    Response.json({code:'WEEK_NOT_MEASURED'},{status:404}):null})
  assert.deepEqual((await open()).update,{state:'checking'})
  await retained('incomplete',clock+HOUR)
  assert.deepEqual(calls,['runs',...SLUGS])

  t.mock.timers.enable({apis:['setTimeout']})
  let started
  const waiting=new Promise(resolve=>{started=resolve})
  fetchImpl=async(url,{signal})=>new Promise((resolve,reject)=>{
    started(signal)
    signal.addEventListener('abort',()=>reject(Error('aborted')),{once:true})
  })
  assert.deepEqual((await open()).update,{state:'checking'})
  const signal=await waiting
  assert.deepEqual((await open()).update,{state:'checking'})
  assert.equal(jobs.length,1)
  t.mock.timers.tick(5000)
  assert.equal(signal.aborted,true)
  await retained('delayed',clock+2*HOUR)
  t.mock.timers.reset()

  fetchImpl=replies({calls,week,overrides:()=>new Response(null,{status:429,headers:{'Retry-After':'18000'}})})
  await open()
  await retained('limited',clock+5*HOUR)
  fetchImpl=replies({calls,week})
  await open()
  await Promise.all(jobs)
  const latest=await open()
  assert.equal(latest.week,week)
  assert.equal(latest.update,undefined)
  assert.equal((await read(db)).notice,undefined)
  assert.deepEqual(await open(saved.current.reference),{...saved.current,state:'archive',reason:'previous',update:{state:'ready'}})
})

test('이전 형식의 재시도 정보와 알 수 없는 결과값은 기존 판에 안전한 안내만 덧붙인다',async t=>{
  const {db,base}=await setup(t)
  const {pages}=await import('../server/cloud/pages.mjs')
  const site='https://example.org/'
  const client=pages({site,now:()=>now,fetchImpl:replies()})
  const retryAt=now+HOUR
  for (const [failures,extra,state] of [
    [0,{},'waiting'],[1,{},'failed'],[0,{retryAt},'limited'],[1,{lastResult:'PRIVATE'},'failed']
  ]) {
    await db.prepare('UPDATE publication SET retry=?,failures=?,budget=? WHERE slot=1')
      .bind(retryAt,failures,JSON.stringify({...emptyBudget(now),...extra})).run()
    const response=await client.fetch(new Request(site+'data/current.json'),
      {EDITION:db,GENRANK_API_KEY:token},{waitUntil(){assert.fail('unexpected refresh')}})
    assert.deepEqual(await response.json(),{...base,update:{state,retryAt}})
  }
})

test('지난 측정을 놓쳐도 새 주 수집이 열리기 전에는 확인 중으로 표시하지 않는다',async t=>{
  const {db,base}=await setup(t)
  const {refresh}=await service()
  const {pages}=await import('../server/cloud/pages.mjs')
  const site='https://example.org/'
  const retryAt=now+7*DAY
  let clock=retryAt-DAY-9*HOUR-1
  // An otherwise valid collection finishes just after Sunday midnight KST.
  const fetchImpl=replies({overrides:slug=>{if (slug===SLUGS.at(-1)) clock++}})
  assert.equal(await refresh({db,key:token,now:()=>clock,fetchImpl}),'pending')
  const calls=[],jobs=[]
  const client=pages({site,now:()=>clock,fetchImpl:replies({calls,week:sunday(retryAt)})})
  const open=async()=> (await client.fetch(new Request(site+'data/current.json'),
    {EDITION:db,GENRANK_API_KEY:token},{waitUntil:p=>jobs.push(p)})).json()
  assert.deepEqual(await open(),{...base,update:{state:'waiting',retryAt}})
  clock=retryAt-1
  assert.deepEqual(await open(),{...base,update:{state:'waiting',retryAt}})
  assert.equal(jobs.length,0)
  clock=retryAt
  assert.deepEqual((await open()).update,{state:'checking'})
  await Promise.all(jobs)
  assert.deepEqual(calls,['runs',...SLUGS])
  assert.equal((await open()).week,sunday(retryAt))
})

test('한 묶음을 받을 수 없으면 호출을 차감하지 않고 다음 접속 시각까지 기다린다',async t=>{
  const {pages}=await import('../server/cloud/pages.mjs')
  for(const [limit,retryAt] of [
    [{daily:92,monthly:92},Date.parse('2026-12-29T00:00:00+09:00')],
    [{monthly:992},Date.parse('2027-01-01T00:00:00+09:00')],
    [{recent:[now-1000,now-1000]},now+59000],
    [{recent:[now-56000,now-10000,now-1000]},now+50000],
    [{daily:92,monthly:992,recent:[now-1000,now-1000]},Date.parse('2027-01-01T00:00:00+09:00')],
    [{retryAt:now+78000},now+78000]
  ]){
    const {db,base}=await setup(t)
    const before={...emptyBudget(now),...limit}
    await db.prepare('UPDATE publication SET budget=? WHERE slot=1').bind(JSON.stringify(before)).run()
    const jobs=[],calls=[]
    let clock=now
    const client=pages({site:'https://example.org/',baseline:base.reference,now:()=>clock,fetchImpl:replies({calls})})
    async function open(){
      const res=await client.fetch(new Request('https://example.org/data/current.json'),{EDITION:db,GENRANK_API_KEY:token},
        {waitUntil:p=>jobs.push(p)})
      await Promise.all(jobs)
      return res.json()
    }
    await open()
    for (clock of [now,now+2000,retryAt-1]){
      const data=await open()
      assert.deepEqual(data.update,{state:'limited',retryAt})
      assert.equal(data.reference,base.reference)
      assert.equal(jobs.length,1)
      assert.equal(calls.length,0)
    }
    const budget=JSON.parse((await db.prepare('SELECT budget FROM publication').bind().first()).budget)
    assert.equal(budget.daily,before.daily)
    assert.equal(budget.monthly,before.monthly)
    assert.deepEqual(budget.recent,before.recent)
    clock=retryAt
    await open()
    assert.equal(calls.length,9)
    const latest=await open()
    assert.equal(latest.week,current)
    assert.equal(latest.update,undefined)
    assert.equal(jobs.length,2)
  }
})

test('새 판 발행 뒤 저장소가 잠시 닫히면 예비판임을 밝히고 복구 뒤 새 판을 연다',async t=>{
  const {db,base}=await setup(t)
  const {refresh,read}=await service()
  await refresh({db,key:token,now:()=>now,fetchImpl:replies()})
  const active=(await read(db)).current
  assert.notEqual(active.reference,base.reference)
  const {pages}=await import('../server/cloud/pages.mjs')
  const site='https://example.org/'
  const handler=pages({site,baseline:base.reference,now:()=>now})
  const env={EDITION:db,GENRANK_API_KEY:token,ASSETS:{fetch:async req=>{
    const path=new URL(req.url).pathname
    if (path==='/') return new Response('<html lang="ko"><body><div id="shell">예비</div></body></html>',{headers:{'content-type':'text/html'}})
    if (path==='/data/current.json'||path==='/data/'+base.reference+'.json') return Response.json(base)
    return new Response(null,{status:404})
  }}}
  const get=path=>handler.fetch(new Request(site+path),env,{waitUntil(){assert.fail('unexpected refresh')}})
  assert.equal((await (await get('data/current.json')).json()).reference,active.reference)
  env.EDITION={prepare(){throw Error('DO_NOT_STORE')}}
  const saved=await get('data/'+base.reference+'.json')
  assert.equal(saved.headers.get('cache-control'),'no-store')
  const board=await saved.json()
  assert.equal(board.reference,base.reference)
  assert.deepEqual(board.update,{state:'backup'})
  assert.deepEqual(await (await get('data/current.json')).json(),board)
  const screen=await (await get('')).text()
  assert.match(screen,/예비판/)
  assert.doesNotMatch(screen,/DO_NOT_STORE/)
  assert.equal((await get('data/'+active.reference+'.json')).status,404)
  env.EDITION=db
  const restored=await (await get('data/current.json')).json()
  assert.equal(restored.reference,active.reference)
  assert.equal(restored.update,undefined)
})

test('구문만 맞는 손상된 D1 행은 페이지와 판 데이터를 모두 예비판으로 돌린다',async t=>{
  const {db,base}=await setup(t)
  const {refresh,read}=await service()
  await refresh({db,key:token,now:()=>now,fetchImpl:replies()})
  const {current:live,previous,opener}=await read(db)
  const {pages}=await import('../server/cloud/pages.mjs')
  const site='https://example.org/'
  const handler=pages({site,baseline:base.reference,now:()=>now})
  const env={EDITION:db,ASSETS:{fetch:async req=>new URL(req.url).pathname==='/'?
    new Response('<html><body>예비</body></html>'):Response.json(base)}}
  for(const [next,past] of [
    [{...live,questions:[]},previous],
    [{...live,week:base.week},previous],
    [live,{...previous,questions:[{}]}],
    [{...live,opener:{duel:{}}},previous]
  ]){
    await db.prepare('UPDATE publication SET current_json=?,previous_json=? WHERE slot=?')
      .bind(JSON.stringify(next),JSON.stringify(past),1).run()
    await assert.rejects(read(db))
    const page=await handler.fetch(new Request(site),env)
    assert.equal(page.status,200)
    assert.match(await page.text(),/예비판/)
    const data=await handler.fetch(new Request(site+'data/current.json'),env)
    assert.deepEqual(await data.json(),{...base,update:{state:'backup'}})
  }
  await db.prepare('UPDATE publication SET current_json=?,previous_json=? WHERE slot=?')
    .bind(JSON.stringify({...live,opener}),JSON.stringify(previous),1).run()
  assert.deepEqual((await read(db)).current,live)
})

test('두 주의 저장 행에 내부 관리 필드가 들어가도 공개용 데이터에는 나오지 않는다',async t=>{
  const {db}=await setup(t)
  const {refresh,read}=await service()
  await refresh({db,key:token,now:()=>now,fetchImpl:replies()})
  const expected=await read(db)
  function annotated(raw) {
    const board=structuredClone(raw)
    board.testNote='private'
    const question=board.questions[0]
    question.testNote='private'
    for (const line of [...question.lines,...(question.answers||[])]) {
      line.testNote='private'
      line.stops[0].testNote='private'
    }
    return JSON.stringify(board)
  }
  await db.prepare('UPDATE publication SET current_json=?,previous_json=? WHERE slot=?')
    .bind(annotated(expected.current),annotated(expected.previous),1).run()
  const result=await read(db)
  assert.deepEqual(result.current,expected.current)
  assert.deepEqual(result.previous,expected.previous)
})

test('다른 주제가 갱신돼도 섬이 빠진 주에는 실제로 보이는 보관판을 검색과 공유에 쓴다',async t=>{
  const {readFile}=await import('node:fs/promises')
  const {pages}=await import('../server/cloud/pages.mjs')
  const {pagePlan}=await import('../server/site/model.mjs')
  const {catalog}=await import('../public/lib/catalog.mjs')
  const {islandWeek,slate}=await import('../public/lib/trip.mjs')
  const {refresh,read}=await service()
  const {db,base}=await setup(t)
  const site='https://example.org/'
  const template=await readFile(new URL('../public/index.html',import.meta.url),'utf8')
  const calls=[]
  const fetchImpl=replies({calls,overrides:slug=>slug===catalog.island?
    Response.json({code:'WEEK_NOT_MEASURED'},{status:404}):null})
  await refresh({db,key:token,now:()=>now,fetchImpl})
  assert.deepEqual(calls,['runs',...SLUGS])
  const row=await read(db)
  assert.equal(row.current.week,current)
  assert.equal(islandWeek(row.current),null)
  assert.equal(row.previous.week,prior)
  const saved=slate(islandWeek(row.previous))
  const client=pages({site,template,baseline:base.reference,now:()=>now,fetchImpl})
  const response=await client.fetch(new Request(site),{EDITION:db,GENRANK_API_KEY:token},
    {waitUntil(){assert.fail('이미 새 주를 확인했습니다')}})
  assert.equal(response.status,200)
  const html=await response.text()
  const plan=pagePlan(row.current,row.previous)
  const home=plan.find(p=>p.kind==='home')
  assert.ok(home.description.startsWith(prior+' 측정 보관판.'))
  assert.ok(home.description.includes('섬 '+saved.places.length+'곳에서 '+saved.size+'곳'))
  assert.ok(html.includes('selected>'+prior+' 측정'))
  for(const field of ['name="description"','property="og:description"']) {
    assert.ok(html.includes(field+' content="'+home.description+'"'),field)
  }
  assert.ok(html.includes('property="og:image:alt" content="'+home.title+' / '+home.description+'"'))
})
