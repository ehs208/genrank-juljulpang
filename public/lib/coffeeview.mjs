import {localReversals} from './replytime.mjs'
import {ticket,rankTable,firstVotes,questionSource,voteBasis} from './replyview.mjs'
import {esc} from './article.mjs'
import {questionPages} from './catalog.mjs'
import {stationName} from './rail.mjs'
import {chainName,breakFor,homeBreak,availableExits,placeName,branchName,outAndBack,otherExit,fallbackTrip,selectedCafe,oppositeShop,pairedTrip,withoutService,sameServices,byService,furtherChoice} from './roundtrip.mjs'
import {coffeeMark,street,twoShops,pathSketch,twoWays} from './street.mjs'
import {sign} from './metroart.mjs'

const outside=(url,text,extra='')=>`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer" ${extra}>${text}</a>`
export function brandLink(b,label='') {
  if (typeof label!=='string') label=''
  const name=esc(chainName(b.name))
  return outside(b.page || questionPages.cafe,(label?esc(label):name)+sign('go'),`data-cf-link="source" aria-label="${name}${label?' '+esc(label):''} ${b.page?'브랜드':'질문'} 원문"`)
}
export function branchLink(row) {
  const b=row.brand
  return outside(b.page || questionPages.cafe,esc(branchName(row))+sign('go'),
    `data-cf-link="source" aria-label="${esc(branchName(row))}, ${esc(chainName(b.name))} ${b.page?'브랜드':'질문'} 원문"`)
}
export const source=d=>`<div class="cf-source"><time datetime="${d.week}">측정 주 ${d.week}</time> ${outside(questionPages.cafe,'출처: GenRank.com'+sign('go'),'data-cf-link="source"')}</div>`
export const storeMap=(row,label='지도')=>outside('https://map.naver.com/p/search/'+encodeURIComponent(row.shop[2]+' '+chainName(row.brand.name)),label+sign('go'),`data-cf-link="map" aria-label="${esc(branchName(row))} 네이버 지도"`)
const linkTo=(meta,id)=>esc(meta.root)+'brand/cafe/'+id+'/'
const storeText=row=>brandLink(row.brand)+' '+esc(row.shop[1] || row.shop[2])
// Keep the shop name readable. Only the chain is ranked by the source.
const titleShop=row=>outside(row.brand.page || questionPages.cafe,esc(chainName(row.brand.name)),
  `data-cf-link="source" aria-label="${esc(chainName(row.brand.name))} 추천 원문"`)+' '+esc(row.shop[1] || row.shop[2])
const high=(b,data)=>b.first?`AI ${firstVotes(data).length}곳 중 ${b.first}곳의 1위`:
  b.ranks.length===1?`${esc(b.ranks[0].service)} ${b.ranks[0].rank}위`:
  `AI ${b.ranks.length}곳 추천, 최고 ${b.ranks[0].rank}위`

function placeButtons(plan,fixed=false,canLock=false) {
  return `<div class="cf-location"${stationName(plan.station).length>5?' data-long':''}>
    <button type="button" data-cf="station" aria-haspopup="dialog" aria-label="역 검색, ${stationName(plan.station)}"><span>${stationName(plan.station)}</span> ${sign('search')}</button>
    <button type="button" data-cf="exit" aria-haspopup="dialog" aria-label="출구 바꾸기, ${plan.exit}번 출구">${plan.exit}번 출구 ${sign('drop')}</button>
    ${canLock?`<button type="button" data-cf="fixed-exit" aria-pressed="${!fixed}" aria-label="다른 출구도 비교">
      <span aria-hidden="true">${sign('check')}</span>다른 출구도</button>`:''}
  </div>`
}
export const coffeeQuestion='약속 전 커피 사 올 수 있을까?'
export function cfHead(meta,plan,asking=false,fixed=false) {
  const focus=meta.current.brands.find(b=>b.id===meta.landing.focus)
  const label=focus?esc(chainName(focus.name))+' 사 올 시간 될까?':meta.landing.kind==='home'?coffeeQuestion:'커피 사려면 몇 번 출구?'
  const unavailable=focus && !outAndBack(meta.current,breakFor(meta.current,focus.id),focus.id).rows.length
  const lead=meta.landing.kind==='category'?
    `<nav class="cf-food" aria-label="먹거리와 커피"><strong>먹거리와 커피</strong>
      <a href="${esc(meta.root)}question/cafe/" data-cf-link="branch" data-cf-keep>카페</a>
      <a href="${esc(meta.root)}question/pizza/">피자</a>
      <a href="${esc(meta.root)}question/ramen/">라면</a>
    </nav>`:
    meta.landing.kind==='question'?`<p class="cf-kicker">${esc(meta.current.question)}</p>`:''
  return `${lead}
    ${meta.landing.kind==='home'?`<div class="cf-heading">${street(plan.exit,0,'heading')}`:''}
    <h1>${unavailable?esc(chainName(focus.name))+' 추천 순위':label}</h1>
    ${meta.landing.kind==='home'?'</div>':''}
    <div id="cf-location">${placeButtons(plan,fixed,asking || fixed)}<noscript><strong>${placeName(plan)}</strong></noscript></div>
    <div class="cf-time">
      <div class="cf-adjust">
        <button type="button" data-cf="less" aria-label="남은 시간 1분 줄이기">${sign('minus')}</button>
        <label for="cf-minutes"><span id="cf-budget">약속까지</span><span class="cf-initial">대기 전</span>
          <span class="cf-value"><input type="text" readonly inputmode="numeric" role="spinbutton" autocomplete="off" enterkeyhint="done"
            id="cf-minutes" aria-valuemin="3" aria-valuemax="45" aria-valuenow="${plan.minutes}"
            value="${plan.minutes}" aria-label="약속까지 남은 시간" aria-valuetext="${plan.minutes}분">분</span>
        </label>
        <button type="button" data-cf="more" aria-label="남은 시간 1분 늘리기">${sign('plus')}</button>
      </div>
      <div class="cf-presets" role="group" aria-label="남은 시간 바로 선택">
        ${[10,15,20,30].map(n=>`<button type="button" data-cf="preset" data-minutes="${n}" aria-label="${n}분" aria-pressed="${plan.minutes===n}">${n}분</button>`).join('')}
      </div>
      <noscript>약속까지 ${plan.minutes}분</noscript>
    </div>`
}
export {placeButtons}

const inspect=row=>`<button data-cf="compare" data-store="${row.store}" aria-label="${esc(branchName(row))} ${row.need}분 경로 보기" aria-haspopup="dialog">
  ${row.need}분 ${sign('next')}</button><noscript><strong>${row.need}분</strong></noscript>`
function shopSigns(plan,pick,next) {
  const side=(door,item)=>{
    const brand=esc(chainName(item.brand.name))
    const label=door+'번 출구, '+esc(branchName(item))+' '+item.need+'분. 두 출구 비교하기'
    return `<button type="button" data-cf="shop-sign" data-exit="${next.exit}" data-store="${item.store}" aria-label="${label}" aria-haspopup="dialog">
      <span><b>${esc(door)}번</b> ${brand}</span></button>`
  }
  return `<div class="cf-stores">${twoShops()}${side(plan.exit,pick)}${side(next.exit,next.item)}</div>`
}

function pairedExits(plan,row,next) {
  const here=plan.exit+'번 '+row.need+'분'
  const there=next.exit+'번 '+next.item.need+'분'
  const lead=row.brand.first?'AI '+row.brand.first+'곳의 1위':'AI 추천'
  const label=esc(branchName(row))+' '+here+', '+there+'. 같은 지점까지 두 길 비교, '+next.exit+'번 출구 제안 보기'
  return `<div class="cf-dual"><div><small>${lead}</small>${brandLink(row.brand)}</div>
    <button type="button" data-cf="compare" data-store="${row.store}" aria-haspopup="dialog" aria-label="${label}">
      <span><b>${here}</b> <span>/</span> ${there}</span>
      <small>같은 지점, 출구 간 이동 제외</small><em>${next.exit}번 제안</em></button>
    <noscript>${here}, ${there}. 출구 간 이동 제외</noscript></div>`
}
// Both suggestions use the same two exits and the same time budget.
function crossing(data,plan,chosen,leader,next) {
  if (!chosen.fits || chosen.brand.index===leader.brand.index || leader.fits || !next.item.fits) return ''
  const far=selectedCafe(data,{...plan,exit:next.exit},chosen.store)
  if (!far || far.fits) return ''
  const here=plan.exit+'번 '+chosen.need+'분'
  const there=next.exit+'번 '+far.need+'분'
  const label=esc(branchName(chosen))+' '+here+', '+there+'. '+plan.exit+'번 출구 제안 보기'
  return `<div class="cf-cross">
    <button type="button" class="cf-math" data-cf="tune" aria-haspopup="dialog">시간 계산 ${sign('drop')}</button>
    <button type="button" data-cf="offer" data-store="${chosen.store}" data-exit="${next.exit}" aria-haspopup="dialog" aria-label="${label}">
      <span>${here} <span>/</span> <b>${there}</b></span><em>${plan.exit}번 제안</em>
    </button><noscript>${here}, ${there}. 출구 간 이동 제외</noscript></div>`
}
function alternative(result) {
  const {pick,leader,focus,rows}=result
  if (!pick || focus) return ''
  if (leader!==pick) return `<span>${leader.brand.first?'AI '+leader.brand.first+'곳이 꼽은 1위':'먼저 추천된'} ${brandLink(leader.brand)}</span>${inspect(leader)}`
  const other=rows.filter(x=>x.need<pick.need).sort((a,b)=>a.need-b.need || a.metres-b.metres)[0]
  if (other) return `<span>${pick.need-other.need}분 더 빠른 ${brandLink(other.brand)}</span>${inspect(other)}`
  return ''
}
const shortAI=s=>({'Google AI Overviews':'구글','Naver AI Briefing':'네이버'}[s] || s.split(' ')[0])
function finding(data,plan,chosen,filtered,cross) {
  if (!chosen.fits) return '지금은 '+(-chosen.spare)+'분 부족해요'
  if (filtered) return '<b>가능</b> '+esc(high(chosen.brand,data))
  const rows=byService(data,plan).filter(x=>x.pick)
  const total=data.rows.length
  const matches=rows.length===1?rows[0].ranks.filter(r=>r.item?.fits):[]
  const rank=matches.length===1?matches[0].rank+'위':'추천'
  const result=rows.length===1 && total>1?'AI '+total+'곳 중 '+esc(shortAI(rows[0].name))+' '+rank+'만 가능':
    rows.length===total?'3위까지 보면 AI '+total+'곳 모두 가능':'3위까지 보면 AI '+total+'곳 중 '+rows.length+'곳 가능'
  return `<button type="button" data-cf="scope" aria-haspopup="dialog">${cross?plan.exit+'번은 ':''}${result} ${sign('next')}</button>
    <noscript>${result}</noscript>`
}

export function cfTimes(data,plan) {
  const answers=byService(data,plan).sort((a,b)=>(a.quickest?.item.need||Infinity)-(b.quickest?.item.need||Infinity))
  const max=Math.max(plan.minutes,...answers.map(r=>r.quickest?.item.need||0))
  const position=n=>Math.round(276*n/max)
  const rows=answers.map(({name,quickest})=>{
    const row=quickest?.item
    if (!row) return `<li><div class="cf-line">${esc(name)}<strong>경로 없음</strong></div></li>`
    const color=row.fits?'#126253':'#b7431b'
    const limit=position(plan.minutes)
    const bar=position(row.need)
    return `<li data-ok="${row.fits}">
      <div class="cf-line"><b>${esc(name)}</b><strong>${row.need}분</strong></div>
      <svg viewBox="0 0 286 16" preserveAspectRatio="none" aria-hidden="true">
        <path d="M5 8H281" stroke="#dfe6e1" stroke-width="6"/>
        <path d="M5 8h${bar}" stroke="${color}" stroke-width="6"/>
        <path d="M${limit+5} 0v16" stroke="#192f34" stroke-width="2.5"/>
      </svg>
      <div class="cf-line"><span>${brandLink(row.brand)} ${quickest.rank}위</span>
        <strong>${row.fits?'가능':(-row.spare)+'분 부족'}</strong></div>
    </li>`
  }).join('')
  return `<div class="cf-times">
    ${questionSource(data)}
    <p>${placeName(plan)}에서 답마다 3위 안의 가장 가까운 곳을 봐요. 세로선은 ${plan.minutes}분이에요.</p>
    <ol>${rows}</ol>
    <p>AI가 고른 건 브랜드예요. 지점과 시간은 행선지가 계산해요.</p>
    <details><summary>비교한 답 ${data.rows.length}개의 기준</summary>${voteBasis(data)}</details>
   </div>`
}
function formula(plan,row) {
  return `<button type="button" class="cf-math" data-cf="tune" aria-haspopup="dialog">
   걷기 ${2*row.walk}분 + 주문 ${plan.order}분${plan.spare?' + 여유 '+plan.spare+'분':''} ${sign('drop')}
  </button><noscript><p>걷기 ${2*row.walk}분, 주문 ${plan.order}분, 여유 ${plan.spare}분</p></noscript>`
}
function furtherOffer(extra) {
  if (!extra) return ''
  return `<div class="cf-extra">
    <span>${extra.brand.ranks[0].rank}위까지 보면 ${brandLink(extra.brand)}</span>
    <button type="button" data-cf="expand">${extra.need}분 가능 ${sign('next')}</button>
  </div>`
}
function hasNone(d,plan,result,focus) {
  if (focus) return `<p>${brandLink(focus)} ${high(focus,d)}</p>
      <strong>${focus.index<0 || focus.ambiguous?'연결된 지점 자료가 없어요.':
        !outAndBack(d,breakFor(d,focus.id),focus.id).rows.length?'이 브랜드는 아직 확인한 도보 경로가 없어요.':'이 출구에서 갈 지점을 확인하지 못했어요.'}</strong>`
  return `<strong>${placeName(plan)} 근처에선 3위 안에 든 지점을 확인하지 못했어요.</strong>`
}
export function clockAction(item,running=false,exit='') {
  if (exit && !running) return `<span>시계 시작</span><small>${item.turn}분 뒤 가게 출발</small>`
  return running?`<span>진행 중인 타이머 보기</span><small>${sign('time')} 자동 알림 없음</small>`:
    `<span>${item.turn}분 뒤 가게에서 출발</span><small>${sign('time')} 알림 없이 시간 재기</small>`
}
function alternateButton(data,plan,invite,preview=false) {
  const other=oppositeShop(data,plan,invite)
  if (!other) return ''
  const label=other.exit+'번에서 '+chainName(other.brand.name)+' '+other.need+'분'
  const action='만날 출구를 '+other.exit+'번으로 변경, '+branchName(other)+' 선택'
  return `<button type="button" class="cf-exchange" data-cf="exchange" ${preview?`data-second="${invite.there.exit}" `:''}data-store="${other.store}" data-exit="${other.exit}" aria-label="${esc(label+', '+action)}">
      <span>${esc(label)}</span><span>바꾸기 ${sign('next')}</span></button>`
}

function twoChoices(invite,plan) {
  const side=row=>`<button type="button" data-cf="swap-exit" data-exit="${row.exit}" aria-pressed="${row===invite.here}">
      <span>${row.exit}번 <strong>${row.need}분</strong></span>
      <small>편도 ${row.metres}m</small>
    </button>`
  return `<div class="cf-invite" role="group" aria-label="만날 출구 선택">
      ${side(invite.a)}${side(invite.b)}
    </div>
    <div class="cf-response">
      <button type="button" data-cf="pair" data-store="${invite.here.store}" data-exit="${invite.there.exit}"><span>두 길 비교 ${sign('next')}</span>${invite.here.fits?'<small>출구 간 이동 제외</small>':''}</button>
      ${invite.here.fits?`<button type="button" data-cf="answer-exits"><span>${sign('copy')} ${invite.here.exit}번 ${invite.local?'제안':'답장'} 복사</span><small>지금도 ${plan.minutes}분 남았나요?</small></button>`:
      `<small>출구 간 이동 제외</small>`}
    </div>
    <div id="cf-answer-note" role="status"></div>`
}

export function cfResult(meta,plan,result,manual=null,invite=null,fixed=false,delay=0) {
  const d=meta.current
  const {pick,closest,focus}=result
  const chosen=manual || pick || closest
  const extra=manual?null:furtherChoice(d,plan,result)
  const switchExit=manual || fixed?null:otherExit(d,plan,result)
  const choices=availableExits(plan.station)
  const reset=`<a data-cf-link="home" href="${esc(meta.root)}">첫 화면으로</a>`
  if (!chosen) {
    const other=focus && outAndBack(d,plan).pick
    return `<div class="cf-empty">${hasNone(d,plan,result,focus)}
      ${furtherOffer(extra)}
      ${source(d)}
      ${focus?`<a data-cf-link="all" class="cf-main" href="${esc(meta.root)}">${other?esc(chainName(other.brand.name))+' '+other.need+'분 보기':'다른 브랜드도 찾기'}</a>`:
        switchExit?exitOffer(switchExit,plan,result.leader):`<button class="cf-main" data-cf="station">다른 역 찾기</button>`}
      ${reset}</div>`
  }
  const fits=chosen.fits
  const instead=manual && !fits && !invite && !focus && pick
  const detour=!fixed && !fits && !invite && !focus && !pick && fallbackTrip(d,plan,chosen)
  const pair=switchExit?.same && pick && !focus && result.leader!==pick
  const cross=pair && crossing(d,plan,pick,result.leader,switchExit)
  const comparison=manual || pair?null:alternative(result)
  const menu=!invite && !focus && fits && chosen.brand.top && meta.landing.kind==='home'
  const fold=!!(menu && cross && switchExit)
  const restore=manual?'<button type="button" data-cf="reset">처음 추천으로 돌아가기</button>':''
  const map=storeMap(chosen,'지도에서 지점 확인')
  const retry=detour && !manual && chosen.need<=45 && meta.landing.kind==='home' &&
    outAndBack(d,{...plan,minutes:chosen.need}).pick
  const details=`<div class="cf-ticket" data-fit="${fits}">
      ${fold?`<details class="cf-journey"><summary><h2>${titleShop(chosen)}</h2><span>두 출구 비교 ${sign('drop')}</span></summary>`:''}
      <div class="cf-line">
        <div><div class="cf-outcome">${finding(d,plan,chosen,manual || focus,cross)}</div>
        ${fold?'':`<h2>${titleShop(chosen)}</h2>`}</div>
        <strong class="cf-total"><span>약</span> ${chosen.need}<span>분</span></strong>
      </div>
      <span class="sr">편도 ${chosen.metres}m</span>
      ${cross || formula(plan,chosen)}
      ${invite && !focus?alternateButton(d,plan,invite):''}
      ${furtherOffer(extra)}
      ${pair?pairedExits(plan,result.leader,switchExit):''}
      ${comparison?`<div class="cf-contrast" data-late="${result.leader!==pick}">${comparison}</div>`:''}
      ${instead?`<div class="cf-today">${branchLink(instead)}<button type="button" data-cf="today-route" data-store="${instead.store}" aria-haspopup="dialog" aria-label="${esc(branchName(instead))} ${instead.need}분 길 보기">${instead.need}분 길 ${sign('next')}</button></div>`:''}
      ${retry?`<button type="button" data-cf="set" class="cf-extra-time" data-minutes="${retry.need}">${esc(plan.exit)}번에서 ${retry.need}분이면 ${esc(chainName(retry.brand.name))} ${sign('next')}</button>`:''}
      ${detour?`<div class="cf-today">${branchLink(detour)}<strong>${detour.exit}번 ${detour.need}분</strong></div>
        <small class="cf-transfer">출구를 바꿀 수 있다면요. 출구 간 이동은 별도예요.</small>`:''}
      ${fold?'</details>':''}
      ${menu?'':links()}
      ${menu?'':'<div class="cf-note">'+source(d)+'</div>'}
      ${menu?'':`<noscript>${map}</noscript>`}
      ${focus?`<a href="${esc(meta.root)}" data-cf-link="all">같은 출구에서 AI 추천 3위까지 비교</a>`:''}
      ${menu?'':restore}
      ${!manual && !pair && !detour && switchExit && choices.length>1?exitOffer(switchExit,plan,result.leader):''}
    </div>
    ${menu?'':`<div class="cf-visual${invite?' cf-proposal':''}">${invite?twoChoices(invite,plan):cross?shopSigns(plan,pick,switchExit):street(plan.exit,chosen.metres,fits?'ready':'late')}</div>`}`
  if (!menu) return details
  return ticket(meta,plan,manual?.store,brandLink,source,fixed,
    `<button type="button" data-cf="go">${clockAction(chosen,false,plan.exit)}</button>`,delay,details,storeMap)+(delay?'':restore)
  function links(){
    return `<div class="cf-links">
        <button type="button" data-cf="walk" aria-haspopup="dialog">${sign('map')} 길 보기</button>
        ${fits?`<button type="button" class="cf-main" data-cf="go">${clockAction(chosen,false)}</button>`:
          instead?`<button type="button" class="cf-main" data-cf="today" data-store="${instead.store}">오늘만 바꾸기 ${sign('next')}</button>`:
          detour?`<button type="button" class="cf-main" data-cf="detour" data-exit="${detour.exit}" data-store="${detour.store}">${manual?'오늘만 '+detour.exit+'번에서':detour.exit+'번에서 비교'} ${sign('next')}</button>`:
          chosen.need<=45?`<button type="button" class="cf-main" data-cf="set" data-minutes="${chosen.need}">${chosen.need}분이면? ${sign('next')}</button>`:
          `<button type="button" class="cf-main" data-cf="tune">시간 조건 바꾸기</button>`}
      </div>`
  }
}

function exitOffer(next,plan,leader) {
  const name=esc(chainName(next.item.brand.name))
  if (next.same && leader?.store===next.item.store) {
    const here=`${plan.exit}번 ${leader.need}분`
    const there=`${next.exit}번 ${next.item.need}분`
    return `<button type="button" data-cf="compare" class="cf-pair-open" data-store="${leader.store}" aria-haspopup="dialog" aria-label="같은 ${name} 지점, ${here}, ${there}. 두 길 비교">
      <span>같은 ${name} 지점<small>출구 간 이동 제외</small></span>
      <span class="cf-pair"><b>${here}</b> / ${there} ${sign('next')}</span></button>`
  }
  return `<button type="button" data-cf="other" data-exit="${next.exit}">
    <span>${next.exit}번 출발이면 ${name}<small>출구 간 이동 제외</small></span>
    <span>${next.item.need}분 ${sign('next')}</span></button>`
}
function rankRow(b,meta) {
  const data=meta.current
  return `<li>${brandLink(b)}
    <span>${b.ranks.map(r=>esc(r.service)+' '+r.rank+'위').join(', ')}</span>
    ${meta.landing.local?'':`<a data-cf-link="branch" href="${linkTo(meta,b.id)}">${esc(b.name)} 지점 찾기 ${sign('next')}</a>`}
  </li>`
}

function weekNote(meta,plan,r) {
  const d=meta.current,old=meta.previous
  const {pick}=r
  const prior=old?outAndBack(old,plan,meta.landing.focus||'').pick:null
  const hit=pick?.brand.ranks.filter(a=>a.rank<=3)
  const dropped=!r.focus && hit?.length===1?outAndBack(withoutService(d,hit[0].service),plan).pick:null
  const why=!r.focus && hit?.length===1?`<p>${brandLink(pick.brand)}를 ${hit[0].rank}위로 꼽은 ${esc(hit[0].service)} 답을 빼면
    ${dropped?storeText(dropped)+'까지 약 '+dropped.need+'분이에요.':'시간 안에 다녀올 후보가 없어요.'}</p>`:''
  if (!old) return why
  const time=(x,week)=>`<p><time datetime="${week.week}">${week.week}</time> ${x?storeText(x)+' 약 '+x.need+'분':'가능한 후보 없음'} (AI ${week.rows.length}곳)</p>`
  const shared=!r.focus && sameServices(d,old)
  let basis='경로와 시간은 같아요. 원문은 최신 자료예요.'
  if (shared?.count) {
    const now=outAndBack(shared.current,plan).pick
    const then=outAndBack(shared.prior,plan).pick
    const same=now?.store===pick?.store && then?.store===prior?.store
    const label=x=>x?esc(branchName(x)):'후보 없음'
    const both=then?.store===now?.store
    const different=both?'두 주 모두 '+label(now):label(then)+' → '+label(now)
    basis='공통 AI '+shared.count+'곳만 비교'+(same?'해도 위와 같은 결과예요.':'하면 '+different)
  } else if (shared) basis='두 주 모두 비교할 수 있는 AI가 없어요.'
  return `${why}${time(prior,old)}${time(pick,d)}<p>${basis}</p>`
}
function serviceAnswers(data,plan) {
  const rows=byService(data,plan)
  const count=rows.filter(r=>r.pick).length
  const options=rows.map((r,i)=>`<option value="${i}">${esc(r.name)} ${r.pick?r.pick.need+'분':'후보 없음'}</option>`).join('')
  const cases=rows.map(({name,ranks,pick},i)=>`<div class="cf-answer" data-cf-answer="${i}"${i?' hidden':''}${pick?` data-cf-timed="${pick.need}"`:''}>
    <p>${pick?storeText(pick)+' 약 '+pick.need+'분 <span data-cf-timed-state tabindex="-1"></span>':'다녀올 수 있는 추천 매장이 없어요.'}</p>
    <ol>${ranks.map(({brand,item,rank})=>`<li><span>${rank}위 ${brandLink(brand)}</span>
      ${item?`<span data-cf-timed="${item.need}">${item.need}분 <span data-cf-timed-state>${item.fits?'':'('+(-item.spare)+'분 부족)'}</span></span>`:'<span>경로 없음</span>'}</li>`).join('')}</ol>
    ${pick?`<button type="button" data-cf="choose" data-store="${pick.store}">이 매장으로 가기 ${sign('next')}</button>`:''}
    ${source(data)}
  </div>`).join('')
  return `<details class="cf-services" data-cf-panel="reply">
      <summary>AI별 추천 순서로 보기 ${sign('drop')}</summary>
      <p>설정한 ${plan.minutes}분 기준으로 AI ${rows.length}곳 중 ${count}곳의 추천이 가능해요. 3위 안에서 시간에 맞는 가장 높은 순위를 골라요.</p>
      <label for="cf-service">AI 선택</label><select id="cf-service">${options}</select>
      <div aria-live="polite">${cases}</div>
    </details>`
}
function walkRow(item,selected) {
  const note=item.fits?'가능':(-item.spare)+'분 부족'
  return `<li data-cf-timed="${item.need}"><div class="cf-line"><b>${storeText(item)}</b><strong>${item.need}분</strong></div>
    <div class="cf-line"><span>편도 ${item.metres}m, <span data-cf-timed-state tabindex="-1">${note}</span></span>${storeMap(item)}</div>
    ${item.fits?`<button type="button" data-cf="choose" data-store="${item.store}" aria-pressed="${selected?.store===item.store}">${selected?.store===item.store?'선택됨':'이곳으로 바꾸기'} ${sign(selected?.store===item.store?'check':'next')}</button>`:''}</li>`
}
export function cfDetails(meta,plan,r,selected) {
  const d=meta.current
  const root=esc(meta.root)
  const last=meta.previous
  const prior=last && !r.focus?outAndBack(last,plan).pick:null
  const changed=last && !r.focus && prior?.store!==r.pick?.store
  const home=meta.landing.kind==='home'
  const note=(selected && selected.store!==r.pick?.store?'<p>처음 추천한 기준으로 두 주를 비교해요.</p>':'')+weekNote(meta,plan,r)
  const previousLabel=last && Date.parse(d.week)-Date.parse(last.week)===7*86400000?'지난주':'지난번'
  const heading=!last?'어느 출구에서 시간이 될까?':!changed?'이번 주, 어느 출구가 달라졌을까?':
    !prior?previousLabel+'엔 없던 '+plan.minutes+'분 내 추천':
    !r.pick?previousLabel+'엔 가능했던 '+plan.minutes+'분 내 추천':'어느 카페로 바뀌었을까?'
  const week=r.focus?'':`<details class="cf-info cf-interactive" data-cf-panel="week"><summary>${home?'이번 주 변화':heading} ${sign('drop')}</summary>
    ${changed?`${home?`<h3>${heading}</h3>`:''}<p>${placeName(plan)}에서 ${plan.minutes}분 안에 다녀올 수 있는 곳을 각 답의 3위까지 찾았어요.</p>${note}`:''}
    ${meta.archive?'<p>질문이나 측정 방식이 달라져 이번 주 결과만 보여 드려요.</p>':''}
    <div id="cf-survey" aria-live="polite"></div>${source(d)}
  </details>`
  const flips=r.focus?[]:localReversals(d,plan)
  const example=flips[0]
  const discovery=example?`<details><summary>답장을 2분 기다리면 달라지는 출구 ${flips.length}곳 ${sign('drop')}</summary>
    <p>${stationName(example.station)} ${example.exit}번 출구에서 ${plan.minutes}분이 남았다면, AI가 1위로 추천한 ${brandLink(example.before.brand)}도 다녀올 수 있어요.
    2분 뒤에는 ${plan.minutes-2}분만 남아요. 왕복 ${example.before.need}분인 이곳 대신 왕복 ${example.after.need}분인 ${brandLink(example.after.brand)}에 갈 수 있어요.</p>
    <p>같은 출구에서 주문과 여유를 포함해 계산했어요. 지금은 1위에 갈 수 있어도 2분 뒤엔 2위나 3위만 가능한 출구만 셌어요.</p></details>`:''
  const choices=`<details class="cf-info" data-cf-panel="why"><summary>${r.focus?'이 브랜드의 추천 순위':home?'AI 추천 비교':'AI가 추천한 카페 비교'} ${sign('drop')}</summary>
    ${questionSource(d)}
    <p data-cf-timed-basis hidden></p>
    ${r.focus?'':rankTable(d,plan,brandLink)}
    <p>${r.focus?'해당 브랜드의 순위와 지점만 봐요.':'각 답의 3위까지 살펴봐요. 제시간에 올 수 있는 곳 중 1위 표, 3위 안에 든 횟수, 최고 순위, 거리 순으로 골라요. 다 늦으면 4~6위도 따로 찾아요.'}</p>
    ${discovery}
    ${r.focus?'':serviceAnswers(d,plan)}
    <ol class="cf-list">${r.rows.map(row=>walkRow(row,selected)).join('')}</ol>
    ${!r.focus && selected && !selected.brand.top?`<p>직접 범위를 넓혀 고른 매장, ${storeText(selected)} (${high(selected.brand,d)})</p>`:''}
    ${changed?'':note}
    <details><summary>${d.rows.length}개 답의 실제 순위 ${sign('drop')}</summary>
      <p>AI는 브랜드를 추천했어요. 지점과 왕복 시간은 행선지가 계산해요.</p>
      <ul class="cf-list">${d.brands.filter(b=>!r.focus || b.id===r.focus.id).map(b=>rankRow(b,meta)).join('')}</ul>
      ${r.focus?voteBasis(d):''}
    </details>
  </details>`
  const tools=`<nav class="cf-nav" aria-label="행선지의 다른 도구">
    <a href="${root}#trip/meet">두 사람이 만날 역 찾기</a>
    ${meta.landing.local?'':`<a href="${root}question/cafe/" data-cf-link="branch" data-cf-keep>카페 질문</a><a href="${root}category/food/" data-cf-link="branch" data-cf-keep>먹거리와 커피</a>`}
    ${meta.landing.path?`<a data-me-game href="${root}${esc(meta.landing.path)}?play">추천과 퍼즐 열기</a>`:''}
    <a href="${root}#trip">섬 여행 투표</a><a href="${root}?play">줄줄팡 게임</a>
    <noscript><p>역과 시간 변경, 타이머는 자바스크립트가 필요해요. 추천 순위와 지점은 여기에서 확인할 수 있어요.</p><a href="${home?'':root}#tape">첫 곡 문제 풀기</a></noscript>
  </nav>`
  return `${changed?week+choices:choices+week}
  <details class="cf-info" data-cf-panel="route"><summary>${home?'시간 계산':'거리와 시간을 계산한 방법'} ${sign('drop')}</summary>
    <p>약속 장소는 선택한 지하철 출구예요. 거기서 출발해 커피를 받고 같은 길로 돌아와요. 역 안 이동은 제외했어요.</p>
    <p>지금은 1분에 ${plan.speed}m로 걸어요. 갈 때와 올 때 각각 1분 단위로 올림한 뒤 주문과 수령 ${plan.order}분, 여유 ${plan.spare}분을 더해요.</p>
    <p>실시간 대기나 영업 정보는 없어요. 신호와 건물 출입구, 매장 상황에 따라 더 걸릴 수 있으니 먼저 확인하세요.</p>
    <p>서울 지하철 1~8호선 일부 240개 역, 확인한 1,511개 출구에서 직선 380m, 보행 경로 420m 이내에 있는 체인별 한 지점을 남겼어요. 자료 밖에 매장이 더 있을 수 있어요.</p>
    <p>2026년 9월 ${outside('https://www.data.go.kr/data/15083033/fileData.do','소상공인시장진흥공단 상가업소정보')}와 12월 ${outside('https://www.openstreetmap.org/copyright','© OpenStreetMap 기여자')}의 경로를 썼어요. ${outside('https://opendatacommons.org/licenses/odbl/1-0/','ODbL 1.0')}</p>
  </details>
  ${home?`<details class="cf-tools-menu"><summary>다른 도구 ${sign('drop')}</summary>${tools}</details>`:tools}`
}
export function coffeePage(meta,plan=meta.landing.kind==='home'?homeBreak():breakFor(meta.current,meta.landing.focus),r=outAndBack(meta.current,plan,meta.landing.focus),manual=null,invite=null,fixed=false) {
  const markup=cfResult(meta,plan,r,manual,invite,fixed)
  return `<div class="coffee"${meta.landing.kind==='home'?' data-coffee-home':''}>
    <header class="cf-header">
      <a class="cf-brand" data-cf-link="home" data-cf-keep href="${esc(meta.root)}">${coffeeMark}행선지</a>
      <button type="button" data-tr-check class="tr-delay" hidden></button>
      ${meta.landing.kind==='home'?`<button type="button" data-cf="usual" data-cf-general>${sign('save')} <span>${plan.minutes}분 저장</span></button>`:''}
      <button type="button" data-cf="saved" data-cf-general aria-haspopup="dialog" aria-label="내 출구와 단골 저장"><span>내 출구</span> ${sign('drop')}</button>
    </header>
    <div class="cf-setup" data-cf-general>${cfHead(meta,plan,markup.includes('class="rt-board"'),fixed)}<div id="cf-wait-controls"></div><div class="cf-shift" role="status"></div></div>
    <div id="cf-notice" role="status" hidden></div>
    <div id="cf-result" data-cf-general>${markup}</div>
    <div id="cf-details" data-cf-general>${cfDetails(meta,plan,r,manual||r.pick)}</div>
    <dialog id="cf-dialog" aria-labelledby="cf-dialog-name"></dialog>
  </div>`
}
export function compareWays(data,p,item,r) {
  const next=otherExit(data,p,r)
  const both=next?.same && next.item.store===item.store
  const alternate=both && !r.focus?alternateButton(data,p,pairedTrip(data,p,item,next.exit),true):''
  const one=`<div class="cf-line"><span>${p.exit}번 출발, 편도 ${item.metres}m</span><strong>${item.need}분</strong></div>`
  return `<h3>${storeText(item)}</h3>
    ${both?twoWays(item,next.item):pathSketch(item)}
    <p class="cf-key"><i></i>${p.exit}번 ${both?`<i class="cf-triangle"></i>${next.exit}번`:''} <i></i>매장 건물</p>
    ${one}
    ${item.fits && r.pick && item.need<r.pick.need?`<p>${brandLink(r.pick.brand)}보다 ${r.pick.need-item.need}분 더 남아요.</p>
      <button type="button" data-cf="choose" data-store="${item.store}" class="cf-main">이 지점으로 바꾸기</button>`:''}
    ${both?`<div class="cf-line"><span>${next.exit}번 출발, 편도 ${next.item.metres}m</span><strong>${next.item.need}분</strong></div>`:''}
    ${alternate || (both && !item.fits && r.pick?`<p>${p.exit}번이면 ${esc(branchName(r.pick))} ${r.pick.need}분</p>`:'')}
    <p>왕복에 주문 ${p.order}분과 여유 ${p.spare}분을 더했어요.${both?' 출구 간 이동은 별도예요.':''}</p>
    ${both?`<div class="cf-compare-actions">
      <button data-cf="other" data-exit="${next.exit}" class="cf-main">${next.exit}번 기준으로 보기</button>
      <button type="button" data-cf="copy-exits"><span>${sign('copy')} 비교 복사</span><small>출구 간 이동 별도</small></button>
    </div><div id="cf-copy-note" role="status"></div>
    <button type="button" class="cf-pair-change" data-cf="pair" data-store="${item.store}" data-exit="${next.exit}">카페와 출구 바꿔 보기 ${sign('next')}</button>`:''}
    <p>${esc(item.shop[2])}<br>${storeMap(item,'지도에서 위치와 영업 확인')}</p>
    ${source(data)}<small>© ${outside('https://www.openstreetmap.org/copyright','OpenStreetMap 기여자')}</small>`
}
export function pairEditor(data,p,groups,pair,focus='') {
  const {options,a,b,best}=pair
  const choices=(rows,active,value,label)=>rows.map(item=>
    `<option value="${value(item)}"${item===active?' selected':''}>${esc(label(item))}</option>`).join('')
  const side=(side,row)=>`<div>
    <select data-pair-field="${side}" aria-label="${side==='a'?'첫':'두'} 번째 출구">
      ${choices(options,row,i=>i.exit,i=>i.exit+'번 출구')}</select>
    <span>편도 ${row.metres}m</span><strong data-fits="${row.fits}">${row.need}분</strong>
  </div>`
  const text=!best?'두 곳 다 시간이 부족해요.':a.fits && b.fits?
    (a.need===b.need?'두 곳 다 걸리는 시간은 같아요.':best.exit+'번이 '+Math.abs(a.need-b.need)+'분 빨라요.'):
    '둘 중 '+p.minutes+'분 안에 되는 건 '+best.exit+'번이에요.'
  return `<div class="cf-picker">
    <select aria-label="비교할 카페 지점" data-pair-field="store">
      ${choices(groups,options,g=>g[0].store,g=>branchName(g[0]))}</select>
    <div class="cf-two-doors">${side('a',a)}${side('b',b)}</div>
    <p class="cf-verdict" role="status">${text}</p>
    ${best?`<div class="cf-compare-actions">
      <button type="button" data-cf="pick-pair" class="cf-main">${best.exit}번 출구 선택</button>
      <button type="button" data-cf="copy-exits"><span>${sign('copy')} 비교 복사</span><small>출구 간 이동 별도</small></button>
    </div><div id="cf-copy-note" role="status"></div>`:''}
    ${!focus?alternateButton(data,p,pair):''}
    <p>왕복에 주문 ${p.order}분과 여유 ${p.spare}분 포함. 출구 간 이동은 별도예요.</p>
    ${twoWays(a,b)}
    <p class="cf-key"><i></i>${a.exit}번 <i class="cf-triangle"></i>${b.exit}번 <i></i>매장 건물</p>
    <p>${storeText(a)}<br>${esc(a.shop[2])}<br>${storeMap(a,'지도에서 위치와 영업 확인')}</p>
    ${source(data)}<small>두 출구 이상에서 길을 확인한 지점만 보여요. © ${outside('https://www.openstreetmap.org/copyright','OpenStreetMap 기여자')}</small>
    <button type="button" data-cf="doors" data-station="${p.station}">출구 목록으로</button>
  </div>`
}

export const walkBasis=p=>`분당 ${p.speed}m, 주문 ${p.order}분, 여유 ${p.spare}분 기준이에요. 신호나 대기 줄로 늦을 수 있어요.`

export function directions(p,item,d,canCompare=false,second=null,action='') {
  return `<h3>${placeName(p)}에서 약 ${item.metres}m</h3>
    <p class="cf-assumption">${walkBasis(p)} ${storeMap(item,'길과 영업 확인')}</p>
    ${pathSketch(item)}
    <p class="cf-key"><i></i>출구 <i></i>매장 건물</p>
    <p>${storeText(item)}<br>${esc(item.shop[2])}</p>
    ${action}
    ${canCompare?`<button type="button" data-cf="pair" data-store="${item.store}" data-exit="${esc(second || '')}" class="cf-pair-change">이 지점으로 두 출구 비교 ${sign('next')}</button>`:''}
    <p>매장 건물까지의 약도예요.</p>
    ${source(d)}
    <small>© ${outside('https://www.openstreetmap.org/copyright','OpenStreetMap 기여자')}</small>`
}
