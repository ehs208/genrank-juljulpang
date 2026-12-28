// Offline production journey. Build from synthetic records, then open the exported files.
import { createRequire } from 'node:module'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { exportSite } from '../server/site/build.mjs'
import { preview } from '../server/site/preview.mjs'
import { catalog } from '../public/lib/catalog.mjs'
import { weekAt } from '../public/lib/http.mjs'
import { courseHash } from '../public/lib/share.mjs'

const {chromium,webkit}=createRequire(import.meta.url)('playwright')
const current={
  state:'cached',reason:'',week:weekAt(Date.now()),reference:'3'.repeat(20),version:'1.2',
  services:['One','Two','Three','Four'],
  questions:Object.entries(catalog).slice(0,4).map(([topic,slug])=>({
    topic,slug,question:topic+' 어디로 갈까요?',
    lines:['ABCD','BCDA','BCDA','CDAB'].map((order,lane)=>({lane,domains:[],
      stops:[...order].map((name,i)=>({name,id:name.charCodeAt(0).toString(16).padStart(12,'0'),rank:i+1}))}))
  }))
}
const previous={...current,state:'archive',week:weekAt(Date.now()-7*86400000),reference:'2'.repeat(20)}
const tmp=await mkdtemp(join(tmpdir(),'jjp-preview-'))
const target=join(tmp,'dist')
let browser,server
try {
  const encore={...current,week:'2025-06-22',reference:'7'.repeat(20),secret:'do-not-ship'}
  const report=await exportSite({target,site:'https://example.org/fun/',board:current,previous,encore})
  const local=await preview(target,0)
  server=local.server
  const url=local.url
  const engine=process.env.ENGINE==='webkit' ? webkit : chromium
  browser=await engine.launch(engine===chromium ? {args:['--mute-audio'],executablePath:process.env.CHROMIUM_PATH}:{})
  const viewport={width:390,height:844}
  const errors=[]
  const p=await browser.newPage({viewport,isMobile:true,hasTouch:true,reducedMotion:'reduce',locale:'ko-KR'})
  p.on('request',r=>{ if(!r.url().startsWith(url) || r.url().includes('/api/')) errors.push(r.url()) })
  p.on('pageerror',e=>errors.push(e.message))
  p.setDefaultTimeout(5000)
  const open=async path=>{
    await p.goto(url+path)
    if (path==='?play') await p.locator('#tape:not([inert]) .tp-duel').tap()
    await p.waitForSelector('.front')
    await p.waitForSelector('#game:not([inert]) .front')
    assert.equal(await p.locator('#game').getAttribute('inert'),null)
  }
  await open('?play')
  assert.equal(await p.locator('.duet').count(),1)
  assert.match(await p.locator('#journal').innerText(),/선곡/)
  await p.locator('[data-action=pickmatch]').tap()
  const savedLink=p.locator('.match-picker a[href$="#encore-'+encore.week+'"]')
  assert.match(await savedLink.innerText(),/앙코르/)
  await savedLink.tap()
  await p.waitForSelector('#week:has-text("앙코르")')
  assert.match(await p.locator('#week').innerText(),/2025.06.22/)
  assert.equal(await p.locator('#journal header time').getAttribute('datetime'),encore.week)
  assert.doesNotMatch(await p.locator('#journal').innerText(),/이번 주 기본판/)
  assert.doesNotMatch(await p.locator('.read-journal').innerText(),/이번 주/)
  await p.locator('[data-action=pickmatch]').tap()
  assert.doesNotMatch(await p.locator('#sheetTitle').innerText(),/이번 주/)
  await p.locator('#close').tap()
  const saved=await (await fetch(url+'encore/'+encore.week+'.json')).text()
  assert.doesNotMatch(saved,/do-not-ship/)
  assert.equal(JSON.parse(saved).reference,encore.reference)
  await p.locator('[data-action=duet]').first().tap()
  await p.waitForSelector('#game:not([inert]) .duet')
  await p.waitForSelector('#week:has-text("측정 주")')
  assert.equal(p.url(),url+'#duel')
  const pre=await (await fetch(url)).text()
  assert.match(pre,/class="play duet"/)
  assert.match(pre,/두 판씩/)
  const album=await browser.newPage({javaScriptEnabled:false,viewport:{width:320,height:568}})
  await album.goto(url)
  await album.locator('#trip .tr-ticket').waitFor()
  assert.ok(await album.locator('.tp-static').isHidden())
  await album.locator('#trip a[href="#tape"]').click()
  await album.waitForURL(url+'#tape')
  await album.locator('.tp-static').waitFor()
  assert.equal(await album.locator('.tp-static tbody tr').count(),9)
  assert.deepEqual(await album.locator('.tp-static tfoot td').allInnerTexts(),['62','0','22'])
  assert.equal(await album.locator('.tp-static .tp-source').getAttribute('href'),'https://www.genrank.com/ko-kr/q/entertainment-musicstreaming-best-general-2')
  assert.ok(await album.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await album.close()
  for(const html of [pre,await p.locator('#journal').innerHTML()]) {
    assert.doesNotMatch(html,/가장 짧은 경로|부터 최소 [0-9]+번|누르는 순서 보기|첫 수가 뒤집혀요/)
    assert.match(html,/대결을 마치면/)
  }
  await p.locator('[data-action=solo]').tap()
  await p.waitForSelector('.play:not(.duet) .front')
  const dataURL=url+'data/**'
  let proceed
  const pending=new Promise(resolve=>proceed=resolve)
  await p.route(dataURL,async r=>{await pending;await r.continue()})
  await p.goto(url+'?play&start=1',{waitUntil:'domcontentloaded'})
  await p.waitForSelector('#tape[inert] .tp-keys')
  await p.waitForSelector('#tp-loading',{timeout:1000})
  assert.match(await p.locator('#tp-loading').innerText(),/확인/)
  proceed()
  await p.waitForSelector('#tape:not([inert]) .tp-keys')
  await p.locator('.tp-duel').tap()
  await p.waitForSelector('#game:not([inert]) .duet')
  assert.equal(await p.locator('.board-loading:visible').count(),0)
  await p.unroute(dataURL)
  await p.route(dataURL,r=>r.fulfill({status:200,json:{state:'cached',questions:[{}]}}))
  await p.goto(url+'?play')
  await p.waitForSelector('.notice button')
  assert.match(await p.locator('.notice').innerText(),/측정 날짜와 추천 순서/)
  await p.unroute(dataURL)
  await p.route(dataURL,r=>r.fulfill({status:200,json:{state:'cached',questions:[]}}))
  await p.goto(url+'?play')
  await p.waitForSelector('.notice button')
  assert.match(await p.locator('.notice').innerText(),/이번 주에는 판이 부족해요/)
  await p.unroute(dataURL)
  await p.route(dataURL,r=>r.fulfill({status:429,headers:{'Retry-After':'60'},body:'PRIVATE'}))
  await p.locator('.notice button').tap()
  await p.waitForSelector('.retry-time')
  assert.match(await p.locator('.notice').innerText(),/요청 한도/)
  assert.doesNotMatch(await p.locator('.notice').innerText(),/PRIVATE/)
  await p.unroute(dataURL)
  await p.route(dataURL,r=>r.fulfill({status:503,body:'PRIVATE'}))
  await p.locator('.notice button').tap()
  await p.getByText(/서버가 응답하지/).first().waitFor()
  assert.doesNotMatch(await p.locator('body').innerText(),/PRIVATE/)
  await p.unroute(dataURL)
  let resume
  const stalled=new Promise(resolve=>resume=resolve)
  await p.route(dataURL,async r=>{await stalled; await r.continue()})
  await p.locator('.notice button').tap()
  await p.getByText(/조금 더 걸릴/).first().waitFor({timeout:8500})
  resume()
  await p.waitForSelector('#tape:not([inert]) .tp-key')
  await p.locator('.tp-duel').tap()
  await p.waitForSelector('.duet')
  await p.unroute(dataURL)
  await open('question/ramen/')
  assert.match(await p.locator('main .subject').innerText(),/라면/)
  assert.match(await p.locator('main .subject').innerText(),/크게/)
  await p.locator('button[data-jump="journal"]').tap()
  assert.equal(await p.evaluate(()=>document.activeElement.id),'journal')
  const href=await p.locator('#journal a[href*="/brand/"]').first().getAttribute('href')
  await p.goto(new URL(href,url).href)
  await p.waitForSelector('#game:not([inert]) .tile.chosen')
  const focus=await p.locator('html').getAttribute('data-focus')
  assert.equal(focus,href.split('/').at(-2))
  await p.locator('.front').first().tap()
  assert.match(await p.locator('.turns').innerText(),/1번/)
  await p.locator('#foot [data-action=home]').tap()
  await p.waitForURL(url+'#solo')
  await p.waitForSelector('#game:not([inert]) .front')
  await p.locator('#foot [data-action=choose]').tap()
  assert.match(await p.locator('#content').textContent(),/기본판은 1위부터.*맞춤판은 6위/)
  await p.locator('#close').tap()
  async function clearStage() {
    await p.waitForSelector('.front:enabled:visible')
    for (let i=0;i<22;i++) {
      const front=p.locator('.front:enabled:visible').first()
      if (!await front.count()) break
      await front.tap()
      await p.waitForTimeout(170)
    }
    await p.waitForSelector('.win [data-action=next]')
  }
  await clearStage()
  await p.locator('.win [data-action=next]').tap()
  await p.waitForSelector('#game .play .front')
  const source=await p.locator('#foot .source').getAttribute('href')
  const q=current.questions.find(q=>source.endsWith('/'+q.slug))
  assert.ok(q)
  assert.equal(await p.locator('#journal header a').getAttribute('href'),source)
  assert.ok((await p.locator('#journal header').innerText()).includes(q.question))
  assert.ok(await p.locator('#journal .fork-paths').count())
  await p.setViewportSize({width:320,height:568})
  for (let stage=2;stage<=7;stage++) {
    await clearStage()
    const next=p.locator('.win [data-action=next]')
    if (stage===7) {
      assert.equal(await next.innerText(),'최종 기록 보기')
      await p.evaluate(()=>window.scrollTo(0,87))
      assert.ok(await p.evaluate(()=>scrollY>=85))
    }
    await next.tap()
  }
  await p.waitForSelector('.end h2')
  assert.ok((await p.locator('.end h2').boundingBox()).y>=0,'Final score heading above viewport')
  await p.setViewportSize(viewport)
  await open(courseHash(previous.reference,0))
  assert.match(await p.locator('#week').innerText(),/지난 측정/)
  assert.equal(await p.locator('#journal header time').getAttribute('datetime'),previous.week)
  await p.goto(url+courseHash('1'.repeat(20),0))
  await p.waitForSelector('.notice [data-action=home]')
  await p.locator('.notice [data-action=home]').tap()
  await p.waitForSelector('#game:not([inert]) .front')
  const sunday=Date.parse(current.week+'T00:00:00+09:00')+7*86400000
  await p.clock.setFixedTime(sunday-1000)
  await open(courseHash(previous.reference,0))
  assert.match(await p.locator('#week').innerText(),/지난 측정/)
  await p.clock.setFixedTime(sunday+1000)
  await p.reload()
  await p.locator('.notice [data-action=home]').waitFor()
  assert.match(await p.locator('.notice').innerText(),/최신 기본판 열기/)
  await p.locator('.notice [data-action=home]').tap()
  await p.waitForSelector('#game:not([inert]) .duet .front')
  assert.equal(new URL(p.url()).hash,'#duel')
  await p.clock.setFixedTime(sunday+14*86400000)
  await p.reload()
  await p.waitForSelector('#game:not([inert]) .duet .front')
  assert.match(await p.locator('#week').innerText(),/지난 측정/)
  assert.deepEqual(errors,[])
  const interrupted=await browser.newPage({viewport,hasTouch:true})
  const reloadLink=url+'question/ramen/#solo'
  await interrupted.route('**/lib/chorus.mjs',route=>route.abort())
  await interrupted.goto(reloadLink)
  const retry=interrupted.getByRole('button',{name:'게임 다시 열기'})
  await retry.waitFor({timeout:11000})
  assert.ok(await interrupted.locator('#journal header .credit a').isVisible())
  await interrupted.unroute('**/lib/chorus.mjs')
  await retry.tap()
  await interrupted.waitForSelector('#game:not([inert]) .front',{timeout:5000})
  assert.equal(interrupted.url(),reloadLink)
  assert.equal(await retry.count(),0)
  await interrupted.close()
  const plain=await browser.newPage({viewport,javaScriptEnabled:false})
  await plain.goto(url+'question/ramen/')
  assert.ok(await plain.locator('#game .tile').count()>=9)
  assert.match(await plain.locator('#journal').innerText(),/라면|ramen/)
  assert.ok(await plain.locator('#journal a[href*="/brand/"]').count()>=1)
  for (const size of [viewport,{width:568,height:320}]) {
    await plain.setViewportSize(size)
    assert.equal(await plain.locator('#sound').isVisible(),false)
    assert.equal(await plain.locator('[data-jump=journal]').isVisible(),false)
    assert.equal(await plain.locator('.noscript').isVisible(),true)
    const top=await plain.locator('.noscript').boundingBox()
    const bottom=await plain.locator('#foot').boundingBox()
    assert.ok(top.y>=bottom.y+bottom.height)
    assert.ok(await plain.locator('#foot .source').isVisible())
  }
  console.log(engine.name(),'static game, direct entry, 2 editions, offline HTML and source links OK',report)
} finally {
  await browser?.close()
  server?.close()
  await rm(tmp,{recursive:true,force:true})
}
