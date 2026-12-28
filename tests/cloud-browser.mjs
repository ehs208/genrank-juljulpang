// Exercise the actual Worker module, D1 SQL and two journeys without an API credential.
import { createRequire } from 'node:module'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
import { exportSite } from '../server/site/build.mjs'
import { preview } from '../server/site/preview.mjs'
import {steps} from '../public/lib/usage.mjs'
import { schema } from '../server/cloud/usage.mjs'
import { pack } from '../server/cloud/package.mjs'
import { prepare, read, targetWeek } from '../server/cloud/weekly.mjs'
import { now as monday, current as nextWeek, prior, token, replies } from './cloud-fixture.mjs'
import { SLUGS } from '../server/source/edition.mjs'
import { publicationStart } from '../server/source/publication.mjs'
import { weekAt } from '../public/lib/http.mjs'
import { catalog } from '../public/lib/catalog.mjs'

const require=createRequire(import.meta.url)
const {Miniflare,convertV4MiniflareOptions}=require('miniflare')
const {chromium,webkit}=require('playwright')
const current={
  state:'cached',reason:'',week:targetWeek(Date.now()),reference:'3'.repeat(20),version:'1.2',
  services:['One','Two','Three','Four'],
  questions:Object.entries(catalog).slice(0,6).map(([topic,slug])=>({
    topic,slug,question:topic+' 다음 순서는?',
    lines:['ABCD','BCDA','BCDA','CDAB'].map((order,lane)=>({lane,domains:[],
      stops:[...order].map((name,i)=>({name,id:name.charCodeAt(0).toString(16).padStart(12,'0'),rank:i+1}))}))
  }))
}
const site='https://example.org/'
const dir=await mkdtemp(join(tmpdir(),'jjp-cloud-'))
const target=join(dir,'dist')
let browser,server,mf
try {
  await exportSite({target,site,board:current,now:publicationStart(current.week)})
  await pack(target,site,{usage:true})
  const prerendered=await readFile(join(target,'index.html'),'utf8')
  assert.ok(prerendered.includes('data-page-kind="home"'))
  assert.ok(!prerendered.includes('data-live='))
  const local=await preview(target,0)
  server=local.server
  const script=await readFile(join(target,'_worker.js'),'utf8')
  const out=[], answer=replies({calls:out})
  const runtime=contents=>convertV4MiniflareOptions({
    host:'127.0.0.1',port:0,cf:false,workers:[{
      name:'juljulpang',compatibilityDate:'2026-12-22',compatibilityFlags:['nodejs_compat'],
      modules:[{type:'ESModule',path:'worker.mjs',contents}],
      bindings:{GENRANK_API_KEY:token},d1Databases:['EDITION'],
      serviceBindings:{ASSETS:r=>fetch(local.url+new URL(r.url).pathname.slice(1))},
      outboundService:async r=>answer(r.url,{headers:{Authorization:r.headers.get('authorization')}})
    }]
  })
  mf=new Miniflare(await runtime(script))
  const url=(await mf.ready).href
  const db=await mf.getD1Database('EDITION')
  await prepare(db,current,null)
  const engine=process.env.ENGINE==='webkit'?webkit:chromium
  browser=await engine.launch(engine===chromium ? {args:['--mute-audio'],executablePath:process.env.CHROMIUM_PATH}:{})
  const viewport={width:390,height:844},errors=[]
  const p=await browser.newPage({viewport,isMobile:true,hasTouch:true,reducedMotion:'reduce',locale:'ko-KR'})
  p.setDefaultTimeout(6500)
  const scripts=[]
  p.on('request',r=>{if (r.resourceType()==='script') scripts.push(new URL(r.url()).pathname)})
  p.on('request',r=>{if(!r.url().startsWith(url))errors.push(r.url())})
  p.on('pageerror',e=>errors.push(e.message))
  await p.goto(url)
  await p.locator('html[data-trip-ready] #trip').waitFor()
  assert.deepEqual(scripts.sort(),['/app.mjs','/lib/start.mjs'])
  scripts.length=0
  await p.locator('#trip .tr-games > summary').tap()
  await p.locator('#trip a[data-tr-play][href="/?play"]').tap()
  await p.waitForURL(url+'?play')
  await p.locator('#tape:not([inert]) .tp-duel').tap()
  await p.waitForSelector('#game:not([inert]) .front')
  assert.deepEqual(scripts.sort(),['/app.mjs','/lib/start.mjs'])
  const late=await browser.newPage({viewport,hasTouch:true})
  let resume
  const hold=new Promise(resolve=>{resume=resolve})
  await late.route('**/app.mjs',async route=>{await hold;await route.continue()})
  await late.goto(url+'?play',{waitUntil:'commit'})
  const reload=late.getByRole('button',{name:'게임 다시 열기'})
  await reload.waitFor({timeout:12000})
  assert.ok(await late.locator('#tp-loading.tp-retry').isVisible())
  assert.ok(await late.locator('#tape .tp-ref .tp-source').isVisible())
  assert.ok(await late.locator('#tape .tp-keys').evaluate(el=>el.inert))
  resume()
  await late.waitForSelector('#tape:not([inert]) button.tp-key',{timeout:6500})
  await late.locator('.tp-duel').tap()
  await late.waitForSelector('#game:not([inert]) .front',{timeout:6500})
  assert.equal(await reload.count(),0)
  await late.close()
  assert.equal(await p.locator('#encore-jump').count(),0)
  await p.locator('.front').first().tap()
  assert.match(await p.locator('.turns').innerText(),/1번/)
  // Start immediately with the music data in the HTML. A later status check
  // must neither overwrite the result nor discard the song being typed.
  const tape=await browser.newPage({viewport:{width:320,height:568},isMobile:true,hasTouch:true,locale:'ko-KR'})
  tape.on('pageerror',e=>errors.push(e.message))
  tape.setDefaultTimeout(6500)
  await tape.clock.install()
  const note=tape.locator('#refresh-note')
  const checkNote=async text=>{
    await note.filter({hasText:text}).waitFor()
    assert.equal(await note.count(),1)
    assert.ok((await note.innerText()).includes(current.week))
    assert.ok(await tape.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  }
  const requests='**/data/**'
  let release
  const paused=new Promise(resolve=>release=resolve)
  await tape.route(requests,async r=>{await paused;await r.continue()})
  await tape.goto(url+'#apps/01')
  await tape.locator('#tape:not([inert]) [data-app-id="0"]').tap()
  await tape.locator('[data-tp=write]').tap()
  const song=tape.locator('#tp-song')
  await song.fill('달빛')
  await tape.clock.fastForward(4000)
  await checkNote(/늦어지고/)
  assert.equal(await song.inputValue(),'달빛')
  release()
  await note.waitFor({state:'detached'})
  assert.equal(await song.inputValue(),'달빛')
  await tape.unroute(requests)
  for (const [name,reason,reply] of [
    ['empty',/답이 모이지/,r=>r.fulfill({status:204})],
    ['offline',/인터넷 연결/,r=>r.abort('internetdisconnected')],
    ['error',/서버가 응답하지/,r=>r.fulfill({status:503,body:'PRIVATE'})]
  ]) {
    await tape.route(requests,r=>r.request().url().endsWith('/current.json')?reply(r):
      r.fulfill({json:{...current,update:{state:'checking'}}}))
    await tape.goto(url+'?sync='+name+'#apps/01')
    await checkNote(/확인 중/)
    await tape.locator('[data-app-id="0"]').tap()
    await tape.clock.fastForward(4100)
    await checkNote(reason)
    assert.doesNotMatch(await note.innerText(),/PRIVATE/)
    assert.equal(await note.locator('a').getAttribute('target'),'_blank')
    assert.equal(await note.locator('a').getAttribute('href'),'/?play')
    await tape.locator('.tp-listen-more > summary').tap()
    await tape.locator('[data-depth="4"]').tap()
    assert.match(await tape.locator('.tp-readout').innerText(),/22/)
    await tape.unroute(requests)
  }
  // A missing network response cannot settle a bet. Keep the title and
  // original URL. Only a confirmed closure offers the fixed alternative.
  let archiveStatus=0
  await tape.route(requests,r=>archiveStatus?r.fulfill({status:archiveStatus,body:'PRIVATE'}):r.abort('internetdisconnected'))
  const invitation=url+'#tape/1/01~4@'+'2'.repeat(20)+'/'+encodeURIComponent('달빛')
  await tape.goto(invitation)
  const alert=tape.locator('.tp-letter [role=alert]')
  const retry=tape.getByRole('button',{name:'같은 주간판 다시 시도'})
  await alert.filter({hasText:/인터넷 연결/}).waitFor()
  assert.equal(await tape.locator('.tp-track').innerText(),'달빛')
  assert.doesNotMatch(await tape.locator('.tp-note').innerText(),/9주 모음|9초|22개/)
  assert.equal(tape.url(),invitation)
  archiveStatus=503
  await retry.tap()
  await alert.filter({hasText:/서버가 응답하지/}).waitFor()
  assert.doesNotMatch(await tape.locator('.tp-note').innerText(),/9주 모음|9초|22개|PRIVATE/)
  assert.equal(tape.url(),invitation)
  archiveStatus=404
  await retry.tap()
  await tape.locator('.tp-caution').filter({hasText:/주간판이 닫혀 9주 모음/}).waitFor()
  assert.equal(await tape.locator('.tp-track').innerText(),'달빛')
  assert.match(await tape.locator('.tp-note').innerText(),/9주 모음.*22(?:번|개)|22(?:번|개).*9주 모음/s)
  assert.equal(tape.url(),invitation)
  await tape.close()
  const changed=JSON.parse(JSON.stringify(current).replaceAll('다음 순서는','새 측정 순서는'))
  changed.reference='5'.repeat(20)
  for (const q of changed.questions) for (const line of q.lines)
    for (const stop of line.stops) if (stop.name==='B') stop.name='새로운 이름'
  await db.prepare('UPDATE publication SET current_json=? WHERE slot=1').bind(JSON.stringify(changed)).run()
  await p.reload()
  await p.waitForSelector('#game:not([inert]) .duet')
  assert.match(await p.locator('#journal').innerText(),/새 측정 순서는/)
  assert.equal(await p.locator('#encore-jump').getAttribute('href'),'#encore-'+current.week)
  assert.ok((await p.locator('#encore-jump').innerText()).includes(current.week.replaceAll('-','.')))
  await p.locator('[data-action=pickmatch]').tap()
  await p.locator('.match-picker a[href$="#encore-'+current.week+'"]').tap()
  await p.waitForSelector('#week:has-text("앙코르")')
  assert.equal(await p.locator('#encore-jump').count(),0)
  assert.doesNotMatch(await p.locator('#journal').innerText(),/새 측정 순서는/)
  assert.match(await p.locator('.turns').innerText(),/0번/)
  // From Sunday until the Monday release the live issue still has last week's date.
  const liveLabel=(current.week===weekAt(Date.now())?'측정 주 ':'지난 측정 ')+current.week.replaceAll('-','.')
  const liveWeek=p.locator('#week').filter({hasText:liveLabel})
  await p.locator('[data-action=duet]').tap()
  await liveWeek.waitFor()
  await p.locator('#encore-jump').tap()
  await p.waitForSelector('#week:has-text("앙코르")')
  await p.locator('[data-action=duet]').tap()
  await liveWeek.waitFor()
  assert.match(await p.locator('#journal').innerText(),/새 측정 순서는/)
  await p.goto(url+'question/pizza/')
  await p.waitForSelector('#game:not([inert]) .front')
  assert.match(await p.locator('#journal').innerText(),/새 측정 순서는/)
  assert.equal(await p.locator('#journal .fork-paths').count(),1)
  assert.match(await p.locator('#journal').innerText(),/기본판 후보/)
  assert.equal(await p.locator('#journal .journal-action[href*="~"]').count(),1)
  assert.equal(await p.locator('html').getAttribute('data-live'),'question')
  const brandPath=await p.locator('#journal a',{hasText:'새로운 이름'}).first().getAttribute('href')
  const res=await p.goto(new URL(brandPath,url).href)
  assert.ok((await res.text()).includes('새로운 이름'))
  await p.waitForSelector('#game:not([inert]) .tile.chosen')
  assert.match(await p.locator('.tile.chosen').first().innerText(),/새로운 이름/)
  const src=await p.locator('meta[property="og:image"]').getAttribute('content')
  const picture=await fetch(url+new URL(src).pathname.slice(1))
  assert.equal(picture.status,200)
  assert.equal(picture.headers.get('content-type'),'image/png')
  const png=Buffer.from(await picture.arrayBuffer())
  assert.equal(png.readUInt32BE(16),1200)
  const dirXml=await (await fetch(url+'sitemap.xml')).text()
  assert.ok(dirXml.includes(new URL(brandPath,site).href))
  assert.equal((await fetch(url+'data/'+'9'.repeat(20)+'.json')).status,404)
  assert.deepEqual(errors,[])
  assert.deepEqual(out,[])
  // Serve a virtual HTTPS origin through the actual Worker. No packets leave the test.
  await db.prepare(schema).run()
  const visit=await browser.newPage({viewport,isMobile:true,hasTouch:true,reducedMotion:'reduce'})
  const posts=[],bad=[]
  visit.setDefaultTimeout(6500)
  await visit.route('**/*',async route=>{
    const req=route.request(),headers=await req.allHeaders()
    if (!req.url().startsWith(site)) {
      bad.push('external request')
      return route.abort()
    }
    if (req.method()==='POST') {
      posts.push(headers['x-play-step'])
      if (req.url()!==site+'usage' || headers.cookie || headers.referer ||
          headers.origin!==new URL(site).origin || req.postDataBuffer()?.length) bad.push('unexpected payload')
    }
    const res=await mf.dispatchFetch(req.url(),{method:req.method(),headers})
    await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),
      body:Buffer.from(await res.arrayBuffer())})
  })
  await visit.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,
    value:{writeText:async url=>{window.copied=url}}}))
  await visit.goto(site+'#apps/01')
  await visit.locator('button[data-app-id="0"]').tap()
  await visit.locator('.tp-turn').waitFor()
  await visit.locator('[data-topic=cafe]').tap()
  await visit.locator('[data-out-answer]').first().tap()
  await visit.locator('[data-out-invite]').tap()
  await visit.locator('.out-note').filter({hasText:/복사했어요/}).waitFor()
  await visit.locator('[data-topic=pizza]').tap()
  await visit.locator('[data-out-answer]').first().tap()
  await visit.locator('[data-topic=cafe]').tap()
  await visit.locator('[data-out-map]').waitFor()
  assert.equal(await visit.locator('[data-out-answer]').count(),0)
  await visit.locator('[data-out-again]').tap()
  await visit.locator('[data-out-answer]').first().tap()
  await visit.waitForLoadState('networkidle')
  const wanted=['js_home','music_open','music_result','cafe_open','cafe_result','pizza_open','pizza_result',
    'entry_apps','act_music_first','music_switch_result','act_cafe_first','act_cafe_retry',
    'act_cafe_invite','cafe_resume','cafe_use','cafe_switch_used','act_pizza_first','pizza_switch_result']
  const readCounts=async()=> (await db.prepare('SELECT event, screen, SUM(hits) AS hits FROM play_counts GROUP BY event,screen').all()).results
  let rows=await readCounts()
  for(let i=0;i<30 && !wanted.every(event=>rows.some(r=>r.event===event));i++) {
    await new Promise(resolve=>setTimeout(resolve,60))
    rows=await readCounts()
  }
  assert.deepEqual(bad,[])
  assert.ok(posts.every(code=>steps.some(k=>code===k+'.narrow')),JSON.stringify(posts))
  for (const k of wanted) assert.equal(posts.filter(s=>s===k+'.narrow').length,1,k)
  for (const event of [...wanted,'html_home','bundle']) {
    const found=rows.find(r=>r.event===event)
    assert.equal(found?.hits,1,JSON.stringify(rows))
    assert.equal(found.screen,wanted.includes(event)?'narrow':'server')
  }
  // Repeat the same pair, then pass the two songs back through a new document.
  // Only fixed anonymous categories can reach the local D1 instance.
  posts.length=0
  await visit.goto('about:blank')
  await visit.goto(site+'#apps/01')
  await visit.locator('button[data-app-id="1"]').tap()
  await visit.locator('.tp-board-score').scrollIntoViewIfNeeded()
  await visit.locator('[data-tp=range][data-scope="skip"]').tap()
  await visit.locator('[data-tp=match]').tap()
  await visit.locator('.tp-share-note').filter({hasText:/복사했어요/}).waitFor()
  const comparison=await visit.evaluate(()=>window.copied)
  assert.equal(comparison,site+'#tape/1/01~4!near!skip')
  await visit.locator('.tp-order-method summary').tap()
  await visit.locator('[data-omit]').selectOption({label:'Microsoft Copilot (1개)'})
  await visit.locator('.tp-order-method summary').tap()
  await visit.locator('[data-tp=range][data-scope="all"]').tap()
  await visit.locator('.tp-samples summary').tap()
  await visit.locator('[data-tp=range][data-scope="near"]').tap()
  await visit.locator('[data-tp=write]').tap()
  await visit.locator('#tp-song').fill('테스트 첫곡 시험용')
  await visit.locator('[data-tp=keep]').tap()
  await visit.locator('[data-tp=extend]').tap()
  assert.equal(await visit.locator('#tp-song').isEditable(),false)
  await visit.locator('#tp-second').fill('테스트 둘째곡 시험용')
  await visit.locator('[data-tp=make]').tap()
  await visit.locator('.tp-copy').filter({hasText:/복사했어요/}).waitFor()
  await visit.waitForLoadState('networkidle')
  const link=await visit.evaluate(()=>window.copied)
  assert.ok(link.startsWith(site+'#tape/2/'))
  await visit.locator('[data-topic=cafe]').tap()
  await visit.locator('[data-out-answer]').first().tap()
  await visit.locator('.tp-plan summary').tap()
  await visit.locator('.tp-plan button').first().tap()
  assert.ok((await visit.evaluate(()=>window.copied)).includes(link))
  await visit.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:undefined}))
  await visit.locator('.tp-plan button').first().tap()
  await visit.locator('.tp-plan textarea').waitFor()
  await visit.locator('.tp-plan button').last().tap()
  await visit.waitForLoadState('networkidle')
  await visit.goto('about:blank')
  await visit.goto(link)
  await visit.locator('.tp-track').last().waitFor()
  assert.equal(await visit.locator('.tp-track').count(),2)
  assert.equal(await visit.locator('.tp-plan').count(),0)
  await visit.locator('[data-tp=accept]').tap()
  assert.deepEqual(await visit.locator('.tp-plan dd').allTextContents(),['테스트 첫곡 시험용','테스트 둘째곡 시험용'])
  await visit.waitForLoadState('networkidle')
  await visit.goto('about:blank')
  await visit.goto(comparison)
  await visit.locator('.tp-incoming').waitFor()
  await visit.waitForLoadState('networkidle')
  for (const step of ['act_copy_comparison','comparison_received','act_music_adjacent','act_order_skip','act_order_all','act_order_tight','order_samples','order_method','act_omit_service','seen_order',
    'act_plan_copy','act_plan_manual','act_plan_clear',
    'act_song_confirm','act_song_accept','song_extend','duo_ready','act_copy_song','act_copy_duo','music_link','duo_received']) {
    assert.equal(posts.filter(k=>k===step+'.narrow').length,1,step)
  }
  assert.ok(posts.every(code=>steps.some(k=>code===k+'.narrow')),JSON.stringify(posts))
  assert.deepEqual(bad,[])
  await visit.close()
  // The sender expanded the plan, then the receiver opened it by accepting the songs.
  assert.equal(posts.filter(k=>k==='plan_open.narrow').length,2)
  const receivedRows=await readCounts()
  for (const event of ['act_song_confirm','act_song_accept']) {
    assert.equal(receivedRows.find(r=>r.event===event && r.screen==='narrow')?.hits,1)
  }
  // Replay Monday in a fresh runtime. Use the actual HTTP adapter with local responses.
  await mf.dispose()
  mf=new Miniflare(await runtime('Date.now=()=>'+monday+';\n'+script))
  await mf.ready
  const liveDb=await mf.getD1Database('EDITION')
  await prepare(liveDb,{...current,week:prior},null)
  await Promise.all(Array.from({length:8},async()=>{
    const r=await mf.dispatchFetch(site+'data/current.json')
    assert.equal(r.status,200)
    await r.json()
  }))
  let state=await read(liveDb)
  const limit=Date.now()+6000
  while (state.current.week!==nextWeek && Date.now()<limit) {
    await new Promise(resolve=>setTimeout(resolve,30))
    state=await read(liveDb)
  }
  assert.equal(out[0],'runs')
  assert.deepEqual(out.slice(1).sort(),[...SLUGS].sort())
  assert.equal(state.current.week,nextWeek)
  assert.equal(state.previous.week,prior)
  const updated=await mf.dispatchFetch(site)
  assert.ok((await updated.text()).includes(nextWeek))
  assert.equal(out.length,9)
  console.log(engine.name(),'Cloudflare runtime, D1, weekly player, new name, sitemap and cover OK')
} finally {
  await browser?.close()
  await mf?.dispose()
  server?.close()
  await rm(dir,{recursive:true,force:true})
}
