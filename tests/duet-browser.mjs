// A two-person game in a single tab. No accounts, test keys, music requests or real picks.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createRequire } from 'node:module'
import { webServer } from '../server/web.mjs'
import { catalog } from '../public/lib/catalog.mjs'
import { weekAt } from '../public/lib/http.mjs'
import { candidates } from '../public/lib/levels.mjs'
import { duetBook, matchup, firstMoves } from '../public/lib/duet.mjs'

const {chromium,webkit}=createRequire(import.meta.url)('playwright')
const engine=process.env.ENGINE==='webkit'?webkit:chromium
const board={
  state:'cached',reason:'',reference:'5'.repeat(20),week:weekAt(Date.now()),version:'1.4',
  services:['One','Two','Three','Four'],
  questions:Object.entries(catalog).map(([topic,slug])=>({
    topic,slug,question:'어떤 '+topic+' 어때요?',
    lines:['ABC','ADE','AEF','BCA'].map((names,lane)=>({
      lane,domains:['share.test'],
      stops:[...names].map((name,i)=>({name,id:name.charCodeAt(0).toString(16).padStart(12,'0'),rank:i+1}))
    }))
  }))
}
const book=duetBook(candidates(board))
const match=matchup(book)
const [a,b]=match.boards.map(firstMoves)
const server=webServer(async()=>board)
server.listen(0,'127.0.0.1')
await once(server,'listening')
const root='http://127.0.0.1:'+server.address().port+'/'
let browser
try {
  browser=await engine.launch(engine===chromium?{executablePath:process.env.CHROMIUM_PATH,args:['--mute-audio']}:{})
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',locale:'ko-KR'})
  page.setDefaultTimeout(3500)
  const failures=[]
  page.on('pageerror',error=>failures.push(error.message))
  page.on('request',r=>{if(!r.url().startsWith(root)) failures.push(r.url())})
  const node=s=>page.locator(s)
  const see=s=>node(s).waitFor({state:'visible'})
  async function fit() {
    for(const [width,height] of [[320,480],[320,568],[360,740],[568,320],[844,390],[1440,900],[390,844]]) {
      await page.setViewportSize({width,height})
      const problem=await page.evaluate(()=>{
        const over=document.documentElement.scrollWidth>innerWidth+1
        const save=document.querySelector('[data-action="record"] span:last-child')
        if (save && save.getBoundingClientRect().height>parseFloat(getComputedStyle(save).fontSize)*1.6) return 'wrapped record label'
        const outside=[...document.querySelectorAll('#game .front:not(:disabled), #game button:not(:disabled), #game input')]
          .find(n=>{
            const r=n.getBoundingClientRect()
            return r.width && (r.left<0||r.right>innerWidth+1||r.top<0||r.bottom>innerHeight+1)
          })
        return over?'horizontal overflow':outside?.outerHTML.slice(0,126)||''
      })
      assert.equal(problem,'',width+'x'+height+' '+problem)
    }
  }
  async function play(path) {
    for (const col of path) {
      await node('[data-col="'+col+'"]').tap()
      await page.waitForTimeout(165)
    }
  }
  await page.goto(root)
  await see('.duet .front >> nth=0')
  await fit()
  assert.match(await node('#foot [data-action=pickmatch]').innerText(),/대결 고르기/)
  await node('#foot [data-action=pickmatch]').tap()
  await node('#duet-topic').selectOption('movie')
  assert.ok((await node('#sheetFoot a').getAttribute('href')).endsWith('/q/'+catalog.movie))
  assert.match(await node('.match-picker').innerText(),/최소 6번/)
  await node('#close').tap()
  assert.ok((await node('#foot .source').getAttribute('href')).endsWith('/q/'+catalog.music))
  assert.match(await node('.duet h2').innerText(),/다음 곡/)
  assert.equal(await node('.duet .teach').count(),0)
  assert.match(await node('.duet .step').innerText(),/1P/)
  assert.ok((await node('#foot .source').getAttribute('href')).endsWith('/q/'+catalog.music))
  await node('.duet .subject').tap()
  await see('#sheet[open]')
  assert.equal(await node('#sheetFoot a').getAttribute('href'),await node('#foot a').getAttribute('href'))
  await node('#close').tap()
  await play(a[1].path)
  await see('[data-action="pass"]')
  await fit()
  await page.reload()
  await node('[data-action="pass"]').tap()
  assert.match(await node('.duet .step').innerText(),/2P/)
  await play(b[0].path)
  await see('[data-action="pass"]')
  await fit()
  assert.match(await node('.handoff').innerText(),/바꿔/)
  assert.equal(await node('.duet-result').count(),0)
  await node('[data-action="pass"]').tap()
  await page.reload()
  await see('.duet')
  assert.match(await node('.duet .step').innerText(),/2P/)
  await play(a[0].path)
  await see('[data-action="pass"]')
  await node('[data-action="pass"]').tap()
  assert.match(await node('.duet .step').innerText(),/1P/)
  await play(b[0].path)
  await see('.duet-result')
  await fit()
  assert.match(await node('.duet-result h2').innerText(),/2P/)
  assert.match(await node('.duet-result').innerText(),/13번/)
  assert.match(await node('.duet-result').innerText(),/12번/)
  assert.equal(await node('.score-beats i').count(),25)
  await node('[data-action=listen]').tap()
  await see('.score-beats .playing')
  await node('[data-action=listen]').tap()
  assert.equal(await node('.score-beats .playing').count(),0)
  const file=page.waitForEvent('download')
  await node('[data-action=wav]').tap()
  const songFile=await file
  assert.ok(songFile.suggestedFilename().endsWith('.wav'))
  assert.equal(await songFile.failure(),null)
  await node('[data-action="proof"]').tap()
  await see('.switch-proof')
  assert.match(await node('.switch-proof .next-names').innerText(),/3쌍 중 2쌍/)
  assert.match(await node('.switch-proof').innerText(),/6번/)
  assert.match(await node('.switch-proof').innerText(),/7번/)
  assert.match(await node('.switch-proof').innerText(),/1P.*첫 수/)
  assert.equal(await node('.switch-proof .topic-counts a').count(),board.questions.length)
  for(const q of board.questions) assert.equal(await node('.switch-proof .topic-counts a[href$="/q/'+q.slug+'"]').count(),1)
  await node('#close').tap()
  const song='우리 첫 곡 <jazz> & #1'
  await node('#song').fill(song)
  await node('[data-action="record"]').tap()
  await see('.picked')
  await fit()
  assert.ok((await node('.picked').innerText()).includes(song))
  const links=await node('.picked a').evaluateAll(nodes=>nodes.map(a=>a.href))
  assert.equal(links.length,2)
  assert.equal(new URL(links[1]).searchParams.get('search_query'),song)
  await node('[data-action="round"]').tap()
  assert.doesNotMatch(await node('.subject').innerText(),/음악 앱/)
  await node('[data-action="tracks"]').tap()
  await see('.playlist')
  await node('[data-action="previous-duet"]').tap()
  await see('.duet-result')
  assert.equal(await node('.score-beats i').count(),25)
  assert.equal(await node('.duet-result .picked').count(),1)
  await node('[data-action="round"]').tap()
  await node('[data-action="tracks"]').tap()
  await see('.playlist')
  assert.ok((await node('.playlist').innerText()).includes(song))
  await node('[data-erase="0"]').tap()
  assert.equal(await node('.playlist a').count(),0)
  await node('#close').tap()
  await node('[data-action="solo"]').tap()
  await see('.play:not(.duet) .front >> nth=0')
  assert.match(await node('.step').innerText(),/1\/7/)
  await node('#help').tap()
  await node('[data-action="duet"]').tap()
  await see('.duet')
  await node('#foot [data-action=pickmatch]').tap()
  await node('#duet-topic').selectOption('movie')
  await node('.match-picker .primary').tap()
  await see('.duet')
  assert.match(await node('.subject').innerText(),/영화/)
  assert.ok((await node('#foot .source').getAttribute('href')).endsWith('/q/'+catalog.movie))
  await node('.front').first().tap()
  await node('#foot [data-action=pickmatch]').tap()
  await see('.match-warning')
  await node('#close').tap()
  assert.match(await node('.turns').innerText(),/1번/)
  await page.waitForTimeout(165)
  await play(a[0].path.slice(1))
  for (const option of [b[0],a[0],b[0]]) {
    await node('[data-action="pass"]').tap()
    await play(option.path)
  }
  await see('.duet-result')
  assert.match(await node('.duet-result h2').innerText(),/비겼/)
  for(const title of ['첫 선곡','둘째 선곡']) {
    await node('#song').fill(title)
    await node('[data-action=record]').tap()
  }
  assert.equal(await node('.duet-result .picked').count(),2)
  await fit()
  await node('.duet-result [data-action=tracks]').tap()
  await node('[data-erase="0"]').tap()
  await node('#close').tap()
  await node('#song').fill('다시 담았어요')
  await node('[data-action=record]').tap()
  assert.equal(await node('.duet-result .picked a').count(),4)
  assert.equal(await page.evaluate(()=>document.activeElement.closest('.picked')?.dataset.player),'1')
  assert.match(await node('.duet-result .picked[data-player="1"]').innerText(),/다시 담았어요/)
  assert.match(await node('.duet-result .picked[data-player="2"]').innerText(),/둘째 선곡/)
  await page.setViewportSize({width:320,height:568})
  await node('.duet-result [data-action=tracks]').tap()
  await node('[data-erase="1"]').tap()
  await node('#close').tap()
  await node('#song').fill('아주 긴 곡 제목을 넣어서 확인해요 '.repeat(4))
  await node('[data-action=record]').tap()
  await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight))
  await node('[data-action=round]').tap()
  await see('.duet')
  assert.ok(await page.evaluate(()=>scrollY<2))
  assert.ok((await node('.duet h2').boundingBox()).y>=0)
  assert.deepEqual(failures,[])
  console.log(engine.name(),'두 사람의 대결, 기록 복구, 검산, 선곡과 혼자 7판 통과')
} finally {
  await browser?.close()
  server.close()
}
