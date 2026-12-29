// Play the same choice on two isolated devices. Inspect outbound links without following them.
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {createRequire} from 'node:module'
import {questionPages} from '../public/lib/catalog.mjs'
import {makeOuting,outingRound} from '../public/lib/outing.mjs'
import {preview} from '../server/site/preview.mjs'
import {webServer} from '../server/web.mjs'

const {chromium,webkit}=createRequire(import.meta.url)('playwright')
const engine=process.env.ENGINE==='webkit'?webkit:chromium
const {TAPE_DIR,TAPE_SITE}=process.env
const local=!TAPE_DIR && !TAPE_SITE
const sizes=[[320,480],[320,568],[360,740],[390,844],[414,896],[520,320],[568,320],[640,360],[844,390],[768,1024],[1024,768],[1440,900]]
const mobile={viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'ko-KR',reducedMotion:'reduce'}
const errors=[]
let browser,server,url

async function visitor() {
  const p=await browser.newPage(mobile)
  p.setDefaultTimeout(8000)
  p.on('pageerror',e=>errors.push(e.message))
  p.on('request',r=>{
    if (!r.url().startsWith(url) && !r.url().startsWith('blob:')) errors.push(r.url())
  })
  return p
}

async function fit(p,opening=false) {
  await p.evaluate(()=>document.fonts.ready)
  for (const [width,height] of sizes) {
    await p.setViewportSize({width,height})
    const issues=await p.evaluate(opening=>{
      window.scrollTo(0,0)
      const problems=[]
      if (document.documentElement.scrollWidth>innerWidth+1) problems.push('overflow')
      for (const b of document.querySelectorAll('.tp-choices a,.tp-outing :is(a,button,select,summary)')) {
        const {top,bottom,left,right,width,height}=b.getBoundingClientRect()
        if (!width || !height || (b.tagName!=='SUMMARY' && b.closest('details:not([open])'))) continue
        if (opening && b.matches('select,[data-out-answer]') && (innerHeight>=568 || innerWidth>=520) &&
            (top<0 || bottom>innerHeight+1)) problems.push('below fold '+b.outerHTML.slice(0,70))
        if (left<-1 || right>innerWidth+1) problems.push('outside '+b.outerHTML.slice(0,70))
        if (top>=0 && bottom<innerHeight && !b.contains(document.elementFromPoint(left+width/2,top+height/2))) {
          problems.push('covered '+b.outerHTML.slice(0,70))
        }
        if (b.matches('.tp-choices a,select,[data-out-answer],[data-out-map]') && (width<44 || height<44)) {
          problems.push('small '+b.outerHTML.slice(0,70))
        }
      }
      return problems
    },opening)
    assert.deepEqual(issues,[],width+'x'+height+' '+issues.join(', '))
  }
  await p.setViewportSize(mobile.viewport)
}

const game=p=>p.locator('#tape:not([inert]) .tp-outing')
const choices=p=>game(p).locator('button[data-out-answer]')
const pair=p=>game(p).locator('select[data-out-player]').evaluateAll(nodes=>nodes.map(s=>s.value))
async function tab(p,name) {
  const link=p.locator('.tp-choices a[data-topic="'+name+'"]')
  await link.tap()
  await p.locator('.tp-choices a[data-topic="'+name+'"][aria-current=page]').waitFor()
}
const mark=n=>n?n+'위':'미확인'

async function checkStart(p,outing) {
  await choices(p).first().waitFor()
  const source=game(p).locator('.out-source')
  assert.equal(await p.locator('.tp-choices [aria-current=page]').getAttribute('href'),'#'+outing.topic)
  assert.equal(await source.locator('a.tp-source').getAttribute('href'),questionPages[outing.topic])
  assert.ok((await source.innerText()).includes(outing.week))
  assert.match(await source.innerText(),outing.fixed?/고정판/:/주간판/)
  const names=await pair(p)
  const round=outingRound(outing,...names)
  const disabled=await game(p).locator('select option:disabled').evaluateAll(items=>items.map(o=>o.value))
  assert.deepEqual(disabled,names.toReversed())
  // Restore the displayed value if a browser fires change with a disabled choice.
  await game(p).locator('[data-out-player="1"]').evaluate(s=>{
    s.value=[...s.options].find(x=>x.disabled).value
    s.dispatchEvent(new Event('change',{bubbles:true}))
  })
  assert.deepEqual(await pair(p),names)
  assert.ok(round)
  assert.equal(await game(p).locator('#out-prompt').innerText(),round.prompt)
  assert.equal(await game(p).locator('#out-scope').innerText(),'1~3위가 다 보이는 답 '+round.total+'개만 봐요.')
  assert.deepEqual(await choices(p).evaluateAll(nodes=>nodes.map(b=>b.dataset.outAnswer)),round.choices)
  const clue=game(p).locator('.out-help .tp-clue')
  assert.ok(await clue.locator('q').textContent())
  if (round.kind==='together') {
    const text=await clue.locator('p').textContent()
    assert.ok(round.pair.every((label,i)=>text.includes(label+' '+round.solo[i]+'번')))
    assert.ok(round.solo[0]+round.solo[1]<=round.total)
  }
  return round
}

async function answer(p,round,correct,winner=correct?0:1) {
  const text=round.choices.find(choice=>(choice===round.answer)===correct)
  assert.ok(text)
  await game(p).locator('button[data-out-answer="'+text+'"]').tap()
  const result=game(p).locator('.out-result')
  await result.waitFor()
  assert.equal(await game(p).locator('[data-out-winner]').getAttribute('data-out-winner'),String(winner))
  const map=result.locator('a[data-out-map]')
  const href=await map.getAttribute('href')
  assert.equal(href,round.links[winner])
  assert.equal(new URL(href).origin,'https://map.naver.com')
  assert.equal(decodeURIComponent(new URL(href).pathname),'/p/search/'+round.pair[winner])
  assert.equal(await map.getAttribute('target'),'_blank')
  assert.match(await map.getAttribute('rel'),/noopener/)
  assert.ok((await result.locator('#out-title').innerText()).includes(round.pair[winner]))
  const facts=await result.locator('.out-facts').innerText()
  assert.ok(facts.includes('AI 답 '+round.total+'개'))
  if (round.full4<round.total) assert.ok(facts.includes('4위까지 확인된 답은 '+round.full4+'개'))
  for (const n of [3,4]) {
    const count=result.locator('.out-facts [data-out-rank="'+n+'"]')
    assert.equal(await count.innerText(),round['count'+n]+'번')
  }
  const rows=result.locator('details.out-rows')
  if (await rows.getAttribute('open')===null) await rows.locator('summary').tap()
  const values=await rows.locator('tbody tr').evaluateAll(all=>all.map(tr=>Array.from(tr.cells,c=>c.innerText.trim())))
  assert.deepEqual(values,round.rows.map(r=>[r.ai+'\n'+r.order.length+'위까지 확인',mark(r.x),mark(r.y)]))
  return href
}

async function checkTopic(topic) {
  const p=await visitor()
  const friend=await visitor()
  await p.goto(url+'?play')
  await p.locator('#tape:not([inert]) .tp-key').first().waitFor()
  const issue=await p.locator('html').getAttribute('data-issue')
  const board=local?null:await (await p.request.get(url+'data/'+issue+'.json')).json()
  const outing=makeOuting(board,topic)
  if (!local) {
    assert.equal(board.reference,issue)
    if (!outing.fixed) {
      const place=await visitor()
      const q=board.questions.find(q=>q.topic===topic)
      const item=q.lines.flatMap(l=>l.stops).find(s=>outing.names.includes(s.name) && s.name!==outing.pair[0])
      await place.goto(url+'brand/'+topic+'/'+item.id+'/')
      if (topic==='cafe' && await place.locator('#meet-data').count()) {
        const more=place.locator('a[data-me-game]')
        assert.equal(await more.getAttribute('href'),'/brand/cafe/'+item.id+'/?play')
        await more.tap()
        await place.waitForURL(url+'brand/cafe/'+item.id+'/?play')
      }
      const play=place.locator('a[data-entry-play]')
      assert.equal(await play.getAttribute('href'),'/#'+topic+'/'+item.id)
      await play.tap()
      const fromBrand=await checkStart(place,outing)
      assert.equal(fromBrand.pair[0],item.name)
      await answer(place,fromBrand,true)
      await place.goto(url+'#'+topic+'/ffffffffffff')
      await place.locator('.out-warning').filter({hasText:'기본 두 곳'}).waitFor()
      await place.close()
    }
  }
  await tab(p,topic)
  const round=await checkStart(p,outing)
  assert.deepEqual(round.pair,outing.pair)
  const counts=[outing.totalAnswers,outing.prefix2,round.total]
  if (outing.fixed) {
    assert.equal(outing.week,'2026-12-20')
    assert.deepEqual(counts,topic==='cafe'?[6,5,4]:[6,4,3])
    assert.deepEqual([...round.pair,round.count3,round.count4,round.answer],topic==='cafe'?
      ['빽다방','더벤티',0,4,'없다']:['도미노피자','피자헛',2,2,'2번'])
  } else {
    const q=board.questions.find(q=>q.topic===topic)
    assert.equal(outing.prefix2,q.lines.length)
    assert.equal(round.total,q.lines.filter(line=>line.stops.length>=3).length)
    if (q.answers) assert.equal(outing.totalAnswers,q.answers.length)
  }
  // A count question breaks the run of identical yes/no openers whenever one is available.
  const canCount=outing.names.some((a,i)=>outing.names.slice(i+1).some(b=>{
    const trial=outingRound(outing,a,b)
    return trial.kind==='count' && trial.count3<trial.total
  }))
  if (topic==='pizza' && canCount) {
    assert.equal(round.kind,'count')
    if (outing.fixed) assert.deepEqual(round.choices,['1번','2번','3번'])
    assert.equal(await choices(p).filter({hasText:'없다'}).count(),0)
  }
  await fit(p,true)
  const mine=await answer(p,round,true)
  const sample=await game(p).locator('.out-rows p').allInnerTexts()
  const prefix=outing.totalAnswers==null?'2위까지 이어진 답 '+outing.prefix2+'개 중 ':
    '전체 답 '+outing.totalAnswers+'개 중 2위까지 이어진 답은 '+outing.prefix2+'개, '
  assert.ok(sample.join(' ').includes(prefix+'3위까지 이어진 답은 '+round.total+'개예요.'),sample.join(' '))
  assert.equal(await game(p).locator('.out-source a').getAttribute('href'),outing.source)
  assert.ok((await game(p).locator('.out-source').innerText()).includes(outing.week))
  await fit(p)
  await friend.goto(url+'#'+topic)
  assert.deepEqual(await checkStart(friend,outing),round)
  assert.notEqual(await answer(friend,round,false),mine)
  await friend.close()

  // Repeating the same pair never changes the first winner.
  await game(p).locator('[data-out-again]').tap()
  const left=game(p).locator('select[data-out-player="0"]')
  const right=game(p).locator('select[data-out-player="1"]')
  await left.selectOption(outing.names.find(name=>!round.pair.includes(name)))
  await right.selectOption(round.pair[0])
  await left.selectOption(round.pair[1])
  assert.match(await game(p).locator('.out-warning[role=status]').innerText(),/처음 고른 좌우/)
  assert.deepEqual(await checkStart(p,outing),round)
  assert.equal(await answer(p,round,false,0),mine)
  await game(p).locator('[data-out-next]').tap()
  const next=await checkStart(p,outing)
  assert.notDeepEqual(next.pair.toSorted(),round.pair.toSorted())
  const another=outing.names.find(name=>!next.pair.includes(name) &&
    !(round.pair.includes(name) && round.pair.includes(next.pair[1])))
  await left.selectOption(another)
  const changed=await checkStart(p,outing)
  assert.deepEqual(changed.pair,[another,next.pair[1]])
  if (local && topic==='cafe') assert.equal(changed.kind,'count')
  await fit(p)
  const recentMap=await answer(p,changed,true)
  await tab(p,'side-a')
  await p.locator('#tape:not([inert]) .tp-key').first().waitFor()
  assert.equal(await game(p).count(),0)
  assert.equal(await p.locator('.tp-choices [aria-current=page]').getAttribute('href'),'?play')
  assert.equal(p.url(),url+'?play')
  await p.goBack()
  await game(p).locator('details.out-ledger').waitFor()
  assert.equal(p.url(),url+'#'+topic)
  assert.equal(await game(p).locator('a[data-out-map]').getAttribute('href'),recentMap)
  await p.goForward()
  await p.locator('#tape:not([inert]) .tp-key').first().waitFor()
  assert.equal(p.url(),url+'?play')
  await p.goBack()
  assert.equal(await game(p).locator('a[data-out-map]').getAttribute('href'),recentMap)
  await p.reload()
  assert.equal(await game(p).locator('a[data-out-map]').getAttribute('href'),recentMap)
  const ledger=game(p).locator('details.out-ledger')
  await ledger.locator('summary').tap()
  assert.equal(await ledger.locator('button').count(),2)
  await ledger.locator('[data-out-record="0"]').tap()
  assert.equal(await game(p).locator('a[data-out-map]').getAttribute('href'),mine)
  const invitation=game(p).locator('[data-out-invite]')
  const expected=await game(p).locator('#out-title').innerText()+'\n'+mine
  await p.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:undefined,configurable:true}))
  await invitation.tap()
  assert.equal(await game(p).locator('.out-note textarea').inputValue(),expected)
  await p.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{
    writeText:async value=>{window.copied=value}
  }}))
  await invitation.tap()
  assert.equal(await p.evaluate(()=>window.copied),expected)
  assert.match(await game(p).locator('.out-note').innerText(),/복사했어요/)
  const other=topic==='pizza'?'cafe':'pizza'
  await tab(p,other)
  await checkStart(p,makeOuting(board,other))
  assert.equal(await game(p).locator('.out-ledger').count(),0)
  await p.close()
  console.log(topic,outing.week,round.pair.join(' / '),round.answer,counts.join(' → '),round.count3,round.count4)
}

// Any deliberately copied song can join the places, whether or not the
// players took a quiz first. Nothing from a previous page is inherited.
async function checkCombined() {
  const p=await visitor()
  const title='여행 <첫 곡> / 구름 #1'
  const other='작은 종'
  const copied=()=>p.evaluate(()=>window.copied)
  const plan=p.locator('.tp-plan')
  const confirm=plan.locator('button').first()
  const link=p.locator('[data-out-map]')
  const tap=async selector=>{
    await p.locator(selector).first().tap()
    if (selector==='[data-out-answer]') await link.waitFor()
  }
  const requests=[]
  p.on('request',r=>requests.push(r.url()+' '+(r.postData()||'')))
  await p.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{
    writeText:async text=>{window.copied=text}
  },configurable:true}))
  await p.goto(url+'#pizza')
  await tap('[data-out-answer]')
  const pizza=await link.getAttribute('href')
  assert.equal(await plan.count(),0)
  await tab(p,'cafe')
  await tap('[data-out-answer]')
  const cafe=await link.getAttribute('href')
  await plan.locator('summary').tap()
  await fit(p)
  await confirm.tap()
  const places=await copied()
  assert.ok(places.includes(cafe) && places.endsWith(pizza))
  await tap('[data-out-invite]')
  assert.ok((await copied()).endsWith(cafe))
  assert.equal(await plan.locator('[role=status]').innerText(),'')
  await confirm.tap()
  assert.equal(await copied(),places)
  assert.equal(await game(p).locator('.out-note').innerText(),'')
  await tab(p,'side-a')
  await p.setViewportSize({width:320,height:568})
  await tap('[data-tp=write]')
  await p.locator('#tp-song').fill(title)
  await tap('[data-tp=extend]')
  await p.locator('#tp-second').fill(other)
  assert.equal(await plan.locator('dd').count(),2)
  await tap('[data-tp=make]')
  const songs=await copied()
  assert.ok(songs.includes('#tape/2/'))
  await plan.locator('summary').tap()
  assert.deepEqual((await plan.locator('dd').allTextContents()).slice(0,2),[title,other])
  await confirm.tap()
  const text=await copied()
  assert.ok(text.includes(songs) && text.endsWith(places))
  assert.equal(await p.locator('.tp-copy').innerText(),'')
  const stored=await p.evaluate(()=>JSON.stringify([localStorage,sessionStorage]))
  assert.ok(!stored.includes(title) && !stored.includes(encodeURIComponent(title)))
  await tab(p,'pizza')
  assert.equal(await link.getAttribute('href'),pizza)
  assert.equal(await choices(p).count(),0)
  await plan.locator('summary').tap()
  await confirm.tap()
  assert.equal(await copied(),text)
  await p.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:undefined}))
  await confirm.tap()
  assert.equal(await plan.locator('textarea').inputValue(),text)
  await plan.locator('button').last().tap()
  assert.equal(await plan.count(),0)
  await game(p).locator('.out-ledger').waitFor()
  await tab(p,'side-a')
  await tap('[data-tp=write]')
  assert.equal(await p.locator('#tp-song').inputValue(),'')
  await tap('[data-tp=extend]')
  assert.equal(await p.locator('#tp-second').inputValue(),'')
  await tab(p,'pizza')
  await tap('[data-out-again]')
  await tap('[data-out-answer]')
  assert.equal(await plan.count(),0)
  await tab(p,'cafe')
  assert.equal(await link.getAttribute('href'),cafe)
  await tap('[data-out-again]')
  await tap('[data-out-answer]')
  assert.equal(await plan.count(),1)
  await p.reload()
  assert.equal(await link.getAttribute('href'),cafe)
  assert.equal(await plan.count(),0)
  assert.ok(requests.every(req=>!req.includes(title) && !req.includes(encodeURIComponent(title))))
  await p.close()
}

// A background update can finish between pointer down and pointer up.
// Neither the saved edition nor the answer coordinates should change.
async function pendingEdition(topic) {
  const p=await visitor()
  let release
  const held=new Promise(resolve=>release=resolve)
  try {
    await p.route('**/data/**',async route=>{
      await held
      await route.fulfill({status:503,body:'UNEXPECTED PAYLOAD'})
    })
    await p.goto(url+(topic==='music'?'?play':'#'+topic),{waitUntil:'domcontentloaded'})
    const answer=p.locator(topic==='music'?'button[data-app-id="0"]':'button[data-out-answer]').first()
    await answer.waitFor()
    await p.evaluate(()=>document.fonts.ready)
    const before=await answer.boundingBox()
    const source=p.locator(topic==='music'?'.tp-front .tp-source-line':'.out-source .tp-source-line')
    const reference=await source.innerText()
    release()
    const hint=p.locator('.tp-status')
    await hint.filter({hasText:'주간판 응답 지연'}).waitFor()
    assert.equal(await source.innerText(),reference)
    const after=await answer.boundingBox()
    assert.ok(['x','y','width','height'].every(key=>Math.abs(after[key]-before[key])<=1))
    await hint.tap()
    const notice=p.locator('#refresh-note')
    assert.doesNotMatch(await notice.innerText(),/UNEXPECTED PAYLOAD/)
    assert.ok(await notice.evaluate(note=>document.activeElement===note))
    await answer.tap()
    await p.locator(topic==='music'?'.tp-verdict':'.out-result').waitFor()
    assert.equal(await hint.count(),0)
    assert.equal(await notice.count(),1)
  } finally {release();await p.close()}
}

try {
  if (TAPE_DIR) {
    ;({url,server}=await preview(TAPE_DIR,0))
  } else if (TAPE_SITE) {
    assert.equal(TAPE_SITE,'https://juljulpang.pages.dev/')
    url=TAPE_SITE
  } else {
    server=webServer(async()=>({state:'unavailable',reason:'missing-key'}))
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
    url='http://127.0.0.1:'+server.address().port+'/'
  }
  browser=await engine.launch(engine===chromium?{executablePath:process.env.CHROMIUM_PATH,args:['--mute-audio']}:{})
  if (TAPE_DIR) for (const topic of ['music','cafe','pizza']) await pendingEdition(topic)
  for (const topic of ['cafe','pizza']) await checkTopic(topic)
  await checkCombined()
  const blocked=await visitor()
  await blocked.addInitScript(()=>{
    Object.defineProperty(window,'localStorage',{get(){throw Error('disabled')}})
  })
  if (local) await blocked.route(url+'api/game**',route=>route.abort())
  await blocked.goto(url+'#cafe')
  await choices(blocked).first().tap()
  assert.match(await game(blocked).locator('.out-warning[role=status]').innerText(),/저장/)
  await game(blocked).locator('a[data-out-map]').waitFor()
  if (local) assert.match(await game(blocked).locator('.out-source').innerText(),/고정판/)
  await blocked.close()
  assert.deepEqual(errors,[])
  console.log(engine.name(),'두 사람과 두 장소, 첫 답 유지, 기기 분리, 저장 제한과 '+sizes.length+'개 화면 크기 통과')
} finally {
  await browser?.close()
  server?.close()
}
