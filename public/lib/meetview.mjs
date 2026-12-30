import {esc} from './article.mjs'
import {sameMethod} from './contrast.mjs'
import {stations,stationName,stationIndex,extraStops} from './rail.mjs'
import {coffeeWeek,initial,decide,shopTitle,delayLabel,waitText,spotName,stopLabel,changes,chainName,clockText,oppositeWait,samePlace,meetingChoices} from './meet.mjs'
import {platform,sign,logo} from './metroart.mjs'
import {original,stamp,pinned,subway,routes,trial,method,nearby,sources,singleLoss} from './meetproof.mjs'

export function meetData(board,previous,root,landing={kind:'home'}) {
  const current=coffeeWeek(board),past=coffeeWeek(previous)
  if (current && past) for (const b of past.brands) {
    b.page ||= current.brands.find(item=>item.id===b.id && item.name===b.name)?.page || null
  }
  // Retain the previous answers for open trips and timers, even when
  // the question or measurement method no longer permits a comparison.
  const compatible=sameMethod(current,past)
  return {current,previous:compatible?past:null,archive:compatible?null:past,
    root,landing,week:board?.week,reference:board?.reference}
}
export function newPlan(data) {
  return {...initial(),brand:data.landing?.focus || ''}
}
const station=(s,side)=>`<button type="button" data-me="station" data-side="${side}" aria-haspopup="dialog">
  <span>${side==='a'?'내':'친구'} 출발역</span><strong><span${stationName(s).length>=6?' class="me-name-long"':''}>${stationName(s)}</span> ${sign('drop')}</strong></button>`
export const pickers=plan=>`${station(plan.a,'a')}<button type="button" data-me="swap" aria-label="출발역 맞바꾸기">${sign('switch')}</button>${station(plan.b,'b')}`

export const when=(plan,late=plan.gap<0?-1:1)=>`<span class="me-who" role="group" aria-label="늦게 출발하는 사람">
    <button type="button" data-me="mine" aria-pressed="${late<0}">내가</button>
    <button type="button" data-me="theirs" aria-pressed="${late>0}">친구가</button></span>
  <strong>${plan.gap?Math.abs(plan.gap)+'분 늦게 출발':'동시에 출발'}</strong>
  <button type="button" data-me="zero">${plan.gap?'동시에':'15분 차이'}</button>`
export function departure(plan) {
  return `<section class="me-input" aria-label="두 사람의 출발">
    <noscript><p>나는 ${stationName(plan.a)}, 친구는 ${stationName(plan.b)}에서 출발해요.</p></noscript>
    <div id="me-stops">${pickers(plan)}</div>
    <div class="me-time" id="me-when">${when(plan)}</div>
    <div class="me-range">
      <button type="button" data-me="earlier" aria-label="출발 간격 1분 줄이기">${sign('minus')}</button>
      <input type="range" id="me-delay" aria-label="나와 친구의 출발 시간 차이" aria-valuetext="${delayLabel(plan.gap)}" min="0" max="45" step="1" value="${Math.abs(plan.gap)}">
      <button type="button" data-me="later" aria-label="출발 간격 1분 늘리기">${sign('plus')}</button>
    </div>
  </section>`
}

function chooseBrand(r) {
  const label=r.selected?'카페 변경':'카페 고르기'
  return `<button type="button" data-me="coupon" aria-haspopup="dialog" aria-label="${label}, 쿠폰 브랜드 선택">${label}</button>`
}
export function filters(plan,r) {
  return `${plan.skip.length || !r.pick?chooseBrand(r):''}
    <button type="button" data-me="near" aria-pressed="${!!plan.near}">${sign('rain')}출구 100m 이내${plan.near?sign('check'):''}</button>
    ${plan.skip.length?`<button type="button" data-me="undo">${sign('redo')}마지막 한 곳 복구 (${plan.skip.length}곳 제외 중)</button>`:''}`
}
function choosePoint(r,plan,description) {
  const {fastest:f,choice:c,pinned}=r
  const point=(item,other,action,active)=>{
    const wait=item.wait?(item.arrival[0]<item.arrival[1]?'내가 약 ':'친구가 약 ')+item.wait+'분 대기':'같이 도착'
    const time=plan.start===undefined?item.at+'분 뒤':clockText(plan.start,item.at)
    const name=esc(spotName(item)+' '+shopTitle(item)+', 약 '+time+' 만남, '+wait)
    return `<span class="me-point" data-chosen="${active}"><span>${esc(stopLabel(item,other))}</span>
      <b>${wait}</b><button type="button" aria-pressed="${active}" aria-label="${name}" data-me="${action}"></button></span>`
  }
  let note=description
  if (oppositeWait(c,f)) {
    const time=plan.start===undefined?f.at+'분 뒤':clockText(plan.start,f.at)
    note=`${time} 만나요. 누가 기다릴까요?`
  }
  else if (f.wait>c.wait) note=`약 ${c.at-f.at}분 일찍 만나면 대기는 ${f.wait-c.wait}분 더 길어요`
  else if (pinned) note=c.at>f.at?`고른 곳에서 만나면 ${c.at-f.at}분 더 걸려요`:'어디를 골라도 같은 시각에 만나요'
  else if (f.wait===c.wait && c.at===f.at) note='만날 때와 기다리는 시간이 같아요'
  else if (f.wait===c.wait) note=`기다릴 시간은 같고 ${c.at-f.at}분 먼저 만나요`
  const close=c.at>f.at && c.at-f.at<=2
  return `<span class="me-note">${note}</span>${close?'<span class="me-margin">배차에 따라 도착 순서가 바뀔 수 있어요.</span>':''}
    <span class="me-switch me-points" role="group" aria-label="만날 곳 선택">
      ${point(c,f,'stay',!!pinned)}${sign('arrow')}${point(f,c,'move',!pinned)}
    </span>`
}

const part=(p,more)=>`<span>${stationName(p.station)}${more?' '+esc(p.brand.name):''}
  <b>${p.wait?(p.arrival[0]<p.arrival[1]?'내가 ':'친구가 ')+p.wait+'분 대기':'같이 도착'}</b></span>`
export function gain(r,plan) {
  const p=r.fastest,k=r.choice || r.kept
  const extra=extraStops(plan.gap<0?plan.b:plan.a,k.station,p.station)
  const who=plan.gap<0?'친구가':'내가'
  const from=r.agreed?'약속한 곳에서 ':''
  const intro=extra?from+who+' '+extra+'정거장 더 가면':r.agreed?'받은 약속을 바꾸면':'같이 나설 때 고른 곳에서 바꾸면'
  if (r.choice) return choosePoint(r,plan,intro)
  const unlike=p.station!==k.station || p.store!==k.store
  const both=p.station===k.station && p.brand.id!==k.brand.id
  if (r.agreed && unlike && (p.at>=k.at || p.wait>=k.wait || p.station===k.station)) {
    const sameExit=p.station===k.station && p.exit===k.exit
    const note=sameExit?spotName(p)+'에서 카페만 바꾸면':'각자 출발 시각은 그대로 두고 장소만 바꾸면'
    const eta=item=>plan.start===undefined?item.at+'분 뒤':clockText(plan.start,item.at)
    const point=(item,other)=>`<span>${esc(stopLabel(item,other))}<b>${eta(item)} 만남</b></span>`
    return `<span class="me-note">${esc(note)}</span>
      <strong class="me-switch${sameExit?' me-same-exit':''}">${point(k,p)}${sign('arrow')}${point(p,k)}</strong>`
  }
  if (unlike && p.wait<k.wait && (both || p.station!==k.station)) {
    return `<span class="me-note">${intro}</span>
      <strong class="me-switch">${part(k,both)}${sign('arrow')}${part(p,both)}</strong>`
  }
  const wait=p.wait?(p.arrival[0]<p.arrival[1]?'내가':'친구가')+' 약 '+p.wait+'분 기다려요':'비슷한 시간에 도착해요'
  const reason=!plan.gap && !r.agreed?'동시에 출발하면':unlike?(k.at>p.at?'약 '+(k.at-p.at)+'분 먼저 만나요':'같은 시간에 만날 수 있어요'):
    r.agreed?'약속한 곳에 그대로 가면':r.selected?'고른 브랜드에서 가장 빠른 곳':'동시에 나설 때와 같은 곳이에요'
  return `<span class="me-note">${reason}</span><strong class="me-stay">${wait}</strong>`
}

function rankSource(brand) {
  const {service,rank}=brand.ranks[0]
  const name=service==='Naver AI Briefing'?'네이버 AI 브리핑':service
  return `${esc(name)} ${rank}위`
}

function quicker(data,plan,p,other) {
  const walking=other.station===plan.b && p.station!==plan.b?`친구는 걸어서 ${other.minutes[1]}분`:
    other.station===plan.a && p.station!==plan.a?`나는 걸어서 ${other.minutes[0]}분`:''
  const more=other.wait>p.wait?`<span class="me-margin">${other.arrival[0]<other.arrival[1]?'내가':'친구가'} ${other.wait}분 기다려요. 지금보다 ${other.wait-p.wait}분 길어요.</span>`:''
  return `<div class="me-compare"><button type="button" data-me="beyond">
    <span>${esc(chainName(other.brand.name))}에서 <b>약 ${p.at-other.at}분 일찍</b> ${sign('next')}</span>
    <span>${rankSource(other.brand)}${walking?'<span>'+walking+'</span>':''}</span>
  </button></div>${more}${stamp(data,'기본은 AI별 3위까지')}`
}

function sideBySide(study,p) {
  const {groups,different,noWait,stationCount,matched}=study
  const other=different?.item
  if (other) {
    const a=groups.find(x=>samePlace(x.item,p))
    const shared=a?.mentions.find(x=>different.mentions.some(y=>x.rank===y.rank))
    if (other.wait===0 && p.wait>0) return `${other.exit}번 출구라면 둘이 같이 도착`
    if (shared) return `같은 ${shared.rank}위인데 ${p.exit}번과 ${other.exit}번 출구로 갈려요`
    return `${stationName(p.station)} ${p.exit}번과 ${other.exit}번 출구 비교`
  }
  if (p.wait && noWait && noWait.item.station!==p.station)
    return `${stationName(noWait.item.station)}에서는 같이 도착`
  if (stationCount>1) return `AI ${matched}곳의 카페로 찾은 역 ${stationCount}곳`
  return `${stationName(p.station)}에서 만날 카페 ${groups.length}곳 비교`
}

export function brief(data,r,plan) {
  const {pick:p,first,selected,unrestricted,beyond}=r
  if (beyond) return quicker(data,plan,p,beyond)
  if (!selected) {
    const study=meetingChoices(data,plan,p)
    if (study.groups.length>1) {
      const title=esc(sideBySide(study,p))
      return `<div class="me-compare">
        <button type="button" data-me="leader" data-answers aria-haspopup="dialog">
          <span>${title}</span> ${sign('next')}
        </button>
      </div>${stamp(data,'AI별 카페 3위까지')}`
    }
  }
  let fact
  if (r.pinned && !(selected && oppositeWait(p,r.fastest))) {
    fact=`<span>${original(p.brand)} 추천은 AI ${p.brand.ranks.length}곳, 가장 높은 순위는 ${p.brand.ranks[0].rank}위</span>`
  } else if (selected && unrestricted && unrestricted.at<p.at) {
    fact=`<span>${original(p.brand)} ${p.at}분, ${original(unrestricted.brand)} ${unrestricted.at}분</span>
      <button type="button" data-me="best">${p.at-unrestricted.at}분 일찍 만나기 ${sign('next')}</button>`
  } else if (selected && !p.brand.top && unrestricted) {
    fact=`<span>${original({...p.brand,name:chainName(p.brand.name)})} ${rankSource(p.brand)}</span>
      <button type="button" data-me="best">3위 안에서 찾기 (${unrestricted.at}분) ${sign('next')}</button>`
  } else if (!selected && first && p.at<first.at) {
    const removed=singleLoss(data,plan,p)
    const leader=r.topIds.length===1?esc(chainName(first.brand.name))+'만':'최다 1위만'
    const contrast=removed?`<span>${esc(chainName(p.brand.name))} 빼면 <b>${removed.at-p.at}분 더</b></span>`:''
    fact=`<button type="button" data-me="leader" aria-haspopup="dialog">
      <span>${leader} <b>${first.at-p.at}분 더</b></span>${contrast}<b class="me-show-why">비교</b>${sign('next')}
    </button>`
  } else if (p.brand.first && first && first.brand.id===p.brand.id) {
    fact=`<span>AI ${p.brand.first}곳의 1위 ${original(p.brand)}에서 가장 빨리 만나요.</span>`
  } else {
    fact=`<span>${original(p.brand)} 추천은 AI ${p.brand.ranks.length}곳, 가장 높은 순위는 ${p.brand.ranks[0].rank}위</span>`
  }
  return `<div class="me-compare">${fact}</div>${stamp(data,!selected?'AI별 3위 이내':'')}`
}

function arrival(p,plan) {
  return p.minutes.map((m,i)=>`<span data-position="${i}">${i?'친구':'나'} ${p.station===(i?plan.b:plan.a)?'도보 약 '+m+'분':'약 '+m+'분'}</span>`).join('')
}
export function boardScene(r,plan) {
  const p=r.pick
  if (!p) return ''
  return `<div class="me-view">
    <h2 class="sr">만날 곳은 ${spotName(p)}, ${esc(shopTitle(p))}</h2>
    <div class="me-gain">${gain(r,plan)}</div>
    <div class="me-city">${platform(p,plan)}</div>
    <div class="me-times">${arrival(p,plan)}
      <button type="button" data-me="ride" aria-label="두 사람의 이동 과정 재생">${sign('play')} ${p.station===plan.a || p.station===plan.b?'이동 보기':'타보기'}</button>
    </div>
  </div>`
}
export function destination(data,r,plan) {
  const p=r.pick
  if (!p) return `<div class="me-empty"><h2>이 조건으로는 지점을 못 찾았어요</h2>
    ${r.selected?`<p>${original(r.selected)} 추천은 ${r.selected.ranks.length}건이에요. ${stamp(data)}</p>`:''}
    <p>${r.canWalk?'출구에서 100m 안으로 제한한 조건을 풀어 보세요.':'지점과 출구를 확인한 브랜드로 살펴보세요.'}</p>
    <button data-me="loosen" class="me-primary">${r.canWalk?'도보 제한 풀기':'다른 카페도 보기'}</button></div>`
  const restore=r.agreed?'제외 풀기':'첫 추천으로'
  return `<div class="me-shop"${r.selected?' data-brand':''}><div>
    <p class="me-eta">${plan.start===undefined?'약 '+p.at+'분 뒤':clockText(plan.start,p.at)+'쯤 만나요'}</p><strong>${original({...p.brand,name:chainName(p.brand.name)})} ${esc(p.branch[1] || p.branch[2])}</strong>
    <p>${subway(p.station)} ${/\d+번출구/.test(p.branch[1])?'추천 ':''}${p.exit}번 출구에서 약 ${p.walk}m</p></div>
    ${pinned(p,'<span>'+sign('map')+' 지도</span>'+(r.selected?'<small>쿠폰은<br>매장에 문의</small>':''))}
  </div>
  <div class="me-brief">${brief(data,r,plan)}</div>
  ${plan.start===undefined?'':`<button type="button" class="me-clock" data-me="letter">${sign('time')}첫 출발 ${clockText(plan.start)}, ${plan.gap?(plan.gap<0?'내':'친구')+' 출발 '+clockText(plan.start,Math.abs(plan.gap)):'동시에 출발'} ${sign('next')}</button>`}
  <div class="me-actions">
    ${!plan.skip.length?chooseBrand(r):''}
    ${plan.skip.length<6 && r.alternative?`<button type="button" data-me="skip">${plan.skip.length?'다음 지점':'여기 빼기'}</button>`:''}
    ${plan.skip.length?`<button type="button" data-me="restore" aria-label="${restore}, 뺀 곳 ${plan.skip.length}곳 다시 포함">${restore}</button>`:''}
    <button type="button" data-me="letter" class="me-primary" aria-haspopup="dialog">${sign('send')} ${plan.skip.length?'보내기':r.agreed?'새 약속 보내기':'친구에게 보내기'}</button>
  </div>
  <p class="me-search-note me-small">이 주소는 두 역을 다시 찾아요. 고른 지점까지 보내려면 보내기 문구를 복사하세요.</p>`
}
export function follow(data,plan,r,previous) {
  if (!r.pick) return ''
  return `<details class="me-panel" data-me-panel="route"><summary>두 사람 경로와 도착 시간 ${sign('drop')}</summary>
    ${routes(r,plan)}</details>
    <details class="me-panel" data-me-panel="compare"><summary>왜 ${stationName(r.pick.station)}에서 만날까? ${sign('drop')}</summary>
    ${trial(data,plan,r,previous)}</details>
    ${nearby(data,plan,r)}`
}

export function stopsByDelay(data,plan,step=plan.gap<0?-1:1,r=decide(data,plan)) {
  const list=changes(data,plan,step)
  const tie=r.pinned && r.pick.at>r.fastest.at?
    `<p class="me-window">고른 곳은 ${stationName(r.pick.station)}이에요. 표는 가장 빨리 만날 역을 보여 줘요.</p>`:
    r.selected && r.choice && oppositeWait(r.fastest,r.choice)?
    `<p class="me-window">${Math.abs(plan.gap)}분 차이면 ${stationName(r.fastest.station)}과 ${stationName(r.choice.station)} 모두 ${r.fastest.at}분 뒤에 만나요.</p>`:''
  if (list.length<=1) return list.length?`<p class="me-held">출발 차이가 45분까지는 ${stationName(list[0].station)}에서 가장 일찍 만나요.</p>${tie}`:''
  const gap=Math.abs(plan.gap)
  const current=list.findIndex(row=>row.from<=gap && row.until>=gap)
  const start=Math.max(0,Math.min(current-1,list.length-4))
  const shown=list.slice(start,start+4)
  const buttons=shown.map(({station,from,until})=>{
    const active=gap>=from && gap<=until
    const number=from===until?from:from+'~'+until
    const next=active?gap:from>gap?from:until
    return `<button type="button" data-me="jump" data-gap="${next*step}" aria-pressed="${active}">
        <span>${number}분</span><i aria-hidden="true"></i><strong>${stationName(station)}</strong>
        <small>${active?'현재 '+gap+'분':next+'분 적용'}</small></button>`
  }).join('')
  return `<h2>${step>0?'친구가':'내가'} 몇 분 늦으면 역이 바뀔까?</h2>
    <div class="me-steps">${buttons}</div>${tie}${list.length>shown.length?`<p class="me-window">전체 ${list.length}구간 중 지금과 가까운 4구간이에요.</p>`:''}`
}

export function selection(data,meta,r,plan) {
  const previous=data===meta.current?meta.previous:null
  return `<div class="me-body">
    <div class="me-depart">
      ${departure(plan)}
      <div id="me-options">${filters(plan,r)}</div>
      <div id="me-steps">${stopsByDelay(data,plan,undefined,r)}</div>
    </div>
    <div id="me-art">${boardScene(r,plan)}</div>
    <div id="me-pick">${destination(data,r,plan)}</div>
  </div>
  <div class="me-more">
    <div id="me-more">${follow(data,plan,r,previous)}</div>
    ${sources(data,meta)}
    ${method(meta.root)}
  </div>`
}
export function nav(meta,data,p) {
  const root=esc(meta.root)
  return `<nav class="me-nav" aria-label="주제와 다른 도구">
    ${meta.landing?.local?'':`<div><a data-me-search href="${root}question/cafe/">카페 질문</a> <a data-me-search href="${root}category/food/">먹거리와 커피</a>
    <span id="me-profile">${p && meta.current.brands.some(b=>b.id===p.brand.id)?`<a data-me-search href="${root}brand/cafe/${p.brand.id}/">${esc(chainName(p.brand.name))} 지점 찾기</a>`:''}</span></div>`}
    ${meta.landing?.kind==='category'?`<div><a href="${root}question/pizza/">피자</a><a href="${root}question/ramen/">라면</a></div>`:''}
    ${meta.landing?.path?`<div><a data-me-game href="${root}${esc(meta.landing.path)}?play">${esc(meta.landing.focus?data.brands.find(b=>b.id===meta.landing.focus)?.name:'카페')} 추천과 퍼즐 열기</a></div>`:''}
    <div><a href="${root}#trip">섬 여행 투표</a> <a href="${root}?play" data-tr-play>줄줄팡 게임</a>
    <a href="${root}#cafe">카페 내기</a></div>
    <noscript><p>출발역과 시간 변경은 자바스크립트를 켜 주세요. 위의 지도와 자료는 지금도 볼 수 있어요.</p><a href="${meta.landing?.kind==='home'?'':root}#tape">첫 곡 문제 풀기</a></noscript>
  </nav>`
}
export function meetingHeading(meta,r) {
  const page=meta.landing?.kind
  if (page==='home') return '친구가 늦으면 어디서 볼까?'
  if (page==='category') return '먹거리와 커피'
  return r.selected?r.selected.name+'에서 만날 역 찾기':'어느 역에서 커피 마실까?'
}
export function meetView(meta,data=meta.current,plan=newPlan(meta),r=decide(data,plan)) {
  const home=meta.landing?.kind==='home'
  return `<div class="me-page">
    <header class="me-header">
      <a class="me-logo-link" href="${esc(meta.root)}">${logo}행선지</a>
      <span>서울 지하철 1~8호선 일부</span>
      <button type="button" data-tr-check class="tr-delay" hidden></button>
      <button type="button" data-me="saved">${sign('save')}<span>약속 저장</span></button>
      <button type="button" data-me="reset" aria-label="처음 예시로">초기화</button>
    </header>
    <div id="me-msg" role="status" hidden></div>
    <div class="me-title">
      <h1>${esc(meetingHeading(meta,r))}</h1>
      <p>${home?'':meta.landing.kind==='category'?'두 사람이 만날 카페를 찾거나 피자와 라면 추천을 열어 보세요.':esc(data.question)}</p>
    </div>
    <div id="me-reply" hidden></div>
    <div id="me-live">${selection(data,meta,r,plan)}</div>
    <div id="me-nav">${nav(meta,data,r.pick)}</div>
    <dialog id="me-dialog" aria-labelledby="me-label"></dialog>
  </div>`
}

export function matches(query) {
  const clean=query.replace(/\s+/g,'').replace(/역$/,'')
  const exact=stationIndex(query)
  if (exact<0 && query.trim().endsWith('역')) return []
  const rows=stations.map((s,i)=>i).filter(i=>i===exact || stations[i].includes(clean))
  const rank=i=>i===exact?0:stations[i].startsWith(clean)?1:2
  return rows.sort((a,b)=>rank(a)-rank(b))
}
export const stationRow=i=>`<button type="button" data-me="choose" data-i="${i}"><span>${stationName(i)}</span><span>${subway(i)}</span></button>`
export const summaryText=(p,plan)=>`${delayLabel(plan.gap)}. ${spotName(p)}, ${shopTitle(p)}. ${waitText(p.wait)}.`
