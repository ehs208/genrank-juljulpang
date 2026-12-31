import {majority, majorityNote} from '../../public/lib/bluff.mjs'
import { weekHTML, compareTopThree } from './monday.mjs'
import { pairDeck } from '../../public/lib/pairs.mjs'
import { trios, priorRows, priorOrder } from '../../public/lib/trio.mjs'
import { trioPoster, bandButton } from '../../public/lib/trioart.mjs'
import { jellyPaint, jellyShapes, wordmark, icon } from '../../public/lib/art.mjs'
import { factory } from '../../public/lib/draw.mjs'
import { source } from '../../public/lib/view.mjs'
import { esc, journal } from '../../public/lib/article.mjs'
import { entryGuide, originIndex } from './entry.mjs'
import {tripName} from '../../public/lib/trip.mjs'
import {pennant} from '../../public/lib/ferry.mjs'
import {tripShell} from '../../public/lib/tripview.mjs'
import { firstView } from '../../public/lib/tapeview.mjs'
import { liveSide } from '../../public/lib/tape.mjs'
import { priorTrack } from '../../public/lib/beat.mjs'
import { isPreviousWeek } from '../source/edition.mjs'
export { esc }

export function robots(site) {
  return 'User-agent: *\nAllow: /\nSitemap: '+site+'sitemap.xml\n'
}
export function sitemap(site,pages) {
  const paths=pages.map(page=>'<url><loc>'+esc(site+page.path)+'</loc></url>')
  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+paths.join('\n')+'\n</urlset>\n'
}

export function missingDocument(root='/') {
  const href=esc(root)
  return `<!doctype html><html lang="ko" data-trip><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta name="theme-color" content="#faf9f5">
  <title>페이지를 찾을 수 없어요 | ${tripName}</title>
  <link rel="icon" href="${href}sail.svg" type="image/svg+xml">
  <link rel="stylesheet" href="${href}trip.css"></head>
  <body><main id="trip"><div class="tr-spread"><section class="tr-story">
  <a class="tr-brand" href="${href}">${pennant}${tripName}</a>
  <h1>페이지를 찾을 수 없어요</h1>
  <a href="${href}">커피 왕복 시간 계산하기</a>
  <a href="${href}#trip/meet">만날 역과 카페 찾기</a>
  <a data-tr-new-link href="${href}#trip">섬 여행 투표 열기</a>
  </section></div></main></body></html>`
}

function meta(page,site) {
  const title=esc(page.title), desc=esc(page.description)
  const travel=page.kind==='home' || !!page.landing || !!page.meeting
  // Weekly cards may already be cached under the same data reference.
  const version=page.meeting?.kind==='home'?'?v=departure':page.meeting?'?v=reply':travel?'?v=sail':''
  const url=esc(site+page.path), image=esc(site+page.image+version)
  return `<title>${title}</title>
  <meta name="description" content="${desc}">
  <link rel="canonical" href="${url}">
  <meta property="og:type" content="website">
  <meta property="og:locale" content="ko_KR">
  <meta property="og:site_name" content="${travel ? tripName : '줄줄팡!'}">
  <meta property="og:url" content="${url}">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${desc}">
  <meta property="og:image" content="${image}">
  <meta property="og:image:type" content="image/png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="${title} / ${desc}">
  <meta name="twitter:card" content="summary_large_image">`
}

function gameHead(source) {
  return source.replace('content="#faf9f5"','content="#fff5d9"')
    .replace(/(<link rel="icon" href="[^"]*)(?:sail|cup)\.svg"/,'$1icon.svg"')
}

// Only the home page has two public entry points. The game reuses its
// weekly questions and answers, but a link preview cannot run the switch.
export const songCover='og/first-song.png'
export function playDocument(source) {
  if (!source.includes('data-page-kind="home"') || !source.includes('<section id="tape"')) return source
  const site=source.match(/<link rel="canonical" href="(https?:\/\/[^"?&<>]+\/)">/)?.[1]
  if (!site) return source
  const card=meta({
    path:'?play',image:songCover,title:'첫 곡 내기 | 줄줄팡!',
    description:'여행 첫 곡은 누가 고를까요? 음악 앱을 하나씩 고르고 AI 추천 퀴즈를 풀어요. 맞히면 내 곡, 틀리면 친구 곡이 먼저예요.'
  },site)
  return gameHead(source).replace(/<title>[^]*?<meta name="twitter:card" content="summary_large_image">/,()=>card)
    .replace(' data-trip=""','')
}

export function replayOrder(board,previous) {
  const group=previous && trios(board)[0]
  if (!group) return ''
  return priorOrder(group.rows,priorRows(group,compareTopThree(board,previous,group.topic)))
}

export function withReplay(template,board,order='') {
  if (order && !/^[012]{3}(?:\.[012]{3}){3,5}$/.test(order)) throw Error('Invalid replay order')
  const extra=order?' data-prelude="'+order+'"':''
  return template.replace('<body>','<body data-encore="'+board.week+'" data-recording="'+board.reference+'"'+extra+'>')
}

export function render(template,site,board,page,frame='',previous=null) {
  const root=new URL(site).pathname
  const origins=originIndex(board,page)
  if (origins) board={...board,origins}
  const {question:q,level}=page
  const still=frame || '<section class="notice"><h2>'+esc(page.duel?'다음 곡은 누가 틀까?':q.question)+'</h2><p>'+
    (page.live?'맨 아래 같은 이름을 한 번에 모아 터뜨려요.':level?level.total+'개를 최소 '+level.par+'번에 터뜨려요.':'이 측정에는 이 이름으로 가능한 판이 없어요.')+'</p></section>'
  const weekly=weekHTML(root,board,page.weekly)
  const band=page.kind==='home' && trios(board)[0]
  const old=band && priorRows(band,compareTopThree(board,previous,band.topic))
  const pairs=band?.topic==='music' && pairDeck(band.rows,old)
  const score=pairs && (pairs.oldTwo==null ? '2위 안에 나란히 든 건 '+pairs.two+'쌍이에요.' :
    'AI마다 상위 세 앱은 그대로인데 2위 안에서 만난 조합은 <time>'+previous.week+'</time>의 '+pairs.oldTwo+'쌍에서 <time>'+board.week+'</time>의 '+pairs.two+'쌍으로 바뀌었어요.')
  const duelIntro=pairs && page.duel?.match.kind==='flip' && page.duel.match.boards[0].topic==='music' &&
    page.duel.match.boards.every(level=>level.rows.length===3 && level.total===9 && level.starts===2)
    ? '<aside class="pair-lead quick-lead"><h2>친구 몰래 첫 수를 골라요</h2>'+
      '<p>폰을 넘기면 친구가 AI 한 줄을 바꿔요. 더 빨리 비우는 첫 수가 선곡권을 따요.</p>'+
      '<a href="#bluff">한 수 승부 시작</a><p>'+majorityNote(majority(band.rows))+'</p>'+
      '<small>측정 주 '+board.week+' <a href="'+esc(source(board,'music'))+'" target="_blank" rel="noopener noreferrer">출처: GenRank.com</a></small></aside>' : ''
  const pairIntro=!pairs?'':'<aside class="pair-lead"><h2>우리 앱, 둘 다 뜰까?</h2><p>'+
    pairs.lanes+'곳의 AI가 고른 앱 '+pairs.items.length+'개. 두 개씩 짝을 지으면 '+pairs.total+'쌍이에요. '+score+
    ' 3위까지 봐도 '+(pairs.total-pairs.three)+'쌍은 한 답에 함께 나오지 않아요.</p>'+
    '<a href="#pair">두 앱 골라 맞히기</a><small>측정 주 '+board.week+' <a target="_blank" rel="noopener noreferrer" href="'+
    esc(source(board,'music'))+'">출처: GenRank.com</a></small></aside>'
  const stage=band?trioPoster(board,band,old,previous?.week):''
  const jump=weekly?'<button type="button" class="week-open" data-jump="monday">월요일마다 새 한 수</button>':''
  const record=page.live ? ' data-live="'+page.kind+'" data-topics="'+
    (page.questions||[q]).map(t=>t.topic).join(',')+'"' : level ? '' : ' data-record="yes"'
  const side=page.kind==='home' ? liveSide(board) : null
  // A visitor can switch to either place quiz before the weekly check returns.
  const opening=page.kind==='home' ? ['music','cafe','pizza'].map(topic=>{
    const question=board.questions.find(q=>q.topic===topic)
    if (!question || (topic==='music' && !side)) return ''
    const entry=JSON.stringify([board.reference,board.week,board.version,board.services,question])
    return ' data-'+topic+'="'+esc(entry)+'"'
  }).join('') : ''
  // The listening comparison identifies the current edition. An invitation
  // needs the older reference and question, even if the wording has changed.
  const priorQuestion=page.kind==='home' && previous?.state==='archive' && isPreviousWeek(previous.week,board.week) &&
    previous.questions.find(q=>q.topic==='music')
  const priorMusic=priorQuestion ? JSON.stringify([previous.reference,previous.week,previous.version,previous.services,
    {topic:'music',slug:priorQuestion.slug,question:priorQuestion.question,lines:priorQuestion.lines}]) : ''
  const prior=side && previous ? priorTrack(side,liveSide(previous)) : ''
  const tape=page.kind==='home' ? firstView(board,root,side,prior) : ''
  const trip=page.kind==='home' || page.landing || page.meeting ? tripShell(board,previous,root,page.landing,page.meeting) : ''
  const head=`<html lang="ko" data-site="${root}" data-issue="${board.reference}" data-week="${board.week}" data-page-kind="${page.kind}" data-course="${page.code||0}" data-focus="${page.item?.id??''}"${record}${trip?' data-trip=""':''}${tape?' data-tape="loading"':''}>`
  const intro=`<noscript><p class="noscript">퍼즐 조작에는 자바스크립트가 필요해요. 아래에서 추천 순서와 풀이를 볼 수 있어요.</p></noscript>`
  // A link can specify a different pair while the modules are in flight.
  // The CSP allows this constant script by hash. It never copies link text.
  // Freeze native choices even if both external scripts are still in flight.
  const guard=`<script>if(location.hash==='#trip'||location.hash.startsWith('#trip/'))document.documentElement.dataset.invitation=''
else if(location.hash||new URLSearchParams(location.search).has('play'))delete document.documentElement.dataset.trip
if(location.hash&&location.hash!=='#apps/01')document.documentElement.dataset.linked=''
else document.addEventListener('input',function lock(e){
  if(e.target.name!=='tp-opening'||!e.target.checked)return
  document.removeEventListener('input',lock)
  for(const button of document.querySelectorAll('#tape input[name=tp-opening]'))button.disabled=true
})</script>`
  const entry=page.meeting?template.replace('href="sail.svg"','href="cup.svg"'):trip?template:gameHead(template)
  return entry.replace('<html lang="ko">',head)
    .replace('<meta charset="utf-8">',tag=>trip?tag+guard:tag)
    .replace(/  <meta name="description"[^>]*>[^]*?<\/title>/,()=> '  '+meta(page,site))
    .replace(/(href|src)="((?:icon|sail|cup)\.svg|style\.css|tape\.css|trip\.css|coffee\.css|app\.mjs|lib\/start\.mjs)"/g,(_,attr,file)=>attr+'="'+root+file+'"')
    .replace('<div id="factory" aria-hidden="true"></div>',()=>'<div id="factory" aria-hidden="true">'+jellyShapes()+factory()+'</div>')
    .replace('<span id="mark" aria-hidden="true"></span>',()=>'<span id="mark" aria-hidden="true">'+wordmark()+'</span>')
    // A jelly can precede its shape but its paint must already exist on first draw.
    .replace('<div id="shell">',()=>trip+jellyPaint()+(tape?
      '<section id="tape" aria-label="줄줄팡 첫 곡 내기"'+opening+
      (priorMusic?' data-prior-music="'+esc(priorMusic)+'"':'')+(prior?' data-prior="'+esc(prior)+'"':'')+'>'+tape+'</section>'+
      '<p id="tp-loading" role="status"><span class="tp-wait">이번 주 추천을 확인하고 있어요.</span><span class="tp-queued">답을 골랐어요. 결과를 여는 중이에요.</span></p>':'')+
      '<div class="playground">'+entryGuide(root,board,page)+'<div id="shell">')
    .replace('<div class="tools">',()=>'<div class="tools">'+(band?bandButton():''))
    .replace(/<main id="game"[^]*?<\/main>/,()=>'<main id="game" tabindex="-1" inert>'+still+'</main>'+
      '<div class="board-loading" role="status"><span>젤리 준비 중</span></div>')
    .replace('한국어 전국','측정 주 '+board.week.replaceAll('-','.'))
    .replace('href="https://www.genrank.com/ko-kr"',()=> 'href="'+source(board,q.topic)+'"')
    .replace('  <canvas id="spark"',()=> `  <div class="more-plays">${jump}<button class="read-journal" type="button" data-jump="journal">${page.duel?(weekly?'추천 원문과 질문':'AI 추천 원문과 다른 질문'):page.kind==='brand' ? esc(page.label)+' 추천 근거' : page.live?'추천 순서와 다른 질문':'이 판의 풀이와 다른 질문'}<span aria-hidden="true">${icon('next')}</span></button></div>
  </div>
  ${intro}
  ${duelIntro}
  ${pairIntro}
  ${stage}
  ${weekly}
  ${tape?'<details id="puzzle-notes" open><summary>젤리 퍼즐에 쓴 질문과 추천 순서</summary>':''}
  ${journal(root,board,page,origins)}
  ${tape?'</details>':''}
  <details id="usage-note"><summary>이용 통계 안내</summary>
    <p>내 출구와 복귀 타이머는 이 기기의 브라우저에 저장해요. 출구와 시간 조건은 주소 뒤에 붙어 공유한 사람이 볼 수 있어요. 역 선택, 시간 조절, 출처, 지도, 저장과 타이머 동작은 횟수만 집계해요.</p>
    <p>여행 투표에서 후보 바꾸기와 지도 보기, 공유와 답장 복사 같은 동작의 횟수만 집계해요. 투표를 받는 링크에는 측정판과 선택 조건, 후보의 번호가 담겨요. 공유한 친구가 확인할 수 있어요. 최근 조건은 이 기기에 저장하고 처음부터 누르면 지워요.</p>
    <p>공개판에서는 페이지 요청, 화면 크기별 진행 단계와 화면을 띄운 시간(10초, 30초, 1분 이상), 문제 유형, 후보 변경과 재도전, 순서 비교, 곡 잇기와 링크 열기, 재생, 복사와 링크 클릭을 5분 단위로 합산해요. 진행 단계는 페이지당 한 번, 반복 동작은 종류별 최대 12번 세요.</p>
    <p>통계에는 IP 주소, 개인 식별자, 출발역과 시간 차, 카페, 여행지, 고른 답과 곡명, 답장 내용을 저장하지 않아요. 30일이 지난 집계는 다음 기록 때 지워요. 브라우저가 추적 거부 신호(DNT 또는 GPC)를 보내면 집계에서 제외해요.</p>
  </details>
  <canvas id="spark"`)
}
