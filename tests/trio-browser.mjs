// Play two small synthetic editions with the same sets in a different order.
import { createRequire } from 'node:module'
import { mkdtemp,rm,readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { exportSite } from '../server/site/build.mjs'
import { preview } from '../server/site/preview.mjs'
import { catalog } from '../public/lib/catalog.mjs'
import { weekAt } from '../public/lib/http.mjs'
const engine=process.env.ENGINE==='webkit'?'webkit':'chromium'
const board=old=>({
  state:old?'archive':'cached',reason:'',reference:(old?'a':'d').repeat(20),
  week:weekAt(Date.now()-(old?7:0)*86400000),version:old?'7.1':'7.2',
  services:['One','Two','Three','Four','Five','Six'],
  questions:Object.entries(catalog).slice(0,8).map(([topic,slug])=>({
    topic,slug,question:topic+' 골라줘',
    lines:(old&&topic==='music'?['ABC','AED','AEF','ABC','ABC','ABC']:['ABC','ADE','AEF','BCA','BAC','ABC'])
      .map((s,lane)=>({lane,domains:[],stops:[...s].map((name,i)=>({name,rank:i+1,id:String(name.charCodeAt(0)).padStart(12,'0')}))}))
  }))
})
const tmp=await mkdtemp(join(tmpdir(),'jjp-trio-'))
let browser,server
try {
  const target=join(tmp,'pages')
  await exportSite({target,site:'https://example.org/game/',board:board(false),previous:board(true),
    renderer:async()=>({draw:async()=>({frame:'<section>준비 중</section>',png:Buffer.from('test')}),close:async()=>{}})})
  const html=await readFile(join(target,'index.html'),'utf8')
  assert.ok(html.includes('id="trio"') && html.includes('20가지 중 4가지'))
  assert.ok(html.includes('6박') && html.includes('8박'))
  assert.ok(html.includes('class="trio-notes"') && html.includes('5박'))
  assert.ok(html.includes('Two만') && html.includes('Three만'))
  const local=await preview(target,0)
  server=local.server
  const {url}=local
  browser=await createRequire(import.meta.url)('playwright')[engine].launch(engine==='chromium'?
    {args:['--mute-audio','--autoplay-policy=user-gesture-required'],executablePath:process.env.CHROMIUM_PATH}:{})
  const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',locale:'ko-KR'})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('request',r=>{if(!r.url().startsWith(url))errors.push('outside request')})
  p.setDefaultTimeout(5500)
  const node=s=>p.locator(s)
  const tap=s=>node(s).tap()
  const select=i=>tap('#trio [data-voice="'+i+'"]')
  const data=url+'data/**'
  await p.route(data,r=>r.fulfill({status:503,body:'offline'}))
  await p.goto(url+'#trio')
  await node('.notice [data-action="load"]').waitFor()
  const hiddenExtras=async()=>{
    for (const s of ['.trio-open','#trio','.week-open','#monday']) assert.ok(!await node(s).isVisible(),s)
  }
  await hiddenExtras()
  await p.unroute(data)
  await tap('.notice [data-action="load"]')
  await node('#trio [data-voice]:enabled').first().waitFor()
  assert.ok((await node('#trio').boundingBox()).y<25)
  await tap('#trio [data-jump=game]')
  await p.goto(url)
  await node('#game:not([inert]) .front').first().waitFor()
  await node('.front').first().tap()
  await tap('.mast [data-jump=trio]')
  assert.ok((await node('#trio').boundingBox()).y<25)
  assert.equal(await node('#trio [data-voice]').count(),6)
  assert.equal(await node('#trio header a').getAttribute('href'),'https://www.genrank.com/ko-kr/q/'+catalog.music)
  await tap('[data-concert]')
  await node('#trio .sounding').first().waitFor()
  assert.equal((await node('[data-voice="3"] .pick-name').allTextContents()).join(''),'ABC')
  assert.ok(await node('.pick-name.on-beat').count()>0)
  await tap('[data-concert]')
  assert.equal(await node('#trio .sounding').count(),0)
  assert.equal((await node('[data-voice="3"] .pick-name').allTextContents()).join(''),'BCA')
  assert.equal(await node('.pick-name.on-beat').count(),0)
  await node('[data-voice="0"]').focus()
  await p.keyboard.press('1')
  await p.waitForTimeout(185)
  assert.equal(await node('.turns').innerText(),'1번 누름')
  for(const i of [0,1,5]) await select(i)
  assert.equal(await node('.trio-go').isVisible(),false)
  assert.match(await node('.trio-route').innerText(),/5번/)
  await tap('[data-clear]')
  for(const i of [0,3,4]) await select(i)
  assert.match(await node('.trio-score').innerText(),/3개/)
  assert.match(await node('.trio-feedback').innerText(),/바꾸면/)
  await select(1)
  assert.equal(await node('#trio [aria-pressed=true][data-voice]').count(),3)
  await tap('[data-swap]')
  assert.match(await node('.trio-score').innerText(),/5개/)
  await tap('[data-swap]')
  assert.equal(await node('[data-swap]').isVisible(),false)
  assert.equal(await node('.trio-names a').count(),6)
  assert.ok((await node('.trio-names a').first().getAttribute('href')).startsWith('/game/brand/music/'))
  assert.match(await node('.trio-reason').innerText(),/1~3위.*Two만/)
  assert.ok(!(await node('.trio-route').innerText()))
  assert.match(await node('.trio-score').innerText(),/6개/)
  assert.match(await node('.trio-feedback').innerText(),/성공/)
  assert.ok((await node('.trio-go').getAttribute('href')).includes('/#p3/'))
  for(const [width,height] of [[320,480],[320,568],[375,667],[390,844],[568,320],[844,390],[1440,900]]) {
    await p.setViewportSize({width,height})
    const sizes=await node('#trio').evaluate(x=>[x.clientWidth,x.scrollWidth,document.documentElement.clientWidth,document.documentElement.scrollWidth])
    assert.ok(sizes[0]>=sizes[1]-1 && sizes[2]>=sizes[3]-1,JSON.stringify(sizes))
    const header=await node('.mast').evaluate(m=>{
      const box=s=>m.querySelector(s).getBoundingClientRect()
      const {left,right}=box('.trio-open')
      const label=box('.trio-open span')
      return [left<=label.left-3,label.right<=right-3,box('h1').right<left,box('#sound').left>right+3,box('#help').right<=m.getBoundingClientRect().right+2]
    })
    assert.ok(header.every(Boolean),JSON.stringify({width,height,header}))
    assert.ok((await node('.mast h1').boundingBox()).width>=64,'logo at '+width+'x'+height)
  }
  await tap('[data-trio-clip]')
  await node('#trio .sounding').first().waitFor()
  await tap('#trio [data-jump=game]')
  assert.match(await node('.turns').innerText(),/1번/)
  assert.equal(await node('#trio .sounding').count(),0)
  await tap('.mast [data-jump=trio]')
  await tap('.trio-go')
  await node('.play:not(.duet) .front').first().waitFor()
  assert.deepEqual(await node('.rail .model').allInnerTexts(),['One','Two','Three'])
  assert.equal(await node('#trio').isVisible(),false)
  await p.goto(url+'#trio')
  await node('#trio [data-voice]:enabled').first().waitFor()
  assert.ok((await node('#trio').boundingBox()).y<25)
  await p.goto(url+'#p3/invalid')
  await node('.notice').waitFor()
  await hiddenExtras()
  await p.goto(url+'#trio')
  await node('[data-concert]:enabled').waitFor()
  await select(1)
  assert.match(await node('.trio-score').innerText(),/^3개/)
  const dated='#trio-'+board(false).week
  await p.goto(url+dated)
  await node('#week:has-text("앙코르")').waitFor({timeout:2000})
  await node('#trio [data-concert]:enabled').waitFor()
  assert.match(await node('[data-concert]').innerText(),/6박 → 8박/)
  assert.ok((await node('#trio').boundingBox()).y<25)
  // Advance the published game while keeping the original three-voice puzzle available.
  const changed={...board(false),reference:'9'.repeat(20),services:[...'abcdef']}
  const later=join(tmp,'later')
  await exportSite({target:later,site:'https://example.org/game/',board:changed,
    encore:{...board(false),previous:board(true)},
    renderer:async()=>({draw:async()=>({frame:'<section>준비 중</section>',png:Buffer.from('test')}),close:async()=>{}})})
  const updated=await readFile(join(later,'index.html'),'utf8')
  assert.ok(updated.includes('data-prelude="') && !updated.includes('6박 → 8박'))
  await p.route(url,r=>r.fulfill({contentType:'text/html',body:updated}))
  await p.route(url+'data/*',r=>r.fulfill({json:changed}))
  await p.reload()
  await node('#trio [data-concert]:enabled').waitFor()
  assert.match(await node('[data-concert]').innerText(),/6박 → 8박/)
  assert.equal(await node('#trio .voice strong').first().innerText(),'One')
  for(const i of [0,1,2]) await select(i)
  assert.equal(await node('.trio-go').isVisible(),false)
  assert.equal(await node('.trio-names a').count(),0)
  await tap('.trio-current')
  await node('#trio [data-concert]:enabled').waitFor()
  assert.equal(await node('#trio').count(),1)
  assert.equal(await node('.mast .trio-open').count(),1)
  await node('#trio .voice strong').first().getByText('a',{exact:true}).waitFor()
  await node('#trio [data-voice="0"]').tap()
  assert.match(await node('.trio-score').innerText(),/3개/)
  await p.unroute(url)
  await p.unroute(url+'data/*')
  await p.route(url+'data/*',r=>r.fulfill({json:{...board(false),update:{state:'backup'}}}))
  await p.goto(url)
  await p.reload()
  await node('#refresh-note a').waitFor()
  assert.match(await node('#refresh-note').innerText(),/예비판/)
  assert.equal(await node('#refresh-note a').getAttribute('target'),'_blank')
  await p.addInitScript(()=>{
    for (const key of ['AudioContext','webkitAudioContext']) Object.defineProperty(window,key,{value:undefined})
    Object.defineProperty(window,'sessionStorage',{get(){throw Error('blocked')}})
  })
  await p.reload()
  await node('#game:not([inert]) .front').first().waitFor()
  await tap('[data-concert]')
  assert.match(await node('[data-concert]').innerText(),/무음/)
  await node('#trio .sounding').first().waitFor()
  assert.doesNotMatch(await node('.trio-line').innerText(),/합주를 멈추고/)
  await tap('[data-concert]')
  assert.equal(await node('#trio .sounding').count(),0)
  for(const i of [0,1,2])await select(i)
  await tap('[data-trio-clip]')
  assert.match(await node('[data-trio-clip]').innerText(),/무음/)
  await node('#trio .sounding').first().waitFor()
  await tap('#trio [data-jump=game]')
  assert.equal(await node('#trio .sounding').count(),0)
  await node('.duet .front').first().tap()
  for (const [width,height] of [[390,844],[320,480],[568,320]]) {
    await p.setViewportSize({width,height})
    const warning=node('.duet .goal').getByText(/새로고침/)
    assert.ok(await warning.isVisible(),width+'px')
    const bounds=await warning.boundingBox()
    assert.ok(bounds.x>=0 && bounds.x+bounds.width<=width+1)
  }
  await tap('.duet [data-action=tracks]')
  assert.match(await node('.playlist').innerText(),/새로고침/)
  assert.doesNotMatch(await node('.playlist').innerText(),/보관해요/)
  assert.deepEqual(errors,[])
  console.log(engine,'trios, minimum beats, on-demand music, full stage and same course OK')
}finally{
  if (browser) await browser.close()
  server?.close()
  await rm(tmp,{recursive:true,force:true})
}
