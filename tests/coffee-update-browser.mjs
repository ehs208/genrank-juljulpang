// Run with node tests/coffee-update-browser.mjs. Every request is served in memory.
import assert from 'node:assert/strict'
import {createRequire} from 'node:module'
import {publicFiles} from '../server/web.mjs'
import {catalog} from '../public/lib/catalog.mjs'
import {tripShell} from '../public/lib/tripview.mjs'
import {coffeeWeek} from '../public/lib/meet.mjs'
import {sample} from '../public/lib/coffeesample.mjs'
import {initialBreak,breakHash,coffeeLink} from '../public/lib/roundtrip.mjs'
import {replyHash} from '../public/lib/replytime.mjs'
import {stationIndex} from '../public/lib/rail.mjs'
import {validBoard} from '../public/lib/http.mjs'

const {chromium,webkit}=createRequire(import.meta.url)('playwright')
const assets=await publicFiles()
const root='https://coffee.example/'
const clock=Date.parse('2027-01-04T09:01:00+09:00')
const picked={...initialBreak(),station:stationIndex('공릉'),minutes:11,order:2,spare:3,speed:90}
// Keep the café response intact. The two additional topics exercise feed validation.
function edition(week,stamp) {
  const [q]=sample.questions
  const answers=q.lines.map(row=>({...row,domains:[]}))
  const lines=answers.filter(row=>row.stops.every((s,i)=>s.rank===i+1))
  const more=['movie','music'].map(topic=>({topic,slug:catalog[topic],question:topic+' 추천',lines}))
  const board={...sample,week,reference:stamp.repeat(20),state:'cached',reason:'',questions:[{...q,lines,answers},...more]}
  assert.ok(validBoard(board,'',clock))
  return board
}
const old=edition('2026-12-27','a'),next=edition('2027-01-03','b'),corrected=edition(old.week,'c')
const lost=structuredClone(next)
for (const row of lost.questions[0].answers) for (const item of row.stops)
  if (['메가커피','더벤티','빽다방'].includes(item.name)) item.name='예시'+item.name
assert.ok(validBoard(lost,'',clock))
const focus=coffeeWeek(old).brands.find(b=>b.name==='메가커피').id
const brandPath='brand/cafe/'+focus+'/'
const missingBrand=structuredClone(next)
for (const row of missingBrand.questions[0].answers) for (const item of row.stops)
  if (item.id===focus) {item.id='d'.repeat(12);item.name='예시 커피'}
assert.ok(validBoard(missingBrand,'',clock))
const media={mjs:'text/javascript',svg:'image/svg+xml',css:'text/css',woff2:'font/woff2'}
const checked='#tr-check'
const control=key=>'[data-cf="'+key+'"]'

async function exercise(engine) {
  const browser=await engine.launch(engine===chromium?{executablePath:process.env.CHROMIUM_PATH}:{})
  try {
    const context=await browser.newContext({viewport:{width:320,height:568},locale:'ko-KR',timezoneId:'Asia/Seoul',
      serviceWorkers:'block',extraHTTPHeaders:{DNT:'1'}})
    const p=await context.newPage()
    context.setDefaultTimeout(10000)
    await context.addInitScript(()=>{
      if (navigator.doNotTrack!=='1') Object.defineProperty(navigator,'doNotTrack',{value:'1'})
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>window.lastCopy=text}})
    })
    await p.clock.setFixedTime(clock)
    const errors=[]
    context.on('weberror',e=>errors.push(e.error().message))
    let printed=old,response,loads=0
    await context.route('**/*',async r=>{
      const u=new URL(r.request().url())
      if (u.origin!==new URL(root).origin || u.search || r.request().method()!=='GET') {
        errors.push('Unexpected request '+u.pathname);return r.abort()
      }
      if (u.pathname==='/data/current.json') return response(r)
      if (u.pathname==='/' || u.pathname==='/'+brandPath) {
        loads++
        const landing=u.pathname==='/'?{kind:'home',path:'',focus:''}:{kind:'brand',path:brandPath,focus}
        const shell=tripShell(printed,printed===next?old:null,'/',null,landing)
        const body=assets.get('index.html').toString().replace('<html lang="ko">','<html lang="ko" data-site="/" data-trip data-page-kind="'+landing.kind+'">')
          .replace('<head>','<head><base href="/">')
          .replace('<body>',()=>'<body>'+shell)
        return r.fulfill({contentType:'text/html; charset=utf-8',body})
      }
      const body=assets.get(u.pathname.slice(1))
      return body?r.fulfill({body,contentType:media[u.pathname.split('.').at(-1)]}):r.fulfill({status:404})
    })
    const answer=json=>{response=r=>r.fulfill({json})}
    const open=async(hash='')=>{
      await p.goto('about:blank')
      await p.goto(root+hash)
      await p.locator('html[data-trip-ready]').waitFor({state:'attached'})
    }
    const status=async state=>{
      await p.locator(checked+'[data-state="'+state+'"]:visible').waitFor()
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
      return p.locator(checked).innerText()
    }
    const again=()=>p.locator(checked+' button').click()
    const press=key=>p.locator(control(key)).first().click()
    const verify=async minutes=>{
      assert.equal(await p.locator('#cf-minutes').inputValue(),String(minutes))
      assert.match(await p.locator('#cf-location').innerText(),/공릉역[\s\S]+4번/)
    }
    response=r=>r.fulfill({status:503,body:'unavailable'})
    await open(breakHash(picked))
    assert.match(await status('failed'),/2026-12-27 측정 자료[^]*계산은 그대로/)
    assert.ok(await p.locator('.rt-board .cf-note + .rt-quiet-actions + #tr-check').isVisible())
    await press('fixed-exit')
    await press('more')
    response=r=>r.fulfill({status:204,body:''})
    await p.locator(checked+' button').press('Enter')
    await status('incomplete');await verify(12)
    assert.equal(await p.locator(control('fixed-exit')).getAttribute('aria-pressed'),'false')
    assert.ok(await p.locator(checked+' button').evaluate(n=>n===document.activeElement))
    answer({...next,questions:[]})
    await again();await status('incomplete')
    answer({...lost,week:old.week,reference:old.reference})
    await again();await status('invalid');await verify(12)
    let release
    response=async r=>{await new Promise(done=>{release=done});await r.fulfill({status:503})}
    await open(breakHash({...picked,minutes:12}))
    const positions=()=>p.evaluate(async()=>{
      await document.fonts.ready
      return ['#cf-minutes','.rt-board .cf-note','[data-cf=ask]','.rt-alternatives>summary'].map(key=>Math.round(document.querySelector(key).getBoundingClientRect().top+scrollY))
    })
    const before=await positions()
    await status('delayed')
    const delayed=await positions()
    assert.ok(await p.locator(control('usual')).isVisible())
    await p.locator('.cf-header [data-tr-check]').click()
    assert.ok(await p.locator('#tr-check button').evaluate(button=>button===document.activeElement))
    answer(old);await p.locator(checked+' button').press('Enter')
    await p.locator('#cf-recovered').filter({hasText:'다시 확인했어요'}).waitFor()
    assert.ok(await p.locator('#cf-recovered').evaluate(n=>n===document.activeElement))
    const late=p.waitForResponse(r=>r.status()===503)
    release();await late
    await p.locator(checked).waitFor({state:'hidden'})
    await verify(12)
    const recovered=await positions()
    console.log(engine.name(),{before,delayed,recovered})
    assert.deepEqual(delayed,before)
    assert.deepEqual(recovered,before)

    for (const [future,state] of [[corrected,'corrected'],[next,'ready']]) {
      printed=old;answer(future)
      await open(breakHash(picked));await status(state)
      await press('more')
      printed=future
      await Promise.all([p.waitForNavigation(),again()])
      await p.locator('#cf-notice').filter({hasText:'공릉역 4번 출구, 12분'}).waitFor()
      await verify(12)
      assert.equal(p.url(),root)
      assert.equal(await p.evaluate(()=>history.state.coffeeUpdate),undefined)
      assert.equal(await p.evaluate(()=>localStorage.length+sessionStorage.length),0)
      assert.match(await p.locator('[data-cf-panel=route]').textContent(),/90m[^]*2분[^]*3분/)
      await p.reload()
      await p.locator('html[data-trip-ready]').waitFor({state:'attached'})
      await verify(12)
      assert.equal(await p.evaluate(()=>localStorage.length+sessionStorage.length),0)
      assert.match(await p.locator('[data-cf-panel=route]').textContent(),/90m[^]*2분[^]*3분/)
      const field=p.locator('#cf-minutes')
      await field.fill('17');await field.press('Escape')
      await p.reload()
      await p.locator('html[data-trip-ready]').waitFor({state:'attached'})
      await verify(12)
      await press('more')
      assert.equal(p.url(),root+breakHash({...picked,minutes:13}))
      await p.reload()
      await p.locator('html[data-trip-ready]').waitFor({state:'attached'})
      await verify(13)
    }

    printed=old;answer(next)
    await open();await status('ready');await press('fixed-exit')
    printed=next
    await Promise.all([p.waitForNavigation(),again()])
    await p.locator('html[data-trip-ready]').waitFor({state:'attached'})
    assert.equal(await p.locator(control('fixed-exit')).getAttribute('aria-pressed'),'false')
    assert.equal(p.url(),root)
    // An update consumes the one-time handoff. With no wait applied, the
    // same visit must still own its route and scope on subsequent reloads.
    const ready=tab=>tab.locator('html[data-trip-ready]').waitFor({state:'attached'})
    const scope=tab=>tab.locator(control('fixed-exit')).getAttribute('aria-pressed')
    const saved=()=>p.evaluate(()=>localStorage.getItem('hsj.exits.1'))
    for (const [future,fixed] of [[next,true],[corrected,false]]) {
      printed=old;answer(future)
      await p.clock.setFixedTime(clock)
      await open();await status(future===next?'ready':'corrected')
      await press('fixed-exit')
      await press('usual')
      const original=await saved()
      assert.match(original,/only:/)
      await press('station')
      await p.locator('#cf-search').fill('군자')
      await p.locator('#cf-found [data-cf=door][data-exit="4"]').click()
      await p.locator('.cf-time [data-minutes="15"]').click()
      if (!fixed) await press('fixed-exit')
      printed=future
      await Promise.all([p.waitForNavigation(),again()])
      for (let i=0;i<3;i++) {
        if (i) await p.reload()
        await ready(p)
        assert.match(await p.locator('#cf-location').innerText(),/군자역[^]*4번/)
        assert.equal(p.url(),root)
        assert.equal(await p.evaluate(()=>history.state.coffeeUpdate),undefined)
        assert.equal(await p.locator('#cf-minutes').inputValue(),'15')
        assert.equal(await scope(p),String(!fixed))
        assert.equal(await saved(),original)
      }
      await press('fixed-exit')
      await p.reload();await ready(p)
      assert.equal(await scope(p),String(fixed))
      await press('fixed-exit')
      const friend=await context.newPage()
      await friend.goto(root);await ready(friend)
      assert.match(await friend.locator('#cf-location').innerText(),/경복궁역[^]*1번/)
      assert.equal(await scope(friend),'false')
      await press('ask')
      await p.locator('[data-rt=copy]').click()
      const message=await p.evaluate(()=>window.lastCopy)
      const route={...initialBreak(),station:stationIndex('군자'),exit:'4',minutes:15}
      const question=root+replyHash(coffeeWeek(future),route,clock,null,fixed)
      assert.equal(message.split('\n').at(-1),question)
      assert.match(message,fixed?/군자역[^]*4번 컴포즈[^]*4번 빽다방/:/군자역[^]*4번 컴포즈[^]*6번 메가커피/)
      await p.reload();await ready(p)
      await p.locator('.rt-sent').waitFor()
      assert.equal(await scope(p),String(!fixed))
      await friend.clock.setFixedTime(clock+30000)
      await friend.goto('about:blank')
      await friend.goto(question)
      await friend.locator('[data-rt=choose]').nth(1).click()
      const answerLink=(await friend.evaluate(()=>window.lastCopy)).split('\n').at(-1)
      assert.equal(answerLink,question+'/pick/1')
      await friend.close()
      const walk=await context.newPage()
      await walk.clock.setFixedTime(clock+40000)
      await walk.goto(answerLink)
      await walk.locator('[data-rt=go]').click()
      await walk.locator('#cf-ticking').waitFor()
      const timer=await walk.evaluate(()=>JSON.parse(localStorage.getItem('hsj.return.1')))
      assert.deepEqual([timer.plan.station,timer.plan.exit,timer.store,timer.end],
        [route.station,fixed?'4':'6',fixed?98:95,clock+900000])
      await walk.locator(control('stop')).click()
      await walk.close()
      // An older history entry may still carry a restriction for a different exit.
      await p.evaluate(key=>history.replaceState({oneExit:key},'',location.pathname),route.station+'/'+route.exit)
      await p.reload();await ready(p)
      assert.match(await p.locator('#cf-location').innerText(),/경복궁역[^]*1번/)
      assert.equal(await scope(p),'false')
      await p.evaluate(()=>localStorage.removeItem('hsj.exits.1'))
    }
    const savedPlan={...initialBreak(),station:stationIndex('구산'),exit:'3'}
    for (const [future,state] of [[corrected,'corrected'],[next,'ready']]) {
      for (const fixed of [true,false]) {
        printed=old;answer(future)
        await p.evaluate(entry=>localStorage.setItem('hsj.exits.1',JSON.stringify([entry])),
          (fixed?'':'only:')+coffeeLink(savedPlan))
        await p.clock.setFixedTime(clock)
        await open(coffeeLink({...initialBreak(),station:stationIndex('경복궁'),exit:'1',minutes:12}))
        await status(state)
        if (fixed) await press('fixed-exit')
        await press('later')
        await p.clock.setFixedTime(clock+179000)
        await press('apply-delay')
        printed=future
        await Promise.all([p.waitForNavigation(),again()])
        await ready(p)
        assert.match(await p.locator('#cf-location').innerText(),/경복궁역[^]*1번/)
        assert.equal(await scope(p),String(!fixed))
        await p.reload();await ready(p)
        assert.match(await p.locator('#cf-location').innerText(),/경복궁역[^]*1번/)
        assert.equal(await p.locator(control('fixed-exit')).getAttribute('aria-pressed'),String(!fixed))
        await press('ask')
        await p.locator('[data-rt=copy]').click()
        const message=await p.evaluate(()=>window.lastCopy)
        assert.equal(message.includes('/fixed/'),fixed)
        assert.match(message,/약속 09:13:00/)
        await p.evaluate(()=>localStorage.removeItem('hsj.exits.1'))
      }
    }
    await p.clock.setFixedTime(clock)
    printed=old;answer(missingBrand)
    await open(brandPath+breakHash(picked))
    assert.match(await status('ready'),/다른 카페 보기/)
    printed=missingBrand
    await Promise.all([p.waitForNavigation(),again()])
    await p.locator('#cf-notice').filter({hasText:'공릉역'}).waitFor()
    await verify(11)
    assert.equal(p.url(),root)

    printed=old;answer(lost)
    await open(breakHash(picked))
    assert.match(await status('ready'),/경로가 없어요/)
    answer(next);await again()
    await p.locator(checked+' button').filter({hasText:'새 주 열기'}).waitFor()
    await verify(11)
    const incoming={...initialBreak(),station:stationIndex('군자'),exit:'4',minutes:15}
    const valid=replyHash(coffeeWeek(next),incoming,clock-30000,null,true)+'/pick/1'
    await open(valid.replace('4.15.3','4.16.3'))
    assert.match(await status('ready'),/링크를 확인할 수 없어요/)
    assert.equal(await p.locator(checked+' button').innerText(),'다시 확인')
    await open(valid)
    assert.match(await status('ready'),/받은 약속 열기/)
    printed=next
    await again()
    await p.locator('[data-rt=go]').waitFor()
    assert.equal(new URL(p.url()).hash,valid)
    assert.match(await p.locator('.rt-live').innerText(),/4번[^]*빽다방/)
    await p.locator('[data-rt=go]').click()
    assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('hsj.return.1')).end),clock+870000)
    await press('stop')
    printed=old
    const request=replyHash(coffeeWeek(old),initialBreak(),clock-1000)
    assert.ok(request)
    // Resolve the network response after the received walk has ended.
    let finish
    response=async r=>{await new Promise(done=>{finish=done});await r.fulfill({json:next})}
    await open(request+'/pick/1')
    await p.locator('[data-rt=go]').click()
    await press('close')
    await press('finish-plan')
    await press('more')
    finish()
    await p.locator(checked+' button').filter({hasText:'새 주 열기'}).waitFor()
    assert.equal(await p.locator('#cf-minutes').inputValue(),'11')
    printed=next
    response=r=>r.fulfill({status:503,body:'unavailable'})
    await open(request+'/pick/1')
    assert.match(await status('failed'),/2026-12-27 측정 자료/)
    assert.match(await p.locator('.rt-live').innerText(),/8번[^]*컴포즈커피[^]*2026-12-27/)
    await p.locator('[data-rt=go]').click()
    assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('hsj.return.1')).end),clock-1000+600000)
    await press('stop')
    assert.match(await p.locator('#cf-result .cf-note').first().innerText(),/2027-01-03/)
    assert.match(await status('failed'),/2027-01-03 측정 자료/)
    await press('more')
    const revised=edition(next.week,'e')
    answer(revised)
    await again()
    await p.locator(checked+' button').filter({hasText:'수정된 추천 열기'}).waitFor()
    await press('ask')
    await p.locator('[data-rt=copy]').click()
    assert.match(await p.evaluate(()=>window.lastCopy),/wait\/2027-01-03\//)
    await press('close')
    await press('new-plan')
    await open(request+'/pick/1')
    await p.locator('[data-rt=go]').click()
    await press('close')
    await press('finish-plan')
    await press('more')
    await again()
    await p.locator(checked+' button').filter({hasText:'수정된 추천 열기'}).waitFor()
    await open(request.replace('4.10.3','4.11.3'))
    assert.equal(await p.locator('.rt-live').count(),0)
    printed=old
    for (const hash of [request,coffeeLink(initialBreak(),176,'8')]) {
      await open(hash)
      assert.match(await status('ready'),/처음 추천과 시간을 유지/)
      assert.equal(new URL(p.url()).hash,hash)
      assert.equal(await p.locator(checked+' button').textContent(),'다시 확인')
    }
    await open();await status('ready')
    await press('ask');await p.locator('[data-rt=copy]').click();await press('close')
    await again()
    assert.match(await status('ready'),/처음 추천과 시간을 유지/)
    printed=next
    await p.reload()
    await p.locator('.rt-sent').waitFor()
    assert.match(await p.locator('.rt-sent').innerText(),/2026-12-27/)
    await press('new-plan')
    assert.match(await p.locator('.rt-board .cf-note').innerText(),/2027-01-03/)
    assert.equal(await p.locator('.rt-sent').count(),0)
    printed=old
    await open();await status('ready')
    await press('go');await press('close')
    const count=loads
    await again()
    assert.match(await status('ready'),/타이머/)
    assert.equal(loads,count)
    assert.ok(await p.evaluate(()=>localStorage.getItem('hsj.return.1')))
    assert.deepEqual(errors,[])
    console.log(engine.name(),'503, 빈 응답, 지연과 재시도, 정정, 새 주, 경로 없음, 초대와 타이머 확인')
  } finally {await browser.close()}
}
for (const engine of [chromium,webkit]) if (!process.env.ENGINE || process.env.ENGINE===engine.name()) await exercise(engine)
