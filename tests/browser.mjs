// Optional browser journey. The loopback server supplies only this isolated test's synthetic ranks.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createRequire } from 'node:module'
import { webServer } from '../server/web.mjs'
import { catalog } from '../public/lib/catalog.mjs'
import { weekAt } from '../public/lib/http.mjs'

const { chromium, webkit } = createRequire(import.meta.url)('playwright')
const engine = process.env.ENGINE === 'webkit' ? webkit : chromium
const board = {
  state:'cached', reason:'', reference:'1'.repeat(20), version:'1.0', week:weekAt(Date.now()),
  services:['One','Two','Three','Four'],
  questions:Object.entries(catalog).map(([topic,slug])=>({
    topic, slug, question:'Test ' + topic,
    lines:['ABCD','BCDA','BCDA','CDAB'].map((order,lane)=>({
      lane, domains:['shared.test'],
      stops:[...order].map((name,i)=>({name, rank:i+1, id:name.charCodeAt(0).toString(16).padStart(12,'0')}))
    }))
  }))
}

// A fixed witness, intentionally independent of the optimizer. The first stage clears 1, 3, 3, 2.
const paths = ['0001','0002','0002','000013','000013','000013','000013']
const challenge = '#p3/' + board.reference + '/0/' + paths.join('.') + '~0000000'
let failure = null
const archive = structuredClone(board)
archive.reference='2'.repeat(20)
archive.state='archive'
archive.week=weekAt(Date.now()-7*86400000)
const older = archive.questions.find(q=>q.topic==='cafe').lines[0]
const [before,after,...rest] = older.stops
older.stops=[{...after,rank:1},{...before,rank:2},...rest]
const server = webServer(async ref => failure || (ref===archive.reference ? archive : board))
server.listen(0,'127.0.0.1')
await once(server,'listening')
const root = 'http://127.0.0.1:' + server.address().port + '/'
let browser
try {
  browser = await engine.launch(engine === chromium
    ? { args:['--mute-audio'], executablePath:process.env.CHROMIUM_PATH } : {})
  const page = await browser.newPage({
    viewport:{width:390,height:844}, hasTouch:true, isMobile:true, reducedMotion:'reduce', locale:'ko-KR'
  })
  page.setDefaultTimeout(6000)
  const failures = [], calls = []
  page.on('pageerror', error => failures.push(error.message))
  page.on('request', request => {
    if (!request.url().startsWith(root)) failures.push(request.url())
    if (request.url().includes('/api/')) calls.push(request.url())
  })
  await page.addInitScript(() => {
    for (const key of ['share','clipboard']) Object.defineProperty(navigator,key,{ value:undefined, configurable:true })
  })
  const el = css => page.locator(css)
  const tap = name => el('[data-action="' + name + '"]:visible').first().tap()
  const visible = css => el(css).first().waitFor({state:'visible'})
  const text = css => el(css).innerText()
  const href = css => el(css).getAttribute('href')
  async function checkSource(css) {
    const source = el(css + ' a')
    assert.equal(await source.innerText(), '출처: GenRank.com')
    const box = await source.boundingBox()
    assert.ok(box && box.y >= -1 && box.y + box.height <= page.viewportSize().height + 1)
  }
  async function openBuilder(tab = page) {
    await tab.locator('[data-action="data"]:visible').first().tap()
    assert.equal(await tab.locator('#content table, #content select').count(),0)
    const expected = await tab.locator('.rail').evaluateAll(nodes=>nodes.map(row=>
      [row.querySelector('.model').textContent,row.querySelector('.tile .label').textContent]))
    const first = await tab.locator('.first-list li').evaluateAll(nodes=>nodes.map(row=>
      [row.querySelector('.first-model').textContent,row.querySelector('strong').textContent]))
    if (expected.length) assert.deepEqual(first,expected)
    assert.ok(first.length>=3 && first.length<=4)
    assert.equal(await tab.locator('#sheetFoot a').getAttribute('href'),await tab.locator('#foot a').getAttribute('href'))
    const title = await tab.locator('.first-picks h3').innerText()
    const link = await tab.locator('#sheetFoot a').getAttribute('href')
    assert.equal(title,board.questions.find(q=>link.endsWith('/'+q.slug))?.question)
    await tab.locator('#content [data-action="builder"]').tap()
    assert.equal(await tab.locator('.insights table').count(),0)
    assert.equal(await tab.locator('.insights-question').innerText(),title)
  }
  async function play(order) {
    for (const col of order) {
      await el('[data-col="' + col + '"]').tap()
      // Allow the deliberate double-tap guard to release.
      await page.waitForTimeout(150)
    }
    await visible('.win')
    await checkSource('#foot')
  }

  await page.goto(root + challenge)
  await visible('.front')
  assert.equal(await el('#sound').getAttribute('aria-pressed'),'false')
  await el('#help').tap()
  for (const name of ['music','effects']) assert.equal(await el('[data-audio='+name+']').getAttribute('aria-pressed'),'false')
  await el('#close').tap()
  await tap('data')
  await checkSource('#sheetFoot')
  await tap('dismiss')
  assert.ok(!(await el('#sheet').evaluate(d=>d.open)))
  assert.match(await text('.tip'), /5,750점/)
  const startSource = await href('#foot a')
  await tap('enlarge')
  assert.equal(await el('.enlarged section').count(),3)
  assert.equal(await el('.enlarged .current').count(),3)
  assert.equal(await el('.available-bonus b').count(),1)
  assert.match(await text('.available-bonus'),/번개 \+10점.*shared\.test/s)
  await checkSource('#sheetFoot')
  await el('.enlarged [data-action=builder]').tap()
  for (const [index,q] of board.questions.entries()) {
    await el('.insights-topic select').selectOption({index})
    await checkSource('#sheetFoot')
    assert.equal(await href('#sheetFoot a'), await href('.insights-link'))
    assert.ok((await href('.insights-link')).endsWith('/'+q.slug))
    assert.match(await el('.insights-scope').textContent(), /최대 6위/)
    assert.equal(await text('.insights-question'),q.question)
    assert.equal(await el('.insights-winner').count(),2)
  }
  const reversals = el('.insights-reversals')
  assert.ok(await reversals.locator('button').count()>0)
  await reversals.locator('summary').tap()
  const storedPairs = () => page.evaluate(()=>Object.keys(localStorage).filter(k=>
    k.startsWith('jjp:selected-week:') || k.startsWith('jjp:compare:')))
  assert.deepEqual(await storedPairs(),[])
  const choices = el('.insights-pair').first().locator('select')
  const suggestion = reversals.locator('button').first()
  const original = (await suggestion.locator('strong').innerText()).split(' / ')
  await suggestion.tap()
  assert.equal(await reversals.evaluate(n=>n.open),false)
  assert.deepEqual(await choices.evaluateAll(nodes=>nodes.map(n=>n.value)),original)
  assert.match(await choices.last().innerText(),/6위 내 함께 추천 4곳, 게임 가능/)
  await choices.first().selectOption({label:'D'})
  await choices.last().selectOption({value:'C'})
  assert.equal((await storedPairs()).length,3)
  assert.match(await text('.insights-body'), /이 기기에 선택을 저장/)
  const paired = el('.insights-course')
  assert.match(await href('.insights-course'),/^\/#p3\/[0-9a-f]{20}\/m[1-9]\d*~[a-f0-9]{2}$/)
  const [custom] = await Promise.all([page.waitForEvent('popup'),paired.tap()])
  await custom.locator('.front').first().waitFor()
  assert.match(await custom.locator('.step').innerText(),/맞춤 1\/7/)
  assert.equal(await custom.locator('#foot a').getAttribute('href'),await href('.insights-link'))
  assert.deepEqual([...new Set(await custom.locator('.tile.chosen .label').allTextContents())].sort(),['C','D'])
  const labels = await custom.locator('.tile .label').allTextContents()
  for (const name of ['D','C']) assert.ok(labels.includes(name))
  // The two tabs share per-topic preferences, but the opener preserves the original pair.
  await openBuilder(custom)
  await custom.locator('.insights-topic select').selectOption({index:0})
  const other = custom.locator('.insights-pair').first().locator('select')
  await other.first().selectOption({value:'C'})
  await other.last().selectOption({value:'D'})
  await custom.locator('#close').tap()
  await choices.first().selectOption({value:'A'})
  await choices.first().selectOption({value:'D'})
  await custom.reload()
  await custom.locator('.front').first().waitFor()
  await openBuilder(custom)
  await custom.locator('.insights-topic select').selectOption({index:0})
  assert.deepEqual(await other.evaluateAll(nodes=>nodes.map(n=>n.value)),['C','D'])
  await custom.locator('#close').tap()
  for (let n=0;n<16 && !(await custom.locator('.win').count());n++) {
    if (!(await custom.locator('.front:enabled:visible').count())) break
    await custom.locator('.front:enabled:visible').first().tap()
    await custom.waitForTimeout(180)
  }
  await custom.locator('.win').waitFor()
  await page.waitForFunction(()=>document.querySelector('.insights-course strong').textContent.includes('이어하기'))
  await custom.locator('.discovery').tap()
  assert.deepEqual(await other.evaluateAll(nodes=>nodes.map(n=>n.value)),['D','C'])
  await custom.close()
  assert.equal(await el('#sheet').evaluate(d=>d.open),true)
  await el('.insights-topic select').selectOption({index:0})
  await el('.insights-return').tap()
  assert.deepEqual(await choices.evaluateAll(nodes=>nodes.map(n=>n.value)), ['D','C'])
  await el('#close').tap()
  assert.equal(await href('#foot a'),startSource)
  assert.equal(calls.length,1)
  await page.reload()
  await visible('.front')
  await openBuilder()
  assert.equal(await href('#sheetFoot a'),startSource)
  await el('.insights-return').tap()
  assert.equal(await el('.insights-topic select').evaluate(s=>s.selectedIndex), board.questions.length-1)
  assert.deepEqual(await choices.evaluateAll(nodes=>nodes.map(n=>n.value)), ['D','C'])
  await el('.insights-topic select').selectOption({index:board.questions.findIndex(q=>q.topic==='cafe')})
  await choices.first().selectOption({label:'D'})
  await choices.last().selectOption({value:'C'})
  await el('#close').tap()

  for (const [i,order] of paths.entries()) {
    if (i===1) {
      await openBuilder()
      assert.equal(await href('#sheetFoot a'),await href('#foot a'))
      assert.notEqual(await href('#sheetFoot a'),startSource)
      await el('.insights-return').tap()
      assert.equal(await href('#sheetFoot a'),startSource)
      assert.deepEqual(await choices.evaluateAll(nodes=>nodes.map(n=>n.value)), ['D','C'])
      await el('#close').tap()
    }
    if (i===6) assert.match(await text('.tip'),/번에 비우고 번개 \d+개 모으면 최고/)
    await play(i===0 ? '10001' : order)
    if (i===0) {
      assert.equal(await el('.win .fork-open').count(),1)
      await el('.fork-open').tap()
      assert.equal(await el('.fork-choice').count(),2)
      assert.match(await text('.fork-choice:first-child'), /B.*5번.*430점/s)
      assert.match(await text('.fork-choice:last-child'), /A.*4번.*530점/s)
      await el('.fork-choice').last().tap()
      assert.equal(await el('.fork-choice').last().getAttribute('aria-pressed'),'true')
      assert.match(await text('.fork-proof'),/2위/)
      assert.equal(await href('#sheetFoot a'),startSource)
      await el('#close').tap()
      assert.match(await text('.result-stat'),/430점/)
      await tap('breakdown')
      assert.equal(await el('.breakdown li').count(),5)
      assert.match(await text('.breakdown .insights-lede'), /400점.*3개 30점.*430점/)
      assert.equal(await el('.breakdown li p').count(),3)
      await checkSource('#sheetFoot')
      await el('#close').tap()
      await el('.discovery').tap()
      assert.equal(await href('#sheetFoot a'),startSource)
      assert.match(await text('.insights-verdict'), /4곳/)
      await el('#close').tap()
      await openBuilder()
      assert.deepEqual(await choices.evaluateAll(nodes=>nodes.map(n=>n.value)), ['D','C'])
      await el('#close').tap()
    }
    await tap('next')
  }
  assert.equal(await text('.total-score'),'5,650점')
  await tap('improve')
  assert.match(await text('.retry-score .score'),/^이번 [\d,]+점$/)
  assert.match(await text('.retry-score small'),/^기존 [\d,]+점$/)
  await play(paths[0])
  await tap('cancel')
  assert.equal(await text('.total-score'),'5,750점')
  assert.equal(await text('.end h2'),'친구와 무승부!')
  assert.match(await text('.record'), /5,750점.*5,650점/)
  assert.equal(await el('.retry-score').count(),0)
  const fact = await text('.end .discovery strong')
  assert.match(fact, /부터 .*번.*부터 .*번/)
  await el('.end .discovery').tap()
  assert.equal(await href('#foot a'),await href('.insights-link'))
  await checkSource('#sheetFoot')
  assert.equal(await href('#sheetFoot a'),await href('.insights-link'))
  await el('#close').tap()
  await tap('card')
  const label = await el('.result-card').getAttribute('aria-label')
  assert.match(label, /5,750점/)
  assert.ok(label.includes(fact))
  await visible('[data-action="save-card"]')
  for (const [width,height] of [[320,568],[568,320],[390,844]]) {
    await page.setViewportSize({width,height})
    assert.ok(await el('#content').evaluate(area=>{
      const box = area.getBoundingClientRect()
      return ['.download','.result-card'].every(selector=>{
        const r = area.querySelector(selector).getBoundingClientRect()
        return r.top>=box.top-1 && r.bottom<=box.bottom+1 && r.left>=box.left-1 && r.right<=box.right+1
      })
    }), 'Card and save control fit at '+width+'x'+height)
    await checkSource('#sheetFoot')
  }
  const file = page.waitForEvent('download')
  await tap('save-card')
  assert.match((await file).suggestedFilename().normalize('NFC'), /^줄줄팡-.*\.png$/)
  await el('#close').tap()
  // A deferred canvas encoder must not strand a user on the loading label.
  await page.evaluate(()=>{ HTMLCanvasElement.prototype.toBlob=()=>{} })
  await tap('card')
  await visible('[data-action="save-card"]')
  assert.ok(await el('.download').evaluate(a=>a.href.startsWith('data:image/png;base64,')))
  await el('#close').tap()
  await tap('share')
  assert.equal(await el('textarea').inputValue(),root+challenge)
  await el('#close').tap()
  await page.evaluate(()=>Object.defineProperty(navigator,'share',{
    configurable:true, value:async payload=>{ window.sharedText = payload.text }
  }))
  await tap('share')
  const shared = await page.evaluate(()=>window.sharedText)
  assert.ok(shared.includes(board.week) && shared.includes('출처: GenRank.com') && shared.includes(fact))
  await page.reload()
  assert.equal(await text('.total-score'),'5,750점')
  await tap('shuffle')
  await visible('.front')
  await checkSource('#foot')
  assert.equal(await text('.score'),'0점')
  assert.deepEqual(calls, Array(3).fill(root+'api/game?ref='+board.reference))
  const again = Date.now()+300000
  failure = {state:'unavailable',reason:'rate-limit',retryAt:again}
  await page.goto(root+'?play&limited')
  await visible('.retry-time')
  assert.match(await text('.notice'), /요청 한도/)
  assert.match(await el('#announce').textContent(),/요청 한도/)
  assert.match(await text('.retry-time'), /한국시간/)
  assert.equal(await el('.front').count(),0)
  await checkSource('#foot')
  failure = {state:'unavailable',reason:'network'}
  await tap('load')
  await visible('.notice button')
  assert.doesNotMatch(await text('.notice'), /요청 한도|한국시간/)
  assert.equal(await el('.front').count(),0)
  failure = {state:'unavailable',reason:'no-game'}
  await tap('load')
  await visible('.notice button')
  assert.match(await text('.notice'), /다음 일요일/)
  failure = null
  await tap('load')
  await visible('#tape .tp-keys')
  await el('.tp-duel').tap()
  await visible('.front')
  await checkSource('#foot')

  // Last week's board should stay open while the user consults the original source elsewhere.
  await page.evaluate(()=>localStorage.clear())
  failure = {...archive, state:'stale', reason:'pending'}
  await page.goto(root+'?prior#solo')
  await visible('.front')
  await openBuilder()
  await el('.insights-topic select').selectOption({index:board.questions.findIndex(q=>q.topic==='cafe')})
  assert.deepEqual(await storedPairs(),[])
  await choices.first().selectOption({label:'D'})
  await choices.first().selectOption({label:'A'})
  await choices.last().selectOption({value:'B'})
  const count = calls.length
  await el('.insights-detail summary').last().tap()
  const offset = await el('#content').evaluate(n=>{ n.scrollTop=n.scrollHeight; return n.scrollTop })
  await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
  await page.waitForTimeout(100)
  assert.equal(calls.length,count)
  assert.equal(await el('#sheet').evaluate(d=>d.open),true)
  assert.equal(await el('#content').evaluate(n=>n.scrollTop),offset)
  await el('#close').tap()
  failure=null
  await page.goto(root+'?current#solo')
  await visible('.front')
  assert.match(await text('.occasion'),/커피|영화|라면|주문|여행|음악|웹소설/)
  // Keep the comparison action and the measurement together as the phone rotates.
  const compare = el('#foot [data-action=choose]')
  for (const [width,height] of [[402,667],[320,480],[568,320],[390,844]]) {
    await page.setViewportSize({width,height})
    const [action,info,controls] = await Promise.all([
      compare.boundingBox(),el('#foot .measurement').boundingBox(),el('.controls').boundingBox()
    ])
    assert.ok(action.height >= 40 && action.x >= 0 && action.x + action.width < info.x)
    assert.ok(Math.abs(action.y - info.y) <= 1 && Math.abs(action.height - info.height) <= 1)
    assert.ok(action.y >= controls.y + controls.height && action.y + action.height <= height + 1)
    assert.ok(info.x + info.width <= width + 1)
    await checkSource('#foot')
    await compare.tap()
    await visible('.insights')
    assert.equal(await text('#sheetTitle'),'주제별 비교')
    await el('#close').tap()
  }
  await compare.focus()
  await page.keyboard.press('Enter')
  await visible('.insights')
  await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')))
  await page.keyboard.press('Escape')
  await el('#sheet').waitFor({state:'hidden'})
  assert.equal(await compare.evaluate(node=>node===document.activeElement),true)
  await openBuilder()
  assert.deepEqual(await choices.evaluateAll(nodes=>nodes.map(n=>n.value)), ['A','B'])
  assert.equal(calls.length,count+1)
  await el('details:has(.insights-history) summary').tap()
  await visible('.insights-history strong')
  assert.match(await text('.insights-history'), /4곳 중 1곳/)
  assert.equal(calls.at(-1),root+'api/game?ref='+archive.reference)
  await el('#close').tap()
  await page.emulateMedia({reducedMotion:'no-preference'})
  await page.goto(root+'?rotate#solo')
  await visible('.front')
  for (const digit of '1112') {
    await page.keyboard.press(digit)
    await page.waitForTimeout(180)
  }
  await visible('.win')
  const painted = () => el('#spark').evaluate(c=>{
    const ctx = c.getContext('2d')
    return ctx.getImageData(0,0,c.width,c.height).data.some((n,i)=>i%4===3&&n!==0)
  })
  await page.waitForTimeout(150)
  assert.equal(await painted(),true)
  await page.setViewportSize({width:844,height:390})
  await page.waitForTimeout(1400)
  assert.equal(await painted(),false)
  await tap('next')
  await visible('.front')
  assert.equal(await painted(),false)
  await checkSource('#foot')
  await page.evaluate(()=>location.hash='not-a-course')
  await visible('.notice h2')
  assert.match(await el('#announce').textContent(),/도전판은 닫혔어요/)
  assert.equal(await el('.front').count(),0)
  assert.deepEqual(failures,[])
  console.log(engine.name(), 'OK: sources, selections, seven stages, retry, card, challenge, reload, remix, recovery')
} finally {
  await browser?.close()
  server.close()
  server.closeAllConnections()
}
