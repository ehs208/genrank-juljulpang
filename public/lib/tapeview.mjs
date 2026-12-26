import {esc,brand,group,question,categories} from './article.mjs'
import {icon, wordmark} from './art.mjs'
import {apps,allPairs,crossings,bestWitness,pairId,correctGuess,countChallenge,orderSplit} from './ranks.mjs'
import {questionPages} from './catalog.mjs'
import {fixed,labelPair,mixFor} from './tape.mjs'
import {cassette,pickIcon} from './tapeart.mjs'
import {beatDeck,restoreTrack,weekDelta} from './beat.mjs'
import {recentBeat,weekInvitation,weeklyProof} from './beatview.mjs'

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
      `<a data-topic="${key}" href="#${key==='side-a'?'':key}"${key===current?' aria-current="page"':''}>
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2">${symbols[key]}</svg>${label}</a>`).join('')}
  </nav>`
}

function challengeLine(challenge) {
  return `<p id="tp-question" class="tp-stakes">${challenge?'AI 추천 3위 안에 몇 번 같이 들었을까?':'AI 추천 3위 안에 둘 다 든 적은?'}</p>`
}

function intro(m,stats) {
  const {side,pair,gift}=m
  // Derive the question from the two totals, regardless of how we got here.
  const challenge=countChallenge(stats)
  const hints=side.weekly && !challenge ? null : stats.solo
  // Native controls can hold an answer before either script downloads.
  const choice=(key,label)=>m.plain ?
    `<label class="tp-key" data-tp="${key}"><input type="radio" name="tp-opening" value="${key}" autocomplete="off">${label}</label>` :
    action(key,label,'tp-key')
  const message=m.missed && gift?'이 주간판을 열 수 없어 같은 두 앱으로 9주 모음을 열었어요.':
    m.before?apps[m.before.shared].short+' 하나를 그대로 두고 짝만 바꿨어요.':
    gift?.pick?'친구가 첫 곡을 부탁했어요.':gift?.title?'친구가 한 곡을 담아 보냈어요.':gift?'친구가 고른 두 앱이에요.':''
  const delta=side.weekly && m.beats && !gift && weekDelta(m.weeks,pair,3)
  const launch=delta && beatDeck(m.weeks,pair)[0]
  const played=m.saved.has(pairId(m.pair))
  const first=played && correctGuess(m.saved.get(pairId(m.pair)),stats.counts[3])
  const stakes=m.saved.get(pairId(pair))===null?'비교에서 답을 본 짝이에요. 이번엔 연습!':played?`다시 풀어도 첫 곡은 ${first?'내':'친구'} 차례예요.`:
    '퀴즈를 맞히면 <strong>내 곡</strong>, 틀리면 <strong>친구 곡</strong>!'
  const teaser=challenge ?
    `답 ${stats.total}개에 ${stats.solo[0]}번과 ${stats.solo[1]}번. 최소 ${challenge.least}번은 겹쳐요.` :
    delta ? `${date(m.weeks.days[0])} 대비 AI ${delta.rows.length}곳 중 ${delta.changed}곳의 음이 달라요` :
    dateCount(side)
  return `<div class="tp-front">
    <div class="tp-ask">
      ${message?`<p class="tp-incoming">${message}</p>`:''}
      <h2 tabindex="-1" id="tp-title">${gift?'친구가 보낸 <em>음악 퀴즈</em>':'여행 <em>첫 곡</em>, 누가 고를까?'}</h2>
      ${gift?'<p class="tp-rule">친구 퀴즈는 연습으로 풀어요.</p>':`<p class="tp-rule">${stakes}</p>`}
      ${challenge||delta||gift?`<p class="tp-scope">${teaser}</p>`:''}
    </div>
    <div class="tp-motor">
      ${cassette(pair,hints,!gift,side.weekly?'B':'A')}
    </div>
    <div class="tp-choose">
      ${challengeLine(challenge)}
      <div class="tp-keys" role="group" aria-labelledby="tp-question">
        ${challenge?challenge.options.map(n=>
          `<button type="button" class="tp-key" data-tp="count" data-guess="${n}">${n}번</button>`
        ).join(''):choice('yes',pickIcon(true)+'있다')+choice('no',pickIcon(false)+'없다')}
      </div>
    </div>
    <div class="tp-ref">
      <details class="tp-clue">
        <summary>힌트 보기</summary>
        <p>${dateCount(side)}</p>
        <q>${esc(side.question)}</q>
        ${hints?`<p>${pair.map((id,i)=>apps[id].short+' 3위 안 '+hints[i]+'번').join(', ')}</p>`:''}
        <p>한 답의 첫 세 자리에 둘 다 있으면 한 번으로 세요. 원문 링크는 최신 답을 열어요.</p>
      </details>
      ${sourceLine(side,false,false)}
    </div>
  </div>
  <div class="tp-more">
      ${m.gift || !m.saved.size?'':action('book',scoreText(m),'tp-record')}
      ${recentBeat(m)}
      ${gift?.pick ? action('write',icon('note')+'내 첫 곡 고르기') : gift?.title ? action('gift',icon('note')+'곡명과 검색 링크 보기') :
        launch ? `<div class="tp-shortcuts">
          ${action('ear',icon('play')+(pairId(launch.pair)===pairId(pair)?'다른 음 찾기':'다른 짝으로 도전'))}
          ${action('write',icon('note')+'한 곡 보내기')}
        </div>` : action('write',icon('note')+'한 곡 보내기')}
  </div>`
}

function explanation(side,stats) {
  const {total,full}=stats
  return `<details class="tp-method"><summary>어떻게 셌나요?</summary>
    <p>1주에 1초씩, 그 주의 답변을 차례로 연주해요. 노란 칸은 고른 순위에서 처음 만난 답이고, 민트색 칸은 그보다 앞에서 만난 답이에요. 주간판은 한 주를 3초로 늘려요. 순위가 높을수록 각 악기의 높은 음이 나요. 둘 다 범위 밖이면 그 칸은 쉬어요.</p>
    <p>GenRank.com 한국어 전국 측정의 API에서 AI 한 곳이 한 주에 낸 답을 한 번으로 셌어요. 순위는 각 답에서 앱이 나온 순서예요. 원문 링크는 같은 질문의 최신판으로 열립니다.</p>
    <p>1위부터 2위까지 읽힌 ${total+side.excluded}개 중 3위까지 끊기지 않은 ${total}개를 써요. 순위가 비면 거기서 멈추고, 최대 6위까지만 봐요.</p>
    <p>4위까지 읽힌 건 ${full[4]}개, 5위까지 ${full[5]}개, 6위까지 ${full[6]}개예요. 짧은 답도 전체 ${total}개에 포함하고 빈자리를 채우지 않아요.</p>
    <p>${side.weekly?'측정 방식 v'+esc(side.rows[0].version)+'예요.':'주마다 AI 구성과 측정 방식이 달라요. 시기별 증감 비교에는 알맞지 않아요.'} 실제 이용자 수나 앱 품질 순위와는 달라요.</p>
  </details>`
}

export function giftEvidence(m,sample) {
  const rank=[sample.x,sample.y].map((n,i)=>apps[m.pair[i]].short+' '+(n?n+'위':'미확인'))
  const n=m.stats.counts[m.depth]
  return `<div class="tp-sample">
    <strong>${m.depth}위까지 ${m.stats.total}개 중 ${n}개에 두 앱이 나와요.</strong>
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
  return `<nav class="tp-index" aria-label="측정 자료와 퍼즐">
    <h3>${date(board.week)} 추천 순서로 더 놀기</h3>
    <p>${link(group(category))} ${icon('next')} ${link(question(q),'음악 앱 추천 질문')}</p>
    <div>${links.join(' ')}</div>${sourceLine({first:board.week,last:board.week,slug:q.slug})}
  </nav>`
}

function scoreText({side,saved}) {
  const known=mixFor(side).filter(pair=>saved.get(pairId(pair))!=null)
  if (!known.length) return '비교에서 본 짝 보기'+icon('next')
  const won=known.filter(p=>correctGuess(saved.get(pairId(p)),crossings(side.rows,p).counts[3])).length
  return `<span>${side.weekly?date(side.last):'9주'} 내 기록</span> ${known.length}쌍 중 ${won}쌍 정답 ${icon('next')}`
}

function progress({side,saved,pair,progress:record}) {
  const sequence=mixFor(side)
  if (!sequence.length) return ''
  const known=sequence.filter(p=>saved.get(pairId(p))!=null)
  const seen=sequence.filter(p=>saved.get(pairId(p))===null).length
  const correct=p=>correctGuess(saved.get(pairId(p)),crossings(side.rows,p).counts[3])
  const right=known.filter(correct).length
  return `<details class="tp-book"><summary>맞힌 짝 ${right}개 <span>${known.length} / ${sequence.length} 도전${seen?', 연습 '+seen:''}</span></summary>
    <p>${record?.temporary?'이 화면에 머무는 동안만':'이 기기에서'} 첫 답만 기록해요. 다시 풀어도 첫 곡 차례는 그대로예요. 주간판은 새 측정 주에 다시 시작해요.</p>
    <div>${allPairs.filter(p=>sequence.some(t=>pairId(p)===pairId(t))).map(p=>{
      const key=pairId(p)
      const status=saved.get(key)===null?'답을 본 짝, 연습':saved.has(key)?correct(p)?'정답, 내 곡':'오답, 친구 곡':'도전'
      return `<button type="button" data-pair="${key}" aria-current="${pairId(pair)===key}"><span>${labelPair(saved.has(key)?record.order(p):p)}</span>${status}</button>`
    }).join('')}</div>
  </details>`
}

export function opener(m) {
  const {side}=m
  const stats=crossings(side.rows,m.pair)
  return `<div class="tp-wrap">
    <header class="tp-head">
      <div class="tp-logo" role="heading" aria-level="1"><a href="${esc(m.base || './')}" aria-label="줄줄팡! 처음으로">${wordmark()}</a></div>
      ${m.gift?'':topicTabs()}
    </header>
    <div class="tp-pane">${intro(m,stats)}</div>
    ${m.plain?withoutScript(stats,m.pair):''}
    ${modes(m)}
    ${weekInvitation(m)}
    <div class="tp-bottom">
      ${m.board ? `<a class="tp-duel" href="#duel">${icon('play')}둘이서 젤리 퍼즐</a>` :
        `<a class="tp-duel" href="${esc(m.base || './')}">${m.keyless?'설정 후 주간판 열기':'주간판 연결하기'}</a>`}
      ${!m.gift?progress(m):''}
    </div>
    ${!m.gift?`<p class="tp-monday">${m.live?'월요일 오전 9시부터 새 주간판을 확인해요. 두 앱을 추천한 순서가 바뀌었을까요?':
      m.board?'이번 주는 짝 맞히기에 쓸 조합이 부족해요. 9주 모음으로 즐겨 주세요.':
      m.keyless?'서버에 GenRank API 키가 없어 9주 모음을 열었어요. 주간판과 젤리 퍼즐은 서버에 키를 설정하고 다시 시작하면 열려요.':
      '저장한 9주 모음으로 재생 중이에요. 주간판과 젤리 퍼즐에는 새 자료가 필요해요.'}</p>`:''}
    ${m.archived?`<p class="tp-caution">친구가 보낸 ${m.live.last} 주간판이에요. <a href="${esc(m.base||'./')}">최신판 열기</a></p>`:''}
    ${m.progress?.temporary?'<p class="tp-caution" role="status">기기 저장이 꺼져 있어 이 화면을 닫거나 새로 열면 기록이 사라져요.</p>':''}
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
  return `<noscript><section class="tp-static"><h3>${labelPair(pair)}</h3>
    <p>추천 순서를 소리로 들으려면 자바스크립트가 필요해요. 아래에서 두 앱이 함께 나온 답을 직접 셀 수 있어요.</p>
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
    `3위 안에 ${counts[3]}번,<br>${depth}위까지 보면 <em>${counts[depth]}번</em>` :
    `3위 안에 함께<br><em>${counts[3]}번</em> 나왔어요`
  const {same,both}=completeAt(stats,depth)
  const shorter=shorterMatches(stats,depth,same)
  const message=m.before ? comparison(m.before,pair,stats) :
    depth>3 && full[depth]<total ? full[depth] ?
      `전체 ${total}개 중 ${depth}위까지 읽힌 ${full[depth]}개만 보면 ${both}번 → ${same}번이에요.${shorter}` :
      `${depth}위까지 읽힌 답이 없어 앞에서 만난 횟수만 세요.` :
    `${total}개 답에서 ${apps[pair[0]].short} ${solo[0]}번, ${apps[pair[1]].short} ${solo[1]}번이 3위 안에 들었어요.`
  const {side}=m
  const good=correctGuess(m.answer,counts[3])
  const first=correctGuess(m.firstAnswer,counts[3])
  const retry=m.firstAnswer===null || good===first?'':first?' (첫 답은 정답)':' (첫 답은 오답)'
  const reply=typeof m.answer==='number' ? m.answer+'번' : m.answer?'있다':'없다'
  const mark=m.compare ? (side.weekly?date(side.last)+' 주간판':'9주 모음') :
    `${good?'정답!':'아쉽다!'} 내 답은 ${reply}${retry}`
  return `<h2 tabindex="-1" id="tp-title"><span class="tp-mark">${mark}</span> <span>${labelPair(pair)}</span><br><small class="tp-total">전체 ${total}개 중</small> ${compare}</h2>
    ${m.compare?periods(m):`<p class="tp-finding">${message}</p>`}
    ${sourceLine(side,true)}`
}

export function hasTurn(m) {
  return m.statsResult && !m.gift && m.side===m.playedSide && m.firstAnswer!==null
}

export function result(m) {
  const {stats,side,pair,gift}=m
  const {counts,first}=stats
  const won=correctGuess(m.firstAnswer,m.stats.counts[3])
  const practice=m.firstAnswer===null
  const offer=!hasTurn(m)?'한 곡 보내기':won?'내 첫 곡 고르기':'친구에게 선곡 맡기기'
  const suggestion=first<0?'처음 듣는 곡은?':`첫 만남 ${first}위 → ${first}번 트랙?`
  return `<div class="tp-out">
    <div class="tp-win">
      <div class="tp-discovery">${discovery(m)}</div>
      <div class="tp-actions">
        ${action('listen',icon('play')+'<span><b>'+m.depth+'위까지</b> '+(side.weekly?'3':'9')+'초 듣기</span>','tp-send')}
        ${gift?.title && !gift.pick?action('gift',icon('note')+'친구의 곡명 보기','tp-next'):
          action('write',icon('share')+`<span>${offer}<small>${suggestion}</small></span>`,'tp-next')}
      </div>
      ${m.gift || (m.compare && side!==m.playedSide)?'':practice?
        '<p class="tp-turn">이미 답을 본 짝이라 선곡권은 걸지 않아요.</p>':`<p class="tp-turn">첫 곡은 ${won?'내가':'친구가'} 골라요.　<b>${won?'나 → 친구':'친구 → 나'}</b></p>`}
      ${hasTurn(m) && !won?action('pass',icon('share')+'선곡권 링크 복사'):''}
      <p class="tp-how">높은 음은 ${apps[pair[0]].short}, 낮은 음은 ${apps[pair[1]].short}.<br>두 앱이 같이 나오면 두 소리가 겹쳐요.<br><span class="tp-range">${m.depth}위까지 두 앱이 함께 나온 답 ${counts[m.depth]}개</span></p>
      <div class="tp-links">
        ${action('next',(m.contrast?apps[m.contrast.other].short+' 넣어보기':'다음 짝')+icon('next'))}
        ${!gift && m.live ? action('switch',side.weekly?'9주와 비교':'주간판과 비교') : ''}
        ${action('save',icon('download')+'WAV 저장')}
      </div>
      <div class="tp-copy" role="status"></div>
    </div>
    <div class="tp-proof">
      <h3>어디까지 읽으면 둘이 만날까?</h3>
      <p class="tp-explain">순위는 한 답에서 앱이 나온 순서예요.</p>
      ${proof(m)}
    </div></div>`
}
