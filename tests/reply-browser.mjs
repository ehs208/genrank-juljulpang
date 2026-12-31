// Run locally by default. A shared link keeps the original deadline across
// separate devices, a refresh, midnight and the answerer's return trip.
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {createRequire} from 'node:module'
import {webServer} from '../server/web.mjs'
import {preview} from '../server/site/preview.mjs'
import {initialBreak,branchName} from '../public/lib/roundtrip.mjs'
import {readReply,replyBoard} from '../public/lib/replytime.mjs'

const {chromium,webkit}=createRequire(import.meta.url)('playwright')
const {TAPE_DIR,TAPE_SITE,ENGINE,CHROMIUM_PATH}=process.env
const modes={chromium,webkit}
const start=Date.parse('2026-12-31T23:58:30+09:00')
const answer='#cf-dialog [data-rt=choose]'
const go='#cf-dialog [data-rt=go]'
const dialog='#cf-dialog[open]'
const setTime=(p,seconds)=>p.clock.setFixedTime(new Date(start+seconds*1000))
const tap=(p,k)=>p.locator('[data-cf="'+k+'"]').first().tap()
const saved=p=>p.evaluate(()=>localStorage.getItem('hsj.exits.1'))
const timer=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('hsj.return.1')))
const errors=[]
let url,server

async function device(browser,width,height) {
  const ctx=await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:true,
    locale:'ko-KR',timezoneId:'Asia/Seoul',reducedMotion:'reduce',serviceWorkers:'block',
    extraHTTPHeaders:{DNT:'1'}})
  ctx.setDefaultTimeout(TAPE_SITE?20000:7500)
  ctx.on('page',p=>p.on('pageerror',e=>errors.push(e.message)))
  await ctx.addInitScript(()=>{
    if (navigator.doNotTrack!=='1') Object.defineProperty(navigator,'doNotTrack',{value:'1'})
    Object.defineProperty(navigator,'clipboard',{configurable:true,
      value:{writeText:async message=>{window.savedCopy=message}}})
  })
  await ctx.route('**/*',r=>{
    const req=r.request(),u=new URL(req.url())
    if (req.method()!=='GET' || u.origin!==new URL(url).origin ||
        u.pathname.endsWith('/usage') || u.search.includes('wait/')) {
      errors.push('Unexpected request '+u.pathname)
      return r.abort()
    }
    return r.continue()
  })
  const p=await ctx.newPage()
  await setTime(p,0)
  return p
}

async function visit(p,link=url) {
  assert.equal(new URL(link).origin,new URL(url).origin)
  // A hash-only navigation can otherwise leave the prior document ready
  // while its hashchange listener is about to reload it.
  if (p.url()!=='about:blank') await p.goto('about:blank')
  await p.goto(link)
  await p.waitForSelector('html[data-trip-ready] #cf-minutes',{state:'attached'})
}

async function copy(p,button){
  await p.evaluate(()=>{window.savedCopy=null})
  await button.tap()
  await p.waitForFunction(()=>typeof window.savedCopy==='string')
  const msg=await p.evaluate(()=>window.savedCopy)
  const links=msg.match(/https?:\/\/\S+#trip\/coffee\/wait\/\S+/g)
  assert.equal(links?.length,1,'Expected one dated invitation')
  assert.equal(new URL(links[0]).origin,new URL(url).origin)
  return {msg,link:links[0]}
}

async function layout(p,root,large=false){
  const bad=await p.locator(root).evaluate(async(el,large)=>{
    const targets=[...el.querySelectorAll('a, button, h1, h2, h3, time, label, strong, summary')]
      .filter(n=>n.offsetWidth && !n.closest('.sr'))
    if (large) {
      const sizes=targets.map(n=>parseFloat(getComputedStyle(n).fontSize))
      targets.forEach((n,i)=>{n.style.fontSize=sizes[i]*1.5+'px'})
      if (!targets.some((n,i)=>parseFloat(getComputedStyle(n).fontSize)>1.4*sizes[i]))
        throw Error('Text enlargement was not applied')
    }
    await document.fonts.ready
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
    const issues=[]
    if (document.documentElement.scrollWidth>innerWidth+1 || el.scrollWidth>el.clientWidth+2)
      issues.push('horizontal overflow')
    for (const n of targets) {
      const box=n.getBoundingClientRect()
      if (!box.width || !box.height) continue
      if (box.left < -1 || box.right > innerWidth+1 ||
          getComputedStyle(n).display!=='inline' && n.scrollWidth>n.clientWidth+3)
        issues.push([n.tagName,n.innerText.slice(0,36),box.x,box.width])
    }
    return issues
  },large)
  assert.deepEqual(bad,[],root+' '+p.viewportSize().width+(large?' enlarged':'')+' '+JSON.stringify(bad))
}

async function hitTarget(button) {
  await button.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
  const visible=await button.evaluate(el=>{
    const b=el.getBoundingClientRect()
    return b.width>=43 && b.height>=43 &&
      el.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2))
  })
  assert.ok(visible,'A different control would receive the tap or the target is too small')
}

async function available(p,seconds,options){
  await setTime(p,seconds)
  await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
  const wanted=options.map(o=>seconds<o.wait*60)
  await p.waitForFunction(({s,states})=>{
    const buttons=[...document.querySelectorAll(s)]
    return buttons.length===states.length && buttons.every((b,i)=>b.disabled===!states[i])
  },{s:answer,states:wanted})
  return p.locator(answer+':enabled').count()
}

async function exercise(browser,engine,width,height) {
  const sender=await device(browser,width,height)
  const friend=await device(browser,width,height)
  try {
    await setTime(sender,-30)
    await visit(sender)
    const data=await sender.locator('#meet-data').evaluate(el=>JSON.parse(el.dataset.meet).current)
    const plan=initialBreak(),options=replyBoard(data,plan).options
    const dated=data.week==='2026-12-27'
    if (dated) {
      assert.deepEqual(options.map(o=>[o.exit,o.need,o.wait]),[['4',9,1],['8',7,3]])
      await tap(sender,'fixed-exit')
      await sender.reload()
      await sender.locator('html[data-trip-ready] .rt-slip').waitFor()
      assert.equal(await sender.locator('.rt-option').count(),1)
      await sender.locator('#cf-minutes').fill('8')
      assert.equal(await sender.locator('[data-cf=detour]').count(),0)
      await tap(sender,'fixed-exit')
      assert.equal(await sender.locator('[data-cf=detour]').count(),1)
      await sender.locator('#cf-minutes').fill('10')
      const reverse=sender.locator('[data-cf=reversals]')
      await hitTarget(reverse)
      await reverse.tap()
      const text=await sender.locator(dialog).innerText()
      for (const phrase of ['길동','1번','컴포즈커피','빽다방','1위','2분']) assert.ok(text.includes(phrase),phrase)
      await layout(sender,dialog)
      await tap(sender,'flip')
      assert.match(await sender.locator('[data-cf=station]').first().innerText(),/길동역/)
      assert.match(await sender.locator('[data-cf=exit]').first().innerText(),/1번/)
      assert.equal(await sender.locator('#cf-minutes').inputValue(),'8')
      assert.match(await sender.locator('#cf-result h2').innerText(),/빽다방 길동역점/)
      await visit(sender)
      await sender.locator('#cf-minutes').fill('11')
      await tap(sender,'ask')
      await sender.locator('[data-rt=preview]').tap()
      assert.deepEqual(await sender.locator(dialog+' output').allTextContents(),['마감','2분'])
      await setTime(sender,0.850)
      const edge=await copy(sender,sender.locator('[data-rt=copy]'))
      assert.match(edge.msg,/00:00:30 전까지 답장/)
      await setTime(friend,119.999)
      await visit(friend,edge.link)
      assert.equal(await friend.locator(answer+':enabled').count(),2)
      assert.equal(await available(friend,120,replyBoard(data,{...plan,minutes:11}).options),1)
      await setTime(friend,0)
      await setTime(sender,-30)
      await visit(sender)
    }
    if (!options.some(o=>o.wait>0)) {
      assert.equal(await sender.locator('[data-cf=ask]:enabled').count(),0)
      return {engine,width,week:data.week,unavailable:true}
    }
    await layout(sender,'.coffee')
    await sender.locator('.rt-board').waitFor()
    const ask=sender.locator('[data-cf=ask]')
    await hitTarget(ask)
    await ask.tap()
    await layout(sender,dialog)
    const copyButton=sender.locator(dialog+' [data-rt=copy]')
    await hitTarget(copyButton)
    // The sender thought for 30 seconds before copying. Start at the copy.
    await setTime(sender,0)
    const {link}=await copy(sender,copyButton)
    const parsed=readReply(data,new URL(link).hash,start)
    assert.equal(parsed?.start,start)
    assert.deepEqual(parsed.plan,plan)
    assert.deepEqual(parsed.options.map(o=>o.store),options.map(o=>o.store))
    await setTime(sender,2)
    assert.equal((await copy(sender,copyButton)).link,link,'Re-copying must not extend the deadline')
    const keep=sender.locator('[data-rt=keep]')
    await hitTarget(keep)
    await keep.tap()
    assert.equal(await saved(sender),null)
    await tap(sender,'pin')
    const regular=await saved(sender)
    assert.ok(regular)
    await tap(sender,'ask')
    await tap(sender,'close')
    assert.equal(await saved(sender),regular)
    assert.equal(await timer(sender),null)

    await visit(friend,link)
    const initial=await available(friend,0,options)
    await layout(friend,dialog)
    if (dated) {
      assert.equal(await available(friend,59,options),2)
      assert.equal(await available(friend,60,options),1)
    }
    const after61=await available(friend,61,options)
    const winner=options.findIndex(o=>o.wait*60>61)
    if (winner>=0) {
      const choice=friend.locator(answer).nth(winner)
      await hitTarget(choice)
      const reply=await copy(friend,choice)
      assert.equal(reply.link,link+'/pick/'+winner)
      const selected=options[winner]
      if (dated) {
        assert.equal(winner,1)
        assert.match(reply.msg,/8번/)
        assert.match(reply.msg,/컴포즈커피/)
      }
      await setTime(sender,65)
      await visit(sender,reply.link)
      await layout(sender,dialog)
      const begin=sender.locator(go)
      await hitTarget(begin)
      await begin.tap()
      await sender.locator('#cf-ticking').waitFor()
      const active=await timer(sender)
      assert.equal(active.end,start+plan.minutes*60000,'A reply must not reset the clock')
      assert.equal(active.turn,active.end-(selected.walk+plan.spare)*60000)
      assert.equal(active.plan.exit,selected.exit)
      assert.equal(active.store,selected.store)
      await tap(sender,'stop')
      assert.equal(await timer(sender),null)
      await setTime(sender,selected.wait*60+1)
      await visit(sender,reply.link)
      assert.equal(await sender.locator(go+':enabled').count(),0)
      assert.equal(await timer(sender),null)
      assert.equal(await saved(sender),regular)
    }
    if (dated) {
      assert.equal(await available(friend,179,options),1)
      assert.equal(await available(friend,180,options),0)
    }
    const after181=await available(friend,181,options)
    if (dated) assert.deepEqual([initial,after61,after181],[2,1,0])
    const over=Math.max(181,...options.map(o=>o.wait*60+1))
    await setTime(friend,over)
    await friend.reload()
    assert.equal(await available(friend,over,options),0)
    await layout(friend,dialog,true)
    await visit(sender)
    assert.equal(await saved(sender),regular)
    assert.ok(JSON.parse(regular)[0].includes('~'))
    assert.equal(await sender.locator('#cf-result h2').innerText(),branchName(options[0]))
    if (dated) assert.match(await sender.locator('#cf-result h2').innerText(),/더리터 당산역점/)
    await layout(sender,'.coffee',true)
    // Corrupt links while a valid invitation would still have two choices.
    await setTime(friend,1)
    for (const suffix of ['x','/pick/2','/pick/1/pick/0']) {
      await visit(friend,link+suffix)
      assert.equal(await friend.locator(answer+','+go).count(),0)
      assert.equal(await timer(friend),null)
    }
    if (dated) {
      // The first shop requires immediate departure. The second is still valid.
      await setTime(sender,0)
      await sender.locator('#cf-minutes').fill('9')
      await tap(sender,'ask')
      const short=await copy(sender,copyButton)
      await visit(friend,short.link)
      const items=readReply(data,new URL(short.link).hash,start).options
      assert.deepEqual(items.map(o=>o.wait),[0,2])
      assert.equal(await available(friend,1,items),1)
      assert.equal(await friend.locator(answer).nth(1).isEnabled(),true)
      await visit(friend,short.link+'/pick/0')
      assert.equal(await friend.locator(go).count(),0)
      assert.equal(await saved(sender),regular)

      // A blocked clipboard must still expose the complete, original link.
      await sender.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:undefined}))
      await setTime(sender,10)
      await copyButton.tap()
      const field=sender.locator(dialog+' textarea')
      const manual=await field.inputValue()
      assert.equal(manual.trim().split('\n').at(-1),short.link)
      assert.ok(await field.evaluate(el=>el.readOnly && el.selectionStart===0 && el.selectionEnd===el.value.length))
    }
    return {engine,width,initial,after61,after181}
  } finally {
    await Promise.all([friend.context().close(),sender.context().close()])
  }
}

const output=[]
try {
  if (TAPE_SITE) {
    assert.equal(TAPE_SITE,'https://juljulpang.pages.dev/')
    url=TAPE_SITE
  } else if (TAPE_DIR) ({server,url}=await preview(TAPE_DIR,0))
  else {
    server=webServer(async()=>({state:'unavailable',reason:'no-game'}))
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
    url='http://127.0.0.1:'+server.address().port+'/'
  }
  for (const engine of (ENGINE?[ENGINE]:Object.keys(modes))) {
    assert.ok(Object.hasOwn(modes,engine))
    const browser=await modes[engine].launch({args:['--mute-audio'],
      ...(engine==='chromium'?{executablePath:CHROMIUM_PATH}:{})})
    try {
      for (const [width,height] of [[320,568],[390,844],[568,320]])
        output.push(await exercise(browser,engine,width,height))
    } finally {
      await browser.close()
    }
  }
  assert.deepEqual(errors,[])
  console.log(JSON.stringify(output))
} finally {
  if (server) server.close()
}
