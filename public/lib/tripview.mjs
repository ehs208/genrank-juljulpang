import {limits,roadExample} from './tripcount.mjs'
import {esc,group,question,categories,brand} from './article.mjs'
import {pennant,ink,ferry} from './ferry.mjs'
import {crossing,travelName,roadTrip,offerRoads} from './crossing.mjs'
import {tripName,catalogue,cleanSlate,domestic,shortService,travelFork,mapLink,slate,tripWeeks,islandWeek,singleSlot} from './trip.mjs'
import {stampDate,questionSource,editions,tradeNote,nextReason,linkOut,nameLink,shortDate,evidence,why,difference} from './tripevidence.mjs'

import {meetData} from './meetview.mjs'
import {coffeePage} from './coffeeview.mjs'
const labels=board=>categories.filter(g=>board?.questions.some(q=>g.topics.includes(q.topic))).map(g=>{
  const list=board.questions.filter(q=>g.topics.includes(q.topic))
  return {category:group(g),topics:list.map(question)}
})
const plays=[
  ['?play','첫 곡 내기'],['#cafe','카페 정하기'],['#pizza','피자 정하기'],['#duel','젤리 퍼즐']
]
export function tripData(board,previous,root='/') {
  const current=islandWeek(board)
  return {root,week:board?.week,reference:board?.reference,current,previous:islandWeek(previous),labels:labels(board)}
}

function games(root,groups,landing) {
  const a=l=>`<a href="${esc(root+l.path)}">${esc(l.label)}</a>`
  return `<nav class="tr-links" aria-label="내기와 퍼즐">
    ${landing?`<p class="tr-route"><a href="${esc(root+landing.path+'?play')}" data-tr-play data-tr-puzzle>${esc(landing.name || '섬 여행')} ${landing.record?'추천 순서 보기':'젤리 퍼즐 열기'} ${ink('right')}</a></p>`:''}
    <details class="tr-games">
      <summary>줄줄팡 게임 ${ink('down')}</summary>
      <div>${plays.map(([link,text])=>`<a data-tr-play href="${esc(root+link)}">${text} ${ink('right')}</a>`).join('')}</div>
      ${groups.length?`<details><summary>주제별 추천과 퍼즐 ${ink('down')}</summary>
        ${groups.map(g=>`<p>${a(g.category)} ${g.topics.map(a).join(' ')}</p>`).join('')}
      </details>`:''}
    </details>
    <noscript><p>후보를 바꾸거나 투표를 복사하려면 자바스크립트를 켜 주세요. 섬 지도와 추천 근거는 바로 볼 수 있어요.</p><a href="${landing?esc(root):''}#tape">첫 곡 문제 풀기</a></noscript>
  </nav>`
}

function roadNote(place) {
  const r=crossing(place.name)
  if (!r) return ''
  return `<div class="tr-crossing">${r.via} ${linkOut(r.url,r.source+ink('out'),'data-tr-road aria-label="'+r.name+' 가는 길 '+r.source+' 새 창"')}
    ${r.note?linkOut(r.rule,r.note+ink('out'),'data-tr-road'):''}</div>`
}

function sampleVote(found) {
  const sample=roadExample(found)
  if (!sample) return ''
  const {first,second,alt,before,after,service,lost,next,initial}=sample
  const label=p=>esc(travelName(p.name))
  return `<details class="tr-sample tr-explain" name="tr-case">
    <summary><span>차 여행 예시</span>1등 ${label(first)}에 한 명이 못 간다면? ${ink('down')}</summary>
    <div class="tr-trial">
      <ol>
        <li><b>${label(first)} 2표</b><span>한 명이 못 가요</span></li>
        <li><b>${label(second)} 1표</b><span>다 같이 갈 수 있어요</span></li>
      </ol>
      <p>표는 남겨 두고 ${label(second)}와 함께 다시 물어볼 섬을 찾아요.</p>
      <p><b>${esc(shortService(service))}</b>에서 ${label(first)}(${before}위) 다음으로 차로 갈 수 있는 섬은 ${nameLink(found.week,alt,label(alt)+ink('out'))}(${after}위)예요.</p>
      ${lost.length?`<small>${lost.map(r=>esc(shortService(r.service))).join(', ')}의 6위 안에는 차로 갈 다른 섬이 없어요. AI 답 ${initial}개 중 ${next.rows.length}개가 남아요.</small>`:''}
      ${stampDate(found.week)}
      <details class="tr-road-proof"><summary>세 섬에 차로 가는 길 ${ink('down')}</summary>
        ${[first,second,alt].map(p=>`<strong>${label(p)}</strong>${roadNote(p)}`).join('')}
        <small>도로를 확인한 섬만 골라요. 출발지와 소요 시간은 각자 확인해 주세요.</small>
      </details>
      <button type="button" data-tr-sample>${next.picks.map(label).join(' vs ')} 투표 만들기 ${ink('right')}</button>
      <small>예시 3표는 저장하지 않아요. 새 투표는 0표부터 시작해요.</small>
    </div>
  </details>`
}

function routeChoice(fork) {
  const {omitted,friend,overlaps,shared,short,keep}=fork
  const name=p=>esc(travelName(p.name))
  const rank=(s,i)=>`<li><span>${esc(shortService(s.service))}</span><b>${name(i?friend:omitted)} → ${name(shared)} ${s.rank}위</b></li>`
  const action=(key,poll,label)=>`<button type="button" data-tr-plan="${key}">
      <span>${label} <b>${poll.size}곳</b></span>
      <small>${poll.picks.map(name).join(', ')}</small>${ink('right')}
    </button>`
  return `<details class="tr-fork tr-explain" name="tr-case">
    <summary>${name(omitted)}만 빼도 ${name(friend)}까지 빠져요? ${ink('down')}</summary>
    <div class="tr-decision">
      <p>두 답이 ${nameLink(short.week,shared,name(shared)+ink('out'))} 한 곳에서 겹쳐요. ${name(friend)}까지 남기려면 한 칸 더 필요해요.</p>
      <ol>${overlaps.map(rank).join('')}</ol>
      ${stampDate(short.week)}
      ${action('short',short,'짧게 추리기')}
      ${action('keep',keep,name(friend)+' 남기기')}
      <small>AI ${short.rows.length}곳의 답에서 한 곳씩은 남겨요. 빈칸과 같은 순위에 여러 곳이 나온 칸은 뺐어요.</small>
    </div>
  </details>`
}

function destinations(data) {
  if (!data.current) return ''
  const q={topic:'island'}
  const anchor=(page,text)=>`<a href="${esc(data.root+page.path)}">${esc(text)}</a>`
  const link=p=>anchor(brand(q,p),travelName(p.name))
  const items=catalogue(data.current)
  const rest=items.slice(4)
  return `<nav class="tr-index" aria-label="섬별 여행 투표">
    <h2>이번 주 섬으로 새 투표 만들기</h2>
    <p>섬을 누르면 지금 조건을 풀고 ${shortDate(data.current)} 추천에서 그 섬을 고정해요. 1~6위의 빈칸과 동순위를 빼고 같은 섬은 한 번만 세요.</p>
    ${stampDate(data.current)}
    <div>${items.slice(0,4).map(link).join(' ')}</div>
    ${rest.length?`<details><summary>섬 ${items.length}곳 모두 보기 ${ink('down')}</summary>
      <div>${rest.map(link).join(' ')}</div></details>`:''}
    <footer>${anchor(question(q),'섬 추천 질문')}${anchor(group(categories.find(g=>g.slug==='travel')),'도시와 섬 여행 퍼즐')}</footer>
  </nav>`
}

function banner(found,data,weeks,{received,replaced},fork,resume,sample) {
  const {week,active,size,rows,paired}=found
  const options=weeks.map(w=>`<option value="${w.reference}"${week.reference===w.reference?' selected':''}>${w.week} 측정${w.reference===data.current?.reference?' (최근)':''}</option>`).join('')
  const issue=paired?shortDate(paired.prior.week)+' + '+shortDate(week):shortDate(week)
  const title=received?(size===1?'같이 갈래?':'어디로 갈까?'):
    paired?'두 주의 여행 후보':found.choice.drive?'차로 가는 섬':resume?'새 섬 여행 투표':'섬 여행 투표'
  const trade=received?'':tradeNote(found,weeks)
  const explanation=received?'':fork?routeChoice(fork):trade || nextReason(found,replaced)
  const about=received?size===1?'갈 수 있는지 단톡방에 답장해 주세요.':'한 곳을 고르고 못 가는 곳도 알려 주세요.':
    paired?`두 주의 답 ${rows.length}개에서 ${size}곳을 골랐어요.`:
    found.choice.drive?`도로를 확인한 섬 ${active.length}곳 중 ${size}곳을 골랐어요.`:
    fork?'못 가는 섬은 빼고 원래 표는 남겨요.':
    trade?'한 명이 못 가면 1등도 빼고 골라요.':
    found.choice.only?(active.length===size?`직접 고른 섬 ${size}곳을 친구에게 보내세요.`:`직접 고른 ${active.length}곳을 ${size}곳으로 줄였어요.`):
    found.missing.length?`AI ${rows.length}곳의 추천에서 ${size}곳을 골랐어요.`:
    active.length===size?`이번에 고른 섬 ${size}곳을 친구에게 보내세요.`:
    `AI ${rows.length}곳의 추천을 섬 ${size}곳에 담았어요.`
  return `<header class="tr-hero">
    <div class="tr-rail"><a class="tr-brand" href="${esc(data.root)}">${pennant}${tripName}</a>
      <div class="tr-dates"><button type="button" class="tr-delay" hidden data-tr-check>저장판</button>
        ${!received?questionSource():''}
        ${paired||received?`<span class="tr-issue">${issue} 추천</span>`:
        `<label class="tr-issue">${issue} 추천${ink('down')}
          <select aria-label="다른 주 추천 보기" id="tr-week">${options}</select></label>`}</div>
    </div>
    ${resume}
    <div class="tr-horizon">
      <div class="tr-title"><h1>${title}</h1></div>
      ${ferry}
    </div>
    <div class="tr-caption"><p>${about}</p>
      ${found.choice.drive?sample:''}${resume && fork?'':explanation}
    </div>
  </header>`
}

function ticketRow(found,place,i,{received,vote,replaced=[],detail},slot) {
  const {id,name,hits}=place
  const pinned=!received && found.choice.pin===id
  const swap=!!slot?.choices.length && !found.choice.pin
  const checked=vote===id
  const shown=esc(travelName(name))
  const short=shown.startsWith('프라슬린(')?'프라슬린':shown
  const period=found.paired?hits[0].period:found.week
  const origin=nameLink(period,place,(period.origins?.[place.id]?'원문':'질문')+ink('out'))
  const map=linkOut(mapLink(name),ink('point')+'지도','data-tr-map aria-label="'+shown+' '+(domestic(name)?'네이버':'Google')+' 지도 새 창"')
  const solo=received && found.size===1
  const button=solo?`<div class="tr-attend">
    <button data-tr-vote="${id}" aria-pressed="${checked}">${checked?ink('check'):''}갈게</button>
    <button data-tr-pass aria-pressed="${vote==='pass'}">${vote==='pass'?ink('check'):''}이번엔 어려워</button></div>`:received?
    `<button data-tr-vote="${id}" aria-pressed="${checked}" aria-label="${shown}에 한 표">${checked?ink('check'):''}한 표</button>`:
    pinned?`<button data-tr-unpin aria-label="${shown} 고정 풀기">${ink('pin')}풀기</button>`:
    `<button data-tr-skip="${id}" aria-label="${shown} 빼기">${ink('cross')}</button>`
  return `<li class="tr-row${replaced.includes(id)?' tr-new':''}${checked?' tr-choice':''}${pinned?' tr-keep':''}">
    <div class="tr-place">
      <button type="button" class="tr-peek" data-tr-why="${id}"${swap?` data-tr-options="${id}"`:''} aria-expanded="false" aria-controls="tr-why-${id}" aria-label="${i+1}번 ${shown} 추천 이유와 지도${swap?', 이곳만 바꾸기 ('+(i+1)+'번만 바꾸기)':''}">
        ${received?'':`<span class="tr-ill" aria-hidden="true">${String(i+1).padStart(2,'0')}</span>`}
        <strong class="${[...short].length>7?'tr-lengthy':''}">${received&&!solo?(i+1)+'. ':''}${short}${ink('down')}</strong>
        ${swap?'<span class="tr-swap-label">이곳만 바꾸기</span>':''}
      </button>
    </div>
    <span class="tr-direct">${origin}</span>
    ${button}
    ${roadTrip(found)?roadNote(place):''}
    <div class="tr-details" hidden id="tr-why-${id}">
      <div class="tr-sub">${map}${received || pinned?'':`<button type="button" data-tr-hold="${id}">${ink('pin')}고정</button>`}</div>
      ${detail && replaced.includes(id)?`<p class="tr-change-note">${esc(detail)}</p>`:''}
      ${why(found,place,slot)}
    </div>
  </li>`
}
function controls(found) {
  const {choice,active,week}=found
  const pool=found.paired?found.paired.current.rows.concat(found.paired.prior.rows):null
  const showLocal=pool?pool.some(row=>row.stops.some(stop=>stop.rank<=found.depth && domestic(stop.name))):
    catalogue(week).some(s=>domestic(s.name))
  const choices=pool?active.filter(s=>found.rows.some(row=>row.stops.some(stop=>stop.rank<=found.depth && stop.id===s.id))):active
  const options=choices.map(s=>`<option value="${s.id}"${choice.pin===s.id?' selected':''}>${esc(travelName(s.name))}</option>`).join('')
  const drive=offerRoads(found) || choice.drive
  const changed=choice.away || choice.only || choice.local || choice.skip.length || choice.pin
  return `<div class="tr-tools">
    ${found.paired?'<button data-tr-single>'+ink('back')+' 한 주만</button>':
      changed?'<button data-tr-reset type="button">처음부터</button>':'<span class="tr-current">전체</span>'}
    ${showLocal && !choice.drive?`<label class="tr-local"><input type="checkbox" id="tr-local"${choice.local?' checked':''}>국내만</label>`:''}
    ${drive?choice.drive?'<span class="tr-current">차로 갈 섬</span>':
      `<button data-tr-drive type="button">차로 갈 섬</button>`:''}
    <details class="tr-manage">
      <summary>직접 선택 ${ink('down')}</summary>
      <div>
        <button type="button" class="tr-pickable" data-tr-limits aria-haspopup="dialog">${choice.only || choice.skip.length || choice.drive?'고른 섬 바꾸기':'후보 새로 고르기'}</button>
        <label class="tr-pin">${choice.pin?'고정 변경':'한 곳 고정'} ${ink('down')}
          <select aria-label="투표 후보에 섬 하나 고정" id="tr-pin"><option value="">고정 안 함</option>${options}</select>
        </label>
      </div>
    </details>
  </div>`
}
function friendTip(found) {
  if (found.choice.pin) {
    const pinned=found.picks.find(p=>p.id===found.choice.pin)
    return '친구가 고정한 후보 <b>'+esc(travelName(pinned.name))+'</b>'+(found.size>1?'<br>다른 섬도 고를 수 있어요.':'')
  }
  if (!found.paired) {
    const rare=found.picks.find(p=>p.hits.length===1 && !p.hits[0].stops.some(s=>
      s.id!==p.id && s.rank<=found.depth && found.ids.includes(s.id)))
    if (rare) return `${found.depth}위 안에서 <b>${esc(travelName(rare.name))}</b> 덕분에 ${esc(rare.hits[0].service)}의 추천도 담았어요.`
  }
  return '후보 이름을 누르면 지도와 추천 이유를 볼 수 있어요.'
}

function ticket(found,state,weeks,fork,sample) {
  const {received,vote,feedback='',back,revert,canShare}=state
  const solo=received && found.size===1
  const diff=!received && !found.paired?difference(found,weeks):''
  const slot=received?null:singleSlot(found)
  return `<section class="tr-ticket" aria-label="우리 여행 후보">
    ${received?'':controls(found)}
    <ol class="tr-list">${found.picks.map((place,i)=>ticketRow(found,place,i,state,slot?.index===i?slot:null)).join('')}</ol>
    ${feedback || received?`<div class="tr-update">
      <p>${feedback?esc(feedback):friendTip(found)}</p>
      ${!received && back?`<button data-tr-undo>${ink('back')}되돌리기</button>`:''}
    </div>`:''}
    ${!received && found.paired?.custom?'<button class="tr-text tr-original" data-tr-rebuild>두 주의 처음 후보로</button>':''}
    ${received && vote && !solo && vote!=='none'?limits(found,state.avoid || [],vote):''}
    ${received && !solo?`<button type="button" class="tr-refuse" data-tr-decline aria-pressed="${vote==='none'}">${vote==='none'?ink('check'):''}전부 어려워요</button>`:''}
    <div class="tr-send">
      <button type="button" class="tr-primary" data-tr-copy ${received && !vote?'disabled':''}>${ink('copy')}${received?(solo || vote==='none'?'내 답장 복사':'내 한 표 복사'):found.size===1?'단톡방에 보낼 초대 복사':'단톡방에 보낼 투표 복사'}</button>
      ${canShare?`<button type="button" data-tr-share aria-label="${received?(solo || vote==='none'?'내 답장':'내 한 표'):'여행 투표'} 공유" ${received&&!vote?'disabled':''}>${ink('share')}</button>`:''}
    </div>
    <div class="tr-after">
      <div role="status" id="tr-sent"></div>
      ${received?'<button class="tr-text" data-tr-edit>나도 이 후보 바꿔 보기 '+ink('right')+'</button>':
        '<div class="tr-actions"><button class="tr-text" data-tr-preview>보낼 내용 미리보기</button><button class="tr-text" data-tr-count aria-expanded="false" aria-controls="tr-count">답장 세기</button></div>'}
      ${revert && !received?'<button class="tr-text" data-tr-original>친구가 보낸 투표로</button>':''}
    </div>
    ${sample && !found.choice.drive?sample:''}
    ${fork && state.again && !state.fromSearch?routeChoice(fork):''}
    ${editions(found)}
    <div id="tr-manual" hidden></div>
    ${received?'':'<section id="tr-count" hidden></section>'}
    ${fork?tradeNote(found,weeks):''}
    ${diff}
  </section>`
}
export function tripView(data,found,state={}) {
  if (state.stale) return `<div class="tr-page"><div class="tr-spread">
    <header class="tr-hero">
      <div class="tr-rail"><a class="tr-brand" href="${esc(data.root)}">${pennant}${tripName}</a>
        <button type="button" class="tr-delay" hidden data-tr-check>저장판</button></div>
      <div class="tr-horizon"><div class="tr-title"><h1>섬 여행 투표</h1></div>${ferry}</div>
      <div class="tr-caption"><p>단톡방에 적힌 번호로 답장해 주세요.</p></div>
    </header>
    <div class="tr-board">
      <p class="tr-note" role="status">${esc(state.notice)}<br>주소가 잘렸거나 지난 투표일 수 있어요.</p>
      <a data-tr-new-link href="${esc(data.root)}#trip">새 투표 만들기 ${ink('right')}</a>
    </div>
  </div></div>`
  const weeks=tripWeeks(data.current,data.previous)
  const fork=state.received?null:travelFork(found)
  const sample=!state.received && found.week.reference===data.current?.reference?sampleVote(found):''
  const notice=state.notice || (!data.current && !state.received?(data.week?'이번 섬 자료가 부족해 ':'지금은 ')+shortDate(found.week)+' 보관판을 열었어요.':'')
  const resume=state.again?`<button class="tr-again" ${state.archived?'data-tr-exact':'data-tr-resume'}>${ink('back')}<span data-tr-label>${esc(state.again)}</span> ${ink('right')}<small>지난 투표　${esc(state.details || '')}</small></button>
        ${state.transfer?`<button class="tr-transfer" data-tr-transfer ${state.archived?'data-tr-resume':''}>${esc(state.transferLabel || '지난 조건을 이번 추천에 적용해 새로 만들기')}</button>`:''}`:''
  return `<div class="tr-page">
    <div class="tr-spread">
      ${banner(found,data,weeks,state,fork,state.fromSearch?'':resume,sample)}
      <div class="tr-board">
        ${notice?`<p class="tr-note" role="status">${esc(notice)}</p>`:''}
        ${ticket(found,state,weeks,fork,sample)}
        ${state.fromSearch && resume?`<div class="tr-linked-resume">${resume}</div>`:''}
      </div>
      ${!state.received?destinations(data):''}
      ${evidence(found,weeks)}
    </div>
    ${games(data.root,data.labels,data.landing)}
  </div>`
}

export function startBallot(data) {
  return data.landing?.pin && data.current ?
    slate(data.current,{...cleanSlate(),pin:data.landing.pin}) : null
}

export function landingNote(data) {
  return data.landing?.name ? data.landing.name+' 고정. 다른 섬은 바꿀 수 있어요.' : ''
}

export function tripShell(board,previous,root,landing,meeting) {
  const data=tripData(board,previous,root)
  if (landing) data.landing=landing
  const found=startBallot(data) || slate(tripWeeks(data.current,data.previous)[0])
  const meta=meeting && meetData(board,previous,root,meeting)
  const output=meta?coffeePage(meta):tripView(data,found,{feedback:landingNote(data)})
  return `<main id="trip">
    <div id="trip-loading" role="status">${meta?'커피 왕복 시간':'여행 투표'} 준비 중</div>
    <div id="tr-views">${output}</div>
    ${meta?`<div id="meet-data" data-meet="${esc(JSON.stringify(meta))}" hidden></div>`:''}
    <div id="tr-news" class="sr" role="status" aria-atomic="true"></div>
    <div id="tr-check" role="status" hidden></div>
    <div id="tr-data" data-editions="${esc(JSON.stringify(data))}" hidden></div>
  </main>`
}
