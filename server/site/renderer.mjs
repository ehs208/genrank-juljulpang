import { createRequire } from 'node:module'
import { topicsKO } from '../../public/lib/levels.mjs'
import {tripName} from '../../public/lib/trip.mjs'

// Render the very same stage component used by the game. Browsers see no API
// credentials, no private cache, no user's profile and no external requests.
export async function renderer(assets) {
  let browser
  try {
    const {chromium}=createRequire(import.meta.url)('playwright')
    const env=Object.fromEntries(['HOME','PATH','TMPDIR','LANG','LC_ALL','FONTCONFIG_PATH']
      .filter(key=>process.env[key]).map(key=>[key,process.env[key]]))
    browser=await chromium.launch({headless:true,env,executablePath:process.env.CHROMIUM_PATH,args:['--mute-audio']})
  } catch { throw Error('Playwright and Chromium are required') }
  try {
    const page=await browser.newPage({viewport:{width:1200,height:630},locale:'ko-KR',
      reducedMotion:'reduce',serviceWorkers:'block'})
    const base='https://render.invalid/'
    await page.route('**/*',route=>{
      const url=route.request().url()
      if (url===base) return route.fulfill({contentType:'text/html; charset=utf-8',body:
        '<!doctype html><html lang="ko"><head><link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/tape.css"></head><body></body></html>'})
      const file=url.slice(base.length).split('?')[0]
      if (!url.startsWith(base) || !assets.has(file)) return route.abort()
      return route.fulfill({body:assets.get(file),contentType:file.endsWith('.css')?'text/css':file.endsWith('.woff2')?'font/woff2':'text/javascript'})
    })
    await page.goto(base,{waitUntil:'load'})
    await page.addStyleTag({content:styles})
    const available=await page.evaluate(async brand=>{
      const {stageView}=await import('/lib/view.mjs')
      const {duelStage}=await import('/lib/duetview.mjs')
      const {ferry,pennant}=await import('/lib/ferry.mjs')
      const {platform,logo:trainLogo}=await import('/lib/metroart.mjs')
      await document.fonts.load('400 50px Jua','줄줄팡 음악 앱')
      const {initial}=await import('/lib/game.mjs')
      const {jellyDefs,jelly,wordmark}=await import('/lib/art.mjs')
      const ctx=document.createElement('canvas').getContext('2d')
      const glyph=text=>{
        ctx.clearRect(0,0,100,100)
        ctx.font='42px "Apple SD Gothic Neo","Malgun Gothic","Noto Sans CJK KR","Noto Sans KR",sans-serif'
        ctx.fillText(text,4,55)
        return ctx.canvas.toDataURL()
      }
      // Catch a missing Korean font before exporting either set of travel cards.
      const required=[...new Set('한글'+brand)]
      if (new Set(required.map(glyph)).size!==required.length) return false
      document.body.innerHTML=jellyDefs()+'<section class="copy"><div class="logo">'+wordmark()+
        '</div><b></b><p></p><small></small></section><div class="toy"></div>'
      const oldLogo=document.querySelector('.logo').innerHTML
      const {cassette}=await import('/lib/tapeart.mjs')
      globalThis.songCard=async()=>{
        document.body.className='song-cover'
        document.querySelector('.logo').innerHTML=oldLogo
        const title=document.querySelector('.copy b')
        title.style.fontSize='81px'
        title.textContent='첫 곡 내기'
        document.querySelector('.copy p').textContent='맞히면 내 곡, 틀리면 친구 곡'
        document.querySelector('.copy small').textContent='음악 앱 추천 퀴즈    /    출처: GenRank.com'
        document.querySelector('.toy').innerHTML=cassette([2,0],false,'A',true)
        await document.fonts.ready
      }
      globalThis.draw=({board,level,code,focus,title,subtitle,duel,landing,meeting})=>{
        const travel=!!(duel || landing || meeting)
        document.body.classList.toggle('train-cover',!!meeting)
        const copy=document.querySelector('.copy'), toy=document.querySelector('.toy')
        document.body.classList.toggle('trip-cover',travel)
        copy.querySelector('.logo').innerHTML=meeting?trainLogo+brand:travel?pennant+brand:oldLogo
        const label=copy.querySelector('b')
        label.textContent=title
        label.style.fontSize='70px'
        for (let size=69;size>=22 && (label.scrollHeight>166||label.scrollWidth>label.clientWidth);size--) label.style.fontSize=size+'px'
        if (label.scrollHeight>166||label.scrollWidth>label.clientWidth) throw Error('Long title')
        copy.querySelector('p').textContent=subtitle
        copy.querySelector('small').textContent='측정 주 '+board.week+'   /   출처: GenRank.com'
        if (!level && !travel) { toy.innerHTML=jelly(2); return '' }
        const view=!level?null:duel?duelStage(board,duel.match):stageView(level,board,0,null,code,{score:0},focus?[focus]:[])
        if (view && !duel) view.update(initial(level))
        const frame=view?.root.outerHTML || ''
        if (meeting) {
          toy.innerHTML=platform(null)
          if (meeting.kind==='home') copy.querySelector('small').textContent='서울 지하철에서 만날 곳    /    출처: GenRank.com'
        } else if (landing) {
          toy.innerHTML=ferry
        } else if (duel) {
          // The selected places live in a private fragment. The same picture
          // must fit every ballot, even when opened after a weekly refresh.
          toy.innerHTML=ferry
          copy.querySelector('small').textContent='AI 추천으로 만드는 여행 투표    /    출처: GenRank.com'
        } else toy.replaceChildren(view.root.querySelector('.machine'))
        return frame
      }
      return true
    },tripName)
    if (!available) throw Error('Korean font required')
    return {
      async song() {
        await page.evaluate(()=>globalThis.songCard())
        return page.screenshot({type:'png',animations:'disabled'})
      },
      async covers(boards) {
        const {prepareCards}=await import('../cloud/paint.mjs')
        return prepareCards(page,boards)
      },
      async draw(board,pageData) {
        const {kind,question,level,item,code,label,landing,meeting}=pageData
        const topic=topicsKO[question.topic]
        const title=meeting?(kind==='home'?'친구가 늦으면 어디서 볼까?':kind==='question'?'만날 카페 찾기':label):
          landing?landing.name || '친구들과 떠나는 섬 여행':kind==='home'?'우리 이번엔 어느 섬으로 갈까?':kind==='category'?label:
          kind==='brand'?item.name:topic+' 추천 퍼즐'
        const subtitle=meeting?(kind==='home'?'만날 역과 카페가 바뀌어요':'서울 지하철에서 만날 곳 찾기'):
          landing?(item?'이 섬을 넣어 투표 만들기':'섬 여행 투표 만들기'):kind==='home'?'단톡방에 올릴 섬을 골라요':level ? topic+' / '+level.total+'개를 '+level.par+'번에 터뜨려!' : topic+' / AI 추천 순서 보기'
        const frame=await page.evaluate(input=>globalThis.draw(input),{
          board,level,code,focus:item?.id,title,subtitle,duel:pageData.duel,landing,meeting
        })
        const png=await page.screenshot({type:'png',animations:'disabled'})
        return {frame,png}
      },
      close:()=>browser.close()
    }
  } catch (error) { await browser.close(); throw error }
}

const styles=`
  body{width:1200px;height:630px;display:flex;justify-content:space-between;align-items:center;padding:40px 60px;
    font-family:"Apple SD Gothic Neo","Malgun Gothic","Noto Sans CJK KR","Noto Sans KR",system-ui,sans-serif;
    background-color:#8ce8d7;background-image:radial-gradient(#ffffff59 2px,transparent 2.5px);background-size:27px 27px}
  .copy{width:552px;display:flex;flex-direction:column;align-items:flex-start;gap:22px;text-align:left}
  .logo{width:365px;transform:rotate(-5deg);margin-bottom:14px}
  .copy b{width:100%;letter-spacing:-.04em;line-height:1.15;word-break:keep-all;overflow-wrap:anywhere;text-wrap:balance;font-weight:950}
  .copy p{font-size:32px;font-weight:900;letter-spacing:-.025em;background:#ffefb9;border-radius:22px;padding:11px 19px}
  .copy small{font-size:22px;color:#21414a;font-weight:800}
  .toy{container-type:inline-size;width:500px;padding:19px;background:linear-gradient(102deg,#ffdf70,#ffc44c,#ffb23d);
    border-radius:42px;box-shadow:inset 0 5px 5px #ffefa0,0 0 0 4px #57384a,0 10px 2px 4px #c57143,0 14px 2px 4px #57384a,0 25px 30px #16746a42}
  .machine{--well:455px}
  .tile .label{font-family:inherit}
  .pointer{display:none}
  .front{pointer-events:none}

  body.song-cover{background:#fff5d9;color:#33233e}
  .song-cover .logo{width:300px}
  .song-cover .copy b{font-family:Jua,sans-serif;font-weight:400}
  .song-cover .copy p{color:#554254;background:none;padding:0}
  .song-cover .copy small{color:#68465a;margin-top:28px}
  .song-cover .toy{width:550px;padding:0;background:none;box-shadow:none;transform:rotate(6deg)}
  body.trip-cover{background:#faf9f5;color:#192533}
  .trip-cover .copy{gap:23px;width:559px}
  .trip-cover .logo{transform:none;display:flex;align-items:center;gap:15px;font:850 44px system-ui,sans-serif;color:#124697;margin:0;letter-spacing:-.05em}
  .trip-cover .logo svg{width:73px;height:66px}
  .trip-cover .copy b{font:820 76px/1.12 system-ui,sans-serif;letter-spacing:-.05em;white-space:normal;text-wrap:balance}
  .trip-cover .copy p{background:none;font:600 35px system-ui,sans-serif;padding:0;color:#435563}
  .trip-cover .copy small{font-size:21px;margin-top:32px;font-weight:500;color:#485461}
  .trip-cover .toy{width:535px;padding:0;background:none;border-radius:0;box-shadow:none;transform:translateY(38px)}
  .trip-cover .toy svg{width:100%;height:auto}
  .train-cover .toy{transform:none}
  .train-cover .toy svg{border-radius:20px;overflow:hidden}
  .train-cover .copy b{letter-spacing:-.035em}
`
