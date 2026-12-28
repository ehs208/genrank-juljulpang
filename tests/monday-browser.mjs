// Cross-week play, including an expired tab and a browser that declines storage.
import { createRequire } from 'node:module'
import { mkdtemp,rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { exportSite } from '../server/site/build.mjs'
import { preview } from '../server/site/preview.mjs'
import { catalog } from '../public/lib/catalog.mjs'
import { weekAt } from '../public/lib/http.mjs'

const {chromium,webkit}=createRequire(import.meta.url)('playwright')
const make=old=>({
  state:old?'archive':'cached',reason:'',reference:(old?'1':'3').repeat(20),
  week:weekAt(Date.now()-(old?7:0)*86400000),version:old?'7.1':'7.2',
  services:['Alpha','Beta','Gamma','Delta'],
  questions:Object.entries(catalog).map(([topic,slug])=>({
    topic,slug,question:topic+' 골라줘',
    lines:(topic==='music' ? old?['ABCD','ABED','AFDE']:['ACBD','ABED','FADE']:['ABC','ADE','AEF','BCA'])
      .map((s,lane)=>({lane,domains:[],stops:[...s].map((name,i)=>({name,rank:i+1,id:String(name.charCodeAt(0)).padStart(12,'0')}))}))
  }))
})
const tmp=await mkdtemp(join(tmpdir(),'juljulpang-monday-'))
const engine=process.env.ENGINE==='webkit'?webkit:chromium
let browser,server
try {
  const target=join(tmp,'play')
  await exportSite({target,site:'https://example.org/puzzles/',board:make(false),previous:make(true),
    renderer:async()=>({draw:async()=>({frame:'<section>준비 중</section>',png:Buffer.from('test')}),song:async()=>Buffer.from('song'),close:async()=>{}})})
  const local=await preview(target,0)
  server=local.server
  const {url}=local
  const html=await (await fetch(url)).text()
  assert.ok(html.includes('id="monday"') && html.includes('이번 주 한 수'))
  assert.ok(html.includes('data-jump="monday"'))
  assert.ok(html.includes('href="https://www.genrank.com/ko-kr/q/'+catalog.music+'"'))
  assert.ok(!html.includes('data-predict="000000000066"'))
  browser=await engine.launch(engine===chromium?{args:['--mute-audio'],executablePath:process.env.CHROMIUM_PATH}:{})
  const errors=[]
  for (const blocked of [false,true]) {
    const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',locale:'ko-KR'})
    p.setDefaultTimeout(5000)
    if (blocked) await p.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw Error('no storage')}}))
    p.on('request',r=>{if (!r.url().startsWith(url)) errors.push('extra request')})
    p.on('pageerror',e=>errors.push(e.message))
    const node=s=>p.locator(s)
    await p.goto(url+(blocked?'#monday':'#duel'))
    await node('.duet .front').first().waitFor()
    if (!blocked) await node('[data-jump=monday]').tap()
    await node('#monday [data-predict]:enabled').first().waitFor()
    assert.equal(await node('#monday header a').getAttribute('href'),'https://www.genrank.com/ko-kr/q/'+catalog.music)
    assert.ok(await p.evaluate(()=>document.querySelector('#monday').getBoundingClientRect().top<100))
    assert.match(await node('#monday').innerText(),/비교한 3곳 중 A 1위, 3곳에서 2곳으로/)
    for (const [width,height] of [[320,480],[844,390],[390,844]]) {
      await p.setViewportSize({width,height})
      const shape=await node('#monday').evaluate(panel=>({
        ratios:[...panel.querySelectorAll('table:not([hidden]) .gummy, .week-choices .gummy')].map(s=>{
          const {width,height}=s.getBoundingClientRect()
          return height/width
        }),overflow:document.documentElement.scrollWidth-innerWidth
      }))
      assert.ok(shape.overflow<=1)
      assert.ok(shape.ratios.length>=14 && shape.ratios.every(k=>k>0.68 && k<0.90),String(shape.ratios))
    }
    const course=await node('.play-week').getAttribute('href')
    await node('button[data-old="1"]').tap()
    assert.match(await node('#monday-title').innerText(),/지난주/)
    const currentDay=make(false).week.replaceAll('-','.')
    assert.equal(await node('.play-week').innerText(),currentDay+' 판으로 7판 시작')
    assert.ok((await node('.week-question').innerText()).includes(currentDay))
    assert.equal(await node('.play-week').getAttribute('href'),course)
    assert.match(await node('#monday table:visible tbody tr:last-child').innerText(),/A\s+A\s+A/)
    assert.equal(await node('#monday [data-predict]:enabled').count(),0)
    await node('button[data-old="0"]').tap()
    assert.match(await node('#monday-title').innerText(),/7번에 깨려면/)
    assert.equal(await node('.play-week').innerText(),'이 판으로 7판 시작')
    assert.match(await node('#monday table:visible tbody tr:last-child').innerText(),/A\s+A\s+F/)
    await p.setViewportSize({width:320,height:480})
    await node('[data-predict]').first().tap()
    assert.match(await node('.week-reply').innerText(),/A.*8번/)
    assert.ok(await node('.week-reply p').evaluate(e=>e.getBoundingClientRect().bottom<=innerHeight))
    assert.ok(await node('[data-predict]').first().evaluate(e=>e.getBoundingClientRect().top>=0))
    await node('[data-predict]').last().tap()
    assert.match(await node('.week-reply').innerText(),/F.*7번/)
    await p.reload()
    await node('#monday [data-predict]:enabled').first().waitFor()
    if (blocked) assert.equal(await node('.week-reply').innerText(),'')
    else assert.match(await node('.week-reply').innerText(),/첫 선택.*A/)
    await node('.play-week').tap()
    await node('.play:not(.duet) .front').first().waitFor()
    assert.equal(await node('#monday').isVisible(),false)
    assert.match(await node('.subject').innerText(),/음악 앱/)
    assert.equal(await node('.front').count(),3)
    await p.goBack()
    await node('.play.duet .front').first().waitFor()
    assert.ok(await node('#monday').isVisible())
    if (!blocked) {
      for (const [state,text] of [['checking','확인 중'],['waiting','집계 중'],['failed','불러오지 못'],['ready','새 판'],['limited','요청 한도']]) {
        await p.route('**/data/**',r=>r.fulfill({status:200,json:{...make(false),update:{state,retryAt:Date.now()+60000}}}))
        await p.goto(url+'?sync='+state+'#duel')
        await node('.duet .front').first().waitFor()
        assert.ok((await node('#refresh-note').innerText()).includes(text))
        if (['failed','waiting','limited'].includes(state)) assert.match(await node('#refresh-note').innerText(),/한국 시간/)
        await node('.duet .front').first().tap()
        assert.match(await node('.turns').innerText(),/1번/)
        await p.evaluate(()=>sessionStorage.clear())
        await p.unroute('**/data/**')
      }
      let reads=0
      await p.route('**/data/**',r=>r.fulfill({status:200,json:{...make(false),update:{state:++reads===1?'checking':'ready'}}}))
      await p.goto(url+'?sync=finish#duel')
      await node('.duet .front').first().tap()
      await node('#refresh-note a').waitFor({timeout:8000})
      assert.equal(await node('#refresh-note').count(),1)
      assert.equal(await node('#refresh-note a').innerText(),'새 판 열기')
      assert.equal(await node('#refresh-note a').getAttribute('target'),'_blank')
      assert.match(await node('.duet .turns').innerText(),/1번/)
      assert.equal(reads,2)
      await p.unroute('**/data/**')
    }
    await p.clock.setFixedTime(new Date(Date.now()+15*86400000))
    await p.goto(url+'?historical#monday')
    await node('#monday [data-predict]:enabled').first().waitFor()
    assert.match(await node('#monday header').innerText(),/지난 측정/)
    assert.doesNotMatch(await node('#monday').innerText(),/이번 주/)
    await p.close()
  }
  assert.deepEqual(errors,[])
  console.log(engine.name(),'weekly challenge, previous order, first pick, storage off, same playable level OK')
} finally {
  if(browser) await browser.close()
  if(server) server.close()
  await rm(tmp,{recursive:true,force:true})
}
