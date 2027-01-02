// Touch, keyboard and static checks. Production requests use DNT and the
// browser cannot send any form input, counters or requests to another site.
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {createRequire} from 'node:module'
import {webServer} from '../server/web.mjs'
import {preview} from '../server/site/preview.mjs'
import {questionPages} from '../public/lib/catalog.mjs'
import {stationIndex} from '../public/lib/rail.mjs'
import {coffeeLink,homeBreak,initialBreak,outAndBack,breakFor,readBreak,branchName,survey,byService} from '../public/lib/roundtrip.mjs'
const {chromium,webkit}=createRequire(import.meta.url)('playwright')
const {ENGINE,TAPE_DIR,TAPE_SITE,CHROMIUM_PATH}=process.env
const engine=ENGINE==='webkit'?webkit:chromium
const built=!!(TAPE_DIR||TAPE_SITE)
const small=[320,568],normal=[390,844]
const sizes=[small,[320,480],[360,640],[375,667],[390,568],normal,[400,720],[414,896],[430,920],
  [480,812],[568,320],[600,380],[640,360],[720,360],[844,390],[852,390],[768,1024],[860,620],[900,740],[1024,768],[1366,820],[1440,900]]
const failures=[]
let server,browser,url
const dangsan=()=>url+coffeeLink(initialBreak())
const q=k=>'[data-cf="'+k+'"]'
const panel=k=>'[data-cf-panel="'+k+'"]>summary'
const touch=(p,sel)=>p.locator(sel).first().tap()
async function showRoutes(p) {
  const toggle=p.locator('.rt-alternatives:not([open])>summary')
  if (!await toggle.count()) return false
  await toggle.tap()
  return true
}
async function hit(p,key) {
  const target=p.locator(q(key)).first()
  if (await p.locator('.rt-alternatives:not([open]) '+q(key)).count() &&
      await target.evaluate(el=>!!el.closest('.rt-alternatives:not([open])'))) await showRoutes(p)
  await target.tap()
}
const text=(p,sel)=>p.locator(sel).first().innerText()
const resultName=async p=>(await text(p,'#cf-result :is(.rt-decision,.cf-ticket) h2')).replace(/\s+/g,' ')
const ready=p=>p.waitForSelector('html[data-trip-ready] #cf-minutes')
const board=p=>p.locator('#meet-data').evaluate(el=>JSON.parse(el.dataset.meet))
const size=(p,[width,height])=>p.setViewportSize({width,height})
async function phone(extra={}) {
  const ctx=await browser.newContext({viewport:{width:390,height:844},locale:'ko-KR',timezoneId:'Asia/Seoul',
    isMobile:true,hasTouch:true,reducedMotion:'reduce',extraHTTPHeaders:{DNT:'1'},...extra})
  await ctx.addInitScript(()=>{
    Object.defineProperty(navigator,'doNotTrack',{value:'1'})
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:undefined})
  })
  ctx.setDefaultTimeout(TAPE_SITE?20000:5800)
  ctx.on('page',p=>p.on('pageerror',e=>failures.push(e.message)))
  await ctx.route('**/*',r=>{
    const u=r.request().url()
    if (!u.startsWith(url) || u===url+'usage' || u.includes('#trip') || r.request().method()!=='GET') {
      failures.push('unexpected request '+new URL(u).pathname)
      return r.abort()
    }
    return r.continue()
  })
  return ctx.newPage()
}
async function fit(p,opener=false,all=sizes) {
  const orig=p.viewportSize()
  for (const [width,height] of all) {
    await size(p,[width,height])
    const info=await p.evaluate(async()=>{
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
      const root=document.querySelector('#cf-dialog[open]') || document.querySelector('.coffee')
      const bottom=s=>root.querySelector(s)?.getBoundingClientRect().bottom
      const bad=[]
      const disclosed=el=>{
        for (let d=el.closest('details:not([open])');d;d=d.parentElement.closest('details:not([open])')) {
          if (!d.querySelector(':scope > summary')?.contains(el)) return false
        }
        return true
      }
      const light=rgb=>{
        const [r,g,b]=rgb.match(/[0-9.]+/g).map(Number).map(n=>n<=10?n/3294.6:((n/255+.055)/1.055)**2.4)
        return r*.2126+g*.7152+b*.0722
      }
      for (const el of root.querySelectorAll('a,button,select,input,h1,h2,summary,strong,label,time,.cf-line,.cf-source,.cf-outcome')) {
        const box=el.getBoundingClientRect()
        if (!box.width || !box.height || el.closest('.sr') || !disclosed(el)) continue
        if (el.matches('button,a') && !el.disabled && el.innerText.trim()) {
          let parent=el
          while (parent.parentElement && getComputedStyle(parent).backgroundColor==='rgba(0, 0, 0, 0)') parent=parent.parentElement
          const back=getComputedStyle(parent).backgroundColor
          if (back.startsWith('rgb(')) {
            const f=light(getComputedStyle(el).color),b=light(back)
            if ((Math.max(f,b)+.05)/(Math.min(f,b)+.05)<4.5) bad.push(['contrast',back,el.innerText.slice(0,18)])
          }
        }
        if (box.left<-.75 || box.right>innerWidth+.75 ||
          el.scrollWidth-el.clientWidth>3 && getComputedStyle(el).display!=='inline')
          bad.push([el.className,el.tagName,el.textContent.trim().slice(0,22)])
      }
      return {surplus:document.documentElement.scrollWidth-innerWidth,bad,
        cta:bottom('.rt-map') ?? bottom('[data-cf=go]'),source:bottom('.cf-note .cf-source')}
    })
    const note=JSON.stringify({width,height,info})
    assert.ok(info.surplus<=1 && !info.bad.length,note)
    if (opener && width===568 && height===320 && info.cta) assert.ok(info.cta<=height,note)
    if (opener && width<=430 && height>=568 && info.cta) assert.ok(info.cta<=height && info.source<=height,note)
  }
  await p.setViewportSize(orig)
}
async function firstDocument(data) {
  if (!built) return
  for (const javaScriptEnabled of [false,true]) {
    const p=await phone({javaScriptEnabled,viewport:{width:320,height:568}})
    try {
      await p.route('**/*',r=>r.request().resourceType()==='script'?r.abort():r.fallback())
      await p.goto(url)
      const time=p.locator('.cf-time')
      if (javaScriptEnabled) {
        assert.ok(await time.locator('input').isVisible(),'Read the original budget before the modules load')
        assert.equal(await time.locator('input').inputValue(),String(homeBreak().minutes))
        assert.equal(await time.locator('input').isEditable(),false)
      } else {
        assert.match(await time.innerText(),new RegExp('약속까지 '+homeBreak().minutes+'분'))
      }
      if (data.week==='2026-12-27') {
        await showRoutes(p)
        assert.match(await text(p,'.rt-local'),/컴포즈커피[^]*답장 1분 초과[^]*메가커피[^]*3분 넘으면[^]*출구 간 이동 제외/)
        assert.match(await text(p,'.rt-board .cf-note'),/2026-12-27[^]*GenRank.com/)
      }
    } finally {await p.context().close()}
  }
}
async function usualExit(meta) {
  if (meta.current.week!=='2026-12-27') return
  const p=await phone({viewport:{width:320,height:568}})
  const cache=()=>p.evaluate(()=>localStorage.getItem('hsj.exits.1'))
  const home=async()=>{
    await p.goto('about:blank')
    await p.goto(url)
    await ready(p)
  }
  try {
    await home()
    const quick=p.locator(q('usual'))
    assert.equal(await quick.count(),1,'Save the current exit and time from the first screen')
    assert.ok(await quick.isVisible())
    assert.match(await quick.innerText(),/12분.*저장/)
    assert.match(await text(p,q('saved')),/내 출구/)
    assert.match(await text(p,'.cf-value'),/분/)
    assert.deepEqual(await p.locator('.cf-presets button:visible').allInnerTexts(),['10분','15분','20분'])
    assert.match(await text(p,'.rt-decision'),/컴포즈커피[^]*왕복 11분[^]*1분 안에 출발/)
    assert.equal(await p.locator(q('here-route')+':visible').count(),1)
    await showRoutes(p)
    await p.locator('.rt-local [data-cf=here-route]').nth(1).tap()
    assert.ok(await p.locator('#cf-dialog').evaluate(d=>['.cf-route-start','.cf-down'].some(s=>{
      const b=d.querySelector(s)?.getBoundingClientRect()
      return b?.height && b.bottom<=d.getBoundingClientRect().bottom && b.top>=0
    })),'Show the start action or a visible cue on a small phone')
    await hit(p,'close')
    assert.match(await text(p,'.cf-setup h1'),/약속 전 커피 사 올 수 있을까/)
    assert.match(await text(p,q('later')),/2분 뒤/)
    assert.equal(await cache(),null)
    await touch(p,'[data-minutes="10"]')
    assert.match(await text(p,'.cf-setup'),/12분[^]*컴포즈커피[^]*1분 부족/)
    assert.doesNotMatch(await text(p,'.cf-setup'),/평소|단골|지난번/)
    assert.equal(await cache(),null)
    await hit(p,'more')
    await hit(p,'more')
    const peer=await p.context().newPage()
    await peer.goto(url)
    await ready(peer)
    await hit(p,'fixed-exit')
    await quick.tap()
    const original=await cache()
    assert.deepEqual(JSON.parse(original),['only:'+coffeeLink(homeBreak())])
    assert.match(await text(p,'#cf-notice'),/저장했어요[^]*다음엔 남은 시간/)
    assert.doesNotMatch(await text(p,'.cf-shift'),/불러왔어요/)
    await peer.locator(q('usual')).filter({hasText:'평소 12분 복원'}).waitFor()
    assert.equal(await peer.locator(q('fixed-exit')).getAttribute('aria-pressed'),'true')
    await hit(peer,'more')
    assert.equal(await peer.locator('#cf-minutes').inputValue(),'13')
    assert.doesNotMatch(await text(peer,'.cf-shift'),/불러왔어요/)
    await hit(peer,'usual')
    assert.equal(await peer.locator('#cf-minutes').inputValue(),'12')
    assert.equal(await peer.locator(q('fixed-exit')).getAttribute('aria-pressed'),'false')
    await peer.close()
    assert.equal(await p.locator('dialog[open]').count(),0)
    await home()
    assert.equal(await p.locator(q('fixed-exit')).getAttribute('aria-pressed'),'false')
    assert.equal(await p.locator('#cf-minutes').inputValue(),'12')
    await touch(p,'[data-minutes="10"]')
    assert.match(await text(p,'.cf-setup'),/평소 12분[^]*컴포즈커피[^]*1분 부족/)
    assert.match(await resultName(p),/메가커피/)
    assert.equal(await cache(),original)
    await quick.press('Enter')
    assert.equal(await p.locator('#cf-minutes').inputValue(),'12')
    assert.equal(await cache(),original)
    assert.ok(await quick.isHidden())
    await touch(p,'[data-minutes="10"]')
    await hit(p,'here-route')
    assert.match(await text(p,'#cf-dialog'),/1분 여유[^]*분당 75m[^]*주문 3분[^]*늦을 수/)
    await hit(p,'close')
    await hit(p,'go')
    assert.match(await text(p,'.cf-count'),/분당 75m[^]*주문 3분[^]*늦을 수/)
    await hit(p,'stop')
    await home()
    assert.equal(await p.locator('#cf-minutes').inputValue(),'12')
    assert.equal(await p.locator(q('fixed-exit')).getAttribute('aria-pressed'),'false')
    assert.equal(await cache(),original)
    await p.goto('about:blank')
    await p.goto(dangsan())
    await ready(p)
    await quick.tap()
    await home()
    if (meta.previous?.week==='2026-12-20') {
      assert.match(await text(p,'.rt-decision'),/더리터[^]*9분/)
      await showRoutes(p)
      assert.doesNotMatch(await text(p,'.rt-local'),/지난주엔 없던 추천/)
      assert.match(await text(p,'.cf-setup'),/지난주.*없음[^]*이번 주.*더리터/)
    }
    await hit(p,'saved')
    await hit(p,'forget')
    await hit(p,'close')
    assert.deepEqual(await cache(),original)
    assert.doesNotMatch(await text(p,'.cf-setup'),/평소 10분/)
    await home()
    await at(p,'성수','1')
    await quick.tap()
    await home()
    await touch(p,'[data-minutes="10"]')
    assert.equal((await text(p,'.coffee')).match(/1분 부족/g)?.length,1)
    assert.match(await quick.innerText(),/평소 12분 복원/)
    assert.equal(await p.locator('#cf-minutes').inputValue(),'10')
    assert.match(await text(p,'#cf-budget'),/오늘 남은 시간/)
    const stored=await cache()
    await p.evaluate(()=>Object.defineProperty(Storage.prototype,'setItem',{value(){throw Error('blocked')}}))
    await at(p,'군자','4')
    await quick.tap()
    assert.match(await text(p,'#cf-notice'),/저장 공간/)
    assert.equal(await cache(),stored)
  } finally {await p.context().close()}
}

async function queueTime(meta) {
  if (meta.current.week!=='2026-12-27') return
  const p=await phone({viewport:{width:320,height:568}})
  const now=Date.parse('2026-12-31T23:55:00+09:00')
  const advance=seconds=>p.clock.setFixedTime(new Date(now+seconds*1000))
  const home=async()=>{
    await p.goto('about:blank')
    await p.goto(url)
    await ready(p)
  }
  const saved=()=>p.evaluate(()=>localStorage.getItem('hsj.exits.1'))
  const clock=()=>p.evaluate(()=>localStorage.getItem('hsj.return.1'))
  try {
    await advance(0)
    await home()
    await hit(p,'order')
    assert.match(await text(p,'.cf-orders'),/1~4분[^]*컴포즈커피[^]*5~6분[^]*메가커피/)
    assert.match(await text(p,'.cf-impact'),/921곳[^]*100곳[^]*346곳[^]*14곳/)
    await touch(p,'.cf-impact summary')
    assert.equal(await p.locator('.cf-impact li').count(),14)
    await touch(p,'.cf-impact summary')
    await fit(p,false,[small,[568,320],normal])
    await p.locator('#cf-order').selectOption('7')
    assert.ok(await p.locator(q('order-apply')).isDisabled())
    await p.locator(q('order-set')).nth(1).tap()
    assert.equal(await p.locator('#cf-order').inputValue(),'5')
    await hit(p,'order-apply')
    assert.match(await resultName(p),/메가커피/)
    assert.match(await text(p,'.rt-parts'),/주문 5분/)
    assert.equal(await saved(),null)
    await home()
    await hit(p,'later')
    await hit(p,'order')
    assert.match(await text(p,'.cf-orders'),/3~4분[^]*메가커피/)
    await p.locator('#cf-order').selectOption('2')
    await hit(p,'order-apply')
    assert.match(await resultName(p),/컴포즈커피/)
    assert.match(await text(p,'.rt-decision'),/10분 남음/)
    await home()
    await hit(p,'go')
    const running=await clock()
    await advance(180)
    await hit(p,'queue-start')
    await advance(185)
    await hit(p,'close')
    await hit(p,'resume')
    await advance(422)
    await hit(p,'queue-end')
    assert.match(await text(p,'#cf-record'),/04:02[^]*메가커피[^]*5분/)
    assert.ok(!(await p.locator(q('queue-reset')).isVisible()))
    assert.ok(await p.locator('#cf-stage').evaluate(el=>el.getBoundingClientRect().top>=0))
    assert.match(await text(p,'#cf-stage'),/출구로 돌아가세요/)
    assert.equal(await saved(),null)
    await hit(p,'queue-save')
    assert.ok(await saved())
    assert.equal(await clock(),running)
    assert.match(await text(p,q('stop')),/주문 5분 적용/)
    await hit(p,'stop')
    assert.match(await resultName(p),/메가커피/)
    await p.reload()
    await ready(p)
    assert.match(await text(p,'.rt-parts'),/주문 5분/)
    await home()
    assert.match(await resultName(p),/메가커피/)
    assert.match(await text(p,'.rt-parts'),/주문 5분/)
    assert.equal(await p.locator('#cf-minutes').inputValue(),'12')
    await hit(p,'saved')
    await hit(p,'forget')
    await hit(p,'close')
    await home()
    assert.match(await resultName(p),/컴포즈커피/)
    assert.match(await text(p,'.rt-parts'),/주문 3분/)
    await p.goto(url+coffeeLink({...homeBreak(),station:stationIndex('둔촌동')}))
    await ready(p)
    await hit(p,'later')
    assert.match(await text(p,'.rt-decision'),/AI 3위 안에선 시간이 부족[^]*5위 우지커피 9분 보기/)
    await hit(p,'order')
    assert.match(await text(p,q('order-apply')),/5위 우지커피 왕복 9분/)
    await hit(p,'close')
    await hit(p,'later')
    await hit(p,'order')
    await p.locator('#cf-order').selectOption('5')
    assert.match(await text(p,q('order-apply')),/5위 우지커피 왕복 11분/)
    await p.locator('#cf-order').selectOption('7')
    assert.match(await text(p,q('order-apply')),/6위까지 봐도 시간이 부족/)
    await p.locator('#cf-order').selectOption('5')
    await hit(p,'order-apply')
    assert.match(await resultName(p),/우지커피/)
    await hit(p,'go')
    await advance(542)
    await hit(p,'queue-start')
    await advance(784)
    await hit(p,'queue-end')
    assert.match(await text(p,'#cf-record'),/5위까지 보면 우지커피[^]*11분/)
    await hit(p,'queue-save')
    await hit(p,'stop')
    await home()
    await hit(p,'saved')
    assert.match(await text(p,'.cf-recent'),/5위까지 보면\s+우지커피\s+둔촌동역점 11분/)
    await hit(p,'forget')
    await hit(p,'close')
    await home()
    await hit(p,'go')
    await hit(p,'queue-start')
    await advance(1024.001)
    await hit(p,'queue-end')
    assert.match(await text(p,'#cf-record'),/04:01[^]*5분/)
    await hit(p,'stop')
    assert.equal(await saved(),'[]')
  } finally {await p.context().close()}
}

async function minuteTargets() {
  const p=await phone()
  const failures=[]
  try {
    for (const [width,height,scale] of [[568,320,200],[550,320,200],[667,375,200],
      [320,568,200],[390,844,200],[320,568,100],[390,844,100],[568,320,100],[1366,768,100],[1440,900,100]]) {
      await size(p,[width,height])
      await p.goto('about:blank')
      await p.goto(url)
      await ready(p)
      await p.evaluate(async n=>{
        document.documentElement.style.fontSize=n+'%'
        await document.fonts.ready
        document.querySelector('.cf-adjust').scrollIntoView({block:'center'})
      },scale)
      const field=p.locator('#cf-minutes')
      const first=Number(await field.inputValue())
      for (const [key,delta] of [['less',-1],['more',1]]) {
        const control=p.locator(q(key))
        const bounds=await control.boundingBox()
        const y=bounds.y+bounds.height/2
        const info={width,height,scale,key}
        for (const target of [control,field]) {
          const hits=await target.evaluate(el=>{
            const r=el.getBoundingClientRect()
            return [.05,.2,.5,.8,.95].every(n=>
              el.contains(document.elementFromPoint(r.left+n*r.width,r.top+r.height/2)))
          })
          if (!hits) failures.push({...info,covered:target===field?'minutes':key})
        }
        // The same touch coordinates must keep changing the budget even
        // when an offer disappears and the heading changes its line count.
        const before=Number(await field.inputValue())
        for (let i=1;i<=5;i++) {
          const x=bounds.x+bounds.width*(i===1?(delta<0?.85:.15):.5)
          await p.touchscreen.tap(x,y)
          const actual=Number(await field.inputValue())
          if (actual!==before+i*delta) {
            failures.push({...info,tap:i,actual,expected:before+i*delta})
            break
          }
        }
      }
      if (Number(await field.inputValue())!==first) failures.push({width,height,scale,first})
      if (scale===100) {
        const expected=width===568?[10,15]:width===320?[10,15,20]:[10,15,20,30]
        const presets=p.locator('.cf-presets button:visible')
        assert.deepEqual(await presets.allInnerTexts(),expected.map(n=>n+'분'))
        const onRow=await presets.evaluateAll(buttons=>{
          const row=buttons[0].closest('.cf-time').querySelector('.cf-adjust').getBoundingClientRect()
          return buttons.every(button=>{
            const box=button.getBoundingClientRect()
            return box.width>=44 && box.height>=44 && Math.abs(box.top+box.height/2-row.top-row.height/2)<=1
          })
        })
        assert.ok(onRow,'The shortcuts should fit in a single row at '+width+'px')
        for (const n of expected.filter(value=>value>=20)) {
          await p.locator('.cf-presets [data-minutes="'+n+'"]').press('Enter')
          assert.equal(await field.inputValue(),String(n))
        }
      }
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
    }
    assert.deepEqual(failures,[])
  } finally {await p.context().close()}
}

async function minuteKeyboard() {
  const p=await phone({isMobile:false,hasTouch:false,viewport:{width:1440,height:900}})
  try {
    await p.goto(url)
    await ready(p)
    const input=p.locator('#cf-minutes')
    if (await p.locator('#rt-delay').count()) {
      for (const [minutes,wait,next] of [[35,22,30],[45,23,30],[45,36,43],[12,5,30]]) {
        await input.fill(String(minutes))
        await input.press('Enter')
        await p.locator('#rt-delay').selectOption(String(wait))
        await input.selectText()
        await input.pressSequentially(String(next))
        await input.press('Enter')
        assert.equal(await p.locator('.rt-board').getAttribute('data-delay'),String(wait))
        const typed=await p.locator('#cf-result').innerText()
        assert.ok(typed.includes((next-wait)+'분 남음'))
        await input.fill(String(minutes))
        await input.press('Enter')
        await input.fill(String(next))
        await input.press('Enter')
        assert.equal(await p.locator('#cf-result').innerText(),typed)
      }
      await p.goto('about:blank')
      await p.goto(url)
      await ready(p)
    }
    const snap=()=>p.evaluate(()=>[location.href,history.state,document.querySelector('#cf-result').innerText,
      document.querySelector('[data-cf=usual]').innerText,document.querySelector('.cf-setup h1').innerText])
    for (const [value,key] of [['37','Escape'],['46','Enter'],['100','Enter'],['','Tab'],['3.1','Enter']]) {
      const before=await snap()
      await input.focus()
      await input.selectText()
      await input.pressSequentially(value || '4')
      if (!value) await input.clear()
      if (key!=='Escape') {
        assert.equal(await input.getAttribute('aria-invalid'),'true')
        assert.match(await text(p,'#cf-notice'),/3.*45/)
        assert.ok(!await p.locator('#cf-result').isVisible())
        assert.equal(p.url(),before[0])
        assert.deepEqual((await snap()).slice(3),before.slice(3))
        if (value==='100') assert.ok(await input.evaluate(n=>n.scrollWidth<=n.clientWidth+1))
      }
      await input.press(key)
      assert.equal(await input.getAttribute('aria-invalid'),null)
      assert.deepEqual(await snap(),before)
      if (key!=='Tab') assert.ok(await input.evaluate(n=>document.activeElement===n))
    }
    await input.focus()
    await input.fill('1')
    assert.equal(await input.inputValue(),'1')
    assert.equal(p.url(),url)
    await input.fill('2')
    assert.equal(await input.inputValue(),'2')
    await input.press('Escape')
    await input.evaluate(n=>{
      n.dispatchEvent(new CompositionEvent('compositionstart'))
      n.value='4'
      n.dispatchEvent(new InputEvent('input',{data:'4',isComposing:true}))
    })
    assert.equal(p.url(),url)
    await input.evaluate(n=>{
      n.value='４２분'
      n.dispatchEvent(new CompositionEvent('compositionend'))
    })
    assert.equal(await input.inputValue(),'42')
    await input.press('Escape')
    assert.equal(p.url(),url)
    await p.locator('[data-cf=go]').first().press('Enter')
    await p.locator('#cf-ticking').waitFor()
    await p.keyboard.press('Escape')
    await p.waitForSelector('#cf-resume:focus')
    await p.keyboard.press('Enter')
    await p.locator('[data-cf=stop]').press('Enter')
    await input.selectText()
    await p.keyboard.insertText(' １５ 분 ')
    await input.press('Enter')
    assert.equal(await input.inputValue(),'15')
    for (let n=3;n<=45;n++) {
      await input.fill(String(n))
      assert.equal(await input.getAttribute('aria-valuenow'),String(n))
      assert.equal(readBreak(new URL(p.url()).hash).minutes,n)
    }
    for (const [key,n] of [['End',45],['ArrowUp',45],['ArrowDown',44],['Home',3],['ArrowDown',3],['ArrowUp',4]]) {
      await input.press(key)
      assert.equal(await input.inputValue(),String(n))
    }
  } finally {await p.context().close()}
}
async function inputAndSearch(p,d) {
  const input=p.locator('#cf-minutes')
  const before=p.url()
  for (const viewport of [small,[568,320],normal]) {
    await size(p,viewport)
    const location=p.locator('#cf-location [data-cf=station] span')
    assert.equal(await location.evaluate(n=>n.getClientRects().length===1 && n.clientHeight<parseFloat(getComputedStyle(n).fontSize)*1.7),true,'Keep the starting station on one line')
    const targets=await p.locator('.cf-time button:visible').evaluateAll(list=>list.map(n=>[n.offsetWidth,n.offsetHeight]))
    assert.ok(targets.length>=4 && targets.every(([w,h])=>w>=44 && h>=44),JSON.stringify({viewport,targets}))
  }
  await size(p,small)
  await input.tap()
  await p.keyboard.insertText('13')
  assert.equal(await input.inputValue(),'13')
  await input.press('Escape')
  assert.equal(p.url(),before)
  await hit(p,'station')
  const search=p.locator('#cf-search')
  assert.match(await text(p,'#cf-found'),/예시 역[^]*전체|전체[^]*예시 역/)
  await search.fill('신')
  assert.equal(await p.locator('#cf-found [data-cf=door]').count(),0)
  await search.fill('이수역')
  assert.match(await text(p,'#cf-found .cf-match'),/총신대입구역/)
  await p.goBack()
  await p.locator('#cf-dialog[open]').waitFor({state:'detached'})
  assert.equal(p.url(),before)
  await hit(p,'station')
  await search.fill('종로 3가')
  assert.match(await text(p,'#cf-found .cf-match'),/종로3가역/)
  for (const [query,name,exit] of [['경복궁 1','경복궁역','1'],['군자역4번','군자역','4'],['군자역 4번','군자역','4']]) {
    await search.fill(query)
    assert.match(await text(p,'#cf-found .cf-match'),new RegExp(name))
    assert.equal(await p.locator('#cf-found [data-cf=door]').first().getAttribute('data-exit'),exit)
    assert.equal(p.url(),before)
  }
  assert.match(await text(p,'#cf-found'),/군자역[^]*5, 7호선/)
  await touch(p,'#cf-found [data-cf=door][data-exit="4"]')
  assert.equal(await input.inputValue(),String(homeBreak().minutes))
  assert.equal(await input.getAttribute('inputmode'),'numeric')
  assert.equal(await p.locator('.cf-time input').count(),1)
  await touch(p,'.cf-time [data-minutes="15"]')
  assert.equal(await input.inputValue(),'15')
  if (d.week==='2026-12-27') {
    await showRoutes(p)
    const second=p.locator('.rt-stop button').nth(1)
    assert.match(await second.innerText(),/답장 2분 초과[^]*빽다방/)
    await second.tap()
    assert.match(await text(p,'#cf-dialog'),/3분 뒤[^]*1분 여유[^]*215m[^]*중곡가구거리점/)
    await hit(p,'close')
  }
  await hit(p,'exit')
  await touch(p,'[data-cf=door][data-exit="2"]')
  assert.match(await text(p,q('exit')),/2번/)
  await hit(p,'station')
  await touch(p,'#cf-found summary')
  await touch(p,'#cf-found details [data-cf=station-hit][data-station="'+stationIndex('잠실')+'"]')
  await touch(p,'#cf-found [data-cf=door][data-exit="1"]')
  assert.match(await text(p,q('station')),/잠실역/)
  await p.goto('about:blank')
  await p.goto(before)
  await ready(p)
}
async function at(p,query,exit) {
  await hit(p,'station')
  const input=p.locator('#cf-search')
  const y=(await input.boundingBox()).y
  await input.fill(query)
  assert.ok(Math.abs(y-(await input.boundingBox()).y)<2)
  await input.press('Enter')
  await touch(p,q('door')+'[data-exit="'+exit+'"]')
  assert.ok((await text(p,q('station'))).includes(query))
  assert.ok((await text(p,q('exit'))).includes(exit+'번'))
}
async function verify(p,d,plan,focus='') {
  const r=outAndBack(d,plan,focus)
  const picked=r.pick || r.closest
  assert.equal(await p.locator('#cf-minutes').getAttribute('aria-valuetext'),plan.minutes+'분')
  if (picked) {
    assert.equal(await resultName(p),branchName(picked))
    assert.equal(await p.locator('.cf-total').textContent(),'약 '+picked.need+'분')
    assert.equal(await p.locator('.cf-ticket').getAttribute('data-fit'),String(picked.fits))
    assert.equal(await p.locator('.cf-ticket h2 a').getAttribute('href'),picked.brand.page||questionPages.cafe)
    assert.equal(await p.locator(q('go')).count(),Number(picked.fits))
    const pickedExit=p.locator('.cf-invite button[aria-pressed=true]')
    if (await pickedExit.count()) {
      assert.equal(await pickedExit.getAttribute('data-exit'),plan.exit)
      assert.equal(await pickedExit.locator('small').textContent(),'편도 '+picked.metres+'m')
    } else if (await p.locator('.rt-board').count()) {
      const opened=await showRoutes(p)
      const closed=await p.locator('.rt-slip:not([open])').count()
      if (closed) await touch(p,'.rt-slip>summary')
      const first=p.locator('.rt-option button').first()
      assert.equal(await first.getAttribute('data-store'),String(picked.store))
      assert.ok((await first.getAttribute('aria-label')).includes(plan.exit+'번 출구'))
      assert.ok((await text(p,'.rt-source')).includes('왕복 '+picked.need+'분'))
      if (closed) await touch(p,'.rt-slip>summary')
      if (opened) await touch(p,'.rt-alternatives>summary')
    } else if (await p.locator('.cf-stores').count()) {
      const signs=p.locator(q('shop-sign'))
      assert.equal(await signs.count(),2)
      assert.equal(await signs.first().getAttribute('data-store'),String(picked.store))
      assert.ok((await signs.first().getAttribute('aria-label')).includes(plan.exit+'번 출구'))
    } else assert.equal(await p.locator('.cf-visual text').last().textContent(),'편도 '+picked.metres+'m')
  } else assert.ok(await p.locator('.cf-empty').isVisible())
  assert.equal(await p.locator('#cf-result time').getAttribute('datetime'),d.week)
  assert.equal(await p.locator('#cf-result .cf-source a').getAttribute('href'),questionPages.cafe)
  return picked
}

async function verifyTurn(p,minutes) {
  const turn=new RegExp(minutes+'분 뒤 가게에서 출발[^]*알림 없이')
  if (!await p.locator('.rt-board').count()) return assert.match(await text(p,q('go')),turn)
  assert.match(await text(p,q('go')),new RegExp('시계 시작[^]*'+minutes+'분 뒤 가게 출발'))
  const opened=await showRoutes(p)
  assert.match(await text(p,'.rt-basis'),/알림 없음/)
  if (opened) await touch(p,'.rt-alternatives>summary')
  await hit(p,'here-route')
  assert.match(await text(p,q('route-start')),turn)
  await hit(p,'close')
}

async function expandJourney(p) {
  await showRoutes(p)
  if (await p.locator('.cf-journey:not([open])').count()) {
    await touch(p,'.cf-journey summary')
    assert.ok(await p.locator('.cf-journey [data-cf=offer]').isVisible())
  }
}
async function details(p,meta) {
  const d=meta.current
  const plan=initialBreak()
  await touch(p,panel('why'))
  await touch(p,panel('reply'))
  for (const [i,{ranks,pick}] of byService(d,plan).entries()) {
    await p.selectOption('#cf-service',String(i))
    const shown=p.locator('.cf-answer:visible')
    assert.equal(await shown.count(),1)
    assert.equal(await shown.locator('li').count(),ranks.length)
    if (pick) assert.ok((await shown.innerText()).includes(branchName(pick)))
    else assert.match(await shown.innerText(),/없어요/)
  }
  await fit(p,false,[small,[568,320],normal])
  await touch(p,panel('why'))
  if (!meta.previous) return
  if (d.week==='2026-12-27' && meta.previous.week==='2026-12-20') {
    await touch(p,panel('week'))
    assert.match(await text(p,'[data-cf-panel=week] > h3'),/지난주엔 없던 10분 내 추천/)
    await touch(p,panel('week'))
    await expandJourney(p)
    assert.match(await text(p,'.cf-dual'),/컴포즈커피[^]*4번 17분[^]*8번 7분[^]*같은 지점, 출구 간 이동 제외/)
    assert.match(await p.locator('.cf-dual [data-cf=compare]').getAttribute('aria-label'),/같은 지점까지 두 길 비교/)
    assert.equal(await p.locator('.cf-ticket [data-cf=other]').count(),0)
    assert.match(await text(p,q('offer')),/4번 9분[^]*8번 13분[^]*4번 제안/)
    await hit(p,'offer')
    assert.deepEqual(await p.locator('.cf-two-doors strong').allTextContents(),['9분','13분'])
    assert.match(await text(p,'.cf-verdict'),/10분 안에 되는 건 4번/)
    await hit(p,'close')
    await hit(p,'tune')
    assert.match(await text(p,'#cf-dialog'),/걷기 4분 \+ 주문 3분 \+ 여유 2분 = 9분/)
    await hit(p,'close')
    await hit(p,'more')
    await hit(p,'more')
    assert.equal(await p.locator('#cf-minutes').inputValue(),'12')
    assert.equal(await p.locator(q('offer')).count(),1)
    await hit(p,'more')
    assert.equal(await p.locator('#cf-minutes').inputValue(),'13')
    assert.equal(await p.locator(q('offer')).count(),0)
    for (let i=0;i<3;i++) await hit(p,'less')
  }
  await touch(p,panel('week'))
  if (d.week==='2026-12-27' && meta.previous.week==='2026-12-20') {
    assert.match(await text(p,'[data-cf-panel=week]'),/Google AI Overviews[^]*2026-12-20 가능한 후보 없음[^]*2026-12-27 더리터[^]*9분/)
  }
  const stats=survey(d,meta.previous,plan)
  const h3=p.locator('#cf-survey h3')
  await h3.waitFor()
  assert.ok((await h3.innerText()).includes(stats.appeared+'곳'))
  if (d.week==='2026-12-27' && meta.previous.week==='2026-12-20') {
    const breakdown=await p.locator('.cf-week-counts tbody tr').evaluateAll(rows=>rows.map(row=>[...row.cells].map(c=>c.textContent)))
    assert.deepEqual(breakdown,[['전체 답','4','9','0'],['공통 AI 5곳','4','0','0']])
    assert.match(await text(p,'[data-cf-panel=week]'),/AI 6곳[^]*AI 5곳[^]*공통 AI 5곳만 비교해도/)
  }
  if (stats.changed+stats.disappeared) await touch(p,panel('more'))
  if (stats.extended) {
    await touch(p,panel('wider'))
    assert.equal(await p.locator('[data-cf-panel=wider] [data-cf=jump]').count(),Math.min(20,stats.extended))
    await touch(p,panel('wider'))
  }
  assert.equal(await p.locator(q('jump')+':visible').count(),Math.min(20,stats.appeared)+Math.min(20,stats.changed+stats.disappeared))
  if (stats.appeared) {
    const button=p.locator(q('jump')).nth(Math.min(stats.appeared,20)-1)
    const [n,exit]=await button.evaluate(el=>[el.dataset.station,el.dataset.exit])
    await button.tap()
    await verify(p,d,{...plan,station:Number(n),exit})
    await p.goto(dangsan())
    await ready(p)
  } else await touch(p,panel('week'))
}

// Keep the original exit, chosen shop and deadline together across windows.
async function twoDoors() {
  const p=await phone()
  await p.goto(dangsan())
  await ready(p)
  await p.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>{window.pairText=s}}}))
  await at(p,'강동구청','1')
  const old=p.url()
  await expandJourney(p)
  await touch(p,'.cf-pair-open')
  assert.match(await text(p,'#cf-dialog'),/강동구청점[^]*1번 출발, 편도 91m[^]*5번 출발, 편도 239m/)
  await hit(p,'copy-exits')
  await p.waitForFunction(()=>window.pairText?.includes('5번은 편도 239m'))
  const friend=await phone()
  await friend.goto((await p.evaluate(()=>window.pairText)).split('\n').at(-1))
  await ready(friend)
  await fit(friend,false,[small,[568,320],normal])
  const agreed=q('swap-exit')+'[aria-pressed=true]'
  assert.match(await text(friend,'.cf-invite'),/1번 9분[^]*91m[^]*5번 13분[^]*239m/)
  assert.match(await text(friend,'.cf-response'),/출구 간 이동 제외/)
  await hit(friend,'saved')
  await hit(friend,'save')
  assert.match(await text(friend,'#cf-notice'),/저장했어요/)
  await hit(friend,'saved')
  await hit(friend,'forget')
  assert.equal(await friend.locator(q('recall')).count(),0)
  await hit(friend,'close')
  assert.match(await text(friend,'#cf-notice'),/1번 출구.*지웠어요/)
  await hit(friend,'walk')
  await touch(friend,'#cf-dialog '+q('pair'))
  assert.equal(await friend.locator('[data-pair-field=b]').inputValue(),'5')
  await hit(friend,'close')
  await touch(friend,q('swap-exit')+'[data-exit="5"]')
  assert.equal(await friend.locator(agreed).getAttribute('data-exit'),'5')
  assert.equal(await friend.locator(q('answer-exits')).count(),0)
  await hit(friend,'set')
  await friend.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>{window.written=s}}}))
  await hit(friend,'answer-exits')
  const response=await friend.evaluate(()=>window.written)
  assert.match(response,/5번 출구[^]*1번은 편도 91m[^]*5번은 편도 239m[^]*13분 안에 가능/)
  await friend.context().close()
  const back=await phone()
  await back.goto(response.split('\n').at(-1))
  await ready(back)
  assert.equal(await back.locator(agreed).getAttribute('data-exit'),'5')
  assert.equal(await back.locator('#cf-minutes').inputValue(),'13')
  assert.match(await text(back,'.cf-response'),/출구 간 이동 제외/)
  await hit(back,'exit')
  const dialog=back.locator('#cf-dialog')
  const d=(await board(back)).current
  assert.equal(await dialog.locator('.cf-source time').getAttribute('datetime'),d.week)
  assert.equal(await dialog.locator('.cf-source a').getAttribute('href'),questionPages.cafe)
  assert.ok(await dialog.locator('.cf-origin-list a').count())
  await back.context().close()
  assert.equal(p.url(),old)
  await hit(p,'pair')
  const field=key=>p.locator('[data-pair-field='+key+']')
  assert.equal(await field('a').inputValue(),'1')
  assert.equal(await field('b').inputValue(),'5')
  await fit(p,false,[small,[568,320],normal])
  await field('a').selectOption('4')
  assert.match(await text(p,'.cf-verdict'),/부족/)
  assert.equal(await p.locator(q('copy-exits')).count(),0)
  await field('a').selectOption('5')
  assert.equal(await field('b').inputValue(),'4')
  await field('b').selectOption('2')
  assert.match(await text(p,'.cf-verdict'),/2번/)
  await field('store').selectOption({label:'메가커피 강동구청점'})
  await hit(p,'copy-exits')
  await p.waitForFunction(()=>window.pairText?.includes('메가커피 강동구청점'))
  const message=await p.evaluate(()=>window.pairText)
  assert.match(message,/2번 출구[^]*5번은 편도 306m, 총 15분[^]*2번은 편도 94m, 총 9분/)
  await hit(p,'close')
  assert.equal(p.url(),old)
  await hit(p,'exit')
  await hit(p,'pair')
  await field('store').selectOption({label:'메가커피 강동구청점'})
  await field('a').selectOption('5')
  await field('b').selectOption('2')
  await hit(p,'pick-pair')
  assert.match(await resultName(p),/메가커피 강동구청점/)
  assert.equal(await text(p,'.cf-total'),'약 9분')
  assert.equal(p.url(),message.split('\n').at(-1))
  await p.context().close()
}

async function returnTrip() {
  const p=await phone()
  const base=Date.parse('2026-12-30T17:50:00+09:00')
  const clock=seconds=>p.clock.setFixedTime(new Date(base+seconds*1000))
  await clock(0)
  await p.goto(dangsan())
  await ready(p)
  const {current}=await board(p)
  if (current.week!=='2026-12-27') {await p.context().close();return}
  await hit(p,'here-route')
  await clock(120)
  await hit(p,'close')
  await hit(p,'go')
  assert.match(await text(p,'#cf-dialog'),/18:00:00[^]*08:00[^]*9분/)
  assert.equal(await p.locator(q('original')).count(),0)
  assert.equal(await p.locator('#cf-ticking').count(),0)
  await hit(p,'recalculate')
  assert.equal(await p.locator('#cf-minutes').inputValue(),'8')
  assert.match(await text(p,'.cf-outcome'),/1분 부족/)
  await p.locator('#cf-minutes').fill('10')
  await clock(155)
  await hit(p,'go')
  await hit(p,'original')
  assert.match(await text(p,'#cf-dialog'),/17:58:00[^]*18:02:00/)
  assert.equal(await text(p,'#cf-ticking'),'05:25')
  await hit(p,'stop')
  // Applying a delayed choice from the exit list must subtract time
  // already spent reading that list, just like applying the main preview.
  const later=await phone()
  await later.clock.setFixedTime(new Date(base))
  await later.goto(dangsan())
  await ready(later)
  await hit(later,'reversals')
  await later.clock.setFixedTime(new Date(base+179000))
  await hit(later,'flip')
  await later.reload()
  await ready(later)
  assert.equal(await later.locator('#cf-minutes').inputValue(),'8')
  await hit(later,'go')
  assert.match(await text(later,'#cf-dialog'),/18:00:00[^]*07:01/)
  await hit(later,'original')
  assert.match(await text(later,'#cf-dialog'),/약속 18:00:00/)
  await hit(later,'stop')
  await later.context().close()
  const guest=await phone()
  await guest.goto(dangsan())
  await ready(guest)
  await guest.locator('#cf-minutes').fill('8')
  assert.match(await text(guest,'.cf-ticket'),/1분 부족[^]*8번 7분[^]*출구 간 이동은 별도/)
  assert.match(await text(guest,q('detour')),/8번에서 비교/)
  await fit(guest,false,[small,[568,320],normal])
  await hit(guest,'detour')
  assert.match(await text(guest,q('answer-exits')),/8번 제안 복사/)
  assert.match(await text(guest,'.cf-invite'),/8번[^]*7분[^]*4번[^]*17분/)
  await at(guest,'당산','9')
  await showRoutes(guest)
  assert.match(await text(guest,'.cf-ticket'),/컴포즈커피 당산중앙점[^]*9분[^]*115m/)
  await guest.close()
  const regular=await phone()
  await regular.goto(dangsan())
  await ready(regular)
  await hit(regular,'saved')
  assert.match(await text(regular,'.cf-late-example'),/8분만 남는 날엔 8번에서 컴포즈커피[^]*7분/)
  await hit(regular,'pin')
  const shortDay=await regular.context().newPage()
  await shortDay.clock.setFixedTime(new Date(base))
  await shortDay.goto(url)
  await ready(shortDay)
  await shortDay.locator('#cf-minutes').fill('8')
  assert.match(await text(shortDay,'.cf-ticket'),/1분 부족[^]*8번 7분[^]*출구 간 이동은 별도/)
  await fit(shortDay,false,[small,[568,320],normal])
  await hit(shortDay,'detour')
  assert.match(await text(shortDay,'.cf-ticket h2'),/컴포즈커피 당산중앙점/)
  assert.match(await text(shortDay,q('answer-exits')),/8번 제안 복사[^]*지금도 8분/)
  await shortDay.clock.setFixedTime(new Date(base+120000))
  await hit(shortDay,'answer-exits')
  assert.match(await text(shortDay,'#cf-dialog'),/지금도 8분 남았나요/)
  await hit(shortDay,'adjust-time')
  await shortDay.locator('#cf-minutes').fill('6')
  assert.equal(await shortDay.locator(q('answer-exits')).count(),0)
  const home=await regular.context().newPage()
  await home.goto(url)
  await ready(home)
  assert.match(await text(home,q('exit')),/4번 출구/)
  assert.equal(await home.locator('#cf-minutes').inputValue(),'10')
  assert.match(await resultName(home),/더리터 당산역점/)
  await regular.context().close()
  const routine=await phone()
  await routine.goto(dangsan())
  await ready(routine)
  assert.match(await routine.locator(q('saved')).getAttribute('aria-label'),/출구와 단골 저장/)
  assert.match(await text(routine,q('saved')),/내 출구/)
  await at(routine,'구산','3')
  await hit(routine,'saved')
  assert.match(await text(routine,q('pin')),/컴포즈커피 단골로 저장/)
  await hit(routine,'pin')
  const next=await routine.context().newPage()
  await next.goto(url)
  await ready(next)
  assert.equal(await text(next,'#cf-budget'),'오늘 남은 시간')
  assert.equal(await resultName(next),'컴포즈커피 구산역점')
  await next.setViewportSize({width:320,height:568})
  await next.evaluate(()=>document.fonts.ready)
  const less=await next.locator(q('less')).boundingBox()
  for (const minutes of ['9','8','7']) {
    await next.mouse.click(less.x+less.width/2,less.y+less.height/2)
    assert.equal(await next.locator('#cf-minutes').inputValue(),minutes)
    assert.equal(await next.locator('dialog[open]').count(),0)
  }
  await next.locator('#cf-minutes').fill('8')
  assert.match(await text(next,'.cf-ticket'),/1분 부족[^]*메가커피 구산역점[^]*7분/)
  assert.match(await text(next,q('today')),/오늘만 바꾸기/)
  assert.equal((await text(next,'.coffee')).match(/1분 부족/g).length,1)
  await hit(next,'today-route')
  assert.match(await text(next,'#cf-dialog'),/3번 출구[^]*메가커피 구산역점/)
  await hit(next,'close')
  await fit(next,false,[small,[568,320],normal])
  await hit(next,'today')
  assert.equal(await resultName(next),'메가커피 구산역점')
  assert.equal(await next.locator('#cf-minutes').inputValue(),'8')
  assert.match(await text(next,'#cf-notice'),/저장한 단골은 그대로/)
  const tomorrow=await routine.context().newPage()
  await tomorrow.goto(url)
  await ready(tomorrow)
  assert.equal(await resultName(tomorrow),'컴포즈커피 구산역점')
  assert.equal(await tomorrow.locator('#cf-minutes').inputValue(),'10')
  await tomorrow.locator('#cf-minutes').fill('6')
  assert.equal(await tomorrow.locator(q('today')).count(),0)
  await routine.context().close()
  await at(p,'구산','3')
  await showRoutes(p)
  assert.match(await text(p,'.cf-contrast'),/2분 더 빠른 메가커피/)
  const row=p.locator('.cf-contrast')
  await row.scrollIntoViewIfNeeded()
  // A pseudo-element can pass hit testing but lose the click on a touch screen.
  const [x,y]=await row.evaluate(el=>{
    const left=el.querySelector('a').getBoundingClientRect().right
    const box=el.getBoundingClientRect()
    return [(left+box.right)/2,box.top+box.height/2]
  })
  await p.touchscreen.tap(x,y)
  await touch(p,'#cf-dialog [data-cf=choose]')
  assert.match(await resultName(p),/메가커피 구산역점/)
  await hit(p,'exit')
  assert.match(await text(p,'[data-cf=door][aria-pressed=true]'),/메가커피[^]*7분/)
  await touch(p,'[data-cf=door][aria-pressed=true]')
  assert.match(await resultName(p),/메가커피 구산역점/)
  await at(p,'성수','2')
  await touch(p,panel('why'))
  await touch(p,'.cf-list li:has-text("빽다방") [data-cf=choose]')
  const address=p.url()
  const verifyChosen=async (t,running=false)=>{
    await ready(t)
    assert.equal(await resultName(t),'빽다방 성수역점')
    if (running) assert.match(await text(t,q('go')),/진행 중인 타이머 보기/)
    else await verifyTurn(t,6)
  }
  await verifyChosen(p)
  assert.ok(new URL(address).hash.includes('~'))
  const independent=await phone()
  await independent.goto(address)
  await verifyChosen(independent)
  await independent.context().close()
  await hit(p,'go')
  await p.reload()
  await verifyChosen(p,true)
  assert.match(await text(p,'#cf-resume'),/빽다방 성수역점[^]*06:00/)
  await hit(p,'resume')
  await hit(p,'stop')
  await hit(p,'less')
  await hit(p,'less')
  assert.equal(await resultName(p),'빽다방 성수역점')
  assert.match(await text(p,'.cf-outcome'),/1분 부족/)
  await p.locator('#cf-minutes').fill('10')
  await verifyChosen(p)
  if (built) {
    for (const name of ['먹거리와 커피','카페 질문']) {
      if (await p.locator('.cf-tools-menu:not([open])').count()) await touch(p,'.cf-tools-menu>summary')
      await p.locator('.cf-nav').getByText(name,{exact:true}).tap()
      await verifyChosen(p)
      assert.equal(new URL(p.url()).hash,new URL(address).hash)
    }
  }
  await hit(p,'saved')
  await hit(p,'save')
  const first=await p.context().newPage()
  await first.goto(url)
  await verifyChosen(first)
  assert.equal(new URL(first.url()).hash,new URL(address).hash)
  assert.equal(await first.locator('#cf-notice').isVisible(),false,'Restoring a valid saved branch must not announce a broken link.')
  await hit(first,'saved')
  assert.match(await text(first,'.cf-recent'),/빽다방\s+성수역점 9분/)
  await hit(first,'forget')
  await first.goto(url)
  await ready(first)
  assert.equal(await resultName(first),'컴포즈커피 경복궁점')
  await p.context().close()
}

async function timer() {
  const p=await phone()
  const fake=new Date('2026-12-30T23:57:00+09:00')
  await p.clock.install({time:fake})
  await p.goto(dangsan())
  await ready(p)
  const {current:d}=await board(p)
  const r=outAndBack(d,initialBreak())
  if (!r.pick) {await p.context().close();return}
  await hit(p,'go')
  const read=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('hsj.return.1')))
  const start=await read()
  assert.equal(start.store,r.pick.store)
  assert.equal(start.turn-start.start,60000*r.pick.turn)
  assert.match(await text(p,'#cf-stage'),/가게에서 나설/)
  assert.equal(await p.locator('#cf-leave').isVisible(),true)
  await fit(p,false,[small,[568,320],normal])
  await size(p,normal)
  await hit(p,'close')
  const q=await p.context().newPage()
  await q.goto(url)
  await ready(q)
  assert.equal(await q.locator('#cf-notice').isVisible(),false,'A timer on the home page must not cause an invalid-link warning.')
  assert.match(await text(q,'#cf-resume'),/더리터 당산역점/)
  assert.equal(await text(q,'#cf-budget'),'설정 시간')
  assert.doesNotMatch(await text(q,'[data-cf=go]'),/분 뒤/)
  assert.match(await text(q,'[data-cf=go]'),/진행 중인 타이머 보기/)
  await q.close()
  await p.reload()
  await ready(p)
  await hit(p,'resume')
  assert.deepEqual(await read(),start)
  await hit(p,'close')
  await hit(p,'more')
  assert.match(await text(p,'.cf-setup h1'),/미리보기/)
  assert.match(await text(p,'#cf-resume'),/당산역 4번/)
  assert.match(await text(p,'[data-cf=go]'),/진행 중인 타이머 보기/)
  await hit(p,'go')
  assert.match(await text(p,'.cf-count'),/진행 중인/)
  assert.deepEqual(await read(),start)
  await p.clock.fastForward(r.pick.turn*60000)
  await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
  assert.match(await text(p,'#cf-stage'),/돌아가세요/)
  assert.match(await text(p,'#cf-return'),/당산역 4번/)
  assert.doesNotMatch(await text(p,'.cf-count'),/가게에서 나와요/)
  await p.clock.fastForward((10-r.pick.turn)*60000)
  assert.match(await text(p,'#cf-stage'),/약속 시각/)
  assert.doesNotMatch(await text(p,'.cf-count'),/가게에서 나와요|진행 중인/)
  assert.equal(await text(p,'#cf-ticking'),'00:00')
  await p.clock.fastForward(300000)
  assert.equal(await read(),null)
  assert.equal(await p.locator('#cf-resume').count(),0)
  assert.equal(await text(p,'#cf-budget'),'약속까지')
  await verifyTurn(p,7)
  await hit(p,'go')
  await hit(p,'stop')
  assert.equal(await read(),null)
  await p.context().close()
}

async function tabs() {
  const p=await phone()
  await p.goto(url)
  await ready(p)
  if (!await p.locator(q('go')).count()) {await p.context().close();return}
  const p2=await p.context().newPage()
  await p2.goto(url)
  await ready(p2)
  await hit(p,'go')
  await hit(p2,'resume')
  await hit(p2,'stop')
  await p.locator('#cf-dialog[open]').waitFor({state:'detached'})
  assert.equal(await p.locator('#cf-resume').count(),0)
  await p.context().close()
  const locked=await phone()
  await locked.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw Error('blocked')}}))
  await locked.goto(url)
  await ready(locked)
  await hit(locked,'saved')
  await hit(locked,'save')
  assert.match(await text(locked,'#cf-save-status'),/저장 공간/)
  await hit(locked,'close')
  await hit(locked,'go')
  assert.match(await text(locked,'.cf-count'),/새로고침하면/)
  await hit(locked,'stop')
  assert.equal(await locked.locator('#cf-resume').count(),0)
  await locked.context().close()
}
async function resilience() {
  const p=await phone()
  // Only the response in this local browser is changed.
  const path=url+(built?'data/current.json':'api/game')
  let state=0,hold
  const wait=new Promise(resolve=>{hold=resolve})
  await p.route(path,async route=>{
    if (state===0) return route.fulfill({status:204,body:''})
    if (state===1) return route.fulfill({status:200,json:{questions:[{}]}})
    if (state===2) {
      await wait
      return route.fulfill({status:503,json:{state:'unavailable',reason:'network'}})
    }
    if (state===3 && built) return route.fulfill({status:429,headers:{'Retry-After':'3600'},body:''})
    return route.fallback()
  })
  await p.goto(url)
  await ready(p)
  await size(p,small)
  const notice=async state=>{
    await p.locator('#tr-check[data-state="'+state+'"]:visible').waitFor({timeout:11000})
    const header=await p.locator('.cf-header').evaluate(el=>{
      const link=el.querySelector('.cf-brand')
      const status=el.querySelector('.tr-delay')
      const save=el.querySelector('[data-cf=saved]')
      const lines=node=>{
        const range=document.createRange()
        range.selectNodeContents(node.lastChild)
        return new Set(Array.from(range.getClientRects(),box=>Math.round(box.top))).size
      }
      return {brand:lines(link),status:lines(status),save:save.getBoundingClientRect().right<=innerWidth,
        overflow:document.documentElement.scrollWidth-innerWidth}
    })
    assert.ok(await p.locator(q('usual')).isVisible(),state)
    assert.match(await text(p,q('usual')),/^[0-9]+분 저장$/)
    assert.equal(header.brand,1,state)
    assert.equal(header.status,1,state)
    assert.ok(header.save && header.overflow<=1,state)
  }
  await notice('incomplete')
  await hit(p,'more')
  await fit(p,false,[small,[568,320],normal])
  for (const step of ['invalid','delayed']) {
    state++
    await touch(p,'#tr-check button')
    await notice(step)
  }
  hold()
  await notice(built?'failed':'offline')
  if (built) {
    state=3
    await touch(p,'#tr-check button')
    await notice('limited')
  }
  state=4
  await touch(p,'#tr-check button')
  if (!built) await notice('incomplete')
  else await p.locator('#tr-check:visible').waitFor({state:'detached'})
  assert.equal(await p.locator('#cf-minutes').inputValue(),'13')
  await p.context().close()
}

async function landings(meta) {
  const p=await phone()
  const d=meta.current
  const paths=['','question/cafe/','category/food/',...d.brands.map(b=>'brand/cafe/'+b.id+'/')]
  const titles=new Set(),images=new Set(),urls=new Set(),descriptions=new Set()
  for (const path of paths) {
    const res=await p.goto(url+path)
    assert.ok(res?.ok())
    const html=await res.text()
    await ready(p)
    assert.ok(html.includes('class="coffee"') && html.includes(d.week) && html.includes(questionPages.cafe))
    if (!path && d.week==='2026-12-27') {
      const first=html.slice(html.indexOf('class="rt-local"'),html.indexOf('class="rt-slip"'))
      assert.match(first,/1번 출구에서 왕복[^]*컴포즈커피[^]*1분까지 출발[^]*답장 1분 초과[^]*메가커피[^]*3분까지 출발[^]*1번 출발 마감[^]*4번 출발, 빽다방 5분까지/)
      const source=p.locator('#cf-result .rt-board>.cf-note .cf-source')
      assert.ok(await source.isVisible())
      assert.equal(await source.locator('time').getAttribute('datetime'),d.week)
      assert.equal(await source.locator('a').getAttribute('href'),questionPages.cafe)
      assert.match(html,/<h1>약속 전 커피 사 올 수 있을까\?<\/h1>/)
      for (const name of ['컴포즈커피','메가커피']) {
        const brand=d.brands.find(b=>b.name===name)
        assert.ok(first.includes(brand.page || questionPages.cafe))
      }
    }
    const attr=(s,key='content')=>p.locator(s).getAttribute(key)
    const title=await p.title()
    assert.equal(await attr('link[rel=icon]','href'),'/cup.svg')
    const canonical=await attr('link[rel=canonical]','href')
    const image=await attr('meta[property="og:image"]')
    const description=await attr('meta[name=description]')
    assert.equal(await attr('meta[property="og:title"]'),title)
    assert.equal(await attr('meta[property="og:description"]'),description)
    assert.equal(await attr('meta[property="og:url"]'),canonical)
    assert.ok(canonical.endsWith('/'+path) && !/noindex/i.test(html))
    assert.equal(await attr('meta[property="og:image:alt"]'),title+' / '+description)
    assert.ok(image.includes('/og/') && image.endsWith(path?'.png?v=reply':'.png?v=order'))
    for(const [values,x] of [[titles,title],[images,image],[urls,canonical],[descriptions,description]]) {
      assert.ok(x && !values.has(x),path+' '+x)
      values.add(x)
    }
    const b=d.brands.find(b=>path.includes(b.id))
    if (b) assert.ok(title.includes(b.name))
    const focus=b?.id||''
    const pick=await verify(p,d,path?breakFor(d,focus):homeBreak(),focus)
    if (b && pick) assert.equal(pick.brand.id,b.id)
    await fit(p,false,[small,[568,320]])
    if (b) {
      const first=breakFor(d,b.id)
      await hit(p,'more')
      await p.reload()
      await ready(p)
      const plan={...first,minutes:11}
      await verify(p,d,plan,b.id)
      const next=p.locator('#cf-result [data-cf-link=all]')
      assert.deepEqual(readBreak(new URL(await next.evaluate(el=>el.href)).hash),plan)
      await next.tap()
      await p.waitForURL(u=>u.pathname===new URL(url).pathname)
      await ready(p)
      await verify(p,d,plan)
    }
  }
  await p.context().close()
}

try {
  if (TAPE_SITE) url=TAPE_SITE
  else if (TAPE_DIR) ({url,server}=await preview(TAPE_DIR,0))
  else {
    server=webServer(async()=>({state:'unavailable',reason:'no-game'}))
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
    url='http://127.0.0.1:'+server.address().port+'/'
  }
  browser=await engine.launch({args:['--mute-audio'],...(engine===chromium?{executablePath:CHROMIUM_PATH}:{})})
  const p=await phone()
  await p.goto(url)
  await ready(p)
  const meta=await board(p),d=meta.current,plan=initialBreak()
  assert.match(await p.title(),/커피 사 오려면 언제 나갈까\?/)
  await minuteTargets()
  await queueTime(meta)
  await usualExit(meta)
  await firstDocument(d)
  await minuteKeyboard()
  await inputAndSearch(p,d)
  await fit(p,built)
  await verify(p,d,homeBreak())
  await p.goto('about:blank')
  await p.goto(dangsan())
  await ready(p)
  const pick=await verify(p,d,plan)
  if (pick) assert.equal(await p.locator('.rt-local [data-cf=here-route]').first().count(),1,'The current exit needs its own directions')
  await fit(p,built)
  if (pick) {
    await hit(p,'here-route')
    assert.ok((await text(p,'#cf-dialog')).includes(pick.shop[2]))
    assert.ok(decodeURIComponent(await p.locator('#cf-dialog [data-cf-link=map]').getAttribute('href')).includes(pick.shop[2]))
    await fit(p,false,[small,[568,320],normal])
    await hit(p,'close')
  }
  await details(p,meta)
  if (d.week==='2026-12-27') {
    if (meta.previous?.week==='2026-12-20') {
      await showRoutes(p)
      assert.match(await text(p,'.rt-local'),/지난주엔 없던 추천/)
    }
    assert.equal(pick.metres,91)
    await hit(p,'saved')
    await hit(p,'save')
    await hit(p,'saved')
    assert.match(await text(p,'.cf-recent'),/더리터[^]*9분/)
    if (meta.previous?.week==='2026-12-20') {
      assert.match(await text(p,'.cf-recent'),/2026-12-20[^]*후보 없음[^]*2026-12-27/)
      assert.match(await text(p,q('saved')),/1곳 변화/)
    }
    await hit(p,'forget')
    await hit(p,'close')
    await expandJourney(p)
    assert.match(await text(p,'.cf-outcome'),/4번은 AI 5곳 중 구글 3위만 가능/)
    assert.match(await text(p,'.cf-dual'),/AI 4곳의 1위/)
    await showRoutes(p)
    await touch(p,'.rt-slip>summary')
    for (const [i,expected] of [['4번 더리터','9분','13분'],['8번 컴포즈커피','17분','7분']].entries()) {
      const sign=p.locator(q('reply-route')).nth(i)
      assert.equal((await sign.textContent()).trim().replace(/\s+/g,' '),expected[0])
      await sign.tap()
      assert.match(await text(p,'#cf-dialog'),i?/8번[^]*59m/:/4번/)
      await hit(p,'pair')
      assert.deepEqual(await p.locator('.cf-two-doors strong').allTextContents(),expected.slice(1))
      await hit(p,'close')
    }
    await verifyTurn(p,6)
    await hit(p,'scope')
    assert.match(await text(p,'#cf-dialog-name'),/가장 가까운 곳/)
    assert.equal(await p.locator('.cf-times li').count(),5)
    const question=p.locator('.cf-times .cf-question')
    assert.equal(await question.getAttribute('href'),questionPages.cafe)
    assert.equal(await question.locator('time').getAttribute('datetime'),d.week)
    assert.ok((await question.innerText()).includes(d.question))
    await p.locator('.cf-times details summary').tap()
    assert.match(await text(p,'.cf-times .rt-denominator'),/원문 6개[^]*메가커피 2표[^]*네이버 AI탭[^]*1위/)
    await p.locator('.cf-times details summary').tap()
    assert.match(await text(p,'.cf-times li[data-ok=true]'),/Google AI Overviews[^]*9분[^]*더리터[^]*3위/)
    assert.equal(await p.locator('.cf-times li[data-ok=false]').count(),4)
    await fit(p,false,[small,[568,320],normal])
    await hit(p,'close')
    await twoDoors()
    await hit(p,'compare')
    assert.match(await text(p,'#cf-dialog'),/당산중앙점[^]*412m[^]*17분[^]*59m[^]*7분/)
    assert.equal(await p.locator('#cf-dialog .cf-trace polyline').count(),2)
    await fit(p,false,[small,[568,320],normal])
    await size(p,small)
    const src=await p.locator('.cf-dual a[data-cf-link=source]').boundingBox()
    assert.ok(src.height>=44 && src.width>=44)
    await p.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,
      value:{writeText:async s=>{window.testCopy=s}}}))
    assert.match(await text(p,q('copy-exits')),/출구 간 이동 별도/)
    await hit(p,'copy-exits')
    await p.waitForFunction(()=>!!window.testCopy)
    const message=await p.evaluate(()=>window.testCopy)
    assert.match(message,/당산역 8번 출구[^]*412m[^]*17분[^]*59m[^]*7분/)
    const link=message.split('\n').at(-1)
    assert.ok(link.startsWith(url+'#trip/coffee/'))
    const received=await phone()
    await received.goto(link)
    await ready(received)
    await verify(received,d,{...plan,exit:'8'})
    await fit(received,false,[small,[568,320],normal])
    assert.match(await text(received,q('exchange')),/4번에서 더리터 9분/)
    await hit(received,'exchange')
    assert.equal(await text(received,'.cf-ticket h2'),'더리터 당산역점')
    assert.equal(await received.locator('#cf-minutes').inputValue(),'10')
    assert.match(await text(received,'.cf-invite'),/8번 13분[^]*290m[^]*4번 9분[^]*91m/)
    await hit(received,'exchange')
    assert.equal(received.url(),link)
    // A proposal carries a duration, not a wall clock or a live countdown.
    await hit(received,'exchange')
    assert.equal(await text(received,'#cf-budget'),'제안 기준')
    assert.match(await text(received,q('go')),/남은 시간 확인/)
    await hit(received,'go')
    assert.match(await text(received,'#cf-dialog'),/지금도 10분 남았나요[^]*만날 시각[^]*지금부터 10분/)
    assert.equal(await received.locator(q('stop')).count(),0)
    await fit(received,false,[small,[568,320],normal])
    await hit(received,'adjust-time')
    await hit(received,'less')
    await hit(received,'less')
    assert.equal(await text(received,'#cf-budget'),'약속까지')
    assert.match(await text(received,'.cf-ticket'),/1분 부족[^]*더리터 당산역점/)
    assert.equal(await received.locator(q('go')).count(),0)
    await received.context().close()
    const freshLink=await phone()
    await freshLink.goto(link)
    await ready(freshLink)
    await hit(freshLink,'go')
    await hit(freshLink,'fresh')
    await freshLink.locator(q('stop')).waitFor()
    await hit(freshLink,'stop')
    await freshLink.context().close()
    await p.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:undefined}))
    await hit(p,'copy-exits')
    const manual=p.locator('#cf-copy-note textarea')
    assert.equal(await manual.inputValue(),message)
    assert.equal(await manual.evaluate(t=>t.selectionEnd-t.selectionStart),message.length)
    await fit(p,false,[small,[568,320],normal])
    await size(p,normal)
    await touch(p,'#cf-dialog [data-cf=other]')
    const alt=await verify(p,d,{...plan,exit:'8'})
    assert.equal(alt.metres,59)
    assert.ok((await text(p,'#cf-notice')).includes('이동') || (await text(p,'#cf-notice')).includes('옮기는'))
    await expandJourney(p)
    await touch(p,'.cf-pair-open')
    assert.match(await text(p,'#cf-dialog'),/8번 출발, 편도 59m[^]*4번 출발, 편도 412m/)
    await touch(p,'#cf-dialog [data-cf=other]')
    await verify(p,d,plan)
    await hit(p,'less')
    await hit(p,'less')
    await verify(p,d,{...plan,minutes:8})
    assert.match(await text(p,'.cf-outcome'),/1분 부족/)
    await hit(p,'more')
    await verify(p,d,{...plan,minutes:9})
    await p.locator('#cf-minutes').press('ArrowRight')
    await verify(p,d,plan)
    await expandJourney(p)
    await hit(p,'tune')
    await p.selectOption('#cf-order','5')
    await hit(p,'apply')
    assert.match(await text(p,'.cf-outcome'),/부족/)
    await hit(p,'tune')
    await p.selectOption('#cf-order','3')
    await hit(p,'apply')
    await at(p,'둔촌동','1')
    assert.match(await text(p,'.cf-extra'),/5위까지 보면 우지커피[^]*9분 가능/)
    await hit(p,'expand')
    assert.match(await resultName(p),/우지커피 둔촌동역점/)
    await hit(p,'go')
    assert.match(await text(p,'#cf-dialog'),/우지커피 둔촌동역점/)
    await hit(p,'stop')
    await hit(p,'reset')
    assert.equal(await p.locator(q('go')).count(),0)
    await at(p,'성수','2')
    const station=stationIndex('성수')
    const seongsu={...plan,station,exit:'2'}
    const newPick=await verify(p,d,seongsu)
    assert.equal(newPick.metres,42)
    assert.equal(newPick.need,7)
    await hit(p,'saved')
    await hit(p,'save')
    await p.locator('#cf-minutes').fill('16')
    assert.match(await resultName(p),/컴포즈커피/)
    await touch(p,panel('why'))
    await touch(p,'.cf-list [data-cf=choose][aria-pressed=false]')
    assert.ok(await p.locator(q('reset')).isVisible())
    await hit(p,'reset')
    await verify(p,d,{...seongsu,minutes:16})
    await p.goto(url)
    await ready(p)
    await hit(p,'saved')
    await hit(p,'recall')
    assert.deepEqual(readBreak(new URL(p.url()).hash),seongsu)
    await verify(p,d,seongsu)
    await hit(p,'saved')
    await hit(p,'forget')
    assert.equal(await p.locator(q('recall')).count(),0)
    await hit(p,'close')
  }
  await at(p,'가락시장','2-1')
  assert.match(await text(p,'.cf-empty'),/확인하지 못했어요/)
  await fit(p,false,[small,[568,320],normal])
  await at(p,'동대문역사문화공원','1')
  await fit(p)
  await p.evaluate(()=>{
    const targets=document.querySelectorAll('.coffee :is(a,button,input,label,strong,h1,h2,summary)')
    const sizes=[...targets].map(el=>parseFloat(getComputedStyle(el).fontSize))
    targets.forEach((el,i)=>{el.style.fontSize=(1.5*sizes[i])+'px'})
    if (parseFloat(getComputedStyle(targets[0]).fontSize)<1.45*sizes[0]) throw Error('text size unchanged')
  })
  await fit(p,false,[small,normal])
  await p.reload()
  await ready(p)
  await hit(p,'station')
  await p.locator('#cf-search').fill('없는역이름')
  assert.match(await text(p,'#cf-found'),/찾지 못했/)
  await p.keyboard.press('Escape')
  // Chromium first clears a nonempty search field, WebKit dismisses the dialog.
  if (await p.locator('#cf-search').isVisible()) {
    assert.equal(await p.locator('#cf-search').inputValue(),'')
    await p.keyboard.press('Escape')
  }
  await p.locator('#cf-dialog[open]').waitFor({state:'detached'})
  await p.goto(url+'#trip/coffee/invalid')
  await p.waitForSelector('#cf-notice:not([hidden])')
  assert.match(await text(p,'#cf-notice'),/이 출구 주소를 확인할 수 없어 예시를 열었어요/)
  await verify(p,d,homeBreak())
  await p.context().close()
  await timer()
  await returnTrip()
  await tabs()
  await resilience()
  if (built) await landings(meta)
  assert.deepEqual(failures,[])
  console.log(engine.name(),sizes.length+'개 크기, 지점과 순위, 시간 부족, 저장과 복구, 잠금 뒤 경과 시간 모의 검사, 복수 탭, 주별 비교와 오류 안내 확인')
} finally {
  if (browser) await browser.close()
  if (server) server.close()
}
