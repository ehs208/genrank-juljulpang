// Run with ENGINE=webkit or ENGINE=chromium. TAPE_DIR also exercises listening.
import {once} from 'node:events'
import {createRequire} from 'node:module'
import assert from 'node:assert/strict'
import {preview} from '../server/site/preview.mjs'
import {webServer} from '../server/web.mjs'

const {chromium,webkit}=createRequire(import.meta.url)('playwright')
const engine=process.env.ENGINE==='webkit'?webkit:chromium
const mobile={isMobile:true,hasTouch:true,viewport:{width:390,height:844},locale:'ko-KR',reducedMotion:'reduce'}
const errors=[]
let server,browser,url

// Each page sees only its own answer writes. The browser still shares the
// real storage area so a third page can check the final saved result.
function delayedStorage() {
  const get=Storage.prototype.getItem,set=Storage.prototype.setItem
  const own=new Map()
  const answer=k=>/^(juljulpang:tape:1:|jjp:outing:1:)/.test(k)
  Storage.prototype.getItem=function(k) {
    return this===localStorage && answer(k)?own.get(k)??null:get.call(this,k)
  }
  Storage.prototype.setItem=function(k,v) {
    set.call(this,k,v)
    if (this===localStorage && answer(k)) own.set(k,v)
  }
  addEventListener('storage',e=>{if (answer(e.key)) e.stopImmediatePropagation()},true)
  Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>{window.copied=value}}})
}

async function compare(kind,different=false) {
  const ctx=await browser.newContext(mobile)
  try {
    const music=kind==='apps' || kind==='beat'
    const hash=kind==='apps'?'apps/01':kind
    const open=async delay=>{
      const page=await ctx.newPage()
      page.on('pageerror',e=>errors.push(e.message))
      if (delay) await page.addInitScript(delayedStorage)
      await page.goto(url+'#'+hash)
      return page
    }
    const tabs=await Promise.all([open(true),open(true)])
    const both=fn=>Promise.all(tabs.map(fn))
    const tap=(p,s)=>p.locator(s).first().tap()
    const right=tabs[1]
    let buttons,result,first=0
    if (kind==='apps') {
      buttons='button[data-app-id]'
      result='.tp-verdict .tp-turn'
      await right.locator('[data-app="0"]').selectOption('1')
    } else if (kind==='beat') {
      buttons='button[data-choice]'
      result='.bt-finish > h3'
      await both(p=>tap(p,'[data-beat=see]'))
      const before=await right.locator('[data-bar^="0"]').allTextContents()
      await both(p=>tap(p,'[data-beat=turn]'))
      const after=await right.locator('[data-bar^="1"]').allTextContents()
      first=before.findIndex((text,i)=>text!==after[i])
      assert.ok(first>=0)
    } else {
      buttons='[data-out-answer]'
      result='.out-result #out-title'
      const players=right.locator('select[data-out-player]')
      await players.first().waitFor()
      const [a,b,other]=await players.evaluateAll(([left,right])=>
        [left.value,right.value,[...left.options].find(o=>!o.selected && !o.disabled).value])
      await players.first().selectOption(other)
      if (!different) {
        await players.last().selectOption(a)
        await players.first().selectOption(b)
      }
    }
    // Choose opposing outcomes even if the two app selectors run in reverse.
    const count=await tabs[0].locator(buttons).count()
    assert.ok(count>=2)
    await both((p,i)=>kind==='apps'?tap(p,'button[data-app-id="'+i+'"]'):p.locator(buttons).nth((first+i)%count).tap())
    const winners=await both(p=>p.locator(result).innerText())
    if (different) {
      const fresh=await open(false)
      await fresh.locator('.out-ledger').waitFor()
      assert.equal(await fresh.locator('[data-out-record]').count(),2)
      return
    }
    assert.equal(winners[0],winners[1])
    if (music) {
      await both(p=>tap(p,kind==='apps'?'[data-tp=write]':'[data-beat=write]'))
      await both(p=>p.locator('#tp-song').fill('첫 곡'))
      await both(p=>tap(p,'[data-tp=make]'))
    } else await both(p=>tap(p,'[data-out-invite]'))
    const copies=await both(p=>p.evaluate(()=>window.copied))
    assert.ok(copies[0] && copies[0]===copies[1])
  } finally {await ctx.close()}
}

// Hold both storage services forever. A second tap must not replace the
// first one, even when the original HTML was interactive before the bundle.
async function slowStorage(early) {
  const p=await browser.newPage(mobile)
  p.on('pageerror',e=>errors.push(e.message))
  try {
    await p.addInitScript(()=>{
      Object.defineProperty(window,'indexedDB',{value:{open(){return {}}}})
      Object.defineProperty(navigator,'locks',{value:{request:()=>new Promise(()=>{})}})
      const feedback=window.feedback=[]
      const observer=new MutationObserver(()=>{
        const held=document.querySelector('#tape [aria-busy=true][inert] [data-answering]')
        if (held) feedback.push({
          selected:held.dataset.appId,
          state:document.documentElement.dataset.tape,
          message:document.querySelector('#tp-loading')?.innerText
        })
      })
      observer.observe(document,{childList:true,subtree:true,attributeFilter:['inert','data-answering']})
    })
    const seat='[data-app-id="0"]'
    if (early) {
      let release
      const blocked=new Promise(resolve=>release=resolve)
      await p.route('**/app.mjs',async route=>{await blocked;await route.continue()})
      await p.goto(url+'?play',{waitUntil:'commit'})
      try {await p.locator('label'+seat).tap()} finally {release()}
    } else {
      await p.goto(url+'#apps/01')
      const buttons=p.locator('button[data-app-id]')
      await buttons.first().waitFor()
      await buttons.evaluateAll(([left,right])=>{left.click();right.click()})
    }
    await p.locator('.tp-out').waitFor({timeout:5000})
    assert.match(await p.locator('.tp-verdict').innerText(),/내 곡 먼저.*정답.*Spotify/s)
    const seen=await p.evaluate(()=>window.feedback)
    assert.ok(seen.length>0 && seen.every(f=>f.selected==='0'))
    if (early) assert.ok(seen.some(f=>f.state==='answering' && f.message.includes('답을 골랐어요')))
    assert.equal(await p.locator('html[data-tape=play] #tape [data-answering]').count(),0)
    assert.equal(await p.locator('html[data-tape=play] #tape .tp-out').count(),1)
  } finally {await p.close()}
}

try {
  if (process.env.TAPE_DIR) {
    ;({url,server}=await preview(process.env.TAPE_DIR,0))
  } else {
    server=webServer(async()=>({state:'unavailable',reason:'missing-key'}))
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
    url='http://127.0.0.1:'+server.address().port+'/'
  }
  browser=await engine.launch({headless:true,args:['--mute-audio'],...(engine===chromium?{executablePath:process.env.CHROMIUM_PATH}:{})})
  await slowStorage(false)
  if (process.env.TAPE_DIR) await slowStorage(true)
  await compare('apps')
  await compare('cafe')
  await compare('pizza')
  await compare('cafe',true)
  if (process.env.TAPE_DIR) await compare('beat')
  assert.deepEqual(errors,[])
  console.log(engine.name(),'동시 선택, 좌우 순서, 공유 내용 및 서로 다른 장소 기록 통과')
} finally {
  await browser?.close()
  server?.close()
}
