import {esc} from './article.mjs'
import {shortService} from './trip.mjs'
import {chainName,branchName,selectedCafe,outAndBack} from './roundtrip.mjs'
import {stationName} from './rail.mjs'
import {replyBoard,localReversals,replyReach,replyTarget,firstChoiceExits} from './replytime.mjs'
import {sign} from './metroart.mjs'
import {exitWalks} from './exitwalks.mjs'

const emptyRoutes=exitWalks.filter(([, ,paths])=>!paths.length).length

// A single station platform, with a different pair of shoes for each drink.
function commuter(iced) {
  const ink='#123b37'
  const shoes=iced?'#ff6838':'#11735f'
  const lid=iced?'#fafff1':'#19443e'
  return `<svg viewBox="0 0 140 116" aria-hidden="true" focusable="false">
    <ellipse cx="68" cy="108" rx="49" ry="3.2" fill="#173631" opacity=".13"/>
    <g fill="none" stroke="${ink}" stroke-width="4.6" stroke-linejoin="round" stroke-linecap="round">
      <path d="${iced?'M64 76q-6 25-24 13l-8-7 M76 79l17-1 10 23':'M59 79q-1 15-12 22 M75 78q5 11 20 16'}"/>
      <g stroke-width="2.4" fill="${shoes}">
        <g transform="${iced?'translate(29 85) rotate(-58)':'translate(45 102) rotate(6)'}">
          <path d="M-5-6l12 1 11 4q5 2 4 7h-31q-1-10 4-12Z"/>
          <path d="M-8 3h30v4H-9Z" fill="#fffbec"/><path d="M12-4 9 0m-2-5L4-1" stroke="#fff4d7" stroke-width="1.7"/>
        </g>
        <g transform="${iced?'translate(104 97) rotate(-17)':'translate(96 95) rotate(34)'}">
          <path d="M-6-6H6l6 3c9-1 11 3 11 9H-8q-2-9 2-12Z"/>
          <path d="M-8 3h31v4H-8Z" fill="#fffbec"/><path d="M13-4 10 0m-3-5L4-1" stroke="#fff4d7" stroke-width="1.7"/>
        </g>
      </g>
      <g transform="rotate(${iced?12:-6} 70 50)" stroke-width="3">
        ${iced?`<path d="M71 34 78 5h17" stroke-width="8"/><path d="M71 34 78 5h17" stroke="#fe653a" stroke-width="3.5"/>`:
          '<path d="M66 12c3-3-6-6 0-10m10 10c7-5-2-6 2-10" stroke-width="2.5"/>'}
        <path d="M46 29h52l-7 48q0 6-20 6t-19-6Z" fill="#fff9df"/>
        ${iced?`<path d="M48 37h48l-6 38q-2 6-19 6t-18-6Z" fill="#b36434" stroke="none"/>
          <g fill="#ffd699" stroke="#763c24" stroke-width="1.4"><rect x="55" y="34" width="13" height="12" rx="3" transform="rotate(21 61 40)"/><rect x="72" y="35" width="13" height="13" rx="3" transform="rotate(-20 79 41)"/></g>
          <path d="M53 34 58 70" stroke="#fff9df" opacity=".75" stroke-width="3"/>`:
          '<path d="M47 36q12 4 49 0" stroke="#d1a870" stroke-width="2"/>'}
        <path d="M46 44q23 4 50 0l-3 24q-19 5-44 0Z" fill="${iced?'#ffe58b':'#ff8555'}" stroke-width="2.4"/>
        <path d="M42 30v-6h4l3-6h45l3 6h4v6Z" fill="${lid}"/>
        <path d="M49 24h36" stroke="${iced?ink:'#fffcde'}" stroke-width="1.8"/>
        <path d="M70 53v4m13-4v4" stroke-width="4"/>
        <path d="${iced?'M74 62q2-5 5-1':'M73 60q4 6 7 0'}" stroke-width="2.4"/>
        <path d="M60 59h3m25-1h1" stroke="#c13916"/>
      </g>
      <path d="${iced?'M52 56q-20-3-16 14m58-19q13 6 18-10':'M45 53q-13 2-13 16m64-15q14 12 17 6'}" stroke-width="3.8"/>
      <g fill="#fffbef" stroke-width="2.2"><circle cx="${iced?36:32}" cy="71" r="6"/><circle cx="113" cy="${iced?40:60}" r="6"/></g>
      ${iced?'<path d="M12 42h23M19 51h9M9 60h13" stroke-width="2.5"/>':'<path d="M15 33h12m-6-6v12M111 21h8m-4-4v8" stroke-width="2"/>'}
    </g></svg>`
}

const badge=ex=>`<b class="rt-exit">${esc(ex)}번</b>`
// A preview leaves the invitation and its clock untouched. Re-use these
// exact branches even if the ranking would produce a new pair two minutes later.
function allowance(wait,delay) {
  const left=wait-delay
  if (left<0) return '<strong>'+(-left)+'분 부족</strong>'
  if (!left) return '<strong>바로 출발</strong><span>답장 마감</span>'
  return `<strong>${left}<small>분</small></strong><span>${delay?'여유':'안에 답장'}</span>`
}
function bestRank(brand) {
  const best=brand.ranks.filter(r=>r.rank===brand.ranks[0].rank)
  const service=best[0].service
  const name=best.length>1?'AI '+best.length+'곳':service.startsWith('Google')?'구글 AI':
    service.startsWith('GPT-')?'GPT':service.startsWith('Claude')?'클로드':service.startsWith('Gemini')?'제미나이':'AI'
  return name+' '+best[0].rank+'위'
}

export function ticket(meta,plan,store,link,origin,fixed=false) {
  const data=meta.current
  const {options}=replyBoard(data,plan,store,fixed)
  const canAsk=options.some(x=>x.wait>0)
  if (!options.length || (!fixed && !canAsk)) return ''
  const different=options.some(o=>o.exit!==plan.exit)
  const flips=localReversals(data,plan)
  const sample=flips[0]
  const reach=replyReach(data,plan)
  const hint=sample?
    esc(stationName(sample.station))+' '+esc(sample.exit)+'번, 2분 뒤엔 AI 1위 대신 '+sample.after.brand.ranks[0].rank+'위':
    reach && reach.firstNow>reach.firstLater?
    '2분 뒤 AI 1위를 놓치는 출구 '+(reach.firstNow-reach.firstLater)+'곳':
    'AI 1위 카페까지 갈 수 있는 출구 보기'
  const remaining=plan.minutes-2
  const route=replyTarget(options)
  const newHere=meta.previous && Date.parse(data.week)-Date.parse(meta.previous.week)===7*86400000 &&
    !outAndBack(meta.previous,plan).pick
  const signpost=(item,i)=>{
    const same=item===route && item.exit!==plan.exit && selectedCafe(data,plan,item.store)
    const contrast=same && same.need>item.need?
      `<small class="rt-from" data-later hidden>같은 매장, ${esc(plan.exit)}번에선 ${same.need}분</small>`:''
    const name=esc(chainName(item.brand.name)),place=esc(branchName(item))
    const labels=badge(item.exit)+' '+name
    const title=`<button type="button" data-cf="reply-route" data-store="${item.store}" aria-label="${item.exit}번 출구에서 ${place} 길 보기" aria-haspopup="dialog">${labels}</button>`
    return `<div class="rt-option" data-after="${item.wait<2?'closed':item.wait===2?'leave':'open'}">
      <div class="rt-drawing">${commuter(!i)}</div>
      <div class="rt-shop">${title}<noscript>${labels}</noscript>
        <div class="rt-source">${link(item.brand,bestRank(item.brand))}<span>왕복 ${item.need}분</span></div>
        ${!i && newHere?'<small class="rt-from" data-now>지난주엔 없던 추천</small>':''}
        ${contrast}
      </div>
      <div class="rt-wait" data-now>${allowance(item.wait,0)}</div>
      <div class="rt-wait" data-later hidden>${allowance(item.wait,2)}</div>
    </div>`
  }
  const take=route?`${route.exit}번 출발, ${esc(chainName(route.brand.name))} ${route.wait===2?'바로 갈 길':'길 보기'}`:'2분 뒤엔 시간이 부족해요'
  return `<section class="rt-board" aria-label="커피를 고를 수 있는 시간">
    <div class="rt-switch">
      <span data-now>${different?'출구 간 이동 제외':esc(plan.exit)+'번 출구에서 왕복'}</span>
      <span data-later hidden>2분 뒤 <strong>${remaining}분 남음</strong></span>
      <button type="button" data-cf="later" aria-pressed="false">${sign('time')} <span>답장이 2분 뒤에 오면?</span></button>
    </div>
    <div class="rt-slip">${options.map(signpost).join('')}
    </div>
    <button type="button" data-cf="ask" data-now class="rt-ask" aria-haspopup="dialog" ${canAsk?'':'disabled'}>${canAsk?'친구에게 물어보기 '+sign('send'):'답장 마감, 지금 출발만 가능'}</button>
    <button type="button" data-cf="later-walk" data-later hidden class="rt-ask" ${route?'aria-haspopup="dialog"':'disabled'}>${take} ${route?sign('map'):''}</button>
      <div class="rt-basis">주문 ${plan.order}분 기준, 영업과 대기 줄은 따로 확인</div>
    ${reach && reach.firstNow?`<button type="button" class="rt-find" data-cf="reversals" aria-haspopup="dialog">${hint} ${sign('next')}</button>`:''}
    <div class="cf-note">${origin(data)}</div>
  </section>`
}


export function rankTable(data,plan,link) {
  const rows=firstChoiceExits(data,plan)
  if (rows.length<2) return ''
  const [a,b]=rows
  const skip=data.omitted||[]
  const opposite=rows.length===2 && a.brand.first>b.brand.first && a.now<b.now
  const title=opposite?'답 '+data.rows.length+'개의 1위 표는 '+a.brand.first+' 대 '+b.brand.first+', 출구 수는 반대':'1위 표와 다녀올 수 있는 출구 수'
  return `<details class="rt-votes" data-cf-panel="votes">
    <summary>${title} ${sign('drop')}</summary>
    ${skip.length?`<p class="rt-denominator">AI 답 ${data.rows.length+skip.length}개 중 순위를 비교할 수 있는 ${data.rows.length}개 기준</p>`:""}
    <table><thead><tr><th scope="col">카페</th><th scope="col">1위 표</th><th scope="col">지금</th><th scope="col">2분 뒤</th></tr></thead>
      <tbody>${rows.map(({brand,now,later})=>`<tr><th scope="row">${link(brand)}</th><td>${brand.first}표</td><td>${now}곳</td><td>${later}곳</td></tr>`).join('')}</tbody>
    </table>
    ${opposite?`<p>${plan.minutes}분 안에 ${esc(chainName(b.brand.name))}에 다녀올 출구가 ${esc(chainName(a.brand.name))}보다 ${b.now-a.now}곳 더 많아요.</p>`:''}
    <small>${skip.length?`1~6위에 서로 다른 브랜드가 둘 이상인 답 ${data.rows.length}개만 셌어요. ${skip.map(name=>esc(shortService(name))).join(', ')} 답은 빠졌어요.`:`답 ${data.rows.length}개의 1위를 셌어요.`} 경로가 있는 브랜드만 표시해요. 두 곳 모두 갈 수 있으면 각 줄에 한 번씩 들어가요.</small>
  </details>`
}

function stationReach(data,plan,link) {
  const result=replyReach(data,plan)
  if (!result) return ''
  const {firstNow,firstLater,topLater,total,switched,neverFirst}=result
  const radius=wait=>Math.max(0,Math.floor((plan.minutes-plan.order-plan.spare-wait)/2))*plan.speed
  const bar=(label,n)=>`<div class="rt-reach-row"><span>${label}</span><svg class="rt-rail" aria-hidden="true" viewBox="0 0 100 10" preserveAspectRatio="none"><rect width="${100*n/Math.max(firstNow,topLater,1)}" height="10" fill="currentColor"/></svg><b>${n.toLocaleString('ko-KR')}곳</b></div>`
  return `<div class="rt-reach">
    <h3>AI 1위 카페에 다녀올 수 있는 출구</h3>
    ${bar('지금 출발',firstNow)}${bar('2분 뒤 출발',firstLater)}
    <p>갈 수 있는 거리는 편도 ${radius(0)}m에서 ${radius(2)}m로 줄어요.${firstNow>firstLater?' 출구 '+(firstNow-firstLater)+'곳에서 1위 카페를 놓쳐요.':''}</p>
    ${rankTable(data,plan,link)}
    <details><summary>어떻게 셌나요?</summary>
      <p>약속까지 ${plan.minutes}분에서 주문 ${plan.order}분과 여유 ${plan.spare}분을 빼요. 분당 ${plan.speed}m로 걷고 편도마다 분 단위로 올려요.</p>
      <p>출구 ${total.toLocaleString('ko-KR')}곳 중 ${emptyRoutes}곳은 등록 경로가 없어요. 같은 출구로 돌아오는 경로만 계산했어요. 답 ${data.rows.length}개 중 하나라도 1위로 꼽은 브랜드면 1위로 셌어요.</p>
      <p>2분 뒤 3위까지 넓히면 ${topLater}곳이에요. 2위나 3위만 가능한 ${topLater-firstLater}곳 중 ${neverFirst}곳은 처음부터 1위에 갈 수 없었고, ${switched}곳은 기다리는 사이 1위를 놓쳤어요.</p>
    </details>
  </div>`
}


export function surprises(data,plan,link,origin) {
  const flips=localReversals(data,plan)
  const local=flips[0]?.station===plan.station && flips[0].exit===plan.exit
  const line=item=>`<div class="rt-evidence" data-late="${item.wait<2}"><span>${link(item.brand)}
    <small>${item.brand.first?'AI '+item.brand.first+'곳의 1위':'최고 '+item.brand.ranks[0].rank+'위'} / 왕복 ${item.need}분</small>
    </span>
    <b><small>편도 ${item.metres}m</small>${item.wait<2?'시간 부족':item.wait===2?'바로 출발':(item.wait-2)+'분 더 가능'}</b></div>`
  return `${stationReach(data,plan,link)}
    ${flips.length?`<h3 class="rt-flip-title">${flips.length}곳은 2위나 3위로 바꿀 수 있어요</h3>`:''}
    ${flips.map(({station,exit,leaders,after},i)=>`<details class="rt-reverse" ${i?'':'open'}>
      <summary>${stationName(station)} ${exit}번 출구 ${sign('drop')}</summary>
      ${leaders.map(line).join('')}${line(after)}
      <button type="button" data-cf="flip" data-station="${station}" data-exit="${exit}" data-store="${after.store}">${stationName(station)} ${exit}번, 2분 뒤 보기 ${sign('next')}</button>
    </details>`).join('')}
    ${flips.length?`<small>${local?'선택한 출구를 먼저 열었어요. ':''}각 브랜드의 가까운 지점을 비교했어요.</small>`:''}${origin(data)}`
}
