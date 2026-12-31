import {esc} from './article.mjs'
import {chainName,branchName} from './roundtrip.mjs'
import {stationName} from './rail.mjs'
import {replyBoard,localReversals} from './replytime.mjs'
import {sign} from './metroart.mjs'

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
const wait=t=>t>0?`<strong>${t}분</strong><span>안에 답장</span>`:'바로 출발'
export function ticket(meta,plan,store,cross,link,origin,fixed=false) {
  const data=meta.current
  const board=replyBoard(data,plan,store,fixed)
  if (!board.options.length || (!fixed && !board.options.some(x=>x.wait>0))) return ''
  const different=board.options.some(o=>o.exit!==plan.exit)
  const flip=localReversals(data,plan)
  const here=flip[0]?.station===plan.station && flip[0].exit===plan.exit
  const hint=here?'2분 뒤엔 AI 1위 대신 '+esc(chainName(flip[0].after.brand.name)):
    '답장 2분 뒤 AI 첫 추천을 놓치는 출구 '+flip.length+'곳'
  const signpost=(item,i)=>{
    const rank=Math.min(...item.brand.ranks.map(r=>r.rank))
    const best=item.brand.ranks.filter(r=>r.rank===rank)
    const ai=best.length>1?'AI '+best.length+'곳':best[0].service.startsWith('Google')?'구글 AI':best[0].service.startsWith('GPT-')?'GPT':'AI'
    const tag=ai+' '+rank+'위'
    const name=esc(chainName(item.brand.name)),place=esc(branchName(item))
    const labels=badge(item.exit)+' '+name
    const same=cross && board.options.length===2 && cross.exit===board.options[1].exit && cross.item.store===board.options[1].store
    const title=same?`<button type="button" data-cf="shop-sign" aria-haspopup="dialog" data-exit="${cross.exit}" data-store="${item.store}" aria-label="${item.exit}번 출구, ${place} ${item.need}분. 두 출구 비교하기">${labels}</button>`:
      `<button type="button" data-cf="reply-route" data-store="${item.store}" aria-label="${item.exit}번 출구에서 ${place} 길 보기" aria-haspopup="dialog">${labels}</button>`
    return `<div class="rt-option">
      ${title}<noscript>${labels}</noscript>
      <div class="rt-drawing">${commuter(!i)}<div class="rt-wait">${wait(item.wait)}</div></div>
      <div class="rt-source">${link(item.brand,tag)}<span>왕복 ${item.need}분</span></div>
    </div>`
  }
  return `<section class="rt-board" aria-label="커피를 고를 수 있는 시간">
    ${fixed || different?`<div class="rt-origin rt-switch" role="group" aria-label="출발할 출구">
      <span>${fixed?'✓ '+esc(plan.exit)+'번에서만 출발':'✓ 출구 미정<small>출구 간 이동 제외</small>'}</span>
      <button type="button" data-cf="fixed-exit">${fixed?'다른 출구도 보기':esc(plan.exit)+'번에서만 출발'}</button></div>`:''}
    <div class="rt-slip">${board.options.map(signpost).join('')}</div>
    <button type="button" data-cf="ask" class="rt-ask" aria-haspopup="dialog" ${board.options.some(x=>x.wait>0)?'':'disabled'}>${board.options.some(x=>x.wait>0)?'친구에게 물어보기 '+sign('next'):'답장 마감, 지금 출발만 가능'}</button>
    ${flip.length?`<button type="button" class="rt-find" data-cf="reversals" aria-haspopup="dialog">${hint} ${sign('next')}</button>`:''}
    <div class="cf-note">${origin(data)}</div>
  </section>`
}

export function surprises(data,plan,link,origin) {
  const flips=localReversals(data,plan)
  const local=flips[0]?.station===plan.station && flips[0].exit===plan.exit
  const line=item=>`<div class="rt-evidence"><span>${link(item.brand)}
    <small>${item.brand.first?'AI '+item.brand.first+'곳의 1위':'최고 '+item.brand.ranks[0].rank+'위'} / 왕복 ${item.need}분</small>
    ${item.brand.ranks[0].rank!==item.brand.ranks[1]?.rank?'<small>'+esc(item.brand.ranks[0].service)+'</small>':''}</span>
    <b>${item.wait<2?'시간 부족':item.wait===2?'바로 출발':(item.wait-2)+'분 더 가능'}</b></div>`
  return `<p>약속까지 ${plan.minutes}분. 답장을 2분 기다리면 ${plan.minutes-2}분이 남아요. AI 한 곳이라도 1위로 꼽은 브랜드는 모두 늦고 2위나 3위만 남아요.</p>
    ${flips.map(({station,exit,leaders,after},i)=>`<details class="rt-reverse" ${i?'':'open'}>
      <summary>${stationName(station)} ${exit}번 출구 ${sign('drop')}</summary>
      ${leaders.map(line).join('')}${line(after)}
      <button type="button" data-cf="flip" data-station="${station}" data-exit="${exit}" data-store="${after.store}">${stationName(station)} ${exit}번, 2분 뒤 보기 ${sign('next')}</button>
    </details>`).join('')}
    <small>조사한 1,511개 출구 중 ${flips.length}곳이에요. 브랜드별 순위가 있는 답 ${data.rows.length}개를 썼어요. ${local?'선택한 출구를 먼저 열었어요. ':''}한 브랜드당 가까운 지점 하나씩 보여 줘요. 주문 ${plan.order}분과 여유 ${plan.spare}분 포함, 분당 ${plan.speed}m 기준이에요.</small>${origin(data)}`
}
