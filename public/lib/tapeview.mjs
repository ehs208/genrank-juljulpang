import {esc,brand,group,question,categories,rankName} from './article.mjs'
import {icon, wordmark} from './art.mjs'
import {apps,allPairs,crossings,bestWitness,pairId,countChallenge,countClue,leadPreview,countPreview,orderSplit,sourceService,compareMethods} from './ranks.mjs'
import {ahead,omitted,recount} from './recount.mjs'
import {questionPages} from './catalog.mjs'
import {fixed,labelPair,mixFor,wonRound,orderGame} from './tape.mjs'
import {cassette,pickIcon,headphones} from './tapeart.mjs'
import {beatDeck,listeningTurn,restoreTrack,weekDelta} from './beat.mjs'
import {recentBeat,rematch as hasRematch,weekInvitation,weeklyProof} from './beatview.mjs'

const date=day=>day.slice(5).replace('-','.')
const stamp=side=>side.first===side.last?side.last:side.first+' ~ '+date(side.last)
const action=(key,label,type='tp-text')=>`<button type="button" class="${type}" data-tp="${key}">${label}</button>`
const original=(latest=false)=>`<a class="tp-source" href="${questionPages.music}" target="_blank" rel="noopener noreferrer" aria-description="음악 앱 질문의 최신 원문을 새 탭에서 열기">${latest?'최신 원문　':''}출처: GenRank.com${icon('eject')}</a>`
export function sourceLine(side,result=false,latest=true) {
  const note=result && !side.weekly?'<br>주별 AI와 측정 방식이 달라요.':''
  return `<div class="tp-source-line"><span>측정 주 ${stamp(side)}${note}</span>${original(latest)}</div>`
}
const rangeText=side=>side.weekly?date(side.first)+' 측정':'9주간'
const dateCount=side=>rangeText(side)+' AI 답변 '+side.rows.length+'개'
const modes=m=>m.gift || !m.board ? '' : `<div class="tp-modes" role="group" aria-label="측정 기간">
  <button type="button" data-tp="fixed" aria-pressed="${!m.side.weekly}">9주 모음</button>
  ${m.live?`<button type="button" data-tp="live" aria-pressed="${m.side.weekly}">${date(m.live.last)} 주간판</button>`:''}</div>`

const symbols={
  'side-a':'<path d="M9 17V6l11-2v11M9 10l11-2"/><ellipse cx="6" cy="17.5" rx="3" ry="2.5"/><ellipse cx="17" cy="15.5" rx="3" ry="2.5"/>',
  cafe:'<path d="M3 8h13v5q0 6-6.5 6T3 13Zm13 1h2a3 3 0 1 1 0 6h-2M2 21h18M7 5V3m5 2V3"/>',
  pizza:'<path d="M2 22 9 3q10 2 12 12ZM8 6q7 1 10 10"/><circle cx="9" cy="13" r="1"/><path d="m12 16 .1-.1"/>'
}
export function topicTabs(current='side-a') {
  return `<nav class="tp-choices" aria-label="친구와 정할 것">
    ${[['side-a','첫 곡'],['cafe','카페'],['pizza','피자']].map(([key,label])=>
      `<a data-topic="${key}" href="${key==='side-a'?'?play':'#'+key}"${key===current?' aria-current="page"':''}>
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2">${symbols[key]}</svg>${label}</a>`).join('')}
  </nav>`
}

// With scripts off the two native radio buttons still settle one practice round.
function printedBet(order,pair) {
  if (!order) return ''
  const lead=pair.indexOf(order.leader)
  const answer=i=>lead===i?'정답! 내 곡 먼저':'아쉽다! 친구 곡 먼저'
  return `<noscript>
    <div class="tp-practice" role="status">
      <strong class="tp-paper-left">${answer(0)}</strong>
      <strong class="tp-paper-right">${answer(1)}</strong>
      <p>나란히 나온 답 ${order.together.length}개에서 ${apps[order.leader].short} ${order.close[lead]} 대 ${order.close[1-lead]} 승!</p>
    </div>
    <p class="tp-unplugged">기본 두 앱으로 한 판 해 봐요. 기록은 남지 않아요.</p>
  </noscript>`
}

function ask(m,stats,order,challenge) {
  const option=(key,label,app)=> {
    const pending=app==null?key:'app'+app
    // Keep the first press while the bundle is loading.
    if (m.plain) return `<label class="tp-key" data-tp="${key}"${app==null?'':' data-app-id="'+app+'"'}><input type="radio" name="tp-opening" value="${pending}" autocomplete="off">${label}</label>`
    return `<button type="button" class="tp-key" data-tp="${key}"${app==null?'':' data-app-id="'+app+'"'}>${label}</button>`
  }
  const question=order?'AI가 두 앱을 연달아 추천할 때<br>어느 앱이 더 자주 앞에 왔을까?':
    challenge?`AI 답 ${stats.total}개 중 몇 번이나<br>두 앱이 함께 3위 안에 들었을까?`:
    'AI가 뽑은 앱 세 개에<br>이 둘이 같이 나온 적 있을까?'
  const keys=order?m.pair.map(n=>option('seat',apps[n].short,n)).join(''):
    challenge?challenge.options.map(n=>
      `<button type="button" class="tp-key" data-tp="count" data-guess="${n}">${n}번</button>`).join(''):
    option('yes',pickIcon(true)+'있다')+option('no',pickIcon(false)+'없다')
  return `<p id="tp-question" class="tp-stakes">${question}</p>
    <div class="tp-keys${order?' tp-twins':''}" role="group" aria-labelledby="tp-question">${keys}</div>${m.plain?printedBet(order,m.pair):''}`
}

// A mark represents the first app in one of the original answers.
function leadClue({together},labels,complete=false) {
  const shown=complete?together:leadPreview(together)
  const first=shown.map(s=>Number(s.x>s.y))
  const mark=i=>`<i class="tp-mark-${i}" aria-hidden="true"></i>`
  const row=first.map(mark).join('')
  const ai=new Set(together.map(r=>sourceService(r.ai)))
  return `<div class="tp-leads">
      <p>${complete?`먼저 나온 앱을 아래 표 순서대로 표시했어요.`:
        `나란히 나온 답 ${together.length}개 중<br>마지막 ${first.length}개에서 앞선 앱은?`}</p>
      ${!complete && ai.size===1?`<p>이 답은 모두 ${esc(sourceService(together[0].ai))}에서 나왔어요.</p>`:''}
      <div>${labels.map((name,i)=>`<span>${mark(i)}${name}</span>`).join('')}</div>
      <div class="tp-tally-tape" role="img" aria-label="앞선 앱 순서. ${first.map(i=>labels[i]).join(', ')}">${row}</div>
    </div>`
}

function hint(m,stats,order,challenge) {
  const {pair,side}=m
  const labels=pair.map(id=>apps[id].short)
  const clue=challenge && countPreview(stats.samples,challenge.options)
  const solo=stats.solo[0]
  const description=order?leadClue(order,labels):challenge?
    `<p>각 답의 앞 세 자리만 봐요.</p>${clue?`<p>${esc(clue)}</p>`:''}`:
    `<p>한 답의 첫 세 자리에 두 앱이 있으면 한 번이에요.</p>
      ${solo && solo<stats.total?`<p>${labels[0]}이 3위 안에 든 건 ${solo}번이에요.</p>`:''}`
  return `<details class="tp-clue">
    <summary>힌트 보기</summary>
    ${order?description:''}
    <q>${esc(side.question)}</q>
    <p>${dateCount(side)}${order?', 최대 6위까지':''}</p>${order?'':description}
    <p>원문 링크는 최신 답을 열어요.</p>
  </details>`
}

function intro(m,stats) {
  const {side,pair,gift}=m
  const order=gift ? gift.order && orderGame(side,pair,stats) : orderGame(side,pair,stats,m.saved.get(pairId(pair)))
  const challenge=!order && countChallenge(stats)
  const message=m.missed && gift?'이 주간판을 열 수 없어 같은 두 앱으로 9주 모음을 열었어요.':
    m.before && !order?apps[m.before.shared].short+' 하나를 그대로 두고 짝만 바꿨어요.':
    gift?.pick?'친구가 첫 곡을 부탁했어요.':gift?.second?'친구가 두 곡을 담아 보냈어요.':
    gift?.title?'친구가 한 곡을 담아 보냈어요.':
    gift?.range?'풀고 나면 친구가 본 두 결과를 비교해요.':gift?'친구가 고른 두 앱이에요.':''
  const delta=side.weekly && m.beats && !gift && weekDelta(m.weeks,pair,3)
  const launch=delta && beatDeck(m.weeks,pair)[0]
  const ear=listeningTurn(m)
  const answer=(ear?m.beatHistory.book:m.saved).get(pairId(pair))
  const played=answer!=null
  const first=played && (ear?answer:wonRound(answer,stats,pair))
  const stakes=answer===null?'답을 본 짝이에요. 이번엔 연습!':played?`다시 풀어도 첫 곡은 ${first?'내':'친구'} 차례예요.`:
    '한 번에 맞히면 <strong>내 곡</strong>, 틀리면 <strong>친구 곡</strong>!'
  const teaser=ear?'AI 한 곳의 추천 순서가 한 박이에요.':challenge ?
    `답 ${stats.total}개에 ${stats.solo[0]}번과 ${stats.solo[1]}번. 최소 ${challenge.least}번은 겹쳐요.` :
    delta ? `${date(m.weeks.days[0])} 대비 AI ${delta.rows.length}곳 중 ${delta.changed}곳의 음이 달라요` :
    dateCount(side)
  // A comparison without a playable weekly round stays below the question.
  const previous=recentBeat(m)
  const rematch=previous && hasRematch(m)
  return `${rematch?previous:''}<div class="tp-front">
    <div class="tp-ask">
      ${message?`<p class="tp-incoming">${message}</p>`:''}
      <h2 tabindex="-1" id="tp-title">${gift?'친구가 보낸 <em>음악 퀴즈</em>':'여행 <em>첫 곡</em>, 누가 고를까?'}</h2>
      ${gift?'<p class="tp-rule">친구 퀴즈는 연습으로 풀어요.</p>':`<p class="tp-rule">${stakes}</p>`}
      ${ear || delta && !challenge || gift?`<p class="tp-scope">${teaser}</p>`:''}
    </div>
    <div class="tp-motor">
      ${cassette(pair,!gift,side.weekly?'B':'A')}
    </div>
    <div class="tp-choose">
      ${ear?`<p class="tp-stakes">지난주와 달라진 한 박은?</p>
        ${action('ear',icon('play')+(played?'듣기 내기 다시 풀기':'5초 듣기 내기'),'tp-send tp-week-start')}
        <p class="tp-silent">소리 없이 순위로 풀어도 돼요.</p>`:ask(m,stats,order,challenge)}
    </div>
    <div class="tp-ref">
      ${ear?`<details class="tp-rehearse">
        <summary>횟수 맞히기 연습</summary>
        <p>두 앱이 같이 나온 횟수는 지난주와 같아요.<br>선곡권은 듣기 내기에서만 걸어요.</p>
        ${ask(m,stats,order,challenge)}
        ${hint(m,stats,order,challenge)}
      </details>`:hint(m,stats,order,challenge)}
      ${sourceLine(side,false,false)}
    </div>
  </div>
  <div class="tp-more">
      ${rematch?'':previous}
      ${m.gift?'':scoreText(m)}
      ${gift?.pick ? action('write',icon('note')+'내 첫 곡 고르기') : gift?.title ? action('gift',icon('note')+'곡명과 검색 링크 보기') :
        launch && !ear ? `<div class="tp-shortcuts">
          ${action('ear',icon('play')+(pairId(launch.pair)===pairId(pair)?'달라진 한 박 내기':'다른 짝으로 듣기 내기'))}
          ${action('write',icon('note')+'한 곡 보내기')}
        </div>` : action('write',icon('note')+'한 곡 보내기')}
  </div>`
}

function explanation(side,stats) {
  const {total,full}=stats
  return `<details class="tp-method"><summary>어떻게 셌나요?</summary>
    <p>1주에 1초씩, 그 주의 답변을 차례로 연주해요. 노란 칸은 고른 순위에서 처음 만난 답이고, 민트색 칸은 그보다 앞에서 만난 답이에요. 주간판은 한 주를 3초로 늘려요. 순위가 높을수록 각 악기의 높은 음이 나요. 둘 다 범위 밖이면 그 칸은 쉬어요.</p>
    <p>GenRank.com 한국어 전국 측정의 API에서 AI 한 곳이 한 주에 낸 답을 한 번으로 셌어요. 순위는 각 답에서 앱이 나온 순서예요.</p>
    <p>1위부터 2위까지 읽힌 ${total+side.excluded}개 중 3위까지 끊기지 않은 ${total}개를 써요. 순위가 비면 거기서 멈추고, 최대 6위까지만 봐요.</p>
    <p>4위까지 읽힌 건 ${full[4]}개, 5위까지 ${full[5]}개, 6위까지 ${full[6]}개예요. 짧은 답도 전체 ${total}개에 포함하고 빈자리를 채우지 않아요.</p>
    <p>${side.weekly?'측정 방식 v'+esc(side.rows[0].version)+'예요.':'주마다 AI 구성과 측정 방식이 달라요. 시기별 증감 비교에는 알맞지 않아요.'} 실제 이용자 수나 앱 품질 순위와는 달라요.</p>
    ${sourceLine(side)}
  </details>`
}

export function giftEvidence(m,sample) {
  const rank=[sample.x,sample.y].map((n,i)=>apps[m.pair[i]].short+' '+(n?n+'위':'미확인'))
  const n=m.stats.counts[m.depth]
  return `<div class="tp-sample">
    ${m.gift?.order && m.order && !m.gift.range?`<strong>나란히 나온 ${m.order.together.length}번 중 먼저 나온 횟수</strong>
      <p>${m.pair.map((id,i)=>apps[id].short+' '+m.order.close[i]+'번').join(', ')}</p>`:''}
    <p>${m.depth}위까지 ${m.stats.total}개 중 ${n}개에 두 앱이 나와요.</p>
    ${m.depth===3?'':`<p class="tp-listening">3위 안에선 ${m.stats.counts[3]}번, ${m.depth}위까지는 ${n}번이에요.</p>`}
    <p>${m.side.weekly?'측정 주':'9주 전체'} ${stamp(m.side)}</p>
    <p>예시　${sample.week} ${esc(sample.ai)}<br>${rank.join(', ')}</p>
    ${original(true)}
  </div>`
}

function routes({board,base}) {
  if (!base || !board) return ''
  const q=board.questions.find(q=>q.topic==='music')
  if (!q) return ''
  const link=(data,label=data.label)=>`<a href="${esc(base+data.path)}">${esc(label)}</a>`
  const category=categories.find(g=>g.topics.includes(q.topic))
  const names=(q.answers||q.lines).flatMap(l=>l.stops)
  const links=apps.flatMap(app=>{
    const item=names.find(s=>s.name===app.name)
    return item ? [link(brand(q,item),app.short)] : []
  })
  const first=new Map()
  for (const {stops} of q.lines) {
    if (stops.length<3 || stops[0].rank!==1) continue
    const item=stops[0]
    const count=first.get(item.id)?.count || 0
    first.set(item.id,{item,count:count+1})
  }
  const leaders=[...first.values()].sort((a,b)=>b.count-a.count)
  const total=leaders.reduce((n,x)=>n+x.count,0)
  const leaderLine=leaders.map(({item,count})=>{
    const label=apps.find(app=>app.name===item.name)?.short || item.name
    return `<li>${rankName(board,q.topic,item,label)} <b>${count}곳</b></li>`
  }).join('')
  return `<nav class="tp-index" aria-label="측정 자료와 퍼즐">
    <h3>${date(board.week)} 추천 순서로 더 놀기</h3>
    <p>${link(group(category))} ${icon('next')} ${link(question(q),'음악 앱 추천 질문')}</p>
    <div>${links.join(' ')}</div>
    ${total?`<section class="tp-first">
      <h4>AI ${total}곳이 맨 먼저 추천한 앱</h4>
      <ul>${leaderLine}</ul>
      <p>1~3위가 모두 있는 답만 셌어요.</p>
      ${sourceLine({first:board.week,last:board.week,slug:q.slug})}
    </section>`:sourceLine({first:board.week,last:board.week,slug:q.slug})}
  </nav>`
}

// A question seen in the weekly table must not spoil a separate sound wager.
function listedRounds(m) {
  // The automatic draw skips some apps. All pairs are still selectable by hand.
  return allPairs.map(p=>{
    const key=pairId(p)
    const ear=listeningTurn(m,p)
    const record=ear?m.beatHistory:m.progress
    const answer=(ear?record.book:m.saved).get(key)
    const won=answer==null?answer:ear?answer:wonRound(answer,crossings(m.side.rows,p),p)
    const pair=answer===undefined?p:record.order(p)
    return {pair,key,won,ear}
  })
}

function scoreText(m) {
  const rounds=listedRounds(m)
  const known=rounds.filter(r=>r.won!=null)
  if (!known.length && !rounds.some(r=>r.won===null)) return ''
  const won=known.filter(r=>r.won).length
  const label=known.length?
    `<span>${m.side.weekly?date(m.side.last):'9주'} 내 기록</span> ${known.length}쌍 중 ${won}쌍 정답`:'비교에서 본 짝 보기'
  return action('book',label+icon('next'),'tp-record')
}

function progress(m) {
  const rounds=listedRounds(m)
  if (!rounds.length) return ''
  const known=rounds.filter(r=>r.won!=null)
  const seen=rounds.filter(r=>r.won===null).length
  const right=known.filter(r=>r.won).length
  const temporary=m.progress?.temporary || m.side.weekly && m.beatHistory?.temporary
  return `<details class="tp-book"><summary>맞힌 짝 ${right}개 <span>${known.length} / ${rounds.length} 도전${seen?', 연습 '+seen:''}</span></summary>
    <p>${temporary?'이 화면에 머무는 동안만':'이 기기에서'} 첫 답만 기록해요. 다시 풀어도 첫 곡 차례는 그대로예요. 주간판은 새 측정 주에 다시 시작해요.</p>
    <div>${rounds.map(({key,pair,won,ear})=>{
      const status=won===null?'답을 본 짝, 연습':won===undefined?(ear?'듣기 도전':'도전'):won?'정답, 내 곡':'오답, 친구 곡'
      return `<button type="button" data-pair="${key}" aria-current="${pairId(m.pair)===key}"><span>${labelPair(pair)}</span>${status}</button>`
    }).join('')}</div>
  </details>`
}

function storageNote(m) {
  return m.progress?.temporary?'<p class="tp-caution" role="status">기기에 저장할 수 없어요. 이 화면을 닫거나 새로고침하면 첫 답이 사라져요.</p>':''
}

export function opener(m) {
  const {side}=m
  const stats=crossings(side.rows,m.pair)
  return `<div class="tp-wrap">
    <header class="tp-head">
      <div class="tp-logo" role="heading" aria-level="1"><a href="${esc(m.base || './')}" aria-label="행선지 여행 투표로 돌아가기">${wordmark()}</a></div>
      ${topicTabs()}
    </header>
    <div class="tp-pane">${intro(m,stats)}</div>
    ${m.plain?withoutScript(stats,m.pair):''}
    ${modes(m)}
    ${weekInvitation(m)}
    <div class="tp-bottom">
      ${m.board ? `<a class="tp-duel" href="#duel">${icon('play')}둘이서 젤리 퍼즐</a>` :
        `<a class="tp-duel" href="${esc(m.base || './')}?play">${m.keyless?'설정 후 주간판 열기':'주간판 연결하기'}</a>`}
      ${!m.gift?progress(m):''}
    </div>
    ${!m.gift?`<p class="tp-monday">${m.live?'월요일 오전 9시부터 새 주간판을 확인해요. 두 앱을 추천한 순서가 바뀌었을까요?':
      m.board?'이번 주는 짝 맞히기에 쓸 조합이 부족해요. 9주 모음으로 즐겨 주세요.':
      m.keyless?'서버에 GenRank API 키가 없어 9주 모음을 열었어요. 주간판과 젤리 퍼즐은 서버에 키를 설정하고 다시 시작하면 열려요.':
      '저장한 9주 모음으로 재생 중이에요. 주간판과 젤리 퍼즐에는 새 자료가 필요해요.'}</p>`:''}
    ${m.archived?`<p class="tp-caution">친구가 보낸 ${m.live.last} 주간판이에요. <a href="${esc(m.base||'./')}?play">최신판 열기</a></p>`:''}
    ${m.statsResult?'':storageNote(m)}
    <div class="tp-extras">${explanation(side,stats)}${routes(m)}</div>
    <div class="sr" role="status" aria-live="polite" aria-atomic="true"></div>
  </div>`
}

// Let readers without scripting check the same opening pair, week by week.
function withoutScript(stats,pair) {
  const weeks=[...new Set(stats.samples.map(row=>row.week))]
  const cells=weeks.map(week=>{
    const rows=stats.samples.filter(row=>row.week===week)
    const {counts}=crossings(rows,pair)
    return `<tr><th scope="row">${date(week)}</th><td>${rows.length}</td><td>${counts[3]}</td><td>${counts[4]}</td></tr>`
  }).join('')
  const {counts,total,full}=stats
  const order=orderGame(fixed,pair,stats)
  const scores=hits=>pair.map((id,i)=>apps[id].short+' '+hits[i]+'번').join(', ')
  const recap=order?`<p>두 앱이 연달아 나온 답 ${order.together.length}개에서는 ${scores(order.close)} 먼저였어요.
    ${order.skip?`사이에 ${apps[order.skip.id].short}만 낀 답 ${order.skip.extra.length}개를 더하면 ${scores(order.skip.counts)} 먼저였어요.`:''}
    두 앱이 같이 나온 답 ${order.shared.length}개를 모두 세면 ${scores(order.all)} 먼저였어요.</p>`:''
  return `<noscript><section class="tp-static"><h3>${labelPair(pair)}</h3>
    ${recap}
    <p>소리를 듣거나 곡을 보내고 카페와 피자를 고르려면 자바스크립트를 켜 주세요. 아래는 같은 답의 3위와 4위 안에 두 앱이 함께 나온 횟수예요.</p>
    <table><caption>측정 주 ${stamp(fixed)} ${original()}</caption>
    <thead><tr><th scope="col">측정 주</th><th scope="col">답변 수</th><th scope="col">3위 안</th><th scope="col">4위 안</th></tr></thead>
    <tbody>${cells}</tbody><tfoot><tr><th scope="row">합계</th><td>${total}</td><td>${counts[3]}</td><td>${counts[4]}</td></tr></tfoot></table>
    <p>3위까지 연속해서 읽은 답 ${total}개 중 4위도 확인된 답은 ${full[4]}개예요. 질문 원문은 최신 측정으로 열려요.</p>
    </section></noscript>`
}

export function firstView(board,base,weekly,prior='') {
  const live=weekly && mixFor(weekly).length?weekly:null
  const weeks=restoreTrack(live,prior)
  // Choices are native inputs. All actions that need the app stay disabled.
  return opener({board,base,plain:true,live,side:fixed,saved:new Map(),pair:[0,1],weeks,beats:beatDeck(weeks,[0,1]).length})
    .replaceAll('<button ','<button disabled ').replaceAll('<select ','<select disabled ')
}

function insight(stats,depth,pair) {
  const {counts,samples}=stats
  const n=counts[depth], before=counts[depth-1], delta=n-before
  if (!delta) return n===0 ? '이 선 안에 두 앱을 같이 넣은 답은 하나도 없었어요.' :
    '한 칸 앞과 같아요. 이 순위에서 새로 만난 답은 없었어요.'
  const left=samples.filter(s=>s.meet===depth && s.x===depth).length
  const right=delta-left
  const parts=[left,right].flatMap((count,i)=>count?[apps[pair[i]].short+' '+count+'번']:[])
  return `${depth}위에 ${parts.join(', ')}. 이 칸에서만 ${delta}번 처음 만났어요.`
}

// Compare both cutoffs on exactly the same answers in the headline and table.
function completeAt({samples},depth) {
  const rows=samples.filter(s=>s.length>=depth)
  const count=k=>rows.filter(s=>s.meet && s.meet<=k).length
  return {length:rows.length,both:count(3),same:count(depth)}
}

function shorterMatches(stats,depth,complete) {
  const extra=stats.counts[depth]-complete
  return depth>3 && extra>0 ? ` 짧은 답에서도 ${extra}번 함께 나왔어요.` : ''
}

function orderJump(stats,depth) {
  const {example}=orderSplit(stats,depth)
  return example?action('flip',icon('play')+date(example.week)+' 순서가 갈린 두 답 듣기','tp-jump tp-text'):''
}

function orderEvidence({stats,depth,pair,side}) {
  const {left,right,sharedWeeks,splitWeeks,example}=orderSplit(stats,depth)
  if (!sharedWeeks) return ''
  const names=pair.map(n=>apps[n].short)
  const earlier=[left,right].map((n,i)=>`<span>${names[i]} <b>${n}번</b></span>`).join('')
  const line=s=>`<li><b>${esc(s.ai)}</b><span>${s.x<s.y?names[0]:names[1]} ${Math.min(s.x,s.y)}위 → ${s.x<s.y?names[1]:names[0]} ${Math.max(s.x,s.y)}위</span></li>`
  const note=sharedWeeks===1?'이 주에 두 앱을 모두 꼽고도 순서가 갈렸어요.':
    `함께 나온 ${sharedWeeks}주 중 ${splitWeeks}주는 같은 주에도 AI마다 순서가 갈렸어요.`
  const same=left && right?'같은 주 안에서 순서가 갈린 적은 없어요.':
    `모든 답에서 ${names[left?0:1]} 쪽이 더 앞에 나와요.`
  return `<section class="tp-order" aria-labelledby="tp-order-title">
    <h3 id="tp-order-title">둘 중 어느 앱이 먼저였을까?</h3>
    <p>${depth}위 안에 함께 나온 답 ${left+right}개에서 먼저 나온 횟수예요.</p>
    <div class="tp-tally">${earlier}</div>
    <p>${example?note:same}</p>
    ${example?`<p><strong>${example.week} 측정</strong>에서 순서가 갈린 두 답이에요.</p>
    <ol>${line(example.left)}${line(example.right)}</ol>
    <button type="button" class="tp-text" data-tp="reverse" aria-pressed="false">${icon('play')}순서가 뒤집힌 두 박 듣기</button>
    <div class="tp-order-alert" role="status"></div>`:''}
    ${sourceLine(side)}
  </section>`
}

export function proof(m) {
  const {stats,depth,side,pair}=m
  const {total,counts,samples}=stats
  const weeks=[...new Set(samples.map(s=>s.week))]
  const witness=bestWitness(stats,depth,m.week)
  const active=m.week || witness.week
  const row=s=>`<tr><th scope="row">${esc(s.ai)}</th>${[s.x,s.y].map(r=>
    `<td${r && r<=depth?' class="tp-hit"':''}>${r?r+'위':'미확인'}</td>`).join('')}<td>${s.length}위</td></tr>`
  const blocks=weeks.map(week=>{
    const group=samples.filter(r=>r.week===week), hits=group.filter(r=>r.meet && r.meet<=depth).length
    return `<button type="button" data-week-pick="${week}" aria-pressed="${active===week}" aria-description="${week} 측정, ${group.length}개 중 ${hits}개에 두 앱이 함께 등장">
      <span>${group.map(s=>`<i class="${s.meet && s.meet<=depth?s.meet===depth?'tp-added':'tp-lit':''}"></i>`).join('')}</span>
      <b>${hits}</b><small>${date(week)}</small></button>`
  }).join('')
  const selected=samples.filter(s=>s.week===active)
  const systems=[...new Set(samples.map(s=>s.version.split('.')[0]))]
  const detail=systems.map(version=>{
    const subset=samples.filter(s=>s.version.split('.')[0]===version)
    const hits=subset.filter(s=>s.meet && s.meet<=depth).length
    const sizes=weeks.map(day=>subset.filter(s=>s.week===day).length).filter(Boolean)
    const low=Math.min(...sizes), high=Math.max(...sizes)
    return `<p>v${esc(version)} 계열　${subset[0].week} ~ ${date(subset.at(-1).week)}<br>3위까지 읽힌 AI는 매주 ${low===high?low:low+'~'+high}곳. 답 ${subset.length}개 중 ${hits}개에 함께 나왔어요.</p>`
  }).join('')
  const complete=completeAt(stats,depth)
  const change=depth===2 ? '3위까지 읽힌 '+total+'개에서 첫 두 자리만 봐요.' :
    depth===3 ? '앱 3개가 모두 확인된 답만 세요.' : complete.length ?
    `${depth}위까지 읽힌 ${complete.length}개만 비교하면 3위 안 ${complete.both}개, ${depth}위 안 ${complete.same}개예요.${shorterMatches(stats,depth,complete.same)}` :
    `${depth}위까지 읽힌 답이 없어 그 전에 만난 답만 표시해요.`
  const example=[witness.x,witness.y].map((n,i)=>apps[pair[i]].short+' '+(n?n+'위':'미확인'))
  return `<div class="tp-read">
    <div class="tp-readout"><span>${depth}위까지 같이 나온 답</span><strong>${counts[depth]}<small> / ${total}</small></strong></div>
    <p class="tp-labels">${change}</p>
    <div class="tp-dial" role="group" aria-label="몇 위까지 볼까요?">${[2,3,4,5,6].map(n=>
      `<button data-depth="${n}" type="button" aria-pressed="${n===depth}">${n}위</button>`).join('')}</div>
    <p class="tp-insight">${insight(stats,depth,pair)}</p>
    ${orderJump(stats,depth)}
    <div class="tp-cells${side.weekly?' tp-single':''}">${blocks}</div>
    ${side.weekly?'':`<div class="tp-step">
        <button type="button" data-step="-1" ${active===weeks[0]?'disabled':''}>이전 주</button>
        <span>${date(active)}</span>
        <button type="button" data-step="1" ${active===weeks.at(-1)?'disabled':''}>다음 주</button>
    </div>`}
    <div class="tp-chart-key"><p class="tp-legend">한 칸이 한 답이에요. ${side.weekly?'':'날짜를 누르면 그 주의 답이 보여요.'}</p>${original()}</div>
    ${weeklyProof(m)}
    ${systems.length>1?`<details class="tp-periods"><summary>측정 방식별로 ${depth}위까지 따로 세기</summary>${detail}
      <p>주마다 AI 수와 측정 방식이 달라요. 주별로 늘고 줄었다고 보긴 어려워요.</p>${sourceLine(side)}</details>`:''}
    <div class="tp-witness">
      <p><b>${active} &nbsp; ${esc(witness.ai)}</b><br>${example.join(', ')}</p>
      ${original(true)}
    </div>
    ${side.weekly?'':`<button class="tp-text tp-slow" type="button" data-tp="slow" data-date="${active}">${icon('play')}${date(active)}만 3초로 늘려 듣기</button>
      <div class="tp-alert" role="status"></div>`}
    <details class="tp-values"${m.expanded?' open':''}><summary>${date(active)}의 AI ${selected.length}개 모두 보기</summary>
      <table><caption>${active} 측정 v${esc(witness.version)} ${original(true)}</caption>
      <thead><tr><th scope="col">AI</th>${pair.map(n=>`<th scope="col">${apps[n].short}</th>`).join('')}<th scope="col">읽은 끝</th></tr></thead>
      <tbody>${selected.map(row).join('')}</tbody></table>
      <p>순위는 한 답에서 앱이 나온 순서예요. 미확인은 읽은 범위에 없는 경우예요. 원문은 최신판으로 열려요.</p>
    </details>
    ${orderEvidence(m)}</div>`
}

function periods({live,pair,depth,side}) {
  const line=edition=>{
    const {counts,total}=crossings(edition.rows,pair)
    return `<span${side===edition?' class="tp-selected"':''}>${edition.weekly?date(edition.last):'9주 모음'} <b>${counts[depth]} / ${total}</b></span>`
  }
  const within=fixed.rows.some(r=>r.week===live.last)
  return `<div class="tp-vs">
    <p>${depth}위까지 함께 나온 답 / 전체 답</p>
    <div>${line(fixed)}${line(live)}</div>
    <small>${date(fixed.first)} ~ ${date(fixed.last)} 모음에 ${date(live.last)} 측정이 ${within?'포함돼요.':'없어요.'}</small>
  </div>`
}

function comparison(before,pair,stats) {
  const prior=apps[before.pair.find(id=>id!==before.shared)].short
  const next=apps[before.other].short
  const base=stats.solo[pair.indexOf(before.other)]
  return `3위 안에 ${apps[before.shared].short} 등장 ${before.total}번. 함께 든 횟수는 ${prior} ${before.previous}번, ${next} ${before.count}번이에요. ${next} 자체는 전체 ${stats.total}개 중 ${base}번 등장했어요.`
}

export function discovery(m) {
  const {stats,depth,pair}=m
  const {counts,solo,total,full}=stats
  const compare=depth!==3 ?
    `3위 안 ${counts[3]}번, ${depth}위까지 <em>${counts[depth]}번</em>` :
    `3위 안에 같이 <em>${counts[3]}번</em>`
  const {same,both}=completeAt(stats,depth)
  const shorter=shorterMatches(stats,depth,same)
  const proof=typeof m.answer==='number' && depth===3 && countClue(pair.map(i=>apps[i].short),solo,counts[3])
  const message=proof || (m.before ? comparison(m.before,pair,stats) :
    depth>3 && full[depth]<total ? full[depth] ?
      `전체 ${total}개 중 ${depth}위까지 읽힌 ${full[depth]}개만 보면 ${both}번 → ${same}번이에요.${shorter}` :
      `${depth}위까지 읽힌 답이 없어 앞에서 만난 횟수만 세요.` :
    `${total}개 답에서 ${apps[pair[0]].short} ${solo[0]}번, ${apps[pair[1]].short} ${solo[1]}번이 3위 안에 들었어요.`)
  const {side}=m
  return `<h3>${compare}</h3>
    ${m.compare?periods(m):`<p class="tp-finding">${message}</p>`}
    ${sourceLine(side,true)}`
}

export function hasTurn(m) {
  return m.statsResult && !m.gift && m.side===m.playedSide && m.firstAnswer!==null
}

// Both tallies come from the same answers. A toggle can include answers
// separated by other names, but it cannot change the bet or its winning side.
export function orderSlice(m) {
  const {order}=m
  const {together,shared,skip}=order
  const middle=skip && apps[skip.id].short
  const modes=[
    {id:'near',caption:'나란히',name:'붙어 나온 답',rows:together,counts:order.close},
    ...skip?[{id:'skip',caption:middle+' 낀 답도',name:middle+' 낀 답까지',rows:skip.rows,counts:skip.counts}]:[],
    ...shared.length>together.length?[{id:'all',caption:'간격 무관',name:'둘 다 나온 답',rows:shared,counts:order.all}]:[]
  ]
  const {id:range,name,rows,counts}=modes.find(mode=>mode.id===m.range) || modes[0]
  const leader=counts[0]===counts[1]?-1:Number(counts[1]>counts[0])
  const subset=range==='skip'?skip.extra:range==='all'?shared.filter(s=>Math.abs(s.x-s.y)>1):together
  const key=omitted(order,range,m.omit) || recount(order,range)?.options[0]
  const sample=key?.removed.length===1?key.removed[0]:subset.findLast(s=>Number(s.x>s.y)===leader) || subset.at(-1)
  return {modes,range,name,rows,counts,leader,sample}
}

// The comparison is grouped by measurement version, not arbitrary date ranges.
const byVersion=periods=>periods.map(p=>'v'+esc(p.version)).join('와 ')+' 각각에서는 역전이 없어요'

export function comparisonNote(m,range,result='') {
  if (!m.order || !range || range==='near' || m.side!==fixed) return ''
  const {rows}=orderSlice({...m,range})
  const {periods,combinedOnly}=compareMethods(rows,m.stats.samples)
  if (!combinedOnly) return ''
  const study=recount(m.order,range)
  if (!study) return ''
  const claim=result?`9주 합계에선 <strong>${result}!</strong>`:'9주 합계에선 역전돼요.'
  return `<p class="tp-evidence-note">${claim}<br>${byVersion(periods)}.<br>나란히 추천한 AI와 주만 세면 <b>${study.both.join(' 대 ')}</b>예요.</p>`
}

const tally=([left,right])=>left+right?`<b>${left}</b> 대 <b>${right}</b>`:'해당 없음'

export function omitService(m) {
  const choice=omitted(m.order,m.range,m.omit)
  if (!choice) return '한 곳을 고르면 그 AI가 답한 횟수만 뺄게요.'
  const labels=m.pair.map(id=>apps[id].short)
  const k=ahead(choice.remaining)
  const lead=k===2?'동점':labels[k]+' 우세'
  const adding=choice.counts[0]+choice.counts[1]-m.order.together.length
  const phrase=`추가한 ${adding}개 중 ${choice.extra}개가 이 AI의 답이에요.`
  return `${phrase}<br>빼고 세면 ${tally(choice.remaining)}, <strong>${lead}</strong>`
}

function comparePeriods(m,methods,names,middle,study) {
  const {periods,total,services,combinedOnly}=methods
  const {baseline,full,sameAI,sameWeek,both}=study
  const moreAI=baseline.ais.size!==full.ais.size
  const moreWeeks=baseline.weeks.size!==full.weeks.size
  const prior=moreAI||moreWeeks?`<div class="tp-baseline">
    <h4>비교 대상을 맞추면?</h4>
    <dl>
      ${moreAI?`<dt>기존 AI ${baseline.ais.size}곳만</dt><dd>${tally(sameAI)}</dd>`:''}
      ${moreWeeks?`<dt>기존 ${baseline.weeks.size}개 주만</dt><dd>${tally(sameWeek)}</dd>`:''}
      ${moreAI&&moreWeeks?`<dt>두 조건 모두</dt><dd>${tally(both)}</dd>`:''}
    </dl>
    <p>‘기존’은 두 앱이 나란히 나온 답의 AI와 측정 주예요. 해당 AI와 주만 남겨 다시 셌어요.</p>
  </div>`:''
  const mode=middle?middle+' 포함':'간격 무관'
  const intro=combinedOnly?byVersion(periods):'측정 방식별로 나눠 보면?'
  const cells=({near,chosen})=>`<td>${tally(near)}</td><td>${tally(chosen)}</td>`
  const small=periods.find(({near})=>near[0]+near[1]===1)
  return `<details class="tp-order-method">
    <summary>${intro}</summary>
    <table>
      <caption>${names[0]} 대 ${names[1]}<br>두 앱 중 먼저 나온 횟수</caption>
      <thead><tr><th scope="col">측정 방식</th><th scope="col">나란히</th><th scope="col">${mode}</th></tr></thead>
      <tbody>${periods.map(group=>`<tr><th scope="row">v${esc(group.version)}<small>${date(group.first)} ~ ${date(group.last)}</small></th>${cells(group)}</tr>`).join('')}</tbody>
      <tfoot><tr><th scope="row">9주 합계</th>${cells(total)}</tr></tfoot>
    </table>
    <p>시기마다 측정 방식과 참여한 AI가 달라요.${small?' v'+esc(small.version)+'에서 나란히 나온 답은 하나뿐이에요.':''}
      <a href="https://www.genrank.com/methodology?hl=ko" target="_blank" rel="noopener noreferrer">젠랭크 측정 방식${icon('eject')}</a></p>
    ${prior}
    ${study.options.length?`<label>AI 한 곳의 답을 빼면?
      <select data-omit aria-label="빼고 볼 AI">
        <option value="">모두 포함</option>
        ${services.map(s=>study.options.find(o=>o.ai===s.name)).filter(Boolean).map(o=>
          `<option value="${o.id}"${m.omit===o.id?' selected':''}>${esc(o.ai)} (${o.removed.length}개)</option>`).join('')}</select></label>
      <p class="tp-omission" role="status" aria-atomic="true">${omitService(m)}</p>
      <button data-tp="to-ticket" type="button" class="tp-text"${m.omit?'':' hidden'}>이 조건으로 둘째 곡 내기 ↑</button>`:''}
    ${sourceLine(m.side)}
  </details>`
}

export function orderPanel(m) {
  const {pair,order,side}=m
  const names=pair.map(i=>apps[i].short)
  const {skip,shared}=order
  const middle=skip && apps[skip.id].short
  const {modes,range,name,rows,counts,leader,sample}=orderSlice(m)
  const study=recount(order,range)
  const cut=omitted(order,range,m.omit)
  const key=cut || study?.options[0]
  const services=new Set(rows.map(row=>sourceService(row.ai)))
  const weeks=new Set(rows.map(row=>row.week))
  const scope=services.size===1?esc(sourceService(rows[0].ai))+' 한 곳의 '+weeks.size+'주':
    'AI '+services.size+'곳, '+weeks.size+'주'
  const runner=Number(order.close[1]>order.close[0])
  const changed=leader<0?'동점이에요.':
    runner===leader?`${names[leader]} 우세!`:`<strong>${names[leader]} 역전!</strong>`
  const effect=skip && (skip.counts[0]===skip.counts[1]?'동점이에요.':
    skip.counts[runner]<skip.counts[1-runner]?'순서가 뒤집혀요.':'같은 앱이 앞설까요?')
  const total=k=>`<b>${counts[k]}번</b>${range==='near'?'<small class="sr"> 먼저</small>':
    `<small class="tp-addends">${order.close[k]} + ${counts[k]-order.close[k]}</small>`}`
  const conclusion=range==='skip'?`사이에 ${middle}만 낀 답 ${skip.extra.length}개를 더하면 ${changed}`:
    range==='all'?`떨어진 답도 모두 더하면 ${changed}`:
    skip?`사이에 <strong>${middle}</strong>만 낀 답 ${skip.extra.length}개를 더하면 ${effect}`:
    modes.length>1?'두 앱이 떨어진 답도 더하면?':'둘 다 나온 답에선 늘 붙어 있었어요.'
  const firstRank=Math.min(sample.x,sample.y)
  const edge=Number(sample.x>sample.y)
  const marker=(id,rank)=>`<span>${rank}위 <b>${names[id]}</b></span>`
  const end=Math.max(sample.x,sample.y)
  const space=end-firstRank-1
  const bridge=range==='skip' && space?`<span class="tp-skipped">${firstRank+1}위 <b>${middle}</b></span>`:
    space?`<span>다른 앱 <b>${space}개</b></span>`:''
  const example=`<figure class="tp-itinerary">
      <div>${marker(edge,firstRank)}${bridge}${marker(1-edge,end)}</div>
      <figcaption>${date(sample.week)} 측정　${esc(sample.ai)}의 예</figcaption>
    </figure>`
  const ordered=rows.toReversed()
  const examples=ordered.map(s=>{
    const a=Math.min(s.x,s.y),b=Math.max(s.x,s.y)
    const first=Number(s.x>s.y), next=1-first
    const gap=range==='skip' && skip.extra.includes(s)?`<small>${middle} ${a+1}위</small>`:''
    const removed=cut?.removed.includes(s)
    return `<tr${removed?' class="tp-removed"':''}><th scope="row"><small>${date(s.week)} 측정 v${esc(s.version)}</small>${esc(s.ai)}${removed?'<small>뺀 답</small>':''}</th>
      <td>${names[first]} ${a}위${gap}</td><td>${names[next]} ${b}위</td></tr>`
  }).join('')
  const filterName=key && esc(key.ai.replace('Microsoft ','').replace(' Haiku 5.5',''))
  const focusCut=cut?`<div class="tp-cut-score" tabindex="-1" role="status">
     <button class="tp-dropped" type="button" data-tp="check-cut">${filterName} 답 ${key.removed.length}개 보기 ↓</button>
     <strong>빼면 ${key.remaining.join(' 대 ')}　${ahead(key.remaining)===2?'동점':names[ahead(key.remaining)]+' 우세'}</strong>
     <button class="tp-text" type="button" data-tp="remove-ai" data-service="">다시 넣기</button>
   </div>`:key?`<button type="button" data-tp="remove-ai" data-service="${key.id}" class="tp-tug">${key.removed.length===1?'이 답 하나만 빼면?':filterName+' 답 '+key.removed.length+'개를 빼면?'}</button>`:''
  const methods=study && compareMethods(rows,m.stats.samples)
  const caveat=methods?.combinedOnly?`<br>${byVersion(methods.periods)}.`:''
  return `<section class="tp-order-data">
    <div class="tp-order-top">
    <div role="status" aria-atomic="true">
      <h3>${name} ${rows.length}개</h3>
      <p class="tp-sample-scope">${!study?scope:`AI ${study.baseline.ais.size}곳, ${study.baseline.weeks.size}주 → ${scope}`}</p>
      <div class="tp-board-score">${names.map((label,k)=>`<span class="${k===leader?'tp-ahead':''}">${label} ${total(k)}</span>`).join('')}</div>
    </div>
    ${modes.length>1?`<div class="tp-trim" aria-label="같은 답에서 먼저 나온 횟수 비교" role="group">
      ${modes.map(mode=>`<button type="button" data-tp="range" data-scope="${mode.id}" aria-pressed="${mode.id===range}" aria-describedby="tp-compare-note">${mode.caption}</button>`).join('')}
    </div>`:''}
    <p id="tp-compare-note">${conclusion}${caveat}${range!=='near' && hasTurn(m)?'<span class="tp-first-holds">첫 곡은 그대로 '+(wonRound(m.firstAnswer,m.stats,m.pair)?'내':'친구')+' 차례예요.</span>':''}</p>
    ${example}
    ${focusCut}
    ${range==='near'?'':`<div class="tp-compare-share">
      ${cut?`<p>친구가 맞히면 둘째 곡은 친구 차례!</p>
        ${action('hand','폰 넘겨 내기','tp-send')}
        ${action('match',icon('share')+'둘째 곡 내기 링크 복사')}`:
      action('match',icon('share')+(leader>=0 && leader!==runner?'반전':'비교')+' 퀴즈 링크 복사')}
      <div class="tp-share-note" role="status"></div>
    </div>`}
    ${sourceLine(side)}
    </div>
    ${range==='near'?'':comparePeriods(m,methods,names,range==='skip'?middle:'',study)}
    <details class="tp-samples"><summary>실제 추천 순서 ${rows.length}개 보기</summary>
      ${leadClue({together:ordered},names,true)}
      <q>${esc(side.question)}</q>
      <p>AI 답 ${m.stats.total}개에서 두 앱을 모두 찾은 건 ${order.shared.length}개예요. 이 중 ${order.together.length}개에서 나란히 나왔어요. 한 답에서 순위가 끊기기 전까지 최대 6개만 읽었어요.</p>
      <p>주마다 AI와 측정 방식이 달라요. 원문은 최신판이에요.${services.has('Gemini')?' Gemini는 모델이 바뀌어도 한 곳으로 세요.':''}</p>
      ${cut?'<button type="button" data-tp="back-cut" class="tp-text">뺀 결과로 돌아가기 ↑</button>':''}
      <table><caption>${stamp(side)} 측정 ${original(true)}</caption>
        <thead><tr><th scope="col">AI</th><th scope="col">먼저</th><th scope="col">나중</th></tr></thead>
        <tbody>${examples}</tbody>
      </table>
    </details>
  </section>`
}

function award(m) {
  const {pair,side,stats}=m
  const won=hasTurn(m) && wonRound(m.firstAnswer,stats,pair)
  if (m.compare) return `<h2 tabindex="-1" id="tp-title">${side.weekly?date(side.last)+' 주간판':'9주 모음'}</h2>
    <p class="tp-recap">${labelPair(pair)}</p>
    ${hasTurn(m)?`<p class="tp-turn">첫 승부는 ${won?'내 곡':'친구 곡'} 먼저!</p>`:''}
    ${m.playedSide?action('verdict',icon('undo')+'방금 푼 문제 결과로'):''}`
  const good=wonRound(m.answer,stats,pair)
  const guess=m.order?apps[Number(m.answer[3])].short:typeof m.answer==='number' ? m.answer+'번' : m.answer?'있다':'없다'
  const retry=!hasTurn(m) || good===won?'':won?'첫 답은 정답. ':'첫 답은 오답. '
  const call=hasTurn(m)?(won?'내 곡':'친구 곡')+' 먼저!':'연습 결과'
  const total=stats.counts[3]
  const answer=m.order?apps[m.order.leader].short:typeof m.answer==='number'?total+'번':total?'있다':'없다'
  const verdict=m.order?
    `내 답 <strong>${guess}</strong> ${good?'정답!':'오답'}<br>붙어 있을 땐 ${answer} <span class="tp-margin">${Math.max(...m.order.close)} 대 ${Math.min(...m.order.close)} 승</span>`:
    `${good?'정답!':'아쉽다!'} 내 답 <strong>${guess}</strong>${good?'':' / 정답 <strong>'+answer+'</strong>'}`
  return `<div class="tp-verdict">
      ${hasTurn(m)?headphones(pair[won?0:1]):''}
      <div>
        <h2 id="tp-title" tabindex="-1" class="tp-turn">${call}</h2>
        <p class="tp-recap">${retry}${verdict}</p>
        ${hasTurn(m)?'':'<p>연습이라 선곡권은 걸지 않아요.</p>'}
      </div>
    </div>`
}

export function readOffer(m) {
  const won=wonRound(m.firstAnswer,m.stats,m.pair)
  const label=m.draft || m.second?'쓰던 곡 이어 적기':!hasTurn(m)?'한 곡 보내기':won?'내 첫 곡 적기':'폰 넘기고 첫 곡 적기'
  return icon('note')+label+icon('next')
}

export function result(m) {
  const {stats,side,pair,gift}=m
  const {counts}=stats
  const won=wonRound(m.firstAnswer,stats,pair)
  const showOrder=m.order && !m.compare
  return `<div class="tp-out${showOrder?' tp-with-order':''}">
    <div class="tp-win">
      <div class="tp-decision">
      ${award(m)}
      ${storageNote(m)}
      <div class="tp-actions">
        ${gift?.title && !gift.pick?action('gift',icon('note')+'친구의 곡명 보기','tp-send'):
          action('write',readOffer(m),'tp-send')}
        ${hasTurn(m) && !won?action('pass',icon('share')+'친구에게 선곡권 보내기'):''}
      </div>
      <div class="tp-copy" role="status"></div>
      </div>
      <div class="tp-truth">
        ${showOrder ? orderPanel(m) : `${m.compare?'':`<p class="tp-names">${labelPair(pair)}</p>`}
        <div class="tp-discovery">${discovery(m)}</div>`}
      </div>
      <div class="tp-links">
        ${action('next',(m.contrast?apps[m.contrast.other].short+' 넣어보기':'다음 짝')+icon('next'))}
        ${!gift && m.beats ? action('ear',icon('note')+'이번 주 듣기 내기') : ''}
        ${!gift && m.live ? action('switch',side.weekly?'9주와 비교':'주간판과 비교') : ''}
      </div>
    </div>
    ${showOrder?`<details class="tp-listen-more" ${m.more?'open':''}>
      <summary>9주 순위표와 9초 소리</summary>`:''}
    <div class="tp-proof">
      <h3>몇 위까지 보면 둘 다 나올까?</h3>
      <div class="tp-controls">
        ${action('listen',icon('play')+'<span><b>'+m.depth+'위까지</b> '+(side.weekly?'3':'9')+'초 듣기</span>','tp-next')}
        ${action('save',icon('download')+'효과음 저장')}
      </div>
      <p class="tp-how">높은 음은 ${apps[pair[0]].short}, 낮은 음은 ${apps[pair[1]].short}.<br>같은 답에 나오면 소리가 겹쳐요.<span class="tp-range sr">${m.depth}위까지 두 앱이 함께 나온 답 ${counts[m.depth]}개</span></p>
      ${proof(m)}
    </div>${showOrder?'</details>':''}</div>`
}
