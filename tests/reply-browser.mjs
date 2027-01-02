// Run locally by default. A shared link keeps the original deadline across
// separate devices, a refresh, midnight and the answerer's return trip.
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {createRequire} from 'node:module'
import {webServer} from '../server/web.mjs'
import {preview} from '../server/site/preview.mjs'
import {stationIndex} from '../public/lib/rail.mjs'
import {initialBreak,homeBreak,branchName,coffeeLink} from '../public/lib/roundtrip.mjs'
import {readReply,replyBoard,replyHash} from '../public/lib/replytime.mjs'

const {chromium,webkit}=createRequire(import.meta.url)('playwright')
const {TAPE_DIR,TAPE_SITE,ENGINE,CHROMIUM_PATH}=process.env
const modes={chromium,webkit}
const start=Date.parse('2026-12-31T23:58:30+09:00')
const answer='#cf-dialog [data-rt=choose]'
const go='#cf-dialog [data-rt=go]'
const dialog='#cf-dialog[open]'
const setTime=(p,seconds)=>p.clock.setFixedTime(new Date(start+seconds*1000))
async function showRoutes(p) {
  const toggle=p.locator('.rt-alternatives:not([open])>summary')
  if (await toggle.count()) await toggle.tap()
}
async function showCandidates(p) {
  await showRoutes(p)
  const toggle=p.locator('.rt-slip:not([open])>summary')
  if (await toggle.count()) await toggle.tap()
}
async function tap(p,key) {
  const target=p.locator('[data-cf="'+key+'"]').first()
  if (key==='reversals' || key==='other-route') await showRoutes(p)
  if (key==='later-walk' && !await target.isVisible()) await showCandidates(p)
  await target.tap()
}
async function questionShops(p) {
  await tap(p,'ask')
  const shops=await p.locator('#cf-dialog .rt-choice:not(.rt-done)').evaluateAll(rows=>rows.map(row=>{
    const exit=row.querySelector('b').innerText.replace(' 출구','')
    return exit+' '+row.querySelector('a').innerText.trim()
  }))
  await tap(p,'close')
  return shops
}
const saved=p=>p.evaluate(()=>localStorage.getItem('hsj.exits.1'))
const timer=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('hsj.return.1')))
const errors=[]
let url,server

async function device(browser,width,height,paused=false) {
  const ctx=await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:true,
    locale:'ko-KR',timezoneId:'Asia/Seoul',reducedMotion:'reduce',serviceWorkers:'block',
    extraHTTPHeaders:{DNT:'1'}})
  ctx.setDefaultTimeout(TAPE_SITE?20000:7500)
  ctx.on('page',p=>p.on('pageerror',e=>errors.push(e.message)))
  await ctx.addInitScript(()=>{
    if (navigator.doNotTrack!=='1') Object.defineProperty(navigator,'doNotTrack',{value:'1'})
    Object.defineProperty(navigator,'share',{configurable:true,value:undefined})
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
  if (paused) {
    await p.clock.install({time:new Date(start-10000)})
    await p.clock.pauseAt(new Date(start))
  } else await setTime(p,0)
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
  assert.match(msg,/주문 \d+분으로 계산했어. 영업과 대기 줄/)
  assert.match(msg,/공유 그림은 예시/)
  const links=msg.match(/https?:\/\/\S+#trip\/coffee\/wait\/\S+/g)
  assert.equal(links?.length,1,'Expected one dated invitation')
  assert.equal(new URL(links[0]).origin,new URL(url).origin)
  return {msg,link:links[0]}
}

async function layout(p,root,large=false){
  const bad=await p.locator(root).evaluate(async(el,large)=>{
    const displayed=node=>{
      for (let panel=node.closest('details:not([open])');panel;panel=panel.parentElement.closest('details:not([open])')) {
        if (!panel.querySelector(':scope > summary')?.contains(node)) return false
      }
      return node.offsetWidth && getComputedStyle(node).visibility==='visible' && !node.closest('.sr,[hidden]')
    }
    const targets=[...el.querySelectorAll('a, button, h1, h2, h3, time, label, strong, summary')]
      .filter(displayed)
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

async function alternativesTouchTargets(browser) {
  const p=await device(browser,320,568)
  try {
    const plan={...homeBreak(),station:stationIndex('경복궁'),exit:'1',minutes:12}
    const overlaps=[]
    for (const [width,height,zoom] of [[320,568,100],[390,844,100],[568,320,100],[320,568,200]]) {
      await p.setViewportSize({width,height})
      await visit(p,url+coffeeLink(plan))
      await p.evaluate(async zoom=>{
        document.documentElement.style.fontSize=zoom+'%'
        await document.fonts.ready
      },zoom)
      await showRoutes(p)
      const routes=p.locator('.rt-alternatives[open]')
      for (const [above,below] of [
        ['.rt-slip:not([open]) > summary','.cf-outcome [data-cf=scope]'],
        ['.cf-ticket > [data-cf=tune]','.cf-contrast [data-cf=compare]'],
        ['.cf-contrast [data-cf=compare]','.cf-pair-open'],
        ['.cf-contrast a[data-cf-link=source]','.cf-pair-open'],
      ]) {
        const [first,second]=await Promise.all([
          routes.locator(above).boundingBox(),routes.locator(below).boundingBox()
        ])
        assert.ok(first && second,above+' and '+below+' must be visible')
        if (first.y+first.height>second.y) overlaps.push([width,zoom,above,below])
      }
    }
    assert.deepEqual(overlaps,[],'Touch targets inside other routes overlap')
  } finally {
    await p.context().close()
  }
}

async function homeDecisions(browser) {
  const p=await device(browser,568,320)
  const inside=locator=>locator.evaluate(el=>{
    const box=el.getBoundingClientRect(),dialog=el.closest('dialog')
    const title=dialog?.querySelector('.cf-modal-top').getBoundingClientRect()
    return box.top>=(title?.bottom??0)-1 && box.bottom<=(dialog?.getBoundingClientRect().bottom??innerHeight)+1
  })
  try {
    await visit(p)
    const data=await p.locator('#meet-data').evaluate(el=>JSON.parse(el.dataset.meet).current)
    if (data.week!=='2026-12-27') return
    await p.locator('.cf-time [data-minutes="10"]').click()
    await tap(p,'ask')
    assert.match(await p.locator(dialog+' .rt-depart').innerText(),/다른 브랜드 중 왕복이 가장 짧아요[^]*출구 간 이동 제외/)
    const copyButton=p.locator('[data-rt=copy]')
    const sent=await copy(p,copyButton)
    await p.locator('[data-rt=status]').filter({hasText:'복사했어요'}).waitFor()
    assert.ok(await inside(p.locator('.rt-deadline')),'Copying must leave the station and meeting time below the heading')
    assert.ok(await inside(p.locator('[data-rt=status]')))
    assert.ok(await inside(copyButton))
    for (const size of [125,150,200]) {
      await visit(p)
      await p.locator('.cf-time [data-minutes="10"]').click()
      await p.evaluate(n=>document.documentElement.style.fontSize=n+'%',size)
      await tap(p,'ask')
      await copy(p,copyButton)
      assert.ok(await inside(p.locator('.rt-deadline')),String(size))
      assert.ok(await inside(p.locator('[data-rt=status]')),String(size))
    }
    await p.evaluate(()=>document.documentElement.style.fontSize='100%')
    await p.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:undefined}))
    await copyButton.click()
    const field=p.locator('[data-rt=status] textarea')
    assert.ok((await field.inputValue()).includes(sent.link))
    assert.ok(await field.evaluate(el=>el.readOnly && el.selectionEnd-el.selectionStart===el.value.length && el===document.activeElement))
    assert.ok(await inside(field))
    await visit(p)
    await tap(p,'here-route')
    const cue=p.locator(dialog+' .cf-down')
    assert.match(await cue.innerText(),/약도[^]*시간 재기/)
    assert.ok(await inside(cue))
    assert.equal(await timer(p),null)
    await tap(p,'close')
    await tap(p,'later')
    assert.ok(await inside(p.locator('.rt-decision .rt-map')))
    assert.match(await p.locator('.rt-decision h2').innerText(),/메가커피/)
    assert.match(await p.locator('.rt-rank').innerText(),/AI 1위 1\/5, 원문 2\/6/)
    const direct=p.locator('.rt-decision [data-cf-link=source]')
    const megaPage=data.brands.find(brand=>brand.name==='메가커피').page
    if (megaPage) assert.equal(await direct.getAttribute('href'),megaPage)
    assert.ok(await inside(direct))
    await p.locator('.rt-decision [data-cf=sample]').tap()
    assert.match(await p.locator(dialog+' .rt-coverage').innerText(),/10분 안에[^]*186곳[^]*328곳[^]*142곳 더/)
    assert.match(await p.locator(dialog+' .rt-denominator').innerText(),/메가커피[^]*1위 1표[^]*비교한 답 5개 1위는 컴포즈커피 4표, 메가커피 1표[^]*원문 6개 1위는 컴포즈커피 4표, 메가커피 2표/)
    const mega=data.brands.find(brand=>brand.name==='메가커피')
    if (mega.page) assert.equal(await p.locator(dialog+' .rt-denominator a').getAttribute('href'),mega.page)
    await tap(p,'close')
    assert.match(await p.locator('.rt-reason>summary').innerText(),/^21m 더 먼데/)
    await p.locator('.rt-reason>summary').tap()
    assert.match(await p.locator('.rt-reason p').innerText(),/21m[^]*왕복 9분[^]*메가커피가 1위 표/)
    await visit(p,url+coffeeLink({...homeBreak(),station:stationIndex('지축')}))
    assert.equal(await p.locator('.rt-stop').count(),3)
    assert.ok(await inside(p.locator('[data-cf=ask]')))
    assert.ok(await inside(p.locator('[data-cf=go]')))
    assert.deepEqual(await questionShops(p),['1번 메가커피','1번 더리터'])
    await p.setViewportSize({width:320,height:568})
    await p.evaluate(()=>document.fonts.ready)
    for (const key of ['ask','go']) assert.ok(await inside(p.locator('[data-cf='+key+']')))
    const positions=()=>p.locator('.rt-quiet-actions>button').evaluateAll(nodes=>
      nodes.map(n=>n.getBoundingClientRect().top+scrollY))
    const firstPositions=await positions()
    const week=p.locator('.rt-board>.cf-note time')
    const weekY=()=>week.evaluate(el=>el.getBoundingClientRect().top+scrollY)
    const firstWeek=await weekY()
    await showCandidates(p)
    assert.deepEqual(await positions(),firstPositions)
    assert.equal(await weekY(),firstWeek)
    for (const rank of await p.locator('.rt-stop a').all()) await hitTarget(rank)
    await visit(p)
    await p.evaluate(()=>document.fonts.ready)
    await showRoutes(p)
    for (const name of await p.locator('.rt-name').all()) {
      await name.scrollIntoViewIfNeeded()
      assert.ok(await name.evaluate(n=>{
        const row=n.closest('button'),text=document.createRange()
        text.selectNodeContents(n)
        return Array.from(text.getClientRects()).every(b=>[.1,.55,.9].every(v=>
          row.contains(document.elementFromPoint(b.left+b.width*v,b.top+b.height*.55))))
      }),'A tap on the branch name should open the map')
    }
    await visit(p,url+coffeeLink({...homeBreak(),station:stationIndex('강남구청'),exit:'3-1',minutes:10}))
    await p.evaluate(()=>document.documentElement.style.fontSize='200%')
    for (let i=0;i<2;i++) await tap(p,'less')
    const exit=p.locator('[data-cf=exit]')
    assert.ok(await exit.evaluate(n=>n.scrollWidth<=n.clientWidth+1 && n.getBoundingClientRect().right<=innerWidth))
    await exit.tap()
    await p.locator(dialog).waitFor()
    await visit(p)
    await p.setViewportSize({width:390,height:844})
    await tap(p,'reversals')
    const how=p.locator(dialog+' summary').filter({hasText:'어떻게 셌나요'})
    await how.scrollIntoViewIfNeeded()
    await how.tap()
    const first=how.locator('+ p')
    await p.waitForFunction(()=> {
      const block=document.querySelector('.rt-method[open] p')
      return block && block.getBoundingClientRect().bottom<=block.closest('dialog').getBoundingClientRect().bottom
    })
    assert.ok(await inside(first),'Opening the counting method should reveal its first sentence')
    assert.ok(await inside(how))
    await how.press('Enter')
    assert.equal(await first.isVisible(),false)
    await tap(p,'close')
    const basis=p.locator('.rt-guide [data-cf=sample]')
    assert.match(await basis.innerText(),/원문 6개 중 5개 비교/)
    await basis.press('Enter')
    assert.match(await p.locator(dialog).innerText(),/6개[^]*메가커피 2표[^]*5개[^]*네이버 AI탭/)
    assert.match(await p.locator(dialog+' .cf-question').innerText(),/2026-12-27/)
    await p.keyboard.press('Escape')
    await p.locator(dialog).waitFor({state:'detached'})
    await visit(p,url+coffeeLink({...homeBreak(),station:stationIndex('합정'),exit:'3'}))
    assert.match(await p.locator('[data-cf=detour]').innerText(),/5번에서 비교/)
    await p.locator('.cf-extra-time').tap()
    assert.equal(await p.locator('#cf-minutes').inputValue(),'13')
    await showRoutes(p)
    assert.match(await p.locator('.rt-local').innerText(),/3번[^]*컴포즈커피[^]*바로 출발/)
    assert.equal(await timer(p),null)
    for (const [name,exit,minutes,after,shop,partner] of [
      ['경복궁','1',12,2,'메가커피','4번 빽다방'],['군자','4',15,3,'빽다방','6번 메가커피']
    ]) {
      const plan={...homeBreak(),station:stationIndex(name),exit,minutes}
      await visit(p,url+coffeeLink(plan))
      const current=p.url()
      const preview=p.locator('[data-cf=ask]')
      const heading=p.locator('.cf-setup h1')
      assert.match(await heading.innerText(),/약속 전 커피 사 올 수 있을까/)
      assert.match(await preview.innerText(),/지금, 다른 출구 포함/)
      assert.ok((await questionShops(p)).includes(partner))
      const choice=n=>p.locator('.rt-tools [data-wait="'+n+'"]')
      for (const wait of [after,after-1,after]) {
        await choice(wait).press('Enter')
        assert.ok(await choice(wait).evaluate(el=>el===document.activeElement && el.getAttribute('aria-pressed')==='true'))
        assert.equal(await p.locator('.rt-board').getAttribute('data-delay'),String(wait))
        assert.match(await p.locator('.rt-decision').innerText(),wait===after?new RegExp(shop):/컴포즈커피[^]*바로 출발/)
        assert.equal(await p.locator('[data-cf=here-route]:visible').count(),1)
        assert.match(await heading.innerText(),/약속 전 커피 사 올 수 있을까/)
        assert.equal(await p.locator('#rt-delay').inputValue(),'')
        assert.equal(p.url(),current)
        assert.equal(await timer(p),null)
      }
      await tap(p,'fixed-exit')
      await showRoutes(p)
      assert.match(await p.locator('[data-cf=reversals]').innerText(),/전체 출구/)
      await p.locator('[data-cf=here-route]').first().click()
      assert.match(await p.locator(dialog).innerText(),new RegExp(exit+'번 출구[^]*'+shop))
      assert.equal(await timer(p),null)
      await tap(p,'close')
      await choice(0).click()
      assert.ok(await choice(0).evaluate(el=>el===document.activeElement && el.getAttribute('aria-pressed')==='true'))
      assert.ok((await questionShops(p)).includes(exit+'번 '+shop))
      assert.match(await preview.innerText(),new RegExp('지금, '+exit+'번 출구만'))
      await tap(p,'fixed-exit')
      assert.ok((await questionShops(p)).includes(partner))
    }
  } finally {await p.context().close()}
}

async function boundaries(p,friend,data,place) {
  const stamp=async sec=>{
    await setTime(p,sec)
    await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
  }
  const palace=place('경복궁','1',12)
  for (const [name,minutes] of [['경복궁',12],['길동',10]]) {
    await stamp(0)
    await visit(p,place(name,'1',minutes))
    await showRoutes(p)
    await p.locator('.rt-stop button').nth(1).tap()
    assert.match(await p.locator(dialog).innerText(),/지금[^]*3분 여유[^]*2분 뒤[^]*1분 여유/)
    await tap(p,'route-start')
    const selected=await timer(p)
    assert.equal(selected.end,start+minutes*60000)
    assert.equal(selected.turn,start+(name==='경복궁'?8:7)*60000)
    await tap(p,'close')
    await p.locator('#cf-resume:focus').waitFor()
    await tap(p,'fixed-exit')
    assert.match(await p.locator('[data-cf=go]').innerText(),/진행 중인 타이머/)
    await tap(p,'go')
    await tap(p,'stop')
    assert.equal(await p.locator('#cf-minutes').inputValue(),String(minutes))
  }
  await stamp(0)
  await visit(p,place('경복궁','1',14))
  await tap(p,'later')
  await showRoutes(p)
  assert.match(await p.locator('.rt-local').innerText(),/추가 1분까지 출발[^]*추가 1분 초과[^]*추가 3분까지 출발[^]*추가 3분 넘으면/)
  await p.locator('.rt-stop button').nth(1).tap()
  assert.match(await p.locator(dialog).innerText(),/남은 12분 중 왕복 9분[^]*3분 여유[^]*추가 2분 뒤[^]*1분 여유/)
  await stamp(120)
  await tap(p,'route-start')
  assert.equal((await timer(p)).end,start+14*60000)
  assert.equal((await timer(p)).turn,start+10*60000)
  await tap(p,'stop')
  for (const elapsed of [0,119.999,120]) {
    await stamp(0)
    await visit(p,palace)
    await tap(p,'later')
    await tap(p,'here-route')
    await stamp(elapsed)
    await tap(p,'route-start')
    if (elapsed<120) {
      assert.equal(await timer(p),null)
      assert.match(await p.locator(dialog).innerText(),/00:10:30[^]*메가커피[^]*지금부터 10분 재기/)
      await tap(p,'original')
    }
    const walk=await timer(p)
    assert.equal(walk.end,start+12*60000)
    assert.equal(walk.turn,start+8*60000)
    await tap(p,'stop')
  }
  await stamp(0)
  await visit(p,palace)
  await tap(p,'later')
  await p.locator('#rt-delay').selectOption('3')
  await tap(p,'here-route')
  // The simulated wait has not elapsed. Only an explicit new budget can
  // bring the return time forward. Time spent rendering is not a second tap.
  await tap(p,'route-start')
  assert.equal(await timer(p),null)
  assert.match(await p.locator(dialog).innerText(),/약속 시각이 맞나요[^]*00:10:30[^]*지금부터 9분 재기/)
  await p.locator('[data-cf=fresh]').evaluate(button=>{
    const original=Date.now
    let tick=original()
    Date.now=()=>tick++
    try {button.click()} finally {Date.now=original}
  })
  const immediate=await timer(p)
  assert.equal(immediate?.end-immediate?.start,9*60000)
  await tap(p,'stop')
  for (const sec of [180.001,181,199]) {
    await stamp(0)
    await visit(p,palace)
    await tap(p,'later')
    await p.locator('#rt-delay').selectOption('3')
    if (sec!==181) await tap(p,'here-route')
    await stamp(sec)
    if (sec===181) await tap(p,'apply-delay')
    else {
      await tap(p,'route-start')
      assert.equal(await p.locator('[data-cf=fresh]').count(),1)
      await tap(p,'close')
    }
    await tap(p,'go')
    assert.equal(await timer(p),null)
    assert.match(await p.locator(dialog).innerText(),/00:10:30/)
    assert.equal(await p.locator('[data-cf=original]').count(),0)
    if (sec===199) {
      await tap(p,'fresh')
      assert.equal((await timer(p)).end,start+739000)
      await tap(p,'stop')
    }
  }
  await stamp(0)
  await visit(p,url+coffeeLink(initialBreak()))
  await tap(p,'later')
  await p.locator('#cf-minutes').fill('8')
  await p.locator('[data-cf=later]').press('Enter')
  assert.ok(await p.locator('#cf-minutes').evaluate(n=>n===document.activeElement))
  await p.locator('#cf-minutes').fill('10')
  await tap(p,'fixed-exit')
  await tap(p,'ask')
  const {link}=await copy(p,p.locator('[data-rt=copy]'))
  await tap(p,'close')
  await stamp(59.999)
  await tap(p,'sent-route')
  for (const [sec,label] of [[59.999,'00:01'],[60,'바로 출발'],[60.001,'지났어요']]) {
    await stamp(sec)
    assert.ok((await p.locator('[data-sent-left]').innerText()).includes(label))
    assert.equal(await p.locator('[data-cf=route-start]').isEnabled(),sec<=60)
    assert.equal(await p.locator('[data-cf=sent-route]').isEnabled(),sec<=60)
    assert.equal(await p.locator('.rt-sent [data-shop]').count(),0)
  }
  await stamp(60)
  await tap(p,'route-start')
  assert.equal((await timer(p)).end,start+600000)
  await tap(p,'stop')
  await setTime(friend,59)
  await visit(friend,link)
  const agreed=await copy(friend,friend.locator(answer).first())
  assert.match(agreed.msg,/23:59:30까지 출발/)
  await setTime(friend,60)
  await visit(friend,link)
  assert.equal(await friend.locator(answer+':enabled').count(),0)
  assert.equal(await friend.locator(dialog+' [data-local]:visible').count(),0)
  await visit(p,link+'/pick/0')
  assert.ok(await p.locator(go).isEnabled())
  await p.locator(go).tap()
  assert.equal((await timer(p)).end,start+600000)
  await tap(p,'stop')

  await stamp(0)
  await visit(p,palace)
  await p.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:()=>
    new Promise((resolve,reject)=>{window.rejectCopy=reject})}}))
  await tap(p,'ask')
  await p.locator('[data-rt=copy]').tap()
  await stamp(62)
  await p.evaluate(()=>window.rejectCopy(new Error('blocked')))
  await p.locator('[data-rt=copy]:enabled').waitFor()
  assert.equal(await p.locator(dialog+' textarea').count(),0)
  assert.match(await p.locator('[data-rt=status]').innerText(),/마감|지났/)
  assert.equal(await timer(p),null)
}

async function decisionCountdown(browser) {
  const p=await device(browser,390,844)
  const card=p.locator('.rt-decision')
  const map=card.locator('.rt-map')
  const cutoff=card.locator('[data-decision-cutoff]')
  const deadline=()=>p.evaluate(()=>history.state.coffeeWait?.end)
  const advance=async seconds=>{
    await setTime(p,seconds)
    await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
  }
  const reload=async()=>{
    await p.reload()
    await p.locator('html[data-trip-ready] #cf-minutes').waitFor()
  }
  try {
    await visit(p)
    const data=await p.locator('#meet-data').evaluate(el=>JSON.parse(el.dataset.meet).current)
    if (data.week!=='2026-12-27') return
    const sizes=()=>p.locator('.rt-facts,.rt-map,#cf-wait-controls [data-wait="2"]').evaluateAll(nodes=>
      nodes.map(n=>parseFloat(getComputedStyle(n).fontSize)))
    const normal=await sizes()
    await p.evaluate(()=>document.documentElement.style.fontSize='200%')
    const larger=await sizes()
    assert.ok(larger.every((size,i)=>size>=normal[i]*1.9))
    await layout(p,'.coffee')
    await p.evaluate(()=>document.documentElement.style.fontSize='')

    const reason=p.locator('#cf-details [data-cf-panel=why]')
    const rows=reason.locator('.cf-list>li[data-cf-timed]')
    const wait=p.locator('#cf-wait-controls [data-wait="1"]')
    await reason.locator('summary').first().tap()
    await wait.tap()
    assert.equal(await reason.isVisible(),false)
    assert.equal(await reason.locator('[data-cf=choose]:visible').count(),0)
    await advance(60)
    await tap(p,'apply-delay')
    assert.equal(await deadline(),start+720000)
    assert.match(await cutoff.innerText(),/바로 출발/)
    assert.doesNotMatch(await p.locator('[data-cf=go]').innerText(),/분 뒤 가게 출발/)
    await map.focus()
    await advance(60.001)
    assert.match(await card.innerText(),/메가커피[^]*컴포즈커피 1분 부족/)
    assert.ok(await map.evaluate(el=>el===document.activeElement))
    await p.keyboard.press('Enter')
    assert.match(await p.locator(dialog).innerText(),/00:10:30[^]*145m/)
    await tap(p,'close')
    await showRoutes(p)
    const tune=p.locator('.rt-guide [data-cf=tune]')
    await tune.press('Enter')
    assert.match(await p.locator(dialog+' .cf-box p').first().innerText(),/걷기 4분[^]*= 9분/)
    await tap(p,'close')
    await advance(180)
    assert.match(await cutoff.innerText(),/바로 출발/)
    assert.equal(await rows.locator('[data-cf=choose]:enabled:visible').count(),2)
    assert.match(await rows.locator('[aria-pressed=true]').locator('..').innerText(),/메가커피/)
    await advance(180.001)
    assert.match(await card.innerText(),/AI 3위 안에선 시간이 부족[^]*4번 출발, 빽다방[^]*출구 간 이동 제외/)
    assert.match(await p.locator('[data-cf=ask]').innerText(),/4번 출구만 가능/)
    assert.equal(await rows.locator('[data-cf=choose]:visible').count(),0)
    assert.equal(await rows.locator('[data-cf-timed-state]').filter({hasText:'출발 마감'}).count(),await rows.count())
    assert.match(await p.locator('[data-cf-timed-basis]').innerText(),/설정한 11분[^]*실제로는 08:59/)
    const before=p.url()
    await rows.locator('[data-cf=choose]').first().evaluate(el=>el.click())
    assert.equal(p.url(),before)
    await advance(185)
    await reload()
    assert.match(await card.innerText(),/4번 출발, 빽다방[^]*1분 55초/)
    await map.tap()
    assert.match(await p.locator(dialog).innerText(),/00:10:30[^]*4번[^]*36m/)
    assert.equal(await timer(p),null)
    await tap(p,'close')
    await advance(300)
    assert.match(await card.innerText(),/4번 출발[^]*바로 출발/)
    await advance(300.001)
    assert.equal(await map.count(),0)
    await advance(720)
    await reload()
    assert.equal(await deadline(),start+720000)
    assert.match(await p.locator('.cf-setup h1').innerText(),/약속이 끝났어요/)
    assert.equal(await map.count(),0)
    assert.equal(await card.locator('.rt-reason,[data-decision-shortage]').count(),0)
    await reason.locator('summary').first().tap()
    assert.match(await p.locator('[data-cf-timed-basis]').innerText(),/약속 시각이 지났어요/)
    assert.equal(await rows.locator('[data-cf=choose]:visible').count(),0)
    await reason.locator('.cf-services>summary').tap()
    assert.equal(await reason.locator('.cf-services [data-cf=choose]:visible').count(),0)

    await setTime(p,0)
    await visit(p,url+coffeeLink({...homeBreak(),minutes:14}))
    await tap(p,'later')
    await advance(120)
    await tap(p,'apply-delay')
    await tap(p,'later')
    await advance(300)
    assert.match(await card.innerText(),/메가커피[^]*바로 출발[^]*09:00 남음[^]*컴포즈커피 2분 부족/)
    await advance(320)
    assert.equal(await card.locator('[data-decision-shortage]').count(),0)
    await advance(840)
    assert.equal(await map.count(),0)

    const chosen=replyBoard(data,homeBreak(),null,true).options[0].store
    await setTime(p,0)
    await visit(p,url+coffeeLink(homeBreak(),chosen))
    await tap(p,'fixed-exit')
    await wait.tap()
    await advance(60)
    await tap(p,'apply-delay')
    await advance(60.001)
    assert.match(await card.locator('h2').innerText(),/컴포즈커피[^]*출발 마감/)
    assert.equal(await map.count(),0)
    assert.equal(await p.locator('[data-cf=fixed-exit]').getAttribute('aria-pressed'),'false')
    assert.equal(await deadline(),start+720000)
  } finally {await p.context().close()}
}

async function questionsHideCalculation(browser) {
  const sender=await device(browser,320,568)
  const guest=await device(browser,568,320)
  const details=p=>p.locator('#cf-details')
  const disabledCalculation=async p=>{
    const address=p.url(), state=await p.evaluate(()=>history.state)
    for (const [width,height] of [[320,568],[549,320],[550,320],[568,320],[844,390],[859,480],[859,481],[860,320],[390,844]]) {
      await p.setViewportSize({width,height})
      for (const panel of ['.cf-setup','#cf-result','#cf-details']) {
        assert.equal(await p.locator(panel).isVisible(),false,panel+' at '+width+'×'+height)
        assert.equal(await p.locator(panel+' button:visible').count(),0)
      }
      for (const name of ['go','here-route','tune','choose','reset']) {
        const button=p.locator('#cf-result [data-cf='+name+'],#cf-details [data-cf='+name+']').first()
        if (!await button.count()) continue
        assert.equal(await button.evaluate(el=>{
          el.focus()
          el.click()
          return el===document.activeElement
        }),false)
      }
      await p.locator('#cf-minutes').evaluate(field=>{
        const before=field.value
        field.value='20'
        field.dispatchEvent(new Event('input',{bubbles:true}))
        field.value=before
      })
      assert.equal(await timer(p),null)
      assert.equal(p.url(),address)
      assert.deepEqual(await p.evaluate(()=>history.state),state)
    }
  }
  try {
    await visit(sender)
    const data=await sender.locator('#meet-data').evaluate(el=>JSON.parse(el.dataset.meet).current)
    if (data.week!=='2026-12-27') return
    await tap(sender,'fixed-exit')
    await details(sender).locator('[data-cf-panel=why]>summary').tap()
    await tap(sender,'ask')
    const {link}=await copy(sender,sender.locator('[data-rt=copy]'))
    await tap(sender,'close')
    await sender.locator('.rt-sent').waitFor()
    await setTime(sender,23)
    await disabledCalculation(sender)
    await setTime(sender,181)
    await sender.reload()
    await sender.locator('.rt-sent').waitFor()
    assert.match(await sender.locator('.rt-sent').innerText(),/00:10:30/)
    assert.deepEqual(await sender.locator('.rt-sent output').allTextContents(),['마감','마감'])
    await disabledCalculation(sender)
    await setTime(guest,181)
    await visit(guest,link)
    assert.equal(await guest.locator(answer+':enabled').count(),0)
    await tap(guest,'close')
    await disabledCalculation(guest)
    await guest.reload()
    await guest.locator(dialog).waitFor()
    assert.equal(await guest.locator(answer+':enabled').count(),0)
    assert.match(await guest.locator(dialog).innerText(),/00:10:30/)
    await setTime(guest,721)
    await tap(guest,'close')
    await disabledCalculation(guest)

    await setTime(sender,0)
    await visit(sender)
    await tap(sender,'ask')
    await copy(sender,sender.locator('[data-rt=copy]'))
    await tap(sender,'close')
    await sender.setViewportSize({width:568,height:320})
    await setTime(sender,181)
    await sender.reload()
    await sender.locator('.rt-sent').waitFor()
    await disabledCalculation(sender)
    await sender.locator('.rt-sent [data-cf=sent-route]:enabled').tap()
    assert.match(await sender.locator(dialog).innerText(),/4번 출구[^]*36m/)
    await tap(sender,'route-start')
    assert.equal((await timer(sender)).end,start+720000)
    await tap(sender,'stop')

    await setTime(sender,0)
    await visit(sender)
    await showRoutes(sender)
    const tune=sender.locator('.rt-guide [data-cf=tune]')
    await tune.press('Enter')
    await sender.locator('#cf-order').selectOption('4')
    await sender.locator(dialog+' [data-cf=apply]').press('Enter')
    assert.ok(await tune.evaluate(el=>el===document.activeElement && el.closest('details').open))
  } finally {await Promise.all([sender.context().close(),guest.context().close()])}
}

async function changingPlans(browser) {
  const p=await device(browser,320,568)
  try {
    await visit(p)
    const data=await p.locator('#meet-data').evaluate(n=>JSON.parse(n.dataset.meet).current)
    if (!await p.locator('[data-cf=fixed-exit]').count()) return
    const input=p.locator('#cf-minutes')
    for (const [value,key] of [['2','go'],['','ask'],['46','go'],['7.5','ask'],['-1','here-route']]) {
      const control=p.locator('[data-cf='+key+']').first()
      const target=await control.boundingBox()
      await input.tap()
      await input.fill(value)
      assert.equal(await input.getAttribute('aria-invalid'),'true')
      assert.match(await p.locator('#cf-notice').innerText(),/3.*45/)
      assert.ok(!await control.isVisible())
      await p.touchscreen.tap(target.x+target.width/2,target.y+target.height/2)
      assert.ok(!await p.locator(dialog).count())
      assert.equal(await timer(p),null)
      await input.press('Escape')
      assert.equal(await input.inputValue(),'12')
    }
    await tap(p,'fixed-exit')
    await tap(p,'ask')
    const first=await copy(p,p.locator('[data-rt=copy]'))
    await tap(p,'close')
    const other=await p.context().newPage()
    await setTime(other,30)
    await visit(other,url+coffeeLink(initialBreak()))
    await tap(other,'go')
    await p.locator('#cf-resume').waitFor()
    const sent=async()=>{
      assert.ok(await p.locator('.rt-sent').isVisible())
      assert.equal(await p.evaluate(()=>history.state.coffeeSent.hash),new URL(first.link).hash)
    }
    await sent()
    await p.reload()
    await p.locator('#cf-resume').waitFor()
    await sent()
    await setTime(other,50)
    await setTime(p,50)
    await tap(other,'stop')
    await p.locator('#cf-resume').waitFor({state:'detached'})
    await sent()
    await tap(p,'ask')
    assert.equal((await copy(p,p.locator('[data-rt=copy]'))).link,first.link)
    await tap(p,'close')
    await tap(p,'new-plan')
    await other.close()
    if (data.week!=='2026-12-27') return
    await setTime(p,0)
    await visit(p)
    await tap(p,'fixed-exit')
    await setTime(p,240)
    await showRoutes(p)
    await p.locator('.rt-stop button').nth(1).tap()
    assert.match(await p.locator(dialog).innerText(),/08:00[^]*왕복 9분[^]*부족/)
    assert.doesNotMatch(await p.locator(dialog).innerText(),/지금 남은 12분|3분 여유|8분 뒤 가게/)
    await tap(p,'route-start')
    assert.match(await p.locator(dialog).innerText(),/00:10:30/)
    assert.match(await p.locator('[data-cf=fresh]').innerText(),/00:14:30/)
    await setTime(p,242)
    await p.locator('[data-cf=fresh]').filter({hasText:'00:14:32'}).waitFor()
    assert.match(await p.locator(dialog).innerText(),/00:10:30/)
    assert.equal(await timer(p),null)
    await setTime(p,0)
    await visit(p)
    await tap(p,'fixed-exit')
    await tap(p,'later')
    await setTime(p,179)
    await tap(p,'apply-delay')
    await tap(p,'ask')
    for (const state of [false,true]) {
      await p.locator('[data-rt=scope][data-fixed='+state+']').press('Enter')
      assert.match(await p.locator('.rt-deadline').innerText(),/00:10:30/)
    }
    const delayed=await copy(p,p.locator('[data-rt=copy]'))
    const kept=readReply(data,new URL(delayed.link).hash,start+179000)
    assert.equal(kept.start+kept.plan.minutes*60000,start+720000)
    assert.ok(kept.fixed)
    assert.match(delayed.msg,/00:10:30/)
    await setTime(p,182)
    await visit(p,delayed.link+'/pick/0')
    assert.ok(await p.locator(go).isDisabled())
  } finally {await p.context().close()}
}

async function previousWeek(browser) {
  const p=await device(browser,390,844)
  try {
    await visit(p)
    const meta=await p.locator('#meet-data').evaluate(n=>JSON.parse(n.dataset.meet))
    const old=meta.previous || meta.archive
    if (meta.current.week!=='2026-12-27' || old?.week!=='2026-12-20') return
    const hash=replyHash(old,homeBreak(),start,null,true)
    assert.ok(hash)
    for (const finish of ['stop','finish-plan']) {
      await setTime(p,120)
      await visit(p,url+hash+'/pick/1')
      assert.match(await p.locator('.rt-live').innerText(),/2026-12-20/)
      await p.locator(go).tap()
      assert.equal((await timer(p)).end,start+720000)
      if (finish==='finish-plan') await tap(p,'close')
      await tap(p,finish)
      await tap(p,'station')
      await p.locator('#cf-search').fill('당산역')
      await p.locator('[data-cf=door][data-exit="4"]').tap()
      await p.locator('#cf-minutes').fill('10')
      await p.locator('#cf-minutes').press('Enter')
      assert.match(await p.locator('.rt-decision').innerText(),/더리터[^]*왕복 9분/)
      assert.match(await p.locator('.rt-board .cf-note').innerText(),/2026-12-27/)
      await tap(p,'ask')
      const sent=await copy(p,p.locator('[data-rt=copy]'))
      assert.ok(readReply(meta.current,new URL(sent.link).hash,start+120000)?.fixed)
    }
  } finally {await p.context().close()}
}

async function openTabs(browser) {
  const p=await device(browser,390,844)
  try {
    await visit(p)
    if (!await p.locator('[data-cf=fixed-exit]').count()) return
    const [prior,separate]=await Promise.all([p.context().newPage(),p.context().newPage()])
    for (const page of [prior,separate]) {
      await setTime(page,0)
      await visit(page)
    }
    await tap(separate,'more')
    await tap(p,'fixed-exit')
    await tap(p,'go')
    await p.locator('#cf-ticking').waitFor()
    for (const page of [prior,separate]) await page.locator('#cf-resume').waitFor()
    await prior.locator('[data-cf=fixed-exit][aria-pressed=false]').waitFor()
    assert.equal(await separate.locator('[data-cf=fixed-exit]').getAttribute('aria-pressed'),'true')
    assert.match(await separate.locator('.cf-setup h1').innerText(),/미리보기/)
    assert.equal(await separate.locator('.rt-when').first().textContent(),'비교')
    assert.match(await separate.locator('#cf-resume').innerText(),/00:10:30/)
    await separate.locator('#rt-delay').selectOption('3')
    await tap(separate,'later')
    assert.match(await separate.locator('[data-cf=go]').innerText(),/진행 중인/)
    assert.equal(await separate.locator('[data-cf=ask]').isVisible(),false)
    await tap(p,'close')
    await setTime(p,1020)
    await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
    await prior.locator('#cf-resume').waitFor({state:'detached'})
    assert.equal(await prior.evaluate(()=>localStorage.getItem('hsj.return.exit.1')),null)
    assert.equal(await timer(p),null)
    assert.doesNotMatch(await p.locator('#cf-result').innerText(),/지금|답이 |대기 [0-9]/)
    // A home page without a fragment must also survive repeated reloads.
    for (let i=0;i<2;i++) {
      await p.reload()
      await p.locator('html[data-trip-ready]').waitFor({state:'attached'})
      assert.equal(p.url(),url)
      assert.ok(await p.locator('.cf-ended').isVisible())
      assert.equal(await p.locator('[data-cf=go]').count(),0)
    }
    await tap(p,'finish-plan')
    await p.locator('.rt-decision').waitFor()
    await tap(p,'ask')
    await copy(p,p.locator('[data-rt=copy]'))
    // Keep the original question open past both the last reply and the meeting.
    for (const seconds of [1739.999,1740]) {
      await setTime(p,seconds)
      await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
      assert.equal(await p.locator('#cf-dialog-name').innerText(),seconds<1740?'얼마나 기다릴 수 있을까?':'약속이 끝났어요')
      assert.ok(await p.locator('[data-rt=copy]').isDisabled())
    }
    await tap(p,'close')
    await setTime(p,1800)
    await p.reload()
    await p.locator('.rt-sent').waitFor()
    assert.match(await p.locator('#rt-heading').innerText(),/약속이 끝났어요/)
    assert.equal(await p.locator('[data-cf=sent-route]:enabled').count(),0)
    assert.equal(await p.locator('.rt-sent [data-local]:visible').count(),0)
    await tap(p,'new-plan')
    assert.ok(await p.locator('#cf-minutes').isVisible())
  } finally {await p.context().close()}
}

async function chosenBranch(browser) {
  const p=await device(browser,320,568),friend=await device(browser,390,844)
  const scope=tab=>tab.locator('[data-cf=fixed-exit]').getAttribute('aria-pressed')
  const reload=async()=>{
    await p.reload()
    await p.waitForSelector('html[data-trip-ready] #cf-minutes',{state:'attached'})
  }
  try {
    await visit(p)
    const data=await p.locator('#meet-data').evaluate(n=>JSON.parse(n.dataset.meet).current)
    if (data.week!=='2026-12-27') return
    const plan={...homeBreak(),station:stationIndex('군자'),exit:'4',minutes:15}
    const options=replyBoard(data,plan,null,true).options
    for (const fixed of [false,true]) {
      await setTime(p,0)
      await visit(p,url+coffeeLink(plan,options[0].store))
      if (fixed) await tap(p,'fixed-exit')
      await tap(p,'ask')
      const request=await copy(p,p.locator('[data-rt=copy]'))
      await setTime(friend,13)
      if (fixed) await friend.addInitScript(()=>Object.defineProperty(navigator,'share',
        {configurable:true,value:async({text})=>{window.shared=text}}))
      await visit(friend,request.link)
      if (fixed) {
        for (const o of options) {
          assert.equal(await friend.getByRole('button',{name:new RegExp('답장 복사.*4번.*'+branchName(o))}).count(),1)
          assert.equal(await friend.getByRole('button',{name:'4번 '+branchName(o)+' 답장 공유하기'}).count(),1)
        }
      }
      const msg=await copy(friend,friend.locator(answer).first())
      if (fixed) {
        assert.equal(await friend.getByRole('button',{name:/복사됨.*군자점/}).count(),1)
        await setTime(p,125)
        await visit(p,msg.link)
        const again=await copy(p,p.locator('[data-rt=retry]'))
        assert.equal(again.link,request.link)
        assert.match(again.msg,/4번 빽다방/)
        assert.doesNotMatch(again.msg,/컴포즈커피|6번/)
      }
      await setTime(p,18)
      await visit(p,msg.link)
      await p.locator(go).tap()
      await tap(p,'close')
      const peer=await p.context().newPage()
      await setTime(peer,18)
      await visit(peer,p.url())
      await tap(p,'fixed-exit')
      await reload()
      assert.equal(await scope(p),String(fixed))
      assert.equal(await scope(peer),String(!fixed))
      assert.equal((await timer(p)).end,start+900000)
      await peer.close()
      if (fixed) await tap(p,'finish-plan')
      else {await tap(p,'resume');await tap(p,'stop')}
      await reload()
      assert.equal(await scope(p),String(fixed))
      await tap(p,'ask')
      const next=await copy(p,p.locator('[data-rt=copy]'))
      assert.equal(next.link.includes('/fixed/'),!fixed)
      assert.match(next.msg,fixed?/6번 메가커피/:/4번 빽다방/)
    }
  } finally {await p.context().close();await friend.context().close()}
}

async function switchingBranch(browser) {
  const p=await device(browser,320,568)
  try {
    await visit(p)
    const data=await p.locator('#meet-data').evaluate(n=>JSON.parse(n.dataset.meet).current)
    if (data.week!=='2026-12-27') return
    const plan={...homeBreak(),minutes:15}
    const [first,second]=replyBoard(data,plan,null,true).options
    for (const manual of [false,true]) {
      await setTime(p,0)
      await visit(p,url+coffeeLink(plan,manual?first.store:null))
      await p.locator('#rt-delay').selectOption('3')
      await setTime(p,180)
      await tap(p,'apply-delay')
      await setTime(p,241)
      await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
      await showRoutes(p)
      assert.match(await p.locator('.rt-local [data-cf=here-route]').nth(1).innerText(),/지금[^]*메가커피/)
      const expected=manual?first:second
      assert.match(await p.locator('.rt-decision h2').innerText(),new RegExp(expected.brand.name))
      assert.match(await p.locator('[data-cf=go]').innerText(),new RegExp(expected.brand.name))
      const address=p.url()
      await tap(p,'go')
      assert.equal(await timer(p),null)
      assert.match(await p.locator(dialog).innerText(),new RegExp(branchName(expected)))
      assert.equal(p.url(),address)
      if (manual) {
        assert.equal(await p.locator('[data-cf=original]').count(),0)
        assert.match(await p.locator(dialog).innerText(),/11분[^]*늦어요/)
      } else {
        await tap(p,'original')
        const trip=await timer(p)
        assert.deepEqual([trip.store,trip.end],[second.store,start+900000])
        await tap(p,'stop')
      }
    }
  } finally {await p.context().close()}
}

async function openMapWithClock(browser) {
  for (const [seconds,first,locked,same] of [
    [240,'clock',true,true],[180,'clock',true,false],[180.001,'map',true,false],
    [780,'clock',true,false],[1381,'clock',false,false],[1381,'map',true,true]
  ]) {
    const p=await device(browser,320,568)
    const here=p.locator(dialog+' [data-route-info]')
    const resume=p.locator(dialog+' [data-cf=resume]')
    const depart=p.locator(dialog+' [data-cf=route-start]')
    const advance=async t=>{
      await setTime(p,t)
      await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
    }
    try {
      await visit(p)
      const data=await p.locator('#meet-data').evaluate(el=>JSON.parse(el.dataset.meet).current)
      if (data.week!=='2026-12-27') return
      await tap(p,'fixed-exit')
      if (locked) {
        await tap(p,'later')
        await advance(179)
        await tap(p,'apply-delay')
        await p.reload()
        await p.locator('html[data-trip-ready] .rt-board').waitFor()
      } else await advance(179)
      const q=await p.context().newPage()
      const place=same?{...homeBreak(),minutes:10}:{...homeBreak(),station:stationIndex('군자'),exit:'4',minutes:15}
      const run=async plan=>{
        await visit(q,url+coffeeLink(plan))
        await tap(q,'go')
        await q.locator('#cf-ticking').waitFor()
        await p.locator('#cf-resume').waitFor()
      }
      if (first==='map') {
        await tap(p,'here-route')
        await depart.focus()
      }
      await run(place)
      if (first==='clock') await tap(p,'here-route')
      else assert.ok(await resume.evaluate(n=>n===document.activeElement))
      const branch=locked?'메가커피':'컴포즈커피'
      assert.ok((await p.locator(dialog).innerText()).includes(branch))
      assert.match(await here.innerText(),/09:01 남음/)
      assert.equal(await resume.innerText(),'복귀 시계 보기')
      await advance(seconds)
      if (seconds<1381) {
        assert.equal(await resume.innerText(),'복귀 시계 보기')
        if (locked && seconds>180) {
          assert.equal(await p.locator('.rt-when').first().textContent(),'마감')
          assert.match(await p.locator('.rt-decision h2').innerText(),/시간이 부족|출발 마감/)
          assert.equal(await p.locator('.rt-decision .rt-map').count(),0)
        }
        await resume.focus()
        await tap(q,'stop')
      }
      await p.locator('#cf-resume').waitFor({state:'detached'})
      assert.equal(await resume.count(),0)
      assert.equal(await timer(p),null)
      if (seconds===240) {
        // A new clock can take the same slot without taking over the map.
        await run({...homeBreak(),station:stationIndex('군자'),exit:'4',minutes:15})
        assert.equal(await resume.innerText(),'복귀 시계 보기')
        assert.match(await here.innerText(),/08:00 남음[^]*시간이 부족/)
        await tap(q,'stop')
        await p.locator('#cf-resume').waitFor({state:'detached'})
      }
      assert.match(await here.innerText(),seconds===180?/09:00 남음/:seconds===180.001?/08:59 남음[^]*시간이 부족/:
        seconds===240?/08:00 남음[^]*시간이 부족/:/약속이 끝났어요/)
      assert.match(await depart.innerText(),/약속 시각 확인/)
      assert.match(await p.locator('#cf-dialog-name').innerText(),/00:10:30/)
      if (locked) assert.equal(await p.evaluate(()=>history.state.coffeeWait.end),start+720000)
      await depart.tap()
      assert.equal(await timer(p),null)
      assert.equal(await here.count(),0)
      assert.match(await p.locator(dialog).innerText(),/00:10:30/)
      assert.equal(await p.locator('[data-cf=original]').count(),seconds===180?1:0)
      if (seconds===180) {
        await tap(p,'original')
        const started=await timer(p)
        assert.equal(started.end,start+720000)
        assert.equal(started.store,replyBoard(data,{...homeBreak(),minutes:10}).options[0].store)
      }
    } finally {await p.context().close()}
  }
}

async function confirmingMapTime(browser) {
  const home=homeBreak()
  const other={...home,station:stationIndex('군자'),exit:'4',minutes:15}
  const p=await device(browser,320,568)
  const depart=p.locator(dialog+' [data-cf=route-start]')
  const advance=async time=>{
    await setTime(p,time)
    await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
  }
  try {
    let q
    for (const [seconds,first,kind='now',choice='original'] of [
      [4,'clock'],[29.999,'map'],[29.999,'clock'],[30,'clock'],[30.001,'map'],
      [59.999,'clock'],[60,'clock'],[60.001,'clock','now','late'],
      [29.999,'clock','later'],[121,'map','later'],[29.999,'map','later','fresh'],
      [29.999,'entry','manual'],[121,'none','locked'],
      [29.999,'none','now','direct'],[30,'none']
    ]) {
      const entered=first==='entry'?10:0
      await p.setViewportSize(entered?{width:390,height:844}:{width:320,height:568})
      await setTime(p,0)
      await visit(p)
      const data=await p.locator('#meet-data').evaluate(n=>JSON.parse(n.dataset.meet).current)
      if (data.week!=='2026-12-27') return
      assert.equal(await timer(p),null)
      const [regular,alternative]=replyBoard(data,home,null,true).options
      const pick=kind==='now'?regular:alternative
      const deadline=start+(entered+720)*1000
      const deadlineText=entered?'00:10:40':'00:10:30'
      const show=async()=>{
        if (first==='map' && kind==='later') {
          await showCandidates(p)
          await tap(p,'later-walk')
        } else await tap(p,'here-route')
      }
      await tap(p,'fixed-exit')
      if (kind==='later' || kind==='locked') await tap(p,'later')
      if (kind==='locked') {
        await advance(120)
        await tap(p,'apply-delay')
      }
      if (first==='map' || first==='none') await show()
      if (first!=='none') {
        await advance(1)
        q??=await p.context().newPage()
        await visit(q,url+coffeeLink(other))
        await tap(q,'go')
        await q.locator('#cf-ticking').waitFor()
        if (entered) {
          await advance(entered)
          await visit(p,url+coffeeLink(home,pick.store))
          await tap(p,'fixed-exit')
        }
        await p.locator('#cf-resume').waitFor()
        if (first!=='map') await show()
        await p.locator(dialog+' [data-cf=resume]').waitFor()
        await advance(entered?20:2)
        await tap(q,'stop')
        await p.locator('#cf-resume').waitFor({state:'detached'})
      }
      await advance(seconds)
      const heading=p.locator('#cf-dialog-name')
      assert.match(await p.locator(dialog).innerText(),new RegExp(branchName(pick)))
      if (choice==='direct') {
        assert.doesNotMatch(await heading.innerText(),/약속/)
        assert.match(await depart.innerText(),/지금부터 12분/)
      } else {
        assert.equal(await heading.innerText(),deadlineText+' 약속')
        assert.match(await depart.innerText(),/약속 시각 확인/)
        if (kind==='later' && seconds<120) {
          assert.match(await p.locator(dialog+' [data-route-info]').innerText(),/11:30 남음[^]*2분 대기를 가정/)
        }
      }
      await depart.tap()
      const now=start+seconds*1000
      let end=choice==='direct'?now+720000:deadline
      if (choice!=='direct') {
        assert.equal(await timer(p),null,'The first tap only checks the displayed time')
        assert.equal(await heading.innerText(),'약속 시각이 맞나요?')
        assert.match(await p.locator(dialog).innerText(),new RegExp(deadlineText+'[^]*'+branchName(pick)))
        if (choice==='late') {
          assert.equal(await p.locator(dialog+' [data-cf=original]').count(),0)
          assert.match(await p.locator(dialog).innerText(),/10:59 남음[^]*늦어요/)
          continue
        }
        assert.match(await p.locator(dialog+' [data-cf=original]').innerText(),new RegExp(deadlineText))
        if (choice==='fresh') {
          assert.match(await p.locator(dialog+' [data-cf=fresh]').innerText(),/지금부터 10분 재기 \(\s*00:08:59\s+복귀\)/)
          await layout(p,dialog)
          end=now+600000
        }
        await tap(p,choice)
      }
      const trip=await timer(p)
      const turn=end-(pick.walk+home.spare)*60000
      assert.deepEqual([trip.start,trip.turn,trip.end,trip.store,trip.plan.exit],[now,turn,end,pick.store,home.exit])
      if (first!=='none') assert.deepEqual(await timer(q),trip)
      await p.reload()
      await p.locator('#cf-resume').waitFor()
      await tap(p,'resume')
      assert.deepEqual(await timer(p),trip)
      const displayed=ms=>new Date(ms+9*3600000).toISOString().slice(11,19)
      assert.equal(await p.locator('#cf-leave').innerText(),displayed(turn)+'에 가게에서 나와요.')
      assert.match(await p.locator('#cf-return').innerText(),new RegExp(displayed(end)))
      assert.equal(await p.locator('[data-cf=fixed-exit]').getAttribute('aria-pressed'),'false')
      await tap(p,'stop')
    }
  } finally {await p.context().close()}
}

async function otherTabClock(browser) {
  const home=homeBreak()
  const same={...home,minutes:10}
  const away={...home,station:stationIndex('군자'),exit:'4',minutes:15}
  for (const [route,stop,seconds,fixed] of [
    [away,'here',240,true],[away,'owner',780,true],[same,'here',240,false],
    [same,'expire',1381,true],[same,'owner',240,true],[away,'here',180,true]
  ]) {
    const p=await device(browser,320,568)
    const deadline=()=>p.evaluate(()=>history.state?.coffeeWait?.end)
    const reload=async()=>{
      await p.reload()
      await p.waitForSelector('html[data-trip-ready] #cf-minutes',{state:'attached'})
    }
    try {
      await visit(p)
      const data=await p.locator('#meet-data').evaluate(n=>JSON.parse(n.dataset.meet).current)
      if (data.week!=='2026-12-27') return
      // The two tabs can even name the same branch and have different deadlines.
      const store=route===same?replyBoard(data,same).options[0].store:null
      await visit(p,url+coffeeLink(home,store))
      if (fixed) await tap(p,'fixed-exit')
      await tap(p,'later')
      await setTime(p,179)
      await tap(p,'apply-delay')
      await reload()
      assert.equal(await deadline(),start+720000)
      const q=await p.context().newPage()
      await visit(q,url+coffeeLink(route))
      await tap(q,'go')
      await q.locator('#cf-ticking').waitFor()
      await p.locator('#cf-resume').waitFor()
      const running=await timer(p)
      assert.equal(running.end,start+179000+route.minutes*60000)
      if (route===same) {
        assert.equal(running.store,store)
        assert.equal(new URL(p.url()).hash,coffeeLink(same,store))
        await reload()
        await p.locator('#cf-resume').waitFor()
        assert.equal(await p.locator('.cf-running').count(),0)
        assert.equal(await deadline(),start+720000)
      }
      await setTime(p,seconds)
      if (stop==='expire') await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
      else {
        if (stop==='here') await tap(p,'resume')
        await tap(stop==='here'?p:q,'stop')
      }
      await p.locator('#cf-resume').waitFor({state:'detached'})
      assert.equal(await timer(p),null)
      assert.equal(await deadline(),start+720000)
      if (seconds===180) {
        assert.match(await p.locator('.rt-decision').innerText(),/바로 출발/)
        await tap(p,'go')
        await tap(p,'original')
        assert.equal((await timer(p)).end,start+720000)
        await tap(p,'stop')
        await reload()
        assert.equal(await deadline(),undefined)
        assert.equal(await timer(p),null)
        continue
      }
      assert.equal(await p.locator('.rt-when').first().textContent(),'마감')
      assert.match(await p.locator('.rt-decision h2').innerText(),/시간이 부족|출발 마감/)
      assert.doesNotMatch(await p.locator('[data-cf=go]').innerText(),/시계 시작|분 뒤 가게 출발/)
      await tap(p,'go')
      assert.equal(await timer(p),null)
      assert.match(await p.locator(dialog).innerText(),seconds<720?/00:10:30[^]*08:00 남음[^]*9분/:/00:10:30[^]*시각이 지났어요/)
      assert.equal(await p.locator('[data-cf=original]').count(),0)
      await tap(p,'close')
      await reload()
      assert.equal(await deadline(),start+720000)
      assert.equal(await p.locator('[data-cf=fixed-exit]').getAttribute('aria-pressed'),String(!fixed))
      await tap(p,'ask')
      const button=p.locator('[data-rt=copy]')
      if (!fixed) {
        const sent=await copy(p,button)
        assert.match(sent.msg,/4번 빽다방[^]*약속 00:10:30/)
        assert.doesNotMatch(sent.msg,/메가커피/)
      } else {
        assert.ok(await button.isDisabled())
        await tap(p,'close')
        await tap(p,'more')
        assert.equal(await deadline(),undefined)
        await tap(p,'go')
        assert.equal((await timer(p)).end,start+(seconds+660)*1000)
        await tap(p,'stop')
        assert.equal(await timer(p),null)
      }
    } finally {await p.context().close()}
  }
}

async function waitingAlternative(browser) {
  const p=await device(browser,320,568)
  const at=async seconds=>{
    await setTime(p,seconds)
    await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
  }
  try {
    await visit(p,url+coffeeLink({...homeBreak(),station:stationIndex('지축')}))
    const data=await p.locator('#meet-data').evaluate(n=>JSON.parse(n.dataset.meet).current)
    if (data.week!=='2026-12-27') return
    assert.match(await p.locator('.cf-setup h1').innerText(),/약속 전 커피 사 올 수 있을까/)
    await tap(p,'later')
    assert.match(await p.locator('.rt-decision h2').innerText(),/빽다방/)
    await tap(p,'later')
    await tap(p,'ask')
    const button=p.locator(dialog+' [data-rt=copy]')
    const first=await copy(p,button)
    assert.match(first.msg,/메가커피[^]*더리터/)
    assert.doesNotMatch(first.msg,/빽다방/)
    await tap(p,'close')
    const home=p.locator('.rt-sent [data-local]')
    await at(60)
    assert.ok(await home.isHidden())
    await at(130)
    assert.ok(await home.isVisible())
    assert.match(await home.innerText(),/새 매장 제안[^]*00:50[^]*빽다방/)
    assert.equal(await p.locator('[data-cf=sent-route]:enabled').count(),1)
    await tap(p,'ask')
    const extra=p.locator(dialog+' [data-local]')
    assert.match(await extra.innerText(),/새 매장 제안[^]*빽다방/)
    const again=await copy(p,button)
    assert.equal(again.link,first.link)
    assert.match(again.msg,/더리터/)
    assert.doesNotMatch(again.msg,/빽다방|메가커피/)
    const revised=await copy(p,extra.locator('[data-rt=local-copy]'))
    assert.notEqual(revised.link,first.link)
    assert.match(revised.msg,/빽다방[^]*약속 00:10:30/)
    const question=readReply(data,new URL(revised.link).hash,start+130000)
    assert.equal(question.start,start)
    assert.equal(question.fixed,true)
    await at(180)
    assert.ok(await extra.locator('[data-rt=local-copy]').isDisabled())
    assert.ok(await extra.locator('[data-rt=local-walk]').isEnabled())
    await at(180.001)
    assert.ok(await extra.isHidden())
    assert.ok(await home.isHidden())
    assert.equal(await timer(p),null)
    await at(130)
    await visit(p,first.link)
    await p.locator(dialog).waitFor()
    assert.ok(await extra.isHidden())
    assert.equal(await p.locator(answer+':enabled').count(),1)
    assert.match(await p.locator(dialog+' [data-count]:not(.rt-done)').innerText(),/더리터/)
    assert.doesNotMatch(await p.locator(dialog).innerText(),/빽다방/)
  } finally {await p.context().close()}
}

async function passingDeadline(browser) {
  const p=await device(browser,390,844,true)
  try {
    await visit(p,url+coffeeLink(homeBreak()))
    if (await p.locator('#meet-data').evaluate(n=>JSON.parse(n.dataset.meet).current.week)!=='2026-12-27') return
    await tap(p,'later')
    await p.clock.fastForward(179000)
    await tap(p,'apply-delay')
    assert.equal(await p.locator('.cf-shift').innerText(),'')
    await tap(p,'here-route')
    await p.clock.fastForward(999)
    const row=p.locator('[data-decision-cutoff]')
    assert.match(await row.innerText(),/1초 미만/)
    await p.clock.fastForward(1)
    assert.match(await row.innerText(),/바로 출발/)
    assert.match(await p.locator(dialog).innerText(),/09:00 남음/)
    await p.clock.fastForward(1)
    assert.match(await p.locator('.rt-decision').innerText(),/AI 3위 안에선 시간이 부족[^]*4번 출발, 빽다방/)
    assert.match(await row.innerText(),/1분 59초 안에 출발/)
    assert.match(await p.locator(dialog).innerText(),/08:59 남음[^]*시간이 부족/)
    await tap(p,'close')
    await tap(p,'later')
    await tap(p,'later')
    assert.deepEqual(await questionShops(p),['4번 빽다방'])
    await p.clock.fastForward(540000)
    assert.match(await p.locator('.cf-setup h1').innerText(),/약속이 끝났어요/)
    assert.equal(await p.evaluate(()=>history.state.coffeeWait.end),start+720000)
    assert.equal(await timer(p),null)
  } finally {await p.context().close()}
}

async function preservedMeeting(browser) {
  const p=await device(browser,320,568),peer=await device(browser,390,844)
  const reload=async()=>{
    await p.reload()
    await p.waitForSelector('html[data-trip-ready] #cf-minutes',{state:'attached'})
  }
  const reset=async()=>{
    await setTime(p,0)
    await visit(p,url+coffeeLink(homeBreak()))
    await tap(p,'fixed-exit')
  }
  const wait=async t=>{
    await tap(p,'later')
    await setTime(p,t)
    await tap(p,'apply-delay')
  }
  try {
    await visit(p)
    const data=await p.locator('#meet-data').evaluate(el=>JSON.parse(el.dataset.meet).current)
    if (data.week!=='2026-12-27') return
    for (const [t,send,again] of [[119,119,false],[119,178,true],[120,178,false],[179,179,true],[179,182,true]]) {
      await reset()
      if (t===179) await wait(t)
      else {
        await setTime(p,t)
        await tap(p,'go')
        await tap(p,'recalculate')
      }
      assert.equal(await p.locator('#cf-minutes').inputValue(),'10')
      if (again) await reload()
      await setTime(p,send)
      await tap(p,'ask')
      const button=p.locator('[data-rt=copy]')
      if (send>180) {
        assert.ok(await button.isDisabled())
        assert.match(await p.locator(dialog).innerText(),/마감/)
        continue
      }
      const sent=await copy(p,button)
      assert.match(sent.msg,/메가커피[^]*00:01:30 전까지 답장[^]*약속 00:10:30/)
      const decoded=readReply(data,new URL(sent.link).hash,start+send*1000)
      assert.ok(decoded.fixed)
      assert.equal(decoded.start+decoded.plan.minutes*60000,start+720000)
      await setTime(peer,send)
      await visit(peer,sent.link)
      const picked=await copy(peer,peer.locator(answer).first())
      await visit(peer,picked.link)
      await peer.locator(go).tap()
      assert.equal((await timer(peer)).end,start+720000)
      await tap(peer,'stop')
    }
    // Keep the same cutoff in the home, map and confirmation while they stay open.
    await reset()
    await wait(179)
    const here=p.locator('[data-decision-cutoff]')
    assert.match(await here.innerText(),/1초/)
    assert.doesNotMatch(await p.locator('[data-cf=go]').innerText(),/6분 뒤/)
    await tap(p,'here-route')
    const change=async seconds=>{
      await setTime(p,seconds)
      await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
      assert.equal(await p.evaluate(()=>history.state.coffeeWait.end),start+720000)
    }
    await change(180)
    assert.match(await here.innerText(),/바로 출발/)
    assert.match(await p.locator(dialog).innerText(),/09:00 남음/)
    await tap(p,'route-start')
    assert.equal(await p.locator('[data-cf=original]').count(),1)
    await change(180.001)
    assert.equal(await p.locator('[data-cf=original]').count(),0)
    assert.match(await p.locator(dialog).innerText(),/08:59 남음|09:00 미만/)
    await tap(p,'close')
    assert.match(await p.locator('.rt-decision h2').innerText(),/메가커피 경복궁역점 출발 마감/)
    assert.equal(await p.locator('.rt-decision .rt-map').count(),0)
    await showRoutes(p)
    await p.locator('.rt-local [data-cf=here-route]').first().tap()
    assert.match(await p.locator(dialog).innerText(),/시간이 부족/)
    await tap(p,'close')
    await change(720)
    await reload()
    assert.match(await p.locator('.cf-setup h1').innerText(),/약속이 끝났어요/)
    assert.doesNotMatch(await p.locator('#cf-result').innerText(),/지금 출발|분까지 출발|분 뒤 가게 출발/)
    assert.equal(await timer(p),null)
    // A confirmed meeting can lose one proposal while the home page stays open.
    await setTime(p,0)
    await visit(p,url+coffeeLink(homeBreak()))
    await wait(179)
    assert.deepEqual(await questionShops(p),['1번 메가커피','4번 빽다방'])
    await setTime(p,180)
    await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
    assert.deepEqual(await questionShops(p),['4번 빽다방'])
    await tap(p,'ask')
    const late=await copy(p,p.locator('[data-rt=copy]'))
    assert.doesNotMatch(late.msg,/메가커피/)
    assert.match(late.msg,/4번 빽다방[^]*약속 00:10:30/)
    await tap(p,'close')
    await tap(p,'new-plan')
    assert.deepEqual(await questionShops(p),['1번 메가커피','4번 빽다방'])
    for (const t of [119,179,180,180.001]) {
      await reset()
      if (t===119) {
        await setTime(p,t)
        await tap(p,'go')
        await tap(p,'recalculate')
      } else await wait(179)
      await setTime(p,t)
      await reload()
      await tap(p,'go')
      if (t>180) {
        assert.equal(await timer(p),null)
        assert.equal(await p.locator('[data-cf=original]').count(),0)
        await tap(p,'fresh')
        assert.equal((await timer(p)).end,start+780001)
      } else {
        if (await p.locator('[data-cf=original]').count()) await tap(p,'original')
        assert.equal((await timer(p)).end,start+720000)
      }
      await tap(p,'stop')
    }
    await reset()
    await wait(179)
    await setTime(peer,182)
    await visit(peer,p.url())
    await tap(peer,'go')
    assert.equal((await timer(peer)).end,start+782000,'An ordinary address carries no deadline')
    await tap(peer,'stop')
    await setTime(p,182)
    await tap(p,'more')
    await reload()
    await tap(p,'go')
    assert.equal((await timer(p)).end,start+842000)
    await tap(p,'stop')
    await reset()
    await tap(p,'less')
    await setTime(p,9)
    await tap(p,'go')
    assert.equal(await timer(p),null,'Too little time even before the first 30 seconds')
    assert.match(await p.locator(dialog).innerText(),/10:51/)
    await tap(p,'close')
    await tap(p,'here-route')
    await tap(p,'route-start')
    assert.equal(await timer(p),null)
    assert.match(await p.locator(dialog).innerText(),/10:51/)
    await setTime(p,0)
    await visit(p)
    await tap(p,'usual')
    await tap(p,'fixed-exit')
    await reload()
    assert.equal(await p.locator('[data-cf=fixed-exit]').getAttribute('aria-pressed'),'false')
    await tap(p,'fixed-exit')
    await reload()
    assert.equal(await p.locator('[data-cf=fixed-exit]').getAttribute('aria-pressed'),'true')
    await tap(p,'fixed-exit')
    await tap(p,'less')
    await tap(p,'less')
    assert.match(await p.locator('.cf-shift').innerText(),/컴포즈/)
    await tap(p,'go')
    await tap(p,'close')
    await p.locator('#cf-resume').waitFor()
    for (const t of [0,600,901]) {
      await setTime(p,t)
      await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
      assert.equal(await p.locator('.cf-shift').innerText(),'')
      await reload()
      assert.equal(await p.locator('.cf-shift').innerText(),'')
    }
    await tap(p,'finish-plan')
    assert.match(await p.locator('.cf-shift').innerText(),/컴포즈/)
  } finally {
    await p.context().close()
    await peer.context().close()
  }
}

async function scopeAndAnswer(browser) {
  const host=await device(browser,390,844),guest=await device(browser,320,568)
  const scope=key=>host.locator('[data-rt=scope][data-fixed='+key+']')
  const pick=guest.locator(answer)
  const title=guest.locator('[data-rt=available]')
  const advance=async seconds=>{
    await setTime(guest,seconds)
    await guest.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
  }
  try {
    await visit(host)
    const data=await host.locator('#meet-data').evaluate(el=>JSON.parse(el.dataset.meet).current)
    if (data.week!=='2026-12-27') return
    for (const [name,exit,n,other,first,last,shop] of [
      ['군자','4',15,'6',120,240,'빽다방'],['경복궁','1',12,'4',60,180,'메가커피']
    ]) {
      const plan={...initialBreak(),station:stationIndex(name),exit,minutes:n}
      await setTime(host,0)
      await visit(host,url+coffeeLink(plan))
      await tap(host,'ask')
      assert.equal(await scope(true).count(),1,'Choose the scope before starting a question')
      assert.equal(await scope(false).getAttribute('aria-pressed'),'true')
      assert.match(await host.locator(dialog).innerText(),/질문 링크에 출구 범위와 마감[^]*주소창[^]*계산 조건/)
      await hitTarget(scope(true))
      await scope(true).tap()
      assert.equal(await scope(true).getAttribute('aria-pressed'),'true')
      assert.deepEqual(await host.locator('.rt-choice b').allTextContents(),[exit+'번 출구',exit+'번 출구'])
      await scope(false).press('Enter')
      assert.ok(await scope(false).evaluate(el=>el===document.activeElement))
      assert.deepEqual(await host.locator('.rt-choice b').allTextContents(),[exit+'번 출구',other+'번 출구'])
      await scope(true).tap()
      await tap(host,'close')
      assert.equal(await host.locator('[data-cf=fixed-exit]').getAttribute('aria-pressed'),'false')
      assert.deepEqual(await questionShops(host),
        [exit+'번 컴포즈커피',exit+'번 '+shop])
      await tap(host,'ask')
      const sent=await copy(host,host.locator('[data-rt=copy]'))
      assert.equal(sent.link,url+replyHash(data,plan,start,null,true))
      assert.match(sent.msg,new RegExp(exit+'번 컴포즈커피[^]*'+exit+'번 '+shop))
      assert.ok(!sent.msg.includes(other+'번 '))
      assert.ok(sent.msg.includes(exit+'번에서만'))
      assert.match(await host.locator(dialog).innerText(),/출구 고정/)
      assert.equal(await scope(false).count(),0)
      assert.equal((await copy(host,host.locator('[data-rt=copy]'))).link,sent.link)
      await setTime(guest,13)
      await visit(guest,sent.link)
      assert.equal(await pick.count(),2)
      assert.match(await guest.locator(dialog+' .cf-question').innerText(),/AI 답 5개[^]*2026-12-27/)
      assert.match(await title.innerText(),/2곳/)
      for (const i of [0,1,0]) {
        const change=await copy(guest,pick.nth(i))
        assert.equal(change.link,sent.link+'/pick/'+i)
        assert.deepEqual((await pick.allInnerTexts()).map(t=>t.includes('복사됨')),[i===0,i===1])
      }
      const reply=await copy(guest,pick.nth(1))
      assert.equal(reply.link,sent.link+'/pick/1')
      assert.ok(reply.msg.includes(shop))
      await visit(guest,reply.link)
      for (const [seconds,count,can] of [[13,2,true],[first-.001,2,true],[first,2,true],[first+.001,1,true],
        [last-.001,1,true],[last,1,true],[last+.001,0,false],[n*60,0,false]]) {
        await advance(seconds)
        assert.equal(await guest.locator(go).isEnabled(),can)
        assert.match(await title.innerText(),new RegExp('고른 .+ '+(can?'출발 가능':'마감')))
        assert.match(await guest.locator('[data-rt=departures]').innerText(),new RegExp('처음 2곳 중 '+count+'곳'))
        if (seconds===last) assert.equal(await guest.locator('[data-count] output').innerText(),'바로 출발')
        assert.equal(await timer(guest),null)
      }
      await setTime(guest,first+.001)
      await visit(guest,sent.link+'/pick/0')
      const retried=await copy(guest,guest.locator('[data-rt=retry]'))
      assert.equal(retried.link,sent.link)
      assert.ok(!retried.msg.includes('컴포즈커피') && retried.msg.includes(shop))
      await visit(guest,retried.link)
      assert.equal(await guest.locator(answer+':enabled').count(),1)
      await advance(last)
      assert.equal(await guest.locator(answer+':enabled').count(),0)
      assert.match(await title.innerText(),/마감/)
      assert.match(await guest.locator(dialog).innerText(),/새 약속 계산하기/)
      assert.doesNotMatch(await guest.locator(dialog).innerText(),/복사한 답장을/)
      await advance(n*60)
      assert.equal(await guest.locator(dialog+' [data-local]:visible').count(),0)
    }
    // Leave the tab visible. The next automatic tick must retire the last
    // departure even when a different shop was originally selected.
    for (const fixed of [true,false]) {
      const plan=homeBreak()
      const end=replyBoard(data,plan,null,fixed).options[1].wait*60
      await setTime(guest,end)
      await visit(guest,url+replyHash(data,plan,start,null,fixed)+'/pick/0')
      const detail=guest.locator('[data-rt=departures]')
      assert.match(await detail.innerText(),/1곳 출발 가능/)
      await setTime(guest,end+.001)
      await detail.filter({hasText:'0곳 출발 가능'}).waitFor({timeout:2500})
      assert.ok(await guest.locator(go).isDisabled())
    }
    await guest.setViewportSize({width:568,height:320})
    await setTime(guest,120)
    const question=url+replyHash(data,homeBreak(),start)
    for (const id of [0,1]) {
      await visit(guest,question+'/pick/'+id)
      const buttons=guest.locator(dialog+' .rt-agree button')
      await buttons.first().waitFor()
      assert.ok(await buttons.evaluateAll(async ns=>{
        await document.fonts.ready
        return ns.length===2 && ns.every(b=>{
          const r=b.getBoundingClientRect()
          return r.bottom<=b.closest('dialog').getBoundingClientRect().bottom &&
            b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))
        })
      }),'Keep the alternative at the meeting exit within reach in landscape')
    }
    const here={...initialBreak(),station:stationIndex('구산'),exit:'3',minutes:10}
    await visit(host,url+coffeeLink(here))
    assert.match(await host.locator('[data-cf=ask]').innerText(),/친구에게 묻기[^]*지금, 3번 출구$/)
    assert.deepEqual(await questionShops(host),['3번 컴포즈커피','3번 메가커피'])
    await tap(host,'ask')
    assert.equal(await scope(false).getAttribute('aria-pressed'),'true')
    const ordinary=await copy(host,host.locator('[data-rt=copy]'))
    assert.equal(ordinary.link,url+replyHash(data,here,start,null,false))
    assert.doesNotMatch(ordinary.msg,/3번에서만/)
    assert.match(ordinary.msg,/3번 컴포즈커피[^]*3번 메가커피/)
    await visit(host,url+coffeeLink({...initialBreak(),minutes:9}))
    await tap(host,'ask')
    await scope(true).tap()
    assert.ok(await host.locator('[data-rt=copy]').isDisabled())
    assert.match(await host.locator('[data-rt=limit]').innerText(),/기다릴 시간/)
    await scope(false).tap()
    assert.ok(await host.locator('[data-rt=copy]').isEnabled())
  } finally {
    await host.context().close()
    await guest.context().close()
  }
}

async function fixedAnswer(browser) {
  const p=await device(browser,320,568)
  const friend=await device(browser,568,320)
  const scope=async (page,value='false')=>{
    assert.equal(await page.locator('[data-cf=fixed-exit]').getAttribute('aria-pressed'),value)
    if (value==='false') assert.doesNotMatch(await page.locator('#cf-result').innerText(),/4번 출발/)
  }
  try {
    await visit(p)
    if (await p.locator('#meet-data').evaluate(n=>JSON.parse(n.dataset.meet).current.week)!=='2026-12-27') return
    await tap(p,'fixed-exit')
    await scope(p)
    const old=p.url()
    await p.locator('#rt-delay').selectOption('3')
    const input=p.locator('#cf-minutes')
    await input.fill('37')
    await input.press('Escape')
    assert.equal(p.url(),old)
    await scope(p)
    await tap(p,'reversals')
    assert.match(await p.locator('#cf-dialog-name').innerText(),/3분/)
    assert.equal(await p.locator(dialog+' .rt-votes th').nth(3).innerText(),'3분 뒤')
    await tap(p,'close')
    await tap(p,'later')
    await tap(p,'ask')
    const question=await copy(p,p.locator('[data-rt=copy]'))
    assert.match(question.link,/\/fixed\//)
    await tap(p,'close')
    await setTime(friend,30)
    await visit(friend,question.link)
    await scope(friend)
    const reply=await copy(friend,friend.locator(answer).nth(1))
    assert.equal(reply.link,question.link+'/pick/1')
    await setTime(p,120)
    await p.goto(reply.link)
    await p.locator(go).waitFor()
    await scope(p)
    await p.locator(go).tap()
    await p.locator('#cf-ticking').waitFor()
    await p.keyboard.press('Escape')
    await p.waitForSelector('#cf-resume:focus')
    for (const load of ['closed','reload','home']) {
      if (load==='reload') await p.reload()
      if (load==='home') await visit(p)
      await p.locator('#cf-resume').waitFor()
      await scope(p)
      assert.doesNotMatch(await p.locator('#cf-result').innerText(),/지금|답이 |대기 [0-9]|4번 출발/)
      const t=await timer(p)
      assert.deepEqual([t.plan.exit,t.store,t.end],['1',35,start+720000])
    }
    await tap(p,'resume')
    await setTime(p,719.999)
    await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
    assert.equal(await p.locator('#cf-ticking').innerText(),'00:01')
    await tap(p,'close')
    await setTime(p,720)
    await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
    assert.match(await p.locator('#cf-resume').innerText(),/약속 시각이 됐어요 00:00/)
    await scope(p)
    assert.doesNotMatch(await p.locator('#cf-result').innerText(),/지금|답이 |대기 [0-9]|4번 출발/)
    assert.doesNotMatch(await p.locator('#cf-result').innerText(),/진행 중인/)
    await setTime(p,720.001)
    await tap(p,'resume')
    assert.equal(await p.locator('#cf-ticking').innerText(),'00:00')
    await tap(p,'close')
    await setTime(p,1020)
    await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
    const ended=async()=>{
      await p.locator('html[data-trip-ready]').waitFor({state:'attached'})
      await scope(p)
      assert.match(await p.locator('#cf-result').innerText(),/약속이 끝났어요[^]*메가커피[^]*00:10:30/)
      assert.equal(await p.locator('[data-cf=ask],[data-cf=go]').count(),0)
    }
    await ended()
    assert.equal(await timer(p),null)
    await p.reload()
    await ended()
    assert.equal(await timer(p),null)
    // Even the same store and exit can belong to a different appointment.
    const other=await p.context().newPage()
    for (const route of [coffeeLink(initialBreak()),coffeeLink(homeBreak(),35)]) {
      await setTime(other,1022)
      await visit(other,url+route)
      await tap(other,'go')
      await p.locator('#cf-resume').waitFor()
      await ended()
      await p.reload()
      await p.locator('#cf-resume').waitFor()
      await ended()
      await setTime(other,1025)
      await tap(other,'stop')
      await p.locator('#cf-resume').waitFor({state:'detached'})
      await ended()
      await p.reload()
      await ended()
    }
    await visit(other,url+coffeeLink(initialBreak()))
    await tap(other,'go')
    await p.locator('#cf-resume').waitFor()
    const running=await timer(other)
    assert.ok(running)
    await tap(p,'finish-plan')
    assert.deepEqual(await timer(other),running)
    await tap(other,'stop')
    await p.locator('#cf-resume').waitFor({state:'detached'})
    await p.reload()
    await p.locator('.rt-decision').waitFor()
    assert.equal(await timer(p),null)
    await scope(p)
    await tap(p,'fixed-exit')
    await scope(p,'true')
    assert.equal(await timer(friend),null)
  } finally {
    await Promise.all([friend.context().close(),p.context().close()])
  }
}

// The reason the original walk is too long can add a line above both
// alternatives. Check the first view before a tap can scroll a button in.
async function shortAnswer(browser) {
  const friend=await device(browser,568,320)
  const sender=await device(browser,568,320)
  try {
    await visit(friend)
    const data=await friend.locator('#meet-data').evaluate(n=>JSON.parse(n.dataset.meet).current)
    if (data.week!=='2026-12-27') return
    const question=url+replyHash(data,initialBreak(),start)
    await setTime(friend,13)
    await visit(friend,question)
    const reply=await copy(friend,friend.locator(answer).last())
    assert.equal(reply.link,question+'/pick/1')
    await setTime(sender,30)
    await visit(sender,reply.link)
    await sender.evaluate(()=>document.fonts.ready)
    assert.match(await sender.locator(dialog+' [data-local]').innerText(),/같은 지점은 왕복 17분[^]*더리터/)
    const walk=sender.locator('[data-rt=local-walk]')
    const ask=sender.locator('[data-rt=local-copy]')
    for (const button of [walk,ask]) assert.ok(await button.evaluate(el=>{
      const r=el.getBoundingClientRect(),box=el.closest('dialog').getBoundingClientRect()
      return r.width>=44 && r.height>=44 && r.top>=box.top && r.bottom<=Math.min(innerHeight,box.bottom) &&
        el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))
    }),'Both actions must fit above the bottom of the dialog')
    const next=await copy(sender,ask)
    const revised=readReply(data,new URL(next.link).hash,start+30000)
    assert.equal(revised.start,start)
    assert.ok(revised.fixed && revised.options.every(o=>o.exit==='4'))
    await walk.tap()
    assert.match(await sender.locator(dialog).innerText(),/4번 출구[^]*더리터/)
    assert.equal(await timer(sender),null)
  } finally {
    await friend.context().close()
    await sender.context().close()
  }
}

async function atExit(browser) {
  const sender=await device(browser,390,844)
  const friend=await device(browser,320,568)
  const place=(name,exit,minutes)=>url+coffeeLink({...initialBreak(),station:stationIndex(name),exit,minutes})
  const local=dialog+' [data-local]'
  const press=(p,key)=>p.locator('[data-rt="'+key+'"]:visible').first().tap()
  const active=(p)=>p.locator(local+' .rt-local-choice')
  try {
    await visit(sender,place('경복궁','1',12))
    const data=await sender.locator('#meet-data').evaluate(el=>JSON.parse(el.dataset.meet).current)
    if (data.week!=='2026-12-27') return
    await boundaries(sender,friend,data,place)
    await setTime(sender,0)
    await visit(sender,place('경복궁','1',12))
    await sender.evaluate(()=>{document.documentElement.style.fontSize='200%'})
    await layout(sender,'.coffee')
    await showCandidates(sender)
    await layout(sender,'.coffee')
    await sender.locator('.rt-alternatives>summary').tap()
    const preview=sender.locator('[data-cf=later]')
    for (const [width,height] of [[320,568],[568,320],[390,844]]) {
      await sender.setViewportSize({width,height})
      await preview.press('Enter')
      await preview.press('Enter')
      assert.ok(await sender.locator('.rt-tools [data-wait="0"][aria-pressed=true]').evaluate(n=>{
        const rect=n.getBoundingClientRect()
        return n===document.activeElement && rect.top>=5 && rect.bottom<=innerHeight-5
      }),width+'px must include the full focus outline after returning from the preview')
    }
    await sender.evaluate(()=>{document.documentElement.style.fontSize=''})
    const delay=sender.locator('#rt-delay')
    await sender.locator('[data-cf=later]').press('Enter')
    assert.equal(await delay.count(),1,'The preview must support a different number of minutes')
    for (const [minutes,word] of [[1,/컴포즈커피[^]*바로 출발/],[3,/메가커피[^]*바로 출발/],[4,/부족/]]) {
      await delay.selectOption(String(minutes))
      await showRoutes(sender)
      assert.match(await sender.locator('.rt-local').innerText(),word)
      assert.equal(await sender.locator('#cf-minutes').inputValue(),'12')
      assert.equal(await timer(sender),null)
    }
    await tap(sender,'later')
    await tap(sender,'ask')
    await setTime(sender,61)
    await press(sender,'copy')
    assert.equal(await sender.evaluate(()=>window.savedCopy),undefined)
    await tap(sender,'adjust-time')
    assert.ok(await sender.locator('#cf-minutes').evaluate(n=>n===document.activeElement))
    await setTime(sender,0)
    await visit(sender,place('경복궁','1',12))
    await tap(sender,'ask')
    const {link}=await copy(sender,sender.locator('[data-rt=copy]'))
    const initial=readReply(data,new URL(link).hash,start)
    assert.deepEqual(initial.options.map(o=>[o.exit,o.need]),[['1',11],['4',7]])
    await tap(sender,'close')
    await setTime(sender,120)
    await sender.reload()
    const sent=sender.locator('.rt-sent [data-local]')
    await sent.locator('[data-shop]').first().waitFor()
    assert.match(await sent.innerText(),/1번 출구[^]*빽다방[^]*메가커피/)
    const another=await copy(sender,sent.locator('[data-rt=local-copy]').last())
    assert.equal(await sender.locator('.rt-sent [data-cf=ask]').innerText(),'처음 질문 다시 보기')
    await sender.locator('[data-rt=reopen]').tap()
    const again=await copy(sender,sender.locator('[data-rt=copy]'))
    assert.equal(again.link,another.link)
    await tap(sender,'close')
    await tap(sender,'ask')
    assert.equal((await copy(sender,sender.locator('[data-rt=copy]'))).link,link)
    await tap(sender,'close')
    await setTime(friend,120)
    await visit(friend,link)
    assert.equal(await friend.locator(answer+':enabled').count(),1)
    assert.equal(await active(friend).count(),2)
    assert.equal(await friend.locator('[data-rt=local-walk]').count(),0)
    await copy(friend,friend.locator(answer+':enabled').first())
    assert.match(await friend.locator(dialog+' [data-local] strong').innerText(),/사 올 사람이 1번/)
    const offers=await active(friend).locator('[data-rt=local-copy]').allTextContents()
    assert.deepEqual(offers,['빽다방 새 제안 복사','메가커피 새 제안 복사'])
    const counter=await copy(friend,active(friend).last().locator('[data-rt=local-copy]'))
    assert.doesNotMatch(await friend.locator(dialog).innerText(),/답장 복사됨/)
    assert.match(counter.msg,/1번[^]*메가커피 경복궁역점/)
    assert.equal(await timer(friend),null)
    await visit(sender,counter.link)
    assert.match(counter.link,/\/pick\/0$/)
    assert.doesNotMatch(counter.msg,/빽다방|다시 물어볼게/)
    assert.match(counter.msg,/제안[^]*메가커피[^]*출발/)
    assert.equal(await sender.locator(dialog+' [data-mode=answer]').count(),1)
    assert.equal(await sender.locator(answer).count(),0)
    assert.match(await sender.locator(dialog+' [data-count]').first().innerText(),/1번[^]*메가커피[^]*01:00/)
    const counterPlan=readReply(data,new URL(counter.link).hash.split('/pick/')[0],start+120000)
    assert.equal(counterPlan.start,initial.start)
    assert.equal(counterPlan.fixed,true)
    assert.ok(counterPlan.offer)
    assert.equal(counterPlan.options.length,1)
    assert.match(await sender.locator('#cf-dialog-name').innerText(),/제안/)
    assert.doesNotMatch(await sender.locator(dialog).innerText(),/처음 2곳|친구가 골랐어요|빽다방/)
    const legacy=replyHash(data,initial.plan,initial.start,counterPlan.store,true)
    await visit(friend,url+legacy+'/pick/0')
    assert.doesNotMatch(await friend.locator(dialog).innerText(),/처음 2곳|친구가 골랐어요/)
    assert.equal(await friend.locator(go).count(),1)
    assert.equal(await sender.locator('[data-cf=fixed-exit]').getAttribute('aria-pressed'),'false')
    await setTime(sender,125)
    await sender.locator(go).tap()
    const confirmed=await timer(sender)
    assert.deepEqual([confirmed.plan.exit,confirmed.store,confirmed.end],['1',counterPlan.options[0].store,start+720000])
    assert.equal(await sender.locator('[data-cf=fixed-exit]').getAttribute('aria-pressed'),'false')
    assert.equal(await timer(friend),null)
    await tap(sender,'stop')
    await setTime(sender,120)
    await visit(sender,link+'/pick/0')
    assert.ok(await sender.locator(go).isDisabled())
    assert.match(await sender.locator(local).innerText(),/새 매장 제안[^]*01:00[^]*메가커피/)
    assert.match(await active(sender).innerText(),/빽다방 경복궁역점도 함께 질문/)
    const revised=await copy(sender,active(sender).locator('[data-rt=local-copy]'))
    assert.match(revised.msg,/메가커피 경복궁역점[^]*빽다방 경복궁역점/)
    const request=readReply(data,new URL(revised.link).hash,start+120000)
    assert.equal(request.start,initial.start)
    assert.deepEqual(request.plan,initial.plan)
    assert.ok(request.fixed && request.options.every(o=>o.exit==='1'))
    assert.match(branchName(request.options[0]),/메가커피/)
    assert.equal(sender.url(),link+'/pick/0')
    assert.equal(await timer(sender),null)
    await visit(friend,revised.link)
    assert.equal(await friend.locator('[data-cf=fixed-exit]').getAttribute('aria-pressed'),'false')
    assert.deepEqual(await friend.locator('[data-count] output').allTextContents(),['01:00','01:00'])
    await visit(friend,link+'/pick/1')
    assert.equal(await friend.locator('[data-cf=fixed-exit]').getAttribute('aria-pressed'),'true')
    await friend.evaluate(()=>document.fonts.ready)
    const visibleChoice=await friend.locator('[data-rt=local-walk]').evaluate(n=>
      n.getBoundingClientRect().bottom<=n.closest('dialog').getBoundingClientRect().bottom)
    assert.ok(visibleChoice,'The same branch at the current exit should be reachable on the first screen')
    await visit(sender,link+'/pick/1')
    assert.match(await sender.locator(dialog+' [data-count]').innerText(),/4번[^]*빽다방[^]*7분[^]*03:00/)
    assert.match(await sender.locator(local).innerText(),/같은 지점[^]*01:00[^]*빽다방[^]*9분/)
    await press(sender,'local-walk')
    assert.match(await sender.locator(dialog).innerText(),/1번 출구[^]*124m/)
    await tap(sender,'route-start')
    await sender.locator('#cf-ticking').waitFor()
    const walk=await timer(sender)
    assert.deepEqual([walk.plan.exit,walk.store,walk.end,walk.turn],['1',initial.options[1].store,start+720000,start+480000])
    assert.equal(await sender.locator('[data-cf=fixed-exit]').getAttribute('aria-pressed'),'false')
    await tap(sender,'stop')
    await visit(sender,link+'/pick/0')
    await press(sender,'local-walk')
    await setTime(sender,180.001)
    await sender.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
    assert.ok(await sender.locator('[data-cf=route-start]').isDisabled())
    assert.equal(await timer(sender),null)
    await visit(sender,link+'/pick/1')
    assert.match(await sender.locator(local).innerText(),/같은 지점은 왕복 9분이라 늦어요/)
    assert.equal(await active(sender).count(),0)
    assert.ok(await sender.locator(go).isEnabled())
    await setTime(sender,120)
    for (const [name,exit,original,reason,shop] of [
      ['낙성대','6','관악인헌점','같은 브랜드, 다른 지점','낙성대역점'],
      ['신림','4','신림역사거리점','같은 지점은 왕복 11분이라 늦어요','신림역2호점']
    ]) {
      const p={...initialBreak(),station:stationIndex(name),exit,minutes:12}
      if (name==='낙성대') {
        await visit(sender,url+replyHash(data,p,start)+'/pick/0')
        assert.match(await sender.locator(local).innerText(),/새 매장 제안[^]*빽다방/)
      }
      await visit(sender,url+replyHash(data,p,start)+'/pick/1')
      assert.ok((await sender.locator(dialog+' [data-count]').innerText()).includes(original))
      const text=await sender.locator(local).innerText()
      assert.ok(text.includes(reason) && text.includes(shop),text)
      assert.equal(await active(sender).count(),1)
      assert.equal(await timer(sender),null)
    }
    await visit(friend,revised.link)
    assert.equal(await available(friend,300,request.options),0)
    await setTime(sender,0)
    for (const [name,exit,first,last] of [['공릉','4','메가커피','더벤티'],['건대입구','4','컴포즈커피',null],['길동','1','컴포즈커피','빽다방']]) {
      await visit(sender,place(name,exit,10))
      assert.ok((await sender.locator('.rt-decision h2').innerText()).includes(first))
      await tap(sender,'later')
      if (last) assert.ok((await sender.locator('.rt-decision h2').innerText()).includes(last))
      else assert.match(await sender.locator('.rt-decision h2').innerText(),/부족/)
      await layout(sender,'.coffee')
    }
    await visit(sender,place('강남구청','3-1',9))
    await showRoutes(sender)
    assert.match(await sender.locator('.rt-local').innerText(),/3-1번[^]*바로 출발/)
    await tap(sender,'less')
    assert.match(await sender.locator('.cf-outcome').innerText(),/1분 부족/)
    await visit(sender,place('강남','8',10))
    assert.match(await sender.locator('.cf-empty').innerText(),/확인하지 못했/)
    assert.equal(await sender.locator('[data-cf=go]').count(),0)
  } finally {
    await Promise.all([friend.context().close(),sender.context().close()])
  }
}

async function exercise(browser,engine,width,height) {
  const sender=await device(browser,width,height)
  const friend=await device(browser,width,height)
  try {
    await setTime(sender,-30)
    await visit(sender,url+coffeeLink(initialBreak()))
    const data=await sender.locator('#meet-data').evaluate(el=>JSON.parse(el.dataset.meet).current)
    const plan=initialBreak(),options=replyBoard(data,plan).options
    const dated=data.week==='2026-12-27'
    if (dated) {
      await tap(sender,'station')
      await sender.locator('#cf-search').fill('경복궁')
      await sender.locator('[data-cf=door][data-exit="1"]').tap()
      await sender.locator('#cf-minutes').fill('12')
      const here=sender.locator('.rt-local')
      await showRoutes(sender)
      assert.equal(await here.count(),1,'Show the actual exit before the two suggested routes')
      assert.match(await here.innerText(),/컴포즈커피[^]*1분까지 출발[^]*답장 1분 초과[^]*메가커피[^]*3분까지 출발[^]*3분 넘으면/)
      assert.match(await here.innerText(),/4번[^]*빽다방[^]*5분/)
      assert.match(await here.locator('.rt-stop button').nth(1).getAttribute('aria-label'),/답이 2분 뒤면/)
      assert.deepEqual(await questionShops(sender),['1번 컴포즈커피','4번 빽다방'])
      assert.match(await here.innerText(),/AI 5곳 중 4곳 1위[^]*AI 5곳 중 1곳 1위/)
      await tap(sender,'other-route')
      assert.match(await sender.locator(dialog).innerText(),/4번[^]*같은 매장까지 1번은 9분[^]*출구 간 이동은 별도/)
      await tap(sender,'close')
      assert.match(await sender.locator('[data-cf=exit]').innerText(),/1번/)
      await tap(sender,'later')
      assert.ok((await sender.locator('#rt-delay').boundingBox()).height>=44)
      await showRoutes(sender)
      assert.match(await here.innerText(),/4번[^]*빽다방[^]*3분/)
      assert.match(await here.innerText(),/1번[^]*메가커피[^]*9분/)
      await tap(sender,'here-route')
      assert.match(await sender.locator(dialog).innerText(),/1번 출구[^]*145m[^]*메가커피/)
      await tap(sender,'close')
      assert.equal(await timer(sender),null)
      await visit(sender,url+coffeeLink(initialBreak()))
      assert.deepEqual(options.map(o=>[o.exit,o.need,o.wait]),[['4',9,1],['8',7,3]])
      await tap(sender,'reversals')
      assert.match(await sender.locator(dialog).innerText(),/메가커피[^]*출구가[^]*컴포즈커피[^]*더 많아요/)
      await tap(sender,'close')
      assert.equal(await sender.locator('.rt-from[data-later]:visible').count(),0)
      assert.match(await sender.locator('.rt-basis').innerText(),/주문 3분 기준, 영업과 대기 줄/)
      await tap(sender,'later')
      await showCandidates(sender)
      assert.equal(await sender.locator('.rt-from:visible').innerText(),'같은 매장, 4번에선 17분')
      assert.deepEqual(await sender.locator('.rt-wait:visible strong').allTextContents(),['1분 부족','1분'])
      assert.match(await sender.locator('.rt-wait:visible').last().innerText(),/여유/)
      assert.match(await sender.locator('[data-cf=later-walk]').innerText(),/8번 출발, 컴포즈커피 길 보기[^]*1분 여유, 왕복 7분, 출구 간 이동 제외/)
      const alternative=sender.locator('.rt-else')
      for (const size of ['100%','200%']) {
        await sender.evaluate(size=>{document.documentElement.style.fontSize=size},size)
        const space=await alternative.evaluate(button=>{
          const b=button.getBoundingClientRect(),note=button.querySelector('small').getBoundingClientRect()
          return Math.min(note.left-b.left,b.right-note.right,b.left,innerWidth-b.right)
        })
        assert.ok(space>=8,'Keep the alternate exit and its time inside the border at '+size)
        await layout(sender,'.rt-board')
      }
      await sender.evaluate(()=>{document.documentElement.style.fontSize=''})
      assert.equal(await sender.locator('#cf-details').isVisible(),false)
      assert.match(await sender.locator('[data-cf=apply-delay]').innerText(),/남은 8분/)
      await tap(sender,'apply-delay')
      assert.equal(await sender.locator('#cf-minutes').inputValue(),'8')
      const why=sender.locator('#cf-details [data-cf-panel=why]')
      assert.ok(await why.evaluate(el=>el.open))
      await why.locator('[data-cf-panel=reply]>summary').tap()
      const google=sender.locator('#cf-service option').filter({hasText:'Google AI Overviews'})
      await sender.locator('#cf-service').selectOption(await google.getAttribute('value'))
      const answerView=why.locator('[data-cf-answer]:visible')
      assert.match(await answerView.innerText(),/더리터[^]*9분[^]*1분 부족/)
      assert.equal(await answerView.locator('[data-cf=choose]').count(),0)
      await visit(sender,url+coffeeLink(initialBreak()))
      await tap(sender,'later')
      await tap(sender,'later')
      assert.equal(await sender.locator('#cf-minutes').inputValue(),'10')
      assert.ok(await sender.locator('#cf-details').isVisible())
      await tap(sender,'later')
      for (const target of ['later-walk','drawing','name']) {
        if (target==='later-walk') await tap(sender,target)
        else if (target==='name') {
          await showCandidates(sender)
          await sender.locator('[data-cf=reply-route]').last().tap()
        }
        else {
          await showCandidates(sender)
          const cup=sender.locator('.rt-drawing').last()
          await cup.scrollIntoViewIfNeeded()
          const pos=await cup.boundingBox()
          await sender.touchscreen.tap(pos.x+pos.width/2,pos.y+pos.height/2)
        }
        assert.match(await sender.locator(dialog).innerText(),/남은 8분 중 왕복 7분[^]*1분 여유[^]*출구 간 이동[^]*8번[^]*59m/)
        await tap(sender,'close')
      }
      await tap(sender,'later-walk')
      const routeStart=sender.locator('[data-cf=route-start]')
      assert.match(await sender.locator(dialog).innerText(),/같은 매장까지 4번은 17분/)
      assert.match(await routeStart.innerText(),/5분 뒤 가게에서 출발[^]*알림 없이/)
      await hitTarget(routeStart)
      await routeStart.tap()
      assert.equal(await timer(sender),null)
      assert.match(await sender.locator(dialog).innerText(),/약속 시각이 맞나요[^]*지금부터 8분 재기/)
      await tap(sender,'fresh')
      await sender.locator('#cf-ticking').waitFor()
      const projected=await timer(sender)
      assert.equal(projected.plan.exit,'8')
      assert.equal(projected.plan.minutes,8)
      assert.equal(projected.store,options[1].store)
      await tap(sender,'stop')
      if (width===390) {
        // Time spent with the directions open must not silently buy a new window.
        for (const elapsed of [121,180,181]) {
          await setTime(sender,0)
          await visit(sender,url+coffeeLink(initialBreak()))
          await tap(sender,'later')
          await tap(sender,'later-walk')
          await setTime(sender,elapsed)
          await routeStart.tap()
          if (elapsed>=180) {
            assert.match(await sender.locator(dialog).innerText(),/약속 시각이 맞나요/)
            assert.equal(await timer(sender),null)
            if (elapsed===181) {
              assert.equal(await sender.locator('[data-cf=original]').count(),0)
              await tap(sender,'close')
              continue
            }
            await tap(sender,'original')
          }
          await sender.locator('#cf-ticking').waitFor()
          const walk=await timer(sender)
          assert.equal(walk.end,start+600000)
          assert.equal(walk.turn,start+420000)
          assert.equal(walk.plan.exit,'8')
          await tap(sender,'stop')
        }
        await setTime(sender,0)
        await visit(sender,url+coffeeLink(initialBreak()))
        await showCandidates(sender)
        await sender.locator('[data-cf=reply-route]').last().tap()
        await setTime(sender,31)
        await routeStart.tap()
        assert.match(await sender.locator(dialog).innerText(),/약속 시각이 맞나요/)
        assert.equal(await timer(sender),null)
        await tap(sender,'close')
        await setTime(sender,-30)
      }
      await visit(sender,url+coffeeLink(initialBreak()))
      await tap(sender,'later')
      await tap(sender,'fixed-exit')
      await showCandidates(sender)
      assert.deepEqual(await sender.locator('.rt-wait:visible strong').allTextContents(),['1분 부족'])
      assert.ok(await sender.locator('[data-cf=later-walk]').isDisabled())
      await tap(sender,'exit')
      assert.match(await sender.locator(dialog).innerText(),/2분 뒤, 8분 기준/)
      const door=n=>sender.locator('[data-cf=door][data-exit="'+n+'"]')
      assert.equal(await door(4).locator('[data-fits]').getAttribute('data-fits'),'false')
      await door(1).tap()
      assert.match(await sender.locator('.rt-short').innerText(),/8분 남음[^]*11분, 3분 부족/)
      assert.equal(await sender.locator('[data-cf=fixed-exit]').getAttribute('aria-pressed'),'false')
      if (width===320) {
        await tap(sender,'station')
        await sender.locator('#cf-search').fill('동대문역사')
        await door(5).tap()
        await sender.locator('#cf-minutes').fill('12')
        assert.equal(await sender.locator('[data-cf=fixed-exit]').getAttribute('aria-pressed'),'false')
        assert.match(await sender.locator('.rt-switch').innerText(),/10분 남음/)
        await showCandidates(sender)
        assert.match(await sender.locator('.rt-wait:visible').first().innerText(),/1분[^]*여유/)
        const station=sender.locator('[data-cf=station]').first()
        await station.evaluate(el=>{el.style.fontSize=parseFloat(getComputedStyle(el).fontSize)*1.5+'px'})
        const box=await station.boundingBox()
        assert.ok(box.width>250 && box.height<92)
        await tap(sender,'station')
        await sender.locator('#cf-search').fill('당산')
        await sender.locator('[data-cf=door][data-exit="4"]').tap()
        await sender.locator('#cf-minutes').fill('10')
      } else {
        await tap(sender,'exit')
        await door(4).tap()
      }
      await tap(sender,'fixed-exit')
      assert.equal(await sender.locator('[data-wait="2"]').getAttribute('aria-pressed'),'true')
      assert.equal(await sender.locator('[data-cf=later]').getAttribute('data-wait'),'0')
      await sender.locator('#cf-minutes').fill('11')
      await showCandidates(sender)
      assert.deepEqual(await sender.locator('.rt-wait:visible strong').allTextContents(),['바로 출발','2분'])
      await sender.locator('#cf-minutes').fill('10')
      await tap(sender,'later')
      assert.equal(await sender.evaluate(()=>window.savedCopy),undefined)
      assert.equal(await timer(sender),null)
      await tap(sender,'fixed-exit')
      await sender.reload()
      await sender.locator('html[data-trip-ready] .rt-decision').waitFor()
      await showCandidates(sender)
      assert.equal(await sender.locator('.rt-option').count(),1)
      await sender.locator('#cf-minutes').fill('8')
      assert.equal(await sender.locator('[data-cf=detour]').count(),0)
      await tap(sender,'fixed-exit')
      assert.equal(await sender.locator('[data-cf=detour]').count(),1)
      await sender.locator('#cf-minutes').fill('10')
      await showRoutes(sender)
      const reverse=sender.locator('[data-cf=reversals]')
      await hitTarget(reverse)
      await reverse.tap()
      const text=await sender.locator(dialog).innerText()
      const breakdown=sender.locator(dialog+' .rt-votes')
      assert.match(await breakdown.locator('summary').innerText(),/답 5개의 1위 표는 4 대 1/)
      assert.equal(await breakdown.evaluate(n=>n.open),true)
      assert.match(await breakdown.innerText(),/답 5개만[^]*네이버 AI탭/)
      await breakdown.locator('summary').tap()
      assert.equal(await breakdown.evaluate(n=>n.open),false)
      assert.deepEqual(await sender.locator('.rt-reach-row b').allTextContents(),['458곳','104곳'])
      const bars=await sender.locator('.rt-rail rect').evaluateAll(rows=>rows.map(x=>x.getBoundingClientRect().width))
      assert.ok(bars[0]>0 && Math.abs(bars[1]/bars[0]-104/458)<0.01)
      for (const phrase of ['길동','1번','컴포즈커피','빽다방','1위','2분']) assert.ok(text.includes(phrase),phrase)
      assert.match(text,/150m[^]*75m/)
      const votes=sender.locator(dialog+' .rt-votes')
      await votes.locator('summary').tap()
      assert.deepEqual(await votes.locator('tbody td').allTextContents(),['4표','186곳','45곳','1표','328곳','66곳'])
      await layout(sender,dialog)
      await votes.locator('summary').tap()
      await tap(sender,'flip')
      assert.match(await sender.locator('[data-cf=station]').first().innerText(),/길동역/)
      assert.match(await sender.locator('[data-cf=exit]').first().innerText(),/1번/)
      assert.equal(await sender.locator('#cf-minutes').inputValue(),'8')
      assert.match(await sender.locator('.rt-decision h2').innerText(),/빽다방\s+길동역점/)
      await sender.locator('.rt-decision [data-cf=sample]').tap()
      assert.match(await sender.locator(dialog+' .rt-denominator>p').first().innerText(),/빽다방[^]*[23]위/)
      await tap(sender,'close')
      assert.equal(await sender.locator('[data-cf=fixed-exit]').getAttribute('aria-pressed'),'false')
      assert.deepEqual([...new Set(await sender.locator('.rt-exit').allTextContents())],['1번'])
      await tap(sender,'fixed-exit')
      await visit(sender,url+coffeeLink(initialBreak()))
      await tap(sender,'later')
      await tap(sender,'station')
      await sender.locator('#cf-search').fill('길동')
      assert.match(await door(1).innerText(),/빽다방/)
      await door(1).tap()
      assert.match(await sender.locator('.rt-decision h2').innerText(),/빽다방/)
      await showCandidates(sender)
      assert.match(await sender.locator('.rt-shop:visible').first().innerText(),/컴포즈커피/)
      await tap(sender,'later')
      assert.match(await sender.locator('.rt-decision h2').innerText(),/컴포즈커피/)
      assert.ok(!new URL(sender.url()).hash.includes('~'))
      await visit(sender,url+coffeeLink(initialBreak()))
      await sender.locator('#cf-minutes').fill('11')
      await tap(sender,'later')
      await showCandidates(sender)
      assert.match(await sender.locator('[data-cf=later-walk]').innerText(),/8번/)
      await tap(sender,'later')
      if (width===320) {
        await tap(sender,'fixed-exit')
        await tap(sender,'later')
        await tap(sender,'reversals')
        const palace=sender.locator('.rt-reverse').filter({hasText:'경복궁역 3번'})
        if (!(await palace.evaluate(el=>el.open))) await palace.locator('summary').tap()
        await palace.locator('[data-cf=flip]').tap()
        assert.equal(await sender.locator('#cf-minutes').inputValue(),'9')
        assert.equal(await sender.locator('[data-cf=fixed-exit]').getAttribute('aria-pressed'),'false')
        assert.deepEqual([...new Set(await sender.locator('.rt-exit').allTextContents())],['3번'])
        assert.match(await sender.locator('[data-cf=later]').innerText(),/2분 더/)
        await visit(sender,url+coffeeLink(initialBreak()))
        await sender.locator('#cf-minutes').fill('11')
      }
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
      await visit(sender,url+coffeeLink(initialBreak()))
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
    if (width===568) assert.ok(await sender.locator('[data-rt=keep]').evaluate(b=>{
      const r=b.getBoundingClientRect()
      return b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))
    }))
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

    if (dated) {
      // A chat answer need not be a link. The sender's original screen keeps
      // the same time when the phone is unlocked, reloaded or switched back.
      await setTime(sender,65)
      await sender.reload()
      const board=sender.locator('.rt-sent')
      await board.waitFor()
      await layout(sender,'.rt-sent')
      assert.equal(await sender.locator('.cf-setup').isVisible(),false)
      assert.deepEqual(await board.locator('output').allTextContents(),['마감','01:55'])
      assert.equal(await board.locator('[data-cf=sent-route]:enabled').count(),1)
      await board.locator('[data-cf=sent-route]:enabled').tap()
      assert.match(await sender.locator(dialog).innerText(),/01:55[^]*8번 출구[^]*59m/)
      await tap(sender,'route-start')
      await sender.locator('#cf-ticking').waitFor()
      const verbal=await timer(sender)
      assert.equal(verbal.end,start+plan.minutes*60000)
      assert.equal(verbal.plan.exit,'8')
      assert.equal(verbal.store,options[1].store)
      assert.equal(await board.count(),0)
      await tap(sender,'stop')
      // An early choice may be too late by the time it reaches the sender.
      await setTime(friend,45)
      await visit(friend,link)
      const first=await copy(friend,friend.locator(answer).first())
      await visit(sender,first.link)
      assert.ok(await sender.locator(go).isDisabled())
      const retry=sender.locator('[data-rt=retry]')
      await hitTarget(retry)
      const again=await copy(sender,retry)
      assert.equal(again.link,link)
      assert.match(again.msg,/8번 컴포즈커피/)
      assert.doesNotMatch(again.msg,/4번|더리터/)
      assert.match(await sender.locator('[data-rt=rescue]').innerText(),/01:55/)
      await layout(sender,dialog,true)
      await setTime(sender,180)
      await retry.waitFor({state:'hidden'})
      assert.match(await sender.locator('[data-rt=limit]').innerText(),/8번[^]*합의[^]*바로 출발/)
      await setTime(sender,180.001)
      await sender.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
      assert.match(await sender.locator('[data-rt=departures]').innerText(),/0곳/)
      assert.equal(await timer(sender),null)
      await setTime(friend,0)
    }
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
    const restored=(await sender.locator('.rt-decision h2').innerText()).replace(/\s+/g,' ')
    assert.equal(restored,branchName(options[0]))
    if (dated) assert.match(restored,/더리터 당산역점/)
    await layout(sender,'.coffee',true)
    // Corrupt links while a valid invitation would still have two choices.
    await setTime(friend,1)
    for (const suffix of ['x','/pick/2','/pick/1/pick/0']) {
      await visit(friend,link+suffix)
      assert.equal(await friend.locator(answer+','+go).count(),0)
      assert.equal(await timer(friend),null)
    }
    if (dated) {
      await tap(sender,'fixed-exit')
      await tap(sender,'saved')
      await tap(sender,'save')
      const fixed=await saved(sender)
      assert.ok(JSON.parse(fixed)[0].startsWith('only:'))
      await visit(sender)
      assert.equal(await sender.locator('.rt-option').count(),1)
      assert.equal(await sender.locator('[data-cf=fixed-exit]').getAttribute('aria-pressed'),'false')
      await tap(sender,'fixed-exit')
      await tap(sender,'saved')
      await tap(sender,'save')
      assert.equal(await saved(sender),regular)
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
      // No system share sheet or device clipboard is opened by this test.
      await setTime(sender,0)
      await visit(sender)
      const enable=page=>page.evaluate(()=>{
        Object.defineProperty(navigator,'share',{configurable:true,value:async({text})=>{
          if (window.cancelSheet) throw new DOMException('Cancelled','AbortError')
          window.shared=text
        }})
      })
      await enable(sender)
      await tap(sender,'ask')
      const actions=await sender.locator(dialog+' .rt-actions').evaluate(node=>{
        const panel=node.closest('dialog').getBoundingClientRect()
        return [...node.querySelectorAll('button')].every(b=>{
          const box=b.getBoundingClientRect()
          return box.width>=44 && box.height>=44 && box.top>=panel.top && box.bottom<=panel.bottom && b.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2))
        })
      })
      assert.ok(actions,'The initial question should not require scrolling to copy or share')
      await sender.evaluate(()=>{window.cancelSheet=true})
      const app=sender.locator(dialog+' [data-rt=app]')
      await hitTarget(app)
      await app.tap()
      assert.match(await sender.locator('[data-rt=status]').innerText(),/취소/)
      await sender.evaluate(()=>{window.cancelSheet=false})
      await setTime(sender,10)
      await app.tap()
      const question=await sender.evaluate(()=>window.shared)
      const urlSent=question.split('\n').at(-1)
      assert.equal(readReply(data,new URL(urlSent).hash,start+10000).start,start)
      assert.equal((await copy(sender,copyButton)).link,urlSent)
      await layout(sender,dialog)
      await setTime(friend,61)
      await friend.addInitScript(()=>{
        Object.defineProperty(navigator,'share',{configurable:true,value:async({text})=>{window.shared=text}})
      })
      await visit(friend,urlSent)
      const respond=friend.locator(dialog+' [data-rt=app]:enabled')
      assert.equal(await respond.count(),1)
      await hitTarget(respond)
      await respond.tap()
      assert.equal((await friend.evaluate(()=>window.shared)).split('\n').at(-1),urlSent+'/pick/1')
      await layout(friend,dialog,true)
      await tap(sender,'close')
      await tap(sender,'new-plan')
      assert.equal(await sender.locator('.rt-sent').count(),0)
      assert.equal(await sender.locator('#cf-minutes').isVisible(),true)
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
      await alternativesTouchTargets(browser)
      await confirmingMapTime(browser)
      await openMapWithClock(browser)
      await otherTabClock(browser)
      await waitingAlternative(browser)
      await switchingBranch(browser)
      await passingDeadline(browser)
      await chosenBranch(browser)
      await homeDecisions(browser)
      await decisionCountdown(browser)
      await questionsHideCalculation(browser)
      await shortAnswer(browser)
      await preservedMeeting(browser)
      await scopeAndAnswer(browser)
      await changingPlans(browser)
      await previousWeek(browser)
      await fixedAnswer(browser)
      await openTabs(browser)
      await atExit(browser)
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
