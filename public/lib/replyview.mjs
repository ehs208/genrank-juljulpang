import {esc} from './article.mjs'
import {originalCoffeeVote} from './meet.mjs'
import {questionPages} from './catalog.mjs'
import {shortService} from './trip.mjs'
import {chainName,branchName,selectedCafe,outAndBack} from './roundtrip.mjs'
import {stationName} from './rail.mjs'
import {replyBoard,exitSchedule,localReversals,replyReach,replyTarget,firstChoiceExits} from './replytime.mjs'
import {sign} from './metroart.mjs'
import {walkPreview} from './street.mjs'
import {exitWalks} from './exitwalks.mjs'

const emptyRoutes=exitWalks.filter(([, ,paths])=>!paths.length).length

// The invitation remains a pair of original routes. The departure list
// instead follows one exit through every change in the leading shop.
function allowance(left,later) {
  if (left<0) return '<strong>'+(-left)+'분 부족</strong>'
  if (!left) return '<strong>바로 출발</strong><span>답장 마감</span>'
  return `<strong>${left}분</strong><span>${later?'여유':'안에 답장'}</span>`
}
function bestRank(brand) {
  const best=brand.ranks.filter(r=>r.rank===brand.ranks[0].rank)
  const service=best[0].service
  const name=best.length>1?'AI '+best.length+'곳':service.startsWith('Google')?'구글 AI':
    service.startsWith('GPT-')?'GPT':service.startsWith('Claude')?'클로드':service.startsWith('Gemini')?'제미나이':'AI'
  return name+' '+best[0].rank+'위'
}

function departures(schedule,plan,link,delay,other,newHere,data) {
  const total=firstVotes(data).length
  const measured=originalCoffeeVote(data)
  const count=(measured?'원문 '+(data.rows.length+1)+'개 중 ':'AI 답 ')+data.rows.length+'개 비교'
  const steps=schedule.filter(s=>s.until>=delay)
  const end=schedule.at(-1).until-delay
  const exit=esc(plan.exit)+'번'
  const extra=delay?'추가 ':''
  const stop=steps.length?(end?extra+end+'분 넘으면':'더 늦으면'):delay+'분 뒤'
  const lost=exit+' 왕복 시간 부족'
  const next=steps.length && other && other.wait-delay>end
  const final=next?`<li class="rt-last rt-other">
    <b>${stop}<small>${exit} 출발 마감</small></b>
    <button type="button" data-cf="other-route" data-store="${other.store}" aria-haspopup="dialog">
      <span>${esc(other.exit)}번 출발, ${esc(chainName(other.brand.name))} ${delay?'추가 ':''}${other.wait-delay}분까지<small>출구 간 이동 제외</small></span>${sign('next')}
    </button>
    <noscript>${esc(other.exit)}번 출발, ${esc(chainName(other.brand.name))} ${other.wait}분까지. 출구 간 이동 제외</noscript>
  </li>`:`<li class="rt-last"><b>${stop}</b><span>${lost}</span></li>`
  const rows=steps.map(({item,from,until},i)=>{
    const name=esc(chainName(item.brand.name)),branch=esc(item.shop[1]||item.shop[2])
    // A minute is an example, not a gap after the previous cutoff.
    const limit=from-1-delay
    const when=i?(limit?(delay?'추가 ':'답장 ')+limit+'분 초과':delay?'더 기다리면':'답장 기다리면'):delay?'이때':'지금'
    const example=i?(delay?'추가 ':'답이 ')+(from-delay)+'분 뒤면 ':''
    const last=until===delay?'바로 출발':extra+(until-delay)+'분까지 출발'
    const rank=item.brand.first?'AI '+total+'곳 중 '+item.brand.first+'곳 1위':bestRank(item.brand)
    return `<li class="rt-stop">
      <button type="button" data-cf="here-route"${delay && !i?' class="rt-leave"':''} data-store="${item.store}"
        aria-haspopup="dialog" aria-label="${when}, ${example}${exit} 출구에서 ${name} ${branch} 길 보기, ${last}, 왕복 ${item.need}분">
        <span class="rt-when">${when}</span>
        <span class="rt-name">${name} <small>${branch}</small></span>
        <span class="rt-path">길 ${sign('next')}</span>
        <span class="rt-until-text">${last}</span><span class="rt-round">왕복 ${item.need}분</span>
      </button>
      <noscript>${when} ${name} ${branch}, ${last}, 왕복 ${item.need}분</noscript>
      ${link(item.brand,rank)}
      ${!i && !delay && newHere?'<small class="rt-new">지난주엔 없던 추천</small>':''}
    </li>`
  }).join('')
  return `<section class="rt-local" aria-label="${exit}에서 출발해 돌아올 수 있는 카페">
    <div class="rt-guide">
      <button type="button" data-cf="sample" aria-haspopup="dialog">
        <strong>${exit} 출구에서 왕복</strong><small>${count} ${sign('next')}</small>
      </button>
      <button type="button" data-cf="tune" aria-haspopup="dialog">
        <span>주문 ${plan.order}분 + 여유 ${plan.spare}분 ${sign('drop')}</span><small>대기 줄과 신호 미반영</small>
      </button>
      <noscript>${exit} 출구에서 왕복, 주문 ${plan.order}분과 여유 ${plan.spare}분 포함. ${count}</noscript>
    </div>
    <ol>${rows}${final}</ol>
  </section>`
}

// Times on this strip are measured from the initial plan, including after a preview.
function waitChoices(schedule,minutes,delay) {
  const changes=schedule[1]?.from
  const times=[...new Set([0,2,...(changes?[changes-1,changes]:[])])].sort((a,b)=>a-b)
  const custom=times.includes(delay)?0:delay
  const controls=times.map(n=>{
    const step=schedule.find(s=>s.until>=n)
    const action=n===(delay?0:2)?'later':'wait'
    const label=n?n+'분 뒤':'지금'
    const outcome=step?esc(branchName(step.item)):'AI 3위 안에서 시간 부족'
    const change=n===changes && step && step.item.brand.id!==schedule[0].item.brand.id
    const hint=change?`<small data-wait-shop>${esc(chainName(step.item.brand.name))}</small>`:''
    return `<button type="button" data-cf="${action}" data-wait="${n}" aria-label="친구 답장 ${label}, ${outcome}" aria-pressed="${n===delay}"><span>${label}</span>${hint}</button>`
  }).join('')
  return `<div class="rt-tools" role="group" aria-label="친구 답장이 올 때">
    <b>친구 답장</b>${controls}
    <span class="rt-select"><select id="rt-delay" aria-label="답장이 올 때까지 걸리는 시간">
      <option value="" disabled ${custom?'':'selected'}>더 보기</option>
      <option value="0">지금</option>
      ${Array.from({length:minutes-1},(_,i)=>
        `<option value="${i+1}" ${custom===i+1?'selected':''}>${i+1}분 뒤</option>`).join('')}</select>${sign('drop')}</span>
  </div>`
}

// The copied message only includes shops where a reply is still possible.
export function offerLabel(options,fixed,exit) {
  const open=options.filter(o=>o.wait>0)
  if (!open.length) return '지금 출발만 가능'
  const door=esc(exit)+'번 출구'
  const elsewhere=open.find(o=>o.exit!==exit)
  const scope=!fixed && elsewhere && open.every(o=>o.exit===elsewhere.exit)?
    '질문은 '+esc(elsewhere.exit)+'번 출구만 가능':
    '지금, '+(fixed?door+'만':elsewhere?'다른 출구 포함':door)
  return `<span>친구에게 묻기</span><small>${scope}</small>`
}

export function homeDecision(schedule,other,delay,left,manual) {
  const choices=manual && !delay?schedule.slice(0,1):schedule
  const step=choices.find(({until,item})=>until>=delay && left>=item.need*60000)
  const alternate=!step && other && left>=other.need*60000?other:null
  return {step,alternate,first:schedule[0]?.item,shortest:schedule.at(-1)?.item,delay,manual}
}

export function decisionShortage(row,left) {
  return chainName(row.brand.name)+' '+Math.ceil((row.need*60000-left)/60000)+'분 부족'
}

export function decisionCutoff(ms) {
  if (ms<0) return '출발하기엔 늦어요'
  if (!ms) return '바로 출발'
  const seconds=Math.floor(ms/1000)
  if (!seconds) return '출발까지 1초 미만'
  const minutes=Math.floor(seconds/60)
  const time=[minutes?minutes+'분':'',seconds%60?seconds%60+'초':''].filter(Boolean).join(' ')
  return time+' 안에 출발'
}

// Each segment represents a share of the round trip, excluding any time
// still available before departure. The labels also work without colour.
function tripParts(row,plan) {
  const parts=[[row.walk*2,'걷기'],[plan.order,'주문'],[plan.spare,'여유']].filter(([n])=>n)
  const scale=parts.flatMap(([n],index)=>Array.from({length:n},()=>`<i class="rt-part-${index}"></i>`)).join('')
  return `<button type="button" class="rt-parts" data-cf="order" aria-haspopup="dialog"
    aria-label="${parts.map(([n,k])=>k+' '+n+'분').join(', ')}. 주문 시간에 따라 갈 수 있는 카페 비교">
    <span class="rt-scale" aria-hidden="true">${scale}</span>
    <span class="rt-legend">${parts.map(([n,k])=>`<span>${k} ${n}분${k==='주문'?' 바꾸기'+sign('drop'):''}</span>`).join('')}</span>
  </button>`
}

export function decisionCard(data,plan,{step,alternate,first,shortest,delay,manual},left) {
  const row=step?.item
  const reason=row?changeReason(data,plan,first,row,left,manual):''
  const context=delay || reason?`<div class="rt-switch rt-decision-context">
    ${delay?`<strong data-decision-left>${plan.minutes-delay}분 남음</strong>`:''}${reason}</div>`:''
  if (!row) {
    const chosen=manual && !delay?first:null
    const heading=chosen?esc(branchName(chosen))+' 출발 마감':'AI 3위 안에선 시간이 부족해요'
    const needed=shortest && !chosen?`<p>${esc(plan.exit)}번 출구에서 최소 왕복 ${shortest.need}분이에요.</p>`:''
    const option=alternate?`<button type="button" data-cf="later-walk" data-store="${alternate.store}" class="rt-leave rt-else rt-map cf-main" aria-haspopup="dialog">
      ${esc(alternate.exit)}번 출발, ${esc(chainName(alternate.brand.name))} 길 보기
      <small><span data-decision-cutoff>${alternate.wait>delay?(alternate.wait-delay)+'분 여유, ':'바로 출발, '}</span>왕복 ${alternate.need}분, 출구 간 이동 제외</small>
    </button>`:''
    const adjust=`<button class="rt-adjust" type="button" data-cf="order" aria-haspopup="dialog">주문 ${plan.order}분 바꾸기 ${sign('drop')}</button>`
    return `<h2 tabindex="-1">${heading}</h2>${needed}${adjust}${option}${context}`
  }
  const name=esc(chainName(row.brand.name))
  const branch=esc(row.shop[1]||row.shop[2])
  const rank=row.brand.first?'AI '+firstVotes(data).length+'곳 중 '+row.brand.first+'곳의 1위':bestRank(row.brand)
  const omitted=originalCoffeeVote(data)
  const raw=omitted && row.brand.first?row.brand.first+Number(omitted.first===row.brand.name):0
  const votes=raw?`AI 1위 ${row.brand.first}/${data.rows.length}, 원문 ${raw}/${data.rows.length+1}`:rank
  const spoken=raw?rank+', 원문 '+(data.rows.length+1)+'곳 중 '+raw+'곳의 1위':rank
  return `<h2 tabindex="-1">${name} <small>${branch}</small></h2>
    <p class="rt-facts"><strong>${esc(plan.exit)}번 왕복 ${row.need}분</strong><span data-decision-cutoff>${decisionCutoff(left-row.need*60000)}</span></p>
    ${tripParts(row,plan)}
    <button type="button" class="rt-map cf-main" data-cf="here-route" data-store="${row.store}"
      aria-label="${esc(branchName(row))} 길 보기, 편도 ${row.metres}m" aria-haspopup="dialog">
      ${walkPreview(row)}<span>편도 ${row.metres}m</span><b>길 보기</b> ${sign('next')}
    </button>
    <div class="rt-proof">
      <button type="button" class="rt-rank" data-cf="sample" data-brand="${esc(row.brand.id)}" aria-label="${spoken}, ${name} 순위 비교" aria-haspopup="dialog">${votes} ${sign('next')}</button>
      <a data-cf-link="source" href="${esc(row.brand.page || questionPages.cafe)}" target="_blank" rel="noopener noreferrer" aria-label="${name} ${row.brand.page?'브랜드':'질문'} 원문 열기, GenRank.com 새 탭">${row.brand.page?'브랜드':'질문'} 원문 ${sign('go')}</a>
    </div>${context}`
}

function changeReason(data,plan,first,chosen,left,manual) {
  if (first===chosen || first.need*60000<=left) return ''
  const missed=`<span data-decision-shortage>${esc(decisionShortage(first,left))}</span>`
  const closest=outAndBack(data,plan).closest
  if (manual || !closest || closest.metres>=chosen.metres || closest.need!==chosen.need ||
      closest.brand.first>=chosen.brand.first) return missed
  return `${missed}<details class="rt-reason"><summary>${chosen.metres-closest.metres}m 더 먼데 왜 ${esc(chainName(chosen.brand.name))}일까?</summary>
    <p>${esc(chainName(closest.brand.name))} 쪽이 ${chosen.metres-closest.metres}m 더 가까워요. 둘 다 왕복 ${chosen.need}분이고 ${esc(chainName(chosen.brand.name))}가 1위 표를 더 받았어요.</p>
  </details>`
}

export function ticket(meta,plan,store,link,origin,fixed,clockButton,delay,detail,offlineMap) {
  const data=meta.current
  const {options}=replyBoard(data,plan,store,fixed)
  if (!options.length) return ''
  const canAsk=options.some(x=>x.wait>0)
  const other=options.find(o=>o.exit!==plan.exit)
  const different=!!other
  const newHere=meta.previous && Date.parse(data.week)-Date.parse(meta.previous.week)===7*86400000 &&
    !outAndBack(meta.previous,plan).pick
  const remaining=plan.minutes-delay
  const route=replyTarget(options,delay)
  const signpost=item=>{
    const same=delay && item.exit!==plan.exit && selectedCafe(data,plan,item.store)
    const contrast=same && same.need!==item.need?
      `<small class="rt-from" data-later>같은 매장, ${esc(plan.exit)}번에선 ${same.need}분</small>`:''
    const name=esc(chainName(item.brand.name)),place=esc(branchName(item))
    const labels=`<b class="rt-exit">${esc(item.exit)}번</b> ${name}`
    const title=`<button type="button" data-cf="reply-route" data-store="${item.store}" aria-label="${item.exit}번 출구에서 ${place} 길 보기" aria-haspopup="dialog"><span class="rt-drawing">${sign('map')}</span>${labels}</button>`
    return `<div class="rt-option" data-after="${item.wait<delay?'closed':item.wait===delay?'leave':'open'}">
      <div class="rt-shop">${title}<noscript>${labels}</noscript>
        <span class="rt-source">왕복 ${item.need}분 ${link(item.brand,bestRank(item.brand))}</span>${contrast}
      </div>
      <div class="rt-wait">${allowance(item.wait-delay,delay)}</div>
    </div>`
  }
  const take=route?`${route.exit}번 출발, ${esc(chainName(route.brand.name))} ${route.wait===delay?'바로 갈 길':'길 보기'}`:delay+'분 뒤엔 시간이 부족해요'
  const schedule=exitSchedule(data,plan,store)
  const decision=homeDecision(schedule,other,delay,remaining*60000,store!=null)
  const current=decision.step?.item || decision.alternate
  return `<section class="rt-board${delay?' is-later':''}" data-delay="${delay}" aria-label="커피를 고를 수 있는 시간">
    ${waitChoices(schedule,plan.minutes,delay)}
    <div class="rt-decision">
      <div data-decision-store="${current?.store??''}" data-decision-exit="${esc(current?.exit??'')}">${decisionCard(data,plan,decision,remaining*60000)}</div>
      <noscript>${decision.alternate?.brand.page?link(decision.alternate.brand):''} ${current?offlineMap(current,'지도에서 지점 확인'):''}</noscript>
    </div>
    <div class="cf-note">${origin(data)}</div>
    <div class="rt-quiet-actions">
    ${delay?'':`<button type="button" data-cf="ask" aria-haspopup="dialog" ${canAsk?'':'disabled'}>${offerLabel(options,fixed,plan.exit)}</button>${clockButton}`}
    <details class="rt-alternatives">
      <summary>다른 길 ${sign('drop')}</summary>
      ${departures(schedule,plan,link,delay,other,newHere,data)}
      <p class="rt-basis">주문 ${plan.order}분 기준, 영업과 대기 줄은 따로 확인. 알림 없음</p>
      <button type="button" class="rt-find" data-cf="reversals" aria-haspopup="dialog">전체 출구 집계 ${sign('next')}</button>
      <details class="rt-slip">
        <summary class="rt-pair-title">${delay?'처음 질문 후보':'친구에게 물을 후보'}<span>${different?'출구 간 이동 제외':esc(plan.exit)+'번에서 왕복'} ${sign('drop')}</span></summary>
        ${options.map(signpost).join('')}
        ${delay && !decision.alternate?`<button type="button" data-cf="later-walk" class="rt-ask" ${route?'aria-haspopup="dialog"':'disabled'}>${take} ${route?sign('map'):''}</button>`:''}
      </details>
      ${delay?'':detail}
    </details>
    </div>
    ${delay?`<p class="rt-preview-note">이 주소를 다시 열면 지금 보기로 돌아와요.</p>`:''}
  </section>`
}

export const firstVotes=data=>data.rows.filter(row=>row.picks.some(p=>p.rank===1))
export function questionSource(data,caption=data.question) {
  return `<a class="cf-question" data-cf-link="source" href="${questionPages.cafe}" target="_blank" rel="noopener noreferrer">
    <span>${esc(caption)} ${sign('go')}</span>
    <span class="cf-source"><time datetime="${data.week}">측정 주 ${data.week}</time> 출처: GenRank.com</span>
  </a>`
}

// A service missing from the export is not necessarily an empty response.
export function voteBasis(data,brand,link) {
  const skipped=data.omitted || []
  const note=originalCoffeeVote(data)
  const known=note?[note]:data.excluded || []
  const missing=data.rows.filter(row=>!row.picks.some(p=>p.rank===1))
  const comparable=data.rows.length
  const firsts=comparable-missing.length
  const lines=skipped.map(name=>{
    const entry=known.find(row=>row.name===name)
    const service=esc(shortService(name))
    if (!entry) return service+' 비교 자료 없음'
    if (!entry.brand) return service+' 순위 없음'
    return service+' '+esc(entry.brand)+(entry.first?' 1위':'')+', 브랜드 하나라 제외'
  })
  if (missing.length) lines.push(missing.map(row=>esc(shortService(row.name))).join(', ')+' 답은 1위가 불분명해 표에서 뺐어요')
  const extra=skipped.map(name=>known.find(row=>row.name===name)?.first)
  const votes=new Map()
  if (extra.length && extra.every(Boolean) && !missing.length) {
    for (const b of data.brands) if (b.first) votes.set(b.name,b.first)
    for (const brand of extra) votes.set(brand,(votes.get(brand)||0)+1)
  }
  const voteText=(name,n)=>esc(chainName(name))+' '+n+'표'
  const total=[...votes].map(([name,n])=>voteText(name,n)).join(', ')
  const compared=data.brands.filter(b=>b.first).map(b=>voteText(b.name,b.first)).join(', ')
  const chosen=brand?`<p><b>${brand.page && link?link(brand):esc(chainName(brand.name))}</b> ${brand.first?'1위 '+brand.first+'표':bestRank(brand)}</p>
    <p><b>비교한 답 ${comparable}개</b> ${compared?'1위는 '+compared+'.':'확인된 1위 표 없음.'}</p>`:''
  return `<div class="rt-denominator">${chosen}${total?`<b>원문 ${comparable+extra.length}개</b> 1위는 ${total}.<br>`:''}
    1~6위에 서로 다른 브랜드가 둘 이상인 답 ${comparable}개만 비교해요.${missing.length?' 1위 표는 '+firsts+'개예요.':''}
    ${lines.length?'<small>'+lines.join('. ')+'.</small>':''}</div>`
}

// A vote and a reachable exit have different denominators. Keep their
// units visible and use the same scale for all of the counts of exits.
export function voteReach(data,plan,delay=0,link) {
  const rows=firstChoiceExits(data,plan,delay||2)
    .map(({brand,now,later})=>({brand,count:delay?later:now}))
  if (rows.length<2 || !rows.some(row=>row.count)) return ''
  const [leader]=rows
  const most=rows.reduce((a,b)=>a.count>=b.count?a:b)
  const flip=leader.brand.first>most.brand.first && leader.count<most.count
  const caption=flip?`${esc(chainName(most.brand.name))}에 다녀올 출구가 ${esc(chainName(leader.brand.name))}보다 ${most.count-leader.count}곳 더 많아요.`:''
  const minutes=plan.minutes-delay
  return `<figure class="rt-coverage">
    <figcaption>${delay?delay+'분 기다린 뒤, ':'설정한 '}${minutes}분 안에 왕복할 수 있는 출구</figcaption>
    ${rows.map(({brand,count})=>`<div><b>${link?link(brand):esc(chainName(brand.name))}</b><span>1위 ${brand.first}표</span>
      <svg aria-hidden="true" viewBox="0 0 100 10" preserveAspectRatio="none"><rect width="${count*100/most.count}" height="10" fill="currentColor"/></svg>
      <strong>${count.toLocaleString('ko-KR')}곳</strong></div>`).join('')}
    ${caption?`<p>${caption}</p>`:''}
    <small>출구 ${exitWalks.length.toLocaleString('ko-KR')}곳 기준. 같은 출구도 브랜드별로 세요.</small>
  </figure>`
}

export function rankTable(data,plan,link,delay=2,expanded=false) {
  const rows=firstChoiceExits(data,plan,delay)
  const [a,b]=rows
  const unmapped=data.brands.filter(brand=>brand.first && !rows.some(r=>r.brand.id===brand.id))
  const opposite=rows.length===2 && !unmapped.length && a.brand.first>b.brand.first && a.now<b.now
  const title=opposite && firstVotes(data).length===data.rows.length?
    '비교한 답 '+data.rows.length+'개의 1위 표는 '+a.brand.first+' 대 '+b.brand.first:'1위 표와 다녀올 수 있는 출구 수'
  return `<details class="rt-votes" data-cf-panel="votes"${expanded?' open':''}>
    <summary>${title} ${sign('drop')}</summary>
    ${voteBasis(data)}
    ${unmapped.length?'<small>'+unmapped.map(b=>esc(chainName(b.name))+' '+b.first+'표').join(', ')+' (경로 없음)</small>':''}
    <table><thead><tr><th scope="col">카페</th><th scope="col">1위 표</th><th scope="col">지금</th><th scope="col">${delay}분 뒤</th></tr></thead>
      <tbody>${rows.map(({brand,now,later})=>`<tr><th scope="row">${link(brand)}</th><td>${brand.first}표</td><td>${now}곳</td><td>${later}곳</td></tr>`).join('')}</tbody>
    </table>
    ${opposite?`<p>${plan.minutes}분 안에 ${esc(chainName(b.brand.name))}에 다녀올 출구가 ${esc(chainName(a.brand.name))}보다 ${b.now-a.now}곳 더 많아요.</p>`:''}
    <small>경로가 있는 브랜드만 표시해요. 두 곳 모두 갈 수 있으면 각 줄에 한 번씩 들어가요.</small>
  </details>`
}

function stationReach(data,plan,link,delay) {
  const result=replyReach(data,plan,delay)
  if (!result) return ''
  const {firstNow,firstLater,topLater,total,switched,neverFirst}=result
  const radius=wait=>Math.max(0,Math.floor((plan.minutes-plan.order-plan.spare-wait)/2))*plan.speed
  const bar=(label,n)=>`<div class="rt-reach-row"><span>${label}</span><svg class="rt-rail" aria-hidden="true" viewBox="0 0 100 10" preserveAspectRatio="none"><rect width="${100*n/Math.max(firstNow,topLater,1)}" height="10" fill="currentColor"/></svg><b>${n.toLocaleString('ko-KR')}곳</b></div>`
  return `<div class="rt-reach">
    <h3>AI 1위 카페에 다녀올 수 있는 출구</h3>
    ${questionSource(data)}
    ${bar('지금 출발',firstNow)}${bar(delay+'분 뒤 출발',firstLater)}
    ${rankTable(data,plan,link,delay,true)}
    <p>갈 수 있는 거리는 편도 ${radius(0)}m${radius(0)===radius(delay)?'로 같아요.':'에서 '+radius(delay)+'m로 줄어요.'}${firstNow>firstLater?' 출구 '+(firstNow-firstLater)+'곳에서 1위 카페를 놓쳐요.':''}</p>
    <details class="rt-method"><summary>어떻게 셌나요? ${sign('drop')}</summary>
      <p>약속까지 ${plan.minutes}분에서 주문 ${plan.order}분과 여유 ${plan.spare}분을 빼요. 분당 ${plan.speed}m로 걷고 편도마다 분 단위로 올려요.</p>
      <p>출구 ${total.toLocaleString('ko-KR')}곳 중 ${emptyRoutes}곳은 등록 경로가 없어요. 같은 출구로 돌아오는 경로만 계산했어요. 답 ${firstVotes(data).length}개 중 하나라도 1위로 꼽은 브랜드면 1위로 셌어요.</p>
      <p>${delay}분 뒤 3위까지 넓히면 ${topLater}곳이에요. 2위나 3위만 가능한 ${topLater-firstLater}곳 중 ${neverFirst}곳은 처음부터 1위에 갈 수 없었고, ${switched}곳은 기다리는 사이 1위를 놓쳤어요.</p>
    </details>
  </div>`
}


export function surprises(data,plan,link,delay=2) {
  const flips=localReversals(data,plan,delay)
  const local=flips[0]?.station===plan.station && flips[0].exit===plan.exit
  const line=item=>`<div class="rt-evidence" data-late="${item.wait<delay}"><span>${link(item.brand)}
    <small>${item.brand.first?'AI '+item.brand.first+'곳의 1위':'최고 '+item.brand.ranks[0].rank+'위'} / 왕복 ${item.need}분</small>
    </span>
    <b><small>편도 ${item.metres}m</small>${item.wait<delay?'시간 부족':item.wait===delay?'바로 출발':(item.wait-delay)+'분 더 가능'}</b></div>`
  return `${stationReach(data,plan,link,delay)}
    ${flips.length?`<h3 class="rt-flip-title">${flips.length}곳은 2위나 3위로 바꿀 수 있어요</h3>`:''}
    ${flips.map(({station,exit,leaders,after},i)=>`<details class="rt-reverse" ${i?'':'open'}>
      <summary>${stationName(station)} ${exit}번 출구 ${sign('drop')}</summary>
      ${leaders.map(line).join('')}${line(after)}
      <button type="button" data-cf="flip" data-delay="${delay}" data-station="${station}" data-exit="${exit}" data-store="${after.store}">${stationName(station)} ${exit}번, ${delay}분 뒤 보기 ${sign('next')}</button>
    </details>`).join('')}
    ${flips.length?`<small>${local?'선택한 출구를 먼저 열었어요. ':''}각 브랜드의 가까운 지점을 비교했어요.</small>`:''}`
}
