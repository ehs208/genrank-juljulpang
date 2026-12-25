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
        const goal=document.querySelector('.duet .occasion')
        if (goal?.textContent.includes('덜 누른 쪽이') && !goal.offsetHeight) return 'missing win condition'
        const input=document.querySelector('#song')
        if (input) {
          const label=input.labels[0]
          if (!label?.offsetHeight || !/[12]P/.test(label.innerText)) return 'missing DJ'
          if (!document.querySelector('.track-note')?.offsetHeight) return 'missing next action'
          if (label.getBoundingClientRect().bottom>input.getBoundingClientRect().top+1) return 'label overlaps input'
        }
        const save=document.querySelector('[data-action="record"] span:last-child')
        if (save && save.getBoundingClientRect().height>parseFloat(getComputedStyle(save).fontSize)*1.6) return 'wrapped record label'
        const outside=[...document.querySelectorAll('#game .front:not(:disabled), #game button:not(:disabled), #game input')]
          .find(n=>{
            const r=n.getBoundingClientRect()
            return r.width && (r.left<0||r.right>innerWidth+1||r.top<0||r.bottom>innerHeight+1)
          })
        if (innerWidth>=innerHeight*1.25 && innerHeight<=570 && document.querySelector('.duet-result')) {
          const bounds=s=>document.querySelector(s).getBoundingClientRect()
          const music=bounds('.listen-board')
          if (music.top<bounds('.mast').bottom+6 || music.bottom>bounds('#foot').top-6 || music.right>=bounds('.duet-result').left) return 'recording controls overlap'
        }
        const footer=document.querySelector('#foot').getBoundingClientRect()
        const overlap=[...document.querySelectorAll('.duet-result :is(button,a,input)')].some(n=>{
          const r=n.getBoundingClientRect()
          return r.width && r.right>footer.left && r.left<footer.right && r.bottom>footer.top && r.top<footer.bottom
        })
        if (overlap) return 'footer covers the result'
        const covered=[...document.querySelectorAll('.duet-result button, .duet-result a, .duet-result input')].find(n=>{
          const r=n.getBoundingClientRect()
          return r.width && !n.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))
        })
        return over?'horizontal overflow':outside?.outerHTML.slice(0,126) || (covered?'covered '+covered.outerHTML.slice(0,110):'')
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
  assert.match(await node('.duet .tip').innerText(),/맨 아래 하나/)
  await node('.duet .rail').first().locator('.tile').last().tap()
  assert.equal(await node('.show-bottom .front:enabled').count(),3)
  assert.match(await node('.duet .turns').innerText(),/0번/)
  assert.match(await node('.duet .tip').innerText(),/테두리/)
  await page.waitForTimeout(1650)
  assert.equal(await node('.show-bottom').count(),0)
  assert.match(await node('.duet .tip').innerText(),/맨 아래 하나/)
  assert.match(await node('.duet .occasion').innerText(),/두 판씩/)
  assert.equal(await node('.duet .controls [data-action=tracks]').count(),0)
  assert.equal(await node('.duet .controls [data-action=pickmatch]').count(),1)
  assert.equal(await node('.duet .press-here .tip').count(),1)
  assert.equal(await node('[data-action=pickmatch]').count(),1)
  assert.ok((await node('.duet .origin').getAttribute('href')).endsWith('/q/'+catalog.music))
  assert.match(await node('[data-action=pickmatch]').innerText(),/대결 고르기/)
  await node('[data-action=pickmatch]').tap()
  await node('#duet-topic').selectOption('movie')
  assert.match(await node('.preview-duel').innerText(),/그대로인 두 줄/)
  assert.ok((await node('#duet-variant option').first().innerText()).includes(' / '))
  assert.ok((await node('#sheetFoot a').getAttribute('href')).endsWith('/q/'+catalog.movie))
  assert.match(await node('.match-picker').innerText(),/최소 6번/)
  await node('#close').tap()
  assert.ok((await node('#foot .source').getAttribute('href')).endsWith('/q/'+catalog.music))
  assert.equal(await node('.duet h2').innerText(),'두 개부터 눌러도 질까?')
  assert.match(await node('.duet .occasion').innerText(),/덜 누른 쪽이 선곡/)
  assert.match(await node('.duet .quick-open').innerText(),/한 번씩 선택/)
  assert.equal(await node('.duet .teach').count(),0)
  assert.match(await node('.duet .step').innerText(),/1P/)
  assert.ok((await node('#foot .source').getAttribute('href')).endsWith('/q/'+catalog.music))
  await node('.duet .subject').tap()
  await see('#sheet[open]')
  assert.equal(await node('#sheetFoot a').getAttribute('href'),await node('#foot a').getAttribute('href'))
  assert.match(await node('.duet-lines').innerText(),/각 AI의 답변에 나온 순서/)
  await node('#close').tap()
  await play(a[1].path.slice(0,1))
  assert.match(await node('.duet .occasion').innerText(),/한 수에 한 박/)
  // Simulate a tab filling up on the last move of a saved game.
  await play(a[1].path.slice(1,-1))
  const blockSaving=()=>page.evaluate(()=>{
    const set=Storage.prototype.setItem
    Storage.prototype.setItem=function(...args) {
      if (this===sessionStorage) throw new DOMException('full','QuotaExceededError')
      return set.apply(this,args)
    }
  })
  await blockSaving()
  await play(a[1].path.slice(-1))
  await see('.handoff')
  assert.match(await node('.handoff').innerText(),/저장 실패/)
  await node('[data-action="pass"]').tap()
  await see('.duet .occasion')
  assert.match(await node('.duet .occasion').innerText(),/새로고침/)
  await page.reload()
  await see('.duet .turns')
  assert.match(await node('.duet .turns').innerText(),new RegExp('^'+(a[1].path.length-1)+'번'))
  await play(a[1].path.slice(-1))
  await see('.handoff')
  assert.doesNotMatch(await node('.handoff').innerText(),/저장 실패/)
  await see('[data-action="pass"]')
  await fit()
  await page.reload()
  await page.setViewportSize({width:320,height:568})
  const handoff=await node('[data-action="pass"]').boundingBox()
  const passTap=()=>page.touchscreen.tap(handoff.x+handoff.width/2,handoff.y+handoff.height/2)
  await passTap()
  await page.waitForTimeout(80)
  await passTap()
  await page.keyboard.press('2')
  assert.match(await node('.duet .step').innerText(),/2P/)
  assert.match(await node('.turns').innerText(),/^0번/)
  await page.locator('.duet:not([inert])').waitFor()
  assert.match(await node('.turns').innerText(),/^0번/)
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
  assert.match(await node('.song-proof p').innerText(),/1위만 같아요/)
  assert.match(await node('.song-proof a').innerText(),/원문/)
  assert.equal(await node('.song-proof strong').innerText(),'최선의 첫 수는 '+a[0].item.name+' → '+b[0].item.name)
  assert.match(await node('.listen-board').innerText(),/한 수에 한 박/)
  assert.equal(await node('.score-beats i').count(),25)
  await node('[data-action=listen]').tap()
  await see('.score-beats .playing')
  await node('[data-action=listen]').tap()
  assert.equal(await node('.score-beats .playing').count(),0)
  assert.match(await node('.listen-board').innerText(),/한 수에 한 박/)
  const file=page.waitForEvent('download')
  await node('[data-action=wav]').tap()
  const songFile=await file
  assert.ok(songFile.suggestedFilename().endsWith('.wav'))
  assert.equal(await songFile.failure(),null)
  await node('[data-action="proof"]').tap()
  await see('.switch-proof')
  assert.equal(await node('.practice').count(),1)
  assert.match(await node('.practice').innerText(),/1P.*첫 수/)
  const content=node('#content')
  await content.evaluate(n=>{n.scrollTop=n.scrollHeight})
  assert.ok(await content.evaluate(n=>n.scrollTop>0))
  await node('#close').tap()
  await node('[data-action="proof"]').tap()
  await see('.switch-proof')
  assert.equal(await content.evaluate(n=>n.scrollTop),0,'다시 연 풀이에서 연습판부터 표시')
  const column=i=>node('.practice [data-try="'+i+'"]')
  for (const [width,height] of [[320,480],[320,568],[568,320],[844,390],[390,844]]) {
    await page.setViewportSize({width,height})
    const hidden=await node('.practice button:enabled').evaluateAll(buttons=>buttons.filter(b=>{
      const r=b.getBoundingClientRect(),panel=b.closest('#content').getBoundingClientRect()
      return r.top<panel.top-1 || r.bottom>panel.bottom+1 ||
        !b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))
    }).map(b=>b.className))
    assert.deepEqual(hidden,[],width+'x'+height)
  }
  await page.keyboard.press('1')
  assert.match(await node('.practice-progress').innerText(),/1번/)
  assert.match(await node('.practice-info').innerText(),/아까는 B, 이번엔 A/)
  await node('.practice-reset').tap()
  await column(2).tap()
  assert.match(await node('.practice-progress').innerText(),/1번/)
  await node('.practice-reset').tap()
  assert.match(await node('.practice-progress').innerText(),/0번/)
  for(const i of a[0].path) {
    await column(i).tap()
    await page.waitForTimeout(168)
  }
  assert.match(await node('.practice-end').innerText(),/12.*12/)
  assert.match(await node('.practice-end').innerText(),/동점/)
  assert.match(await node('.practice-end').innerText(),/2P/)
  await node('.practice-reset').tap()
  assert.equal(await node('.practice .front:enabled').count(),3)
  await node('.practice-skip').tap()
  assert.ok(await node('.switch-proof .move-proof').first().evaluate(section=>{
    const r=section.getBoundingClientRect(),view=section.closest('#content').getBoundingClientRect()
    return r.top>=view.top-1 && r.top<view.bottom
  }))
  assert.match(await node('.switch-proof .next-names').innerText(),/3쌍 중 2쌍/)
  assert.match(await node('.switch-proof').innerText(),/6번/)
  assert.match(await node('.switch-proof').innerText(),/7번/)
  assert.match(await node('.switch-proof').innerText(),/1P.*첫 수/)
  assert.equal(await node('.switch-proof .topic-counts a').count(),board.questions.length)
  for(const q of board.questions) assert.equal(await node('.switch-proof .topic-counts a[href$="/q/'+q.slug+'"]').count(),1)
  await node('#close').tap()
  const song='우리 첫 곡 <jazz> & #1'
  assert.match(await node('.score-line').innerText(),/13번/)
  assert.match(await node('.duet-result h2').innerText(),/2P/)
  await node('#song').fill(song)
  await node('[data-action="record"]').tap()
  await see('.picked')
  await fit()
  assert.ok((await node('.picked').innerText()).includes(song))
  const links=await node('.picked a').evaluateAll(nodes=>nodes.map(a=>a.href))
  assert.equal(links.length,2)
  assert.equal(new URL(links[1]).searchParams.get('search_query'),song)
  await page.evaluate(()=>Object.defineProperty(navigator,'share',{configurable:true,value:undefined}))
  await node('[data-action=mix]').tap()
  const shared=await node('#mix-url').inputValue()
  assert.ok(shared.startsWith(root+'#mix/'+board.reference+'/0/'))
  assert.ok(!decodeURI(shared).includes('우리 첫 곡'))
  const send=node('[data-action=share-mix]')
  assert.equal(await send.count(),0)
  assert.ok(await node('[data-action=copy-mix]').isVisible())
  await node('#close').tap()
  await page.evaluate(()=>{
    window.sent=[]
    Object.defineProperty(navigator,'share',{value:async data=>{
      window.sent.push(data)
      if(window.sent.length===1) throw new DOMException('cancel','AbortError')
      if(window.sent.length===2) throw new DOMException('denied','NotAllowedError')
    }})
  })
  await node('[data-action=mix]').tap()
  assert.ok(await send.isVisible())
  const status=node('.mix-sheet [role=status]')
  const before=await status.innerText()
  await send.tap()
  assert.equal(await status.innerText(),before)
  await send.tap()
  assert.match(await status.innerText(),/링크 복사/)
  assert.equal(await node('#mix-url').inputValue(),shared)
  await send.tap()
  assert.deepEqual(await page.evaluate(()=>window.sent),Array(3).fill({title:'줄줄팡! 우리 합주',url:shared}))
  for (const [width,height] of [[320,568],[568,320],[390,844]]) {
    await page.setViewportSize({width,height})
    assert.ok(await node('.mix-sheet').evaluate(n=>n.scrollWidth<=n.clientWidth+1))
    assert.ok(await send.isEnabled())
    for(const action of [send,node('[data-action=copy-mix]')]) {
      assert.ok(await action.evaluate(n=>{
        const r=n.getBoundingClientRect()
        return n.contains(document.elementFromPoint(r.x+r.width/2,r.bottom-4))
      }),width+'x'+height+' 합주 보내기와 복사')
    }
  }
  await node('#close').tap()
  await page.goto(shared)
  await see('.duet-result.album')
  assert.match(await node('.album .score-line').innerText(),/13번/)
  assert.doesNotMatch(await node('.album').innerText(),/우리 첫 곡/)
  assert.equal(await node('.score-beats i').count(),25)
  assert.equal(await node('.picked, #song, [data-action=pickmatch]').count(),0)
  assert.equal(await node('[data-action=duet]').count(),1)
  assert.equal(await node('.album .song-proof a').getAttribute('href'),await node('#foot .source').getAttribute('href'))
  await fit()
  await node('[data-action=listen]').tap()
  await see('.score-beats .playing')
  await node('[data-action=listen]').tap()
  await node('[data-action=proof]').tap()
  await see('.switch-proof')
  assert.equal(await node('.practice').count(),1)
  await node('#close').tap()
  await node('.album [data-action=duet]').tap()
  await see('.duet-result .picked')
  assert.ok((await node('.picked').innerText()).includes(song))
  await page.goto(shared+'0')
  await see('.notice')
  await node('.notice h2:has-text("닫혔어요")').waitFor()
  await node('.notice button').tap()
  await see('.duet-result .picked')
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
  await node('[data-action=pickmatch]').tap()
  await node('#duet-topic').selectOption('movie')
  await node('.match-picker .primary').tap()
  await see('.duet')
  assert.match(await node('.subject').innerText(),/영화/)
  assert.ok((await node('#foot .source').getAttribute('href')).endsWith('/q/'+catalog.movie))
  await node('.front').first().tap()
  await node('[data-action=pickmatch]').tap()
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
  await node('[data-action=proof]').tap()
  await see('.switch-proof')
  assert.equal(await node('.practice').count(),0)
  await node('#close').tap()
  for(const [index,title] of ['첫 선곡','둘째 선곡'].entries()) {
    if (index) await page.reload()
    await see('#song')
    assert.ok((await node('label[for=song]').innerText()).includes((index+1)+'P'))
    if (index) assert.ok((await node('.pick-song').innerText()).includes('첫 선곡'))
    await fit()
    await node('#song').fill(title)
    await node('[data-action=record]').tap()
  }
  assert.equal(await node('.duet-result .picked').count(),2)
  assert.equal(await node('.duet-result .pick-song + .result-extras .bluff-result').count(),1)
  // A new order is usable now, even if this tab can only restore the old one.
  async function decide(line) {
    await node('.bluff-result').tap()
    assert.match(await node('.bluff-rule').innerText(),/게임이 최단 횟수를 계산/)
    await node('[data-secret="0"]').tap()
    assert.match(await node('.bluff-intro').innerText(),/자동 계산/)
    await node('[data-line="'+line+'"]').tap()
  }
  await decide(0)
  assert.equal(await node('.duet-unsaved').count(),0)
  await node('#close').tap()
  assert.equal(await node('.picked').first().getAttribute('data-player'),'1')
  await blockSaving()
  await decide(1)
  assert.match(await node('.bluff .duet-unsaved').innerText(),/새로고침하면 이 순서가 사라져요/)
  await node('#close').tap()
  assert.equal(await node('.picked').first().getAttribute('data-player'),'2')
  assert.match(await node('.duet-result .duet-unsaved').innerText(),/저장 실패/)
  await page.reload()
  await see('.picked >> nth=0')
  assert.equal(await node('.picked').first().getAttribute('data-player'),'1')
  assert.equal(await node('.duet-unsaved').count(),0)
  assert.ok((await node('.duet-result .picked a').first().getAttribute('aria-label'))?.includes('첫 선곡'))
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
  // The display name is measured input. Only known music destinations
  // get a link, and the title stays out of the puzzle address.
  const apps=['Melon','YouTube Music','Spotify','네이버 바이브','지니뮤직','FLO']
  const q=board.questions.find(question=>question.topic==='music')
  for (const row of q.lines) for(const item of row.stops) item.name=apps[item.name.charCodeAt(0)-65]
  await page.evaluate(()=>sessionStorage.clear())
  await page.reload()
  await see('.duet .front >> nth=0')
  for(const [i,path] of [a[1].path,b[0].path,a[0].path,b[0].path].entries()) {
    if (i) await node('[data-action=pass]').tap()
    await play(path)
  }
  await see('#song')
  await node('#song').fill(song)
  await node('[data-action=record]').tap()
  await node('.more-players').tap()
  await see('.player-search')
  assert.equal(await node('.player-urls a').count(),6)
  assert.ok((await node('#sheetFoot').innerText()).includes(board.week.replaceAll('-','.')))
  assert.equal(await node('#sheet a[href*="genrank.com/ko-kr/q/"]').count(),1)
  assert.ok((await node('#sheetFoot a').getAttribute('href')).endsWith('/q/'+catalog.music))
  assert.equal(await node('.player-search script').count(),0)
  for(const [width,height] of [[568,320],[640,360],[844,390],[320,480],[390,844]]) {
    await page.setViewportSize({width,height})
    assert.ok(await node('.player-urls a').first().evaluate(a=>{
      const b=a.getBoundingClientRect(),body=document.getElementById('content').getBoundingClientRect()
      return b.top>=body.top && b.bottom<=body.bottom && b.height>=44 &&
        a.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))
    }), 'show the first search link before scrolling at '+width)
    assert.equal(await node('.player-search .duet-source a:visible, #sheetFoot a:visible').count(),1)
  }
  await node('.player-dig').tap()
  assert.equal(await node('#sheet').isVisible(),false)
  assert.equal(await page.evaluate(()=>document.activeElement.id),'dig')
  await node('#dig [data-jump=game]').tap()
  assert.ok((await node('.picked').innerText()).includes(song))
  assert.equal(page.url(),root)
  assert.deepEqual(failures,[])
  console.log(engine.name(),'두 사람의 대결, 기록 복구, 검산, 선곡과 혼자 7판 통과')
} finally {
  await browser?.close()
  server.close()
}
