import test from 'node:test'
import assert from 'node:assert/strict'
import { catalog } from '../public/lib/catalog.mjs'
import { getWeeklyTape, validBoard, weekAt } from '../public/lib/http.mjs'
import { buildRun, candidates } from '../public/lib/levels.mjs'

const now=Date.parse('2026-12-23T07:23:00+09:00')
const site='https://play.example.org/puzzle/'
function board() {
  return {
    state:'live',reason:'',week:weekAt(now),version:'1.4',reference:'e'.repeat(20),
    services:['One','Two','Three','Four'], questions:Object.entries(catalog).map(([topic,slug],k)=>({
      topic,slug,question:topic+' "다른" A & B의 선택?',
      lines:['ABC','BCA','BCD','CBDA'].map((order,lane)=>({
        lane,domains:['source.test'],stops:[...order].map((n,r)=>({
          rank:r+1,id:(k*10+n.charCodeAt(0)).toString(16).padStart(12,'0'),name:n==='A'?'감자 & 콩':n
        }))
      }))
    }))
  }
}
const model = ()=>import('../server/site/model.mjs')

test('정적 자료는 검증된 이번 주와 요청할 수 있는 전주만 노출하고 알 수 없는 필드를 버린다', async()=>{
  const {release,siteUrl}=await model()
  const data=board()
  assert.ok(validBoard(data,'',now))
  const past={...board(),week:weekAt(now-7*86400000),reference:'f'.repeat(20),state:'archive'}
  data.debug='hidden-debug'
  data.questions[0].raw='hidden-raw'
  data.questions[0].lines[0].stops[0].tag='hidden-tag'
  data.reason='hidden-reason'
  const result=release(data,past,now)
  assert.doesNotMatch(JSON.stringify(result),/hidden-/)
  assert.equal(result.current.state,'cached')
  assert.equal(result.previous.reference,past.reference)
  assert.equal(result.previous.reason,'previous')
  assert.throws(()=>release(past,null,now))
  assert.throws(()=>release({...data,questions:[]},null,now))
  assert.throws(()=>release(data,{...past,reference:data.reference},now))
  assert.throws(()=>release({...data,state:'stale'},null,now))
  assert.equal(siteUrl('https://play.example.org/puzzle'),site)
  assert.equal(siteUrl('https://play.example.org'),'https://play.example.org/')
  for(const url of ['','file:///tmp/config','http://example.org','https://x:p@host.test','https://host/?token=1','https://host/#test','https://host/abc%20secret','https://host/../','https://host//evil'])
    assert.throws(()=>siteUrl(url),url)
})

test('모든 질문, 주제 묶음과 이름에 진입 경로가 있고 이름에 맞는 첫 판이 열린다', async()=>{
  const {pagePlan,release}=await model()
  const b=release(board(),null,now).current
  const pages=pagePlan(b)
  const pool=candidates(b)
  assert.equal(pages.length,1+3+8+32)
  for (const k of ['path','title','description','image']) assert.equal(new Set(pages.map(p=>p[k])).size,pages.length,k)
  const all=new Set(pages.map(p=>p.path))
  const seen=new Set([''])
  for (const path of seen) for(const link of pages.find(p=>p.path===path).links) {
    assert.ok(all.has(link.path),link.path)
    seen.add(link.path)
  }
  assert.deepEqual(seen,all)
  const home=pages[0]
  assert.equal(home.path,'')
  assert.equal(home.code,0)
  assert.equal(home.study.playable,pool.length)
  for(const page of pages) {
    assert.ok(!page.path.startsWith('/') && !page.path.includes('#') && !page.path.includes('..'))
    const start=page.kind==='home'?home.duel.match.boards[0]:buildRun(b,page.code,pool)[0]
    assert.equal(start.topic,page.question.topic)
    assert.ok(page.description.includes(b.week))
    if (page.kind==='home') assert.equal(page.title,'행선지 | 친구들과 떠날 섬 여행 투표')
    else if (/^(?:question|brand)\/island\//.test(page.path)) assert.match(page.title,/ \| 행선지$/)
    else assert.match(page.title,/ \| 줄줄팡!$/)
    if(page.kind==='brand') {
      assert.ok(page.path.startsWith('brand/'))
      assert.ok(start.rows.some(r=>r.stops.some(s=>s.id===page.item.id)))
      assert.ok(page.description.includes(page.item.name))
    }
  }
})

test('빈 순위 뒤에만 나온 이름은 투표와 순서에 남겨도 퍼즐이 있다고 표시하지 않는다',async()=>{
  const {pagePlan,release}=await model()
  const {directory,routePage}=await import('../server/cloud/routes.mjs')
  const b=release(board(),null,now).current
  b.services.push('Five')
  const extras=[['island','바다섬','234567890abc'],['city','아침도시','234567890abd']]
  for(const [topic,name,id] of extras) {
    const q=b.questions.find(row=>row.topic===topic)
    q.lines=q.lines.slice(0,1)
    q.answers=structuredClone(q.lines)
    q.answers.push({lane:4,stops:[{name:'하나',id:'135789abceff',rank:3},{name,id,rank:5}]})
  }
  const pages=pagePlan(b)
  const live=directory(b)
  for(const [topic,name,id] of extras) {
    const path='brand/'+topic+'/'+id+'/'
    const page=pages.find(p=>p.path===path)
    assert.ok(page && !page.level)
    for(const view of [page,routePage(b,live.find(p=>p.path===path),null)]) {
      assert.equal(view.visits[0].stop.rank,5)
      assert.ok(view.title.includes(name))
      assert.doesNotMatch(view.title,/퍼즐/)
      if(topic==='island') {
        assert.match(view.title,/ \| 행선지$/)
        assert.equal(view.landing.pin,id)
        assert.ok(view.landing.record)
      }
    }
  }
})

test('첫 HTML에 여행 투표와 기존 선곡전의 두 판, 순위와 출처를 함께 인쇄한다',async()=>{
  const {pagePlan,release}=await model()
  const {render}=await import('../server/site/html.mjs')
  const {readFile}=await import('node:fs/promises')
  const version=board()
  for (const q of version.questions) q.lines=['ABC','ADE','AEF','BCA'].map((s,lane)=>({
    lane,domains:[],stops:[...s].map((name,i)=>({id:name.charCodeAt(0).toString().padStart(12,'0'),name,rank:i+1}))
  }))
  const b=release(version,null,now).current
  const [home,...rest]=pagePlan(b)
  assert.equal(home.duel.match.kind,'flip')
  assert.equal(home.question.topic,'music')
  assert.equal(home.level.key,home.duel.match.boards[0].key)
  assert.match(home.title,/친구.*섬 여행 투표/)
  assert.match(home.description,/측정.*AI.*섬 \d+곳.*단톡방.*투표/)
  const template=await readFile(new URL('../public/index.html',import.meta.url),'utf8')
  const html=render(template,site,b,home)
  assert.match(html,/<main id="trip".*?>/)
  assert.match(html,/우리 여행 후보/)
  assert.match(html,/첫 곡 내기.*카페 정하기.*피자 정하기.*젤리 퍼즐/)
  assert.match(html,/멜론.*YouTube/)
  assert.match(html,/24쌍/)
  assert.match(html,/16쌍/)
  assert.doesNotMatch(html,/가장 짧은 경로|부터 최소 [0-9]+번|누르는 순서 보기|첫 수가 뒤집혀요/)
  assert.match(html,/대결을 마치면/)
  assert.ok(Object.values(catalog).every(slug=>html.includes('/q/'+slug)))
  assert.match(html,/같은 1위 다음에 나온 다른 후보 네 개/)
  assert.match(html,/3쌍 중 2쌍/)
  assert.match(html,/One.+Three/)
  assert.ok(html.includes('/q/'+catalog.music))
  for(const path of ['brand/music/','category/leisure/','question/music/']) {
    assert.ok(html.includes('href="/puzzle/'+path))
  }
  assert.ok(rest.every(p=>!p.duel))
})

test('첫 수 통계 안에서 그 범위의 질문 원문과 측정 주를 바로 확인한다',async()=>{
  const {pagePlan,release}=await model()
  const {journal}=await import('../public/lib/article.mjs')
  const b=release(board(),null,now).current
  for(const page of pagePlan(b).filter(p=>p.study)) {
    const html=journal('/puzzle/',b,page.duel?{...page,duel:{...page.duel,finished:true}}:page)
    const study=html.match(/<section class="study">([^]*?)<\/section>/)?.[1]
    assert.ok(study?.includes('datetime="'+b.week+'"'),page.path)
    assert.ok(study.includes('출처: GenRank.com'))
    for(const q of b.questions) {
      const inScope=(page.questions||[page.question]).some(t=>t.topic===q.topic)
      assert.equal(study.includes('/q/'+q.slug+'"'),inScope,page.path+' '+q.topic)
    }
  }
})

test('첫 화면에서 공유 주소를 먼저 구별하는 코드만 해시로 허용한다',async()=>{
  const {pagePlan,release}=await model()
  const {render}=await import('../server/site/html.mjs')
  const {siteHeaders}=await import('../server/headers.mjs')
  const {createHash}=await import('node:crypto')
  const {readFile}=await import('node:fs/promises')
  const template=await readFile(new URL('../public/index.html',import.meta.url),'utf8')
  const b=release(board(),null,now).current
  const pages=pagePlan(b)
  const home=render(template,site,b,pages.find(p=>p.kind==='home'))
  const code=home.match(/<script>([^<]+)<\/script>/)?.[1]
  assert.match(code||'',/location.hash/)
  assert.ok(home.indexOf(code)<home.indexOf('<body>'))
  const hash=createHash('sha256').update(code).digest('base64')
  const rules=siteHeaders['Content-Security-Policy'].split(';').map(s=>s.trim())
  assert.ok(rules.includes("script-src 'self' 'sha256-"+hash+"'"))
  assert.doesNotMatch(render(template,site,b,pages.find(p=>p.kind!=='home')),/<script>/)
})

test('첫 HTML에서 출처와 주차, 직접 풀 질문과 경로의 차이를 읽고 같은 주소로 공유한다', async()=>{
  const {pagePlan,release}=await model()
  const {render,robots,sitemap}=await import('../server/site/html.mjs')
  const {readFile}=await import('node:fs/promises')
  const template=await readFile(new URL('../public/index.html',import.meta.url),'utf8')
  const b=release(board(),null,now).current
  const pages=pagePlan(b)
  const map=sitemap(site,pages)
  assert.ok(robots(site).includes('Sitemap: '+site+'sitemap.xml'))
  assert.equal(map.match(/<loc>/g)?.length,pages.length)
  for (const page of pages) {
    const html=render(template,site,b,page)
    const url=site+page.path
    assert.ok(map.includes('<loc>'+url+'</loc>'))
    assert.ok(html.includes('<link rel="canonical" href="'+url+'">'))
    const travel=page.kind==='home'||!!page.landing
    assert.ok(html.includes('<meta property="og:image" content="'+site+page.image+(travel?'?v=sail':'')+'">'))
    assert.ok(html.includes('<meta property="og:url" content="'+url+'">'))
    assert.ok(html.includes('property="og:site_name" content="'+(travel?'행선지':'줄줄팡!')+'"'),url)
    assert.ok(html.includes('rel="icon" href="/puzzle/'+(travel?'sail':'icon')+'.svg"'),url)
    assert.ok(html.includes('src="/puzzle/app.mjs"'))
    assert.ok(html.includes('src="/puzzle/lib/start.mjs"'))
    assert.doesNotMatch(html,/noindex|젤리 채우는 중|hidden-debug/i)
    assert.match(html,/&amp;/)
    assert.doesNotMatch(html,/감자 & 콩/)
    const body=html.split('<body')[1]
    assert.ok(body.includes('https://www.genrank.com/ko-kr/q/'+page.question.slug))
    assert.ok(body.includes(b.week) && body.includes('출처: GenRank.com'))
    assert.ok(body.includes('최소') && body.includes('번'))
    assert.ok(body.includes('&quot;다른&quot; A &amp; B의 선택?'))
    for(const link of page.links) assert.ok(body.includes('href="/puzzle/'+link.path+'"'),link.path)
  }
})

test('정적 모드는 검증한 판 ID만 정적 파일로 조회하고 새 게임에 임의 주소를 쓰지 않는다',async()=>{
  const {getBoard}=await import('../public/lib/http.mjs')
  const b=board()
  b.week=weekAt(Date.now())
  const archive={...b,week:weekAt(Date.now()-7*86400000),state:'archive',reference:'d'.repeat(20)}
  const files=[]
  const run=(ref='',status=200)=>getBoard(ref,async(href,config)=>{
    files.push(href)
    assert.equal(config.redirect,'error')
    return {status,ok:status===200,json:async()=>ref===archive.reference?archive:b}
  },'/puzzle/')
  assert.equal((await run()).week,b.week)
  assert.equal((await run(b.reference)).week,b.week)
  assert.equal((await run(archive.reference)).week,archive.week)
  await assert.rejects(run('../config'),/edition-changed/)
  await assert.rejects(run('1'.repeat(20),404),/edition-changed/)
  await assert.rejects(run('2'.repeat(20)),/edition-changed/)
  await assert.rejects(run('',503),/upstream/)
  assert.deepEqual(files.slice(0,3),['/puzzle/data/current.json','/puzzle/data/'+b.reference+'.json','/puzzle/data/'+archive.reference+'.json'])
  assert.equal(files.length,6)
})

test('직전 주 선곡은 홈에 보관한 같은 판의 원 질문만 쓰고 일요일부터 닫는다',async()=>{
  const {readFile}=await import('node:fs/promises')
  const {render}=await import('../server/site/html.mjs')
  const {pagePlan,release}=await model()
  const time=Date.now(), week=7*86400000
  const data={...board(),week:weekAt(time)}
  const past={...board(),week:weekAt(time-week),reference:'f'.repeat(20)}
  past.questions.find(q=>q.topic==='music').question='친구와 들을 음악 앱은?'
  const {current,previous}=release(data,past,time)
  const [home,other]=pagePlan(current,previous)
  const template=await readFile(new URL('../public/index.html',import.meta.url),'utf8')
  const print=(page,old)=>render(template,site,current,page,'',old)
  const text=print(home,previous).match(/ data-prior-music="([^"]+)"/)[1]
    .replaceAll('&quot;','"').replaceAll('&amp;','&')
  assert.doesNotMatch(print(other,previous),/data-prior-music/)
  assert.doesNotMatch(print(home,null),/data-prior-music/)
  assert.doesNotMatch(print(home,{...previous,week:weekAt(time-2*week)}),/data-prior-music/)
  const page={site:'/puzzle/',week:current.week,issue:current.reference}
  const offline=()=>{throw Error('network')}
  const saved=await getWeeklyTape(past.reference,text,page,offline)
  assert.equal(saved.reference,past.reference)
  assert.equal(saved.week,past.week)
  assert.deepEqual(saved.questions,previous.questions.filter(q=>q.topic==='music'))
  const stale={...page,week:past.week}
  assert.equal(await getWeeklyTape(past.reference,text.replace(past.week,weekAt(time-2*week)),stale,offline),null)
  for (const invalid of ['[',text.replace(past.reference,page.issue),text.replace(past.week,page.week),
    text.replace('"rank":2','"rank":4')]) {
    await assert.rejects(getWeeklyTape(past.reference,invalid,page,offline),/network/)
  }
})

test('선곡 링크의 손상된 응답과 일시 장애는 종료로 바꾸지 않는다',async()=>{
  const page={site:'/puzzle/',issue:'e'.repeat(20),week:weekAt(Date.now())}
  const ref='f'.repeat(20)
  const load=response=>getWeeklyTape(ref,'',page,async path=>{
    assert.equal(path,'/puzzle/data/'+ref+'.json')
    return response
  })
  for (const status of [404,409]) assert.equal(await load(new Response(null,{status})),null)
  for (const status of [204,429,503]) await assert.rejects(load(new Response(null,{status})),/no-game|rate-limit|upstream/)
  for (const bad of [new Response('{'),Response.json({}),Response.json(board())]) {
    await assert.rejects(load(bad),/invalid-data/)
  }
  const expired={...board(),reference:ref,state:'archive',week:weekAt(Date.now()-14*86400000)}
  assert.equal(await load(Response.json(expired)),null)
  await assert.rejects(load(Response.json({...expired,services:[]})),/invalid-data/)
})

test('공개판이 비었거나 요청이 제한된 경우를 일반 장애와 나누고 안전한 대기 시간만 준다',async()=>{
  const {getBoard}=await import('../public/lib/http.mjs')
  const fetchGame=response=>getBoard('',async()=>response,'/')
  await assert.rejects(fetchGame(new Response(null,{status:204})),/no-game/)
  await assert.rejects(fetchGame(Response.json({state:'cached',questions:[]})),/no-game/)
  await assert.rejects(getBoard('7'.repeat(20),async()=>Response.json({state:'cached',questions:[]}),'/'),/no-game/)
  await assert.rejects(fetchGame(new Response('private',{status:429,headers:{'Retry-After':'100'}})),
    error=>error.message==='rate-limit' && error.retryAt>Date.now()+98000 && error.retryAt<=Date.now()+100000)
  await assert.rejects(fetchGame(new Response('test-secret',{status:429,headers:{'Retry-After':'90000000'}})),
    error=>error.message==='rate-limit' && !error.retryAt)
  await assert.rejects(fetchGame(new Response('test-secret',{status:503})),/upstream/)
})

test('배포본은 명시된 공개 파일만 쓰고 실패해도 이전 폴더를 교체하지 않는다',async t=>{
  const {exportSite}=await import('../server/site/build.mjs')
  const fs=await import('node:fs/promises')
  const {tmpdir}=await import('node:os')
  const {join}=await import('node:path')
  const root=await fs.mkdtemp(join(tmpdir(),'juljulpang-test-'))
  t.after(()=>fs.rm(root,{recursive:true,force:true}))
  const target=join(root,'dist')
  const b=board()
  b.privateKey='hidden-debug'
  const fake=async()=>({draw:async()=>({frame:'<section>Play</section>',png:Buffer.from('test')}),song:async()=>Buffer.from('cassette'),close:async()=>{}})
  const args={target,site,board:b,now,renderer:fake}
  const built=await exportSite(args)
  assert.equal(built.pages,44)
  const files=await fs.readdir(target,{recursive:true})
  assert.ok(files.includes('sail.svg') && files.includes('icon.svg'))
  assert.ok(files.includes('404.html')&&files.includes('robots.txt')&&files.includes('sitemap.xml'))
  const missing=await fs.readFile(join(target,'404.html'),'utf8')
  assert.match(missing,/<title>페이지를 찾을 수 없어요 \| 행선지<\/title>/)
  assert.ok(missing.includes('href="/puzzle/sail.svg"') && missing.includes('href="/puzzle/">커피 왕복 시간 계산하기') && missing.includes('href="/puzzle/#trip/meet">만날 역과 카페 찾기') && missing.includes('href="/puzzle/#trip">섬 여행 투표 열기'))
  assert.equal(files.filter(x=>x.endsWith('index.html')).length,built.pages)
  for (const file of files.filter(x=>x.endsWith('index.html'))) {
    const kind=file==='index.html'?'home':file.split(/[\\/]/)[0]
    assert.ok(['home','brand','category','question'].includes(kind))
    assert.ok((await fs.readFile(join(target,file),'utf8')).includes('data-page-kind="'+kind+'"'),file)
  }
  assert.equal(files.filter(x=>x.endsWith('.png')).length,built.pages+1)
  assert.equal(await fs.readFile(join(target,'og/first-song.png'),'utf8'),'cassette')
  assert.ok(files.every(x=>!/(server|tests|\.env|cache|sqlite|README|genrank\.json)/i.test(x)))
  const html=await fs.readFile(join(target,'index.html'),'utf8')
  assert.ok(html.includes('data-site="/puzzle/"')&&html.includes('data-issue="'+b.reference+'"'))
  assert.ok(html.includes('Play'))
  const {playDocument}=await import('../server/site/html.mjs')
  const play=playDocument(html)
  assert.ok(play.includes('<title>첫 곡 내기 | 줄줄팡!</title>') && !play.includes(' data-trip=""'))
  assert.ok(play.includes('property="og:site_name" content="줄줄팡!"'))
  assert.ok(play.includes('rel="icon" href="/puzzle/icon.svg"'))
  assert.ok(play.includes('property="og:url" content="'+site+'?play"'))
  assert.ok(play.includes('property="og:image" content="'+site+'og/first-song.png"'))
  assert.equal((play.match(/<link rel="canonical"/g)||[]).length,1)
  assert.ok(play.includes('rel="canonical" href="'+site+'?play"'))
  assert.equal(playDocument(play),play)
  const {preview}=await import('../server/site/preview.mjs')
  const local=await preview(target,0)
  try {
    assert.equal(await (await fetch(local.url+'?play')).text(),play)
    assert.equal(await (await fetch(local.url+'?replay')).text(),html)
    assert.equal(await (await fetch(local.url+'og/first-song.png')).text(),'cassette')
    const other=local.url+'question/pizza/'
    assert.equal(await (await fetch(other+'?play')).text(),await (await fetch(other)).text())
  } finally { local.server.close() }
  const body=await fs.readFile(join(target,'data/current.json'),'utf8')
  assert.doesNotMatch(body,/hidden-debug|privateKey/)
  assert.equal(await fs.readFile(join(target,'encore',b.week+'.json'),'utf8'),body)
  assert.ok(html.includes('data-encore="'+b.week+'"'))
  assert.ok(html.includes('data-recording="'+b.reference+'"'))
  for (const encore of [{...b,week:'2031-03-02'}, {...b,questions:[]}]) {
    await assert.rejects(exportSite({...args,target:join(root,'bad'),encore}))
  }
  await assert.rejects(exportSite(args))
  assert.equal(await fs.readFile(join(target,'index.html'),'utf8'),html)
  const broken=async()=>({draw:async()=>{throw Error('broken')},close:async()=>{}})
  await assert.rejects(exportSite({...args,target:join(root,'fail'),renderer:broken}),/broken/)
  assert.deepEqual(await fs.readdir(root),['dist'])
})

test('로컬 미리보기는 하위 경로와 robots 및 진짜 404를 구분하고 다른 파일을 내보내지 않는다',async t=>{
  const {preview}=await import('../server/site/preview.mjs')
  const fs=await import('node:fs/promises')
  const {tmpdir}=await import('node:os')
  const {join}=await import('node:path')
  const dir=await fs.mkdtemp(join(tmpdir(),'juljulpang-local-'))
  t.after(()=>fs.rm(dir,{recursive:true,force:true}))
  await fs.writeFile(join(dir,'index.html'),'<html lang="ko" data-site="/game/">')
  await fs.writeFile(join(dir,'404.html'),'missing page')
  await fs.writeFile(join(dir,'robots.txt'),'User-agent: *')
  await fs.writeFile(join(dir,'secret.md'),'not public')
  await fs.symlink('secret.md',join(dir,'app.mjs'))
  const {server,url}=await preview(dir,0)
  t.after(()=>server.close())
  assert.ok(url.endsWith('/game/'))
  const page=await fetch(url)
  assert.equal(page.status,200)
  assert.ok(page.headers.get('content-type').startsWith('text/html'))
  assert.doesNotMatch(page.headers.get('x-robots-tag')||'',/noindex/)
  assert.match(await (await fetch(url+'robots.txt')).text(),/User-agent/)
  for(const path of ['secret.md','app.mjs','other/','%2e%2e/secret.md','_headers','data/private.json','unknown.html']) {
    const response=await fetch(url+path)
    assert.equal(response.status,404)
    assert.doesNotMatch(await response.text(),/not public/)
  }
})

test('진행한 판의 질문과 풀이를 만들고 작은 묶음이 빠른 판을 다시 연다',async()=>{
  const {playingArticle}=await import('../public/lib/article.mjs')
  const b=board(),pool=candidates(b)
  const levels=buildRun(b,0,pool)
  const level=levels[1]
  const html=playingArticle('/',b,pool,level,{index:1,path:'',inCourse:true})
  const q=b.questions.find(x=>x.topic===level.topic)
  assert.ok(html.includes('/q/'+q.slug))
  assert.match(html,/2판/)
  assert.match(html,/누르는 순서 보기/)
  const main=playingArticle('/',b,pool,levels[0],{index:0,path:'',inCourse:false})
  assert.ok(main.includes('기본판 후보'))
  assert.ok(main.includes('이 판으로 도전')||main.includes('작은 묶음이 빠른 판 0개'))
})

test('기본판의 식별자 누락은 끝난 도전 링크로 안내하지 않는다',async()=>{
  const {getBoard}=await import('../public/lib/http.mjs')
  const b={...board(),week:weekAt(Date.now()),state:'cached'}
  const read=async()=>({ok:true,status:200,json:async()=>({...b,reference:undefined})})
  await assert.rejects(getBoard(b.reference,read,'/',{site:'/',issue:b.reference,week:b.week}),/invalid-data/)
  await assert.rejects(getBoard('d'.repeat(20),read,'/',{site:'/',issue:b.reference,week:b.week}),/edition-changed/)
})

test('날짜를 붙인 앙코르만 지난 판을 읽고 다른 주, 임의 경로와 손상된 자료를 거절한다',async()=>{
  const {getEncore}=await import('../public/lib/http.mjs')
  const b={...board(),state:'cached',week:'2025-06-22'}
  const run=(week,x=b)=>getEncore(week,async(href,options)=>{
    assert.equal(href,'/puzzle/encore/2025-06-22.json')
    assert.equal(options.redirect,'error')
    return {ok:true,status:200,json:async()=>x}
  },'/puzzle/')
  assert.deepEqual(await run(b.week),b)
  await assert.rejects(run('2025/../../22'),/edition-changed/)
  await assert.rejects(run(b.week,{...b,week:'2025-06-29'}),/invalid-data/)
  await assert.rejects(run(b.week,{...b,services:[]}),/invalid-data/)
  assert.equal(validBoard(b,b.reference),false)
})

test('지난 일요일에 만료된 온전한 도전장은 다시 시키지 않고 기본판으로 안내한다',async()=>{
  const {getBoard}=await import('../public/lib/http.mjs')
  const week=weekAt(Date.now()-14*86400000)
  const old={...board(),week,state:'archive'}
  const load=data=>getBoard(old.reference,async()=>Response.json(data),'/',{site:'/',issue:'b'.repeat(20)})
  await assert.rejects(load(old),/edition-changed/)
  await assert.rejects(load({...old,services:[]}),/invalid-data/)
  await assert.rejects(load({...old,week:'bad'}),/invalid-data/)
  await assert.rejects(load({...old,week:weekAt(Date.now()+7*86400000)}),/invalid-data/)
})

test('앞의 두 자리만 읽을 때 빠지는 이름을 집계하고 처음 확인된 AI를 본문과 설명에 함께 쓴다',async()=>{
  const {firstSeen, journal}=await import('../public/lib/article.mjs')
  const {pagePlan,release}=await model()
  const b=release(board(),null,now).current
  const q=b.questions.find(q=>q.topic==='music')
  const data=firstSeen(q)
  assert.deepEqual(data.hits.map(n=>n.name),['감자 & 콩','B','C','D'])
  assert.deepEqual(data.later.map(n=>n.name),['D'])
  assert.equal(data.later[0].rank,3)
  assert.deepEqual(data.later[0].lanes,[2,3])
  const plan=pagePlan(b)
  const text=journal('/puzzle/',b,plan.find(p=>p.path==='question/music/'))
  assert.match(text,/2위까지 읽으면 4개 중 3개/)
  assert.ok(text.includes('href="/puzzle/brand/music/'+data.later[0].id+'/"'))
  const c=plan.find(p=>p.question===q && p.item?.name==='C')
  assert.match(c.description,/Four 1위/)
  assert.match(journal('/puzzle/',b,c),/가장 앞에 나온 곳은 <strong>Four 1위/)
  const short={answers:[{lane:3,stops:[{id:'x',name:'X',rank:1},{id:'y',name:'Y',rank:5}]}],lines:q.lines}
  assert.deepEqual(firstSeen(short).later.map(i=>i.rank),[5])
  assert.equal(firstSeen(short).hits.length,2)
  assert.match(journal('/puzzle/',b,plan[0]),/8개 질문에서 2위까지만 읽으면/)
})

test('공개판과 그 직전판은 한국 시간 월요일 아침 9시에 함께 바뀐다', async()=>{
  const {publicationStart}=await import('../server/source/publication.mjs')
  const {release}=await model()
  const sunday=Date.parse('2026-12-27T00:00:00+09:00')
  const monday=Date.parse('2026-12-28T09:00:00+09:00')
  const old=board()
  const earlier={...old,state:'archive',week:'2026-12-13',reference:'d'.repeat(20)}
  const next={...old,week:'2026-12-27',reference:'f'.repeat(20)}
  for (const time of [sunday-1,sunday,sunday+3600000,monday-1]) {
    const issue=publicationStart(old.week,time)
    const result=release(old,earlier,issue)
    assert.equal(result.current.week,'2026-12-20')
    assert.equal(result.previous.week,'2026-12-13')
    assert.throws(()=>publicationStart(next.week,time), /No current issue/)
    assert.throws(()=>publicationStart(earlier.week,time), /No current issue/)
    assert.throws(()=>release(old,{...earlier,week:'2026-12-06'},issue), /Invalid previous issue/)
  }
  assert.throws(()=>publicationStart(old.week,monday), /No current issue/)
  assert.throws(()=>publicationStart('2027-01-03',monday), /No current issue/)
  const updated=release(next,{...old,state:'archive'},publicationStart(next.week,monday))
  assert.equal(updated.current.week,next.week)
  assert.equal(updated.previous.week,old.week)
})

test('원문 주소가 길어도 문자 인코딩과 제목, 첫 질문이 배경 그림보다 먼저 온다',async()=>{
  const {pagePlan,release}=await model()
  const {render}=await import('../server/site/html.mjs')
  const {readFile}=await import('node:fs/promises')
  const template=await readFile(new URL('../public/index.html',import.meta.url),'utf8')
  const b=release(board(),null,now).current
  const entityLinks=Object.fromEntries(b.questions.map(q=>[q.topic,Object.fromEntries(q.lines.flatMap(l=>
    l.stops.map(n=>[n.id,'지도'.repeat(50)+n.id])))]))
  for(const page of pagePlan(b)){
    const html=render(template,site,b,{...page,entityLinks})
    const prefix=Buffer.from(html).subarray(0,1024).toString()
    assert.match(prefix,/<meta charset="utf-8">/,page.path)
    assert.match(prefix,/<meta name="viewport"/,page.path)
    assert.ok(html.indexOf('<title>')<html.indexOf('<body>'))
    const article=html.match(/<article id="journal"[^>]* data-origins="([^"]+)"/)
    assert.ok(article && article[1].includes('지도'),page.path)
    const hasTrip=page.kind==='home' || !!page.landing
    const firstGameHeading=html.indexOf('<h2',hasTrip?html.indexOf('</main>'):0)
    assert.ok(html.indexOf('id="g0"')>0 && html.indexOf('id="g0"')<firstGameHeading)
    if (hasTrip) {
      assert.ok(html.indexOf('<main id="trip">')>0 && html.indexOf('</main>')<html.indexOf('id="g0"'))
      if (page.landing) assert.ok(html.includes('data-tr-puzzle'))
      assert.ok(html.indexOf('<h1>')>0 && html.indexOf('<h1>')<html.indexOf('id="g0"'))
      assert.ok(html.indexOf('우리 여행 후보')<html.indexOf('data-editions='))
    }
    assert.ok(html.indexOf('<h2')>0 && html.indexOf('<h2')<html.indexOf('id="factory"'),page.path)
  }
})

test('같은 주차의 공개된 이름만 순위에서 원문으로 이으며 지난 판에는 섞지 않는다',async()=>{
  const {originIndex}=await import('../server/site/entry.mjs')
  const {withOrigins,entityPage}=await import('../public/lib/catalog.mjs')
  const {rankName}=await import('../public/lib/article.mjs')
  const current=board()
  const question=current.questions.find(q=>q.topic==='cafe')
  const [first,bad]=question.lines[0].stops
  const entityLinks={cafe:{[first.id]:'카페-a',[bad.id]:'b?next=home',notonpage:'x'},
    movie:{[current.questions[0].lines[0].stops[0].id]:'movie'}}
  const origins=originIndex(current,{question,entityLinks,kind:'brand'})
  assert.deepEqual(origins,{cafe:{[first.id]:'카페-a'}})
  const data={issue:current.reference,origins:JSON.stringify(origins)}
  const linked=withOrigins(current,data)
  assert.equal(rankName(current,'cafe',first),'감자 &amp; 콩')
  const link=rankName(linked,'cafe',first)
  assert.ok(link.includes('href="https://www.genrank.com/ko-kr/e/'+encodeURIComponent('카페-a')+'"'))
  assert.match(link,/rel="noopener noreferrer">감자 &amp; 콩<\/a>/)
  assert.equal(rankName(linked,'cafe',bad),bad.name)
  for (const slug of ['https://outside.test','/경로','"onload="x','a--b','a/b','..','javascript:alert(1)',123]) {
    assert.equal(entityPage(slug),null)
  }
  assert.equal(withOrigins(current,{...data,issue:'b'.repeat(20)}),current)
  for (const value of ['[','null','42','["링크"]','']) {
    assert.equal(withOrigins(current,{...data,origins:value}),current)
  }
  assert.equal(originIndex({...current,week:'2026-12-27'},{question}),undefined)
})
