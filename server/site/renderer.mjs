import { createRequire } from 'node:module'
import { topicsKO } from '../../public/lib/levels.mjs'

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
    const available=await page.evaluate(async()=>{
      const {stageView}=await import('/lib/view.mjs')
      const {duelStage}=await import('/lib/duetview.mjs')
      const {cassette}=await import('/lib/tapeart.mjs')
      const {fixed}=await import('/lib/tape.mjs')
      const {crossings}=await import('/lib/ranks.mjs')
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
      if (glyph('한')===glyph('글')) return false
      document.body.innerHTML=jellyDefs()+'<section class="copy"><div class="logo">'+wordmark()+
        '</div><b></b><p></p><small></small></section><div class="toy"></div>'
      globalThis.draw=({board,level,code,focus,title,subtitle,duel})=>{
        const copy=document.querySelector('.copy'), toy=document.querySelector('.toy')
        document.body.classList.toggle('tape-cover',!!duel)
        const label=copy.querySelector('b')
        label.textContent=title
        label.style.fontSize='70px'
        for (let size=69;size>=22 && (label.scrollHeight>166||label.scrollWidth>label.clientWidth);size--) label.style.fontSize=size+'px'
        if (label.scrollHeight>166||label.scrollWidth>label.clientWidth) throw Error('Long title')
        copy.querySelector('p').textContent=subtitle
        copy.querySelector('small').textContent='측정 주 '+board.week+'   /   출처: GenRank.com'
        if (!level) { toy.innerHTML=jelly(2); return '' }
        const view=duel?duelStage(board,duel.match):stageView(level,board,0,null,code,{score:0},focus?[focus]:[])
        if (!duel) view.update(initial(level))
        const frame=view.root.outerHTML
        if (duel) {
          const pair=[0,1]
          toy.innerHTML=cassette(pair,crossings(fixed.rows,pair).solo,false)
          copy.querySelector('small').textContent='측정 주 '+fixed.first+' ~ '+fixed.last+'   /   출처: GenRank.com'
        } else toy.replaceChildren(view.root.querySelector('.machine'))
        return frame
      }
      return true
    })
    if (!available) throw Error('Korean font required')
    return {
      async covers(boards) {
        const {prepareCards}=await import('../cloud/paint.mjs')
        return prepareCards(page,boards)
      },
      async draw(board,pageData) {
        const {kind,question,level,item,code,label}=pageData
        const topic=topicsKO[question.topic]
        const title=kind==='home'?'첫 곡은 누가 고를까?':kind==='category'?label:
          kind==='brand'?item.name:topic+' 추천 퍼즐'
        const subtitle=kind==='home'?'첫 곡, 카페, 피자 내기 한 판':level ? topic+' / '+level.total+'개를 '+level.par+'번에 터뜨려!' : topic+' / AI 추천 순서 보기'
        const frame=await page.evaluate(input=>globalThis.draw(input),{
          board,level,code,focus:item?.id,title,subtitle,duel:pageData.duel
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
  body.tape-cover{background:#fff5d9;color:#33233e}
  .tape-cover .copy b{font-family:Jua,system-ui,sans-serif;font-weight:400;line-height:1.12;letter-spacing:-.02em}
  .tape-cover .logo{width:298px}
  .tape-cover .copy p{background:#ffcf52;font-size:30px;border-radius:15px}
  .tape-cover .copy small{font-size:19px}
  .tape-cover .toy{width:505px;padding:0;background:none;border-radius:0;box-shadow:none;transform:rotate(-5deg)}
`
