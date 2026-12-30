import {esc} from './article.mjs'
import {questionPages} from './catalog.mjs'
import {stationName,linesAt,stations,directions} from './rail.mjs'
import {searchHash,chainName,shopTitle,spotName,exitNote,mapUrl,decide,samePlace,shortWalks,waitText,delayLabel,clockText} from './meet.mjs'
import {sign} from './metroart.mjs'
import {cafes,walks} from './coffeestops.mjs'

export const out=(url,label,attrs='')=>`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer" ${attrs}>${label}</a>`
export const original=b=>out(b.page || questionPages.cafe,esc(b.name),'data-me-link="source"')
export const brandSource=b=>out(b.page || questionPages.cafe,'원문',`data-me-link="source" aria-label="${esc(b.name)} 원문"`)
export const stamp=(d,scope='')=>`<span class="me-source">${scope?`<span>${esc(scope)}</span>`:''}<time datetime="${d.week}">${scope?'':'측정 주 '}${d.week}</time> ${out(questionPages.cafe,'출처: GenRank.com','data-me-link="source"')}</span>`
export const pinned=(p,label)=>out(mapUrl(p),label,'data-me-link="map"')
export const lineTag=n=>`<span class="me-ln me-ln-${n}">${n}<span class="sr">호선</span></span>`
export const subway=s=>linesAt[s].map(lineTag).join('')
const inside=(root,brand)=>`<a data-me-search href="${esc(root)}brand/cafe/${brand.id}/">${esc(chainName(brand.name))} 역별로 찾기</a>`

export function leg(from,p,mine,plan) {
  const steps=directions(from,p.station),i=mine?0:1
  const start=Math.max(0,mine?-plan.gap:plan.gap)
  const route=steps.map(({line,branch,via,toward},j)=>`<li>${lineTag(line)}
    <div><b>${stationName(via[0])}${j?' 환승':''}</b> ${esc(toward)} 방면${branch}
    <details><summary>${stationName(via.at(-1))}까지 ${via.length-1}정거장 ${sign('drop')}</summary>
    <p>${via.map(v=>stations[v]).join(' → ')}</p></details></div></li>`).join('')
  return `<section class="me-leg"><h3>${mine?'나':'친구'} <span>${stationName(from)}에서 약 ${p.minutes[i]}분</span></h3>
    <p>${plan.start!==undefined?clockText(plan.start,start)+' 출발, '+clockText(plan.start,p.arrival[i])+' 도착 예상':
      (start?start+'분 뒤 출발':plan.gap?'먼저 출발':'함께 출발')+'해서 첫 출발 후 '+p.arrival[i]+'분째 도착'}</p>
    ${route?'<ol>'+route+'</ol>':'<p>지하철을 탈 필요가 없어요.</p>'}
  </section>`
}
export function routes(result,plan) {
  const p=result.pick
  return `<div class="me-paths">
    ${leg(plan.a,p,true,plan)}
    ${leg(plan.b,p,false,plan)}
    <p><strong>${spotName(p)}</strong>에서 약 ${p.walk}m 걷기</p>
    <p>${esc(shopTitle(p))}<br>${esc(p.branch[2])}</p>
    ${exitNote(p)?`<p class="me-small">${esc(exitNote(p))}이에요.</p>`:''}
    <p>${pinned(p,'네이버 지도에서 영업과 길 확인 '+sign('go'))}</p>
    ${p.wait>=2?`<p>같은 곳에서 만난다면 ${p.arrival[0]<p.arrival[1]?'내가':'친구가'} 약 ${p.wait}분 더 있다가 나와도 비슷하게 도착해요.</p>`:''}
    <p class="me-small">약속을 정하기 전 두 사람 모두 역에 있다고 가정해요. 열차 도착, 역 안 동선, 매장 출입구와 영업 여부는 실시간으로 확인할 수 없어요.</p>
  </div>`
}

function evidenceRow(item,which) {
  return `<li><span>${which}</span><div><b>${spotName(item)}</b>에서 약 ${item.walk}m<p>${pinned(item,esc(shopTitle(item)))}</p>
   <p>내 이동 ${item.minutes[0]}분, 친구 이동 ${item.minutes[1]}분</p>
   <p>약 ${item.at}분 뒤 만남, ${waitText(item.wait)}</p></div></li>`
}

// Dated field note, checked against the names and exclusions on the
// public question. An omitted row can have a different cause next week.
function evidenceCount(data) {
  const omitted=data.omitted || []
  const subject=omitted.length?`자료에 나온 AI ${data.rows.length+omitted.length}곳 중 ${data.rows.length}곳`:`AI ${data.rows.length}곳`
  const known=data.week==='2026-12-27' && omitted.length===1 && omitted[0]==='Naver AI Tab'
  const reason=known?'네이버 AI탭은 1~6위에 남은 브랜드가 메가커피 하나라 빠졌어요.':
    omitted.length?`${omitted.map(esc).join(', ')} 답은 비교할 순위나 출처 정보가 부족해 빠졌어요.`:''
  return `<p class="me-small">${subject}의 답을 썼어요. 1~6위에서 서로 다른 브랜드를 두 개 이상 확인해야 비교해요. ${reason}</p>`
}

// Re-run the same trip after removing a unique top-three mention.
// The catalogue, exclusions and departure times are kept fixed.
export function singleLoss(data,plan,p) {
  if (!plan || plan.brand || p.brand.top!==1 || p.brand.ranks.length!==1) return null
  const other=decide({...data,brands:data.brands.filter(b=>b.id!==p.brand.id)},plan).pick
  return other && other.at>p.at?other:null
}
function rankRows(chosen,data) {
  const ranks=chosen.ranks.map(({service,rank})=>
    `<li><span>${esc(service)}</span><b>${rank}위</b></li>`).join('')
  return `<details class="me-ranking" data-me-panel="ranks">
    <summary>${esc(chosen.name)} 순위 보기 (AI ${data.rows.length}곳 중 ${chosen.top}곳에서 3위 안) ${sign('drop')}</summary>
    <ul>${ranks}</ul><p class="me-small">3위까지는 기본 추천에, 4~6위는 직접 고르거나 시간을 단축할 수 있는 지점을 찾을 때 써요.</p>
  </details>`
}
export function choiceProof(data,r,plan) {
  const {first:f,firstOther:other,pick:p}=r
  const chosen=p.brand
  const names=data.brands.filter(b=>r.topIds.includes(b.id)).map(original).join(', ')
  const lead=r.topIds.length===1?`AI ${data.rows.length}곳 중 ${f.brand.first}곳의 1위는 ${names}.`:
    `${names} 각각 AI ${f.brand.first}곳의 1위예요.`
  const {matches,leaders}=shortWalks(data)
  const rank=chosen.ranks[0]
  const without=singleLoss(data,plan,p)
  const delta=without?`<p>${data.rows.length}개 답의 1~6위에 ${original(chosen)} 이름은 한 번 나왔어요. ${esc(rank.service)} ${rank.rank}위를 빼면
    ${spotName(without)} ${original(without.brand)}까지 <b>${without.at}분</b>, ${without.at-p.at}분 더${without.at-p.at<=2?', 배차에 따라 달라져요.':' 걸려요.'}</p>
    <button type="button" class="me-other" data-me="instead">${esc(chainName(without.brand.name))} 선택하기 ${sign('next')}<span>${without.at-p.at}분 더, ${waitText(without.wait)}</span></button>`:
    rankRows(chosen,data)
  const trace=item=>{
    const left=(item.at-item.wait)/f.at*278+8
    const right=item.at/f.at*278+8
    const [start,end]=item.arrival[0]<=item.arrival[1]?['#114c91','#ab361c']:['#ab361c','#114c91']
    const wait=item.wait?(item.arrival[0]<item.arrival[1]?'내가':'친구가')+' '+item.wait+'분 기다려요':'동시 도착 예상'
    const hint=other && item===f?
      `여기선 ${f.arrival[0]<f.arrival[1]?'내가':'친구가'} ${f.wait}분 대기<br>${stationName(other.station)}에선 ${other.arrival[0]<other.arrival[1]?'내가':'친구가'} ${other.wait}분`:wait
    return `<div class="me-trace">
      <strong>${stationName(item.station)} ${original(item.brand)} <b>${item.at}분</b></strong>
      <svg viewBox="0 0 294 18" aria-hidden="true">
        <path d="M8 9H286" stroke="#dfe4e4" stroke-width="4"/>
        <path d="M8 9H${left}" stroke="#587580" stroke-width="4"/>
        <path d="M${left} 9H${right}" stroke="#efa240" stroke-width="9"/>
        <circle cx="${left}" cy="9" r="7" stroke="${start}" stroke-width="3" fill="white"/>
        <circle cx="${right}" cy="9" r="6" fill="${end}" stroke="white" stroke-width="1.5"/>
      </svg>
      ${item===f?`<button type="button" class="me-wait-choice" data-me="choose-first">
        <span class="sr">${esc(chainName(f.brand.name))} ${other?'두 곳 모두 ':''}${f.at}분, ${stationName(f.station)}</span>
        <span>${hint}</span><b>${other?'두 지점 비교':esc(chainName(f.brand.name))+' 선택'}${sign('next')}</b>
      </button>`:`<span>${wait}</span>`}
    </div>`
  }
  return `<div class="me-choice">
    <p>${lead} 3위까지 보면 약 <b>${f.at-p.at}분</b> 빨라져요.${without && without.at<=f.at?
      ` 그중 ${without.at-p.at}분은 ${esc(chainName(chosen.name))} 덕분이에요.`:''}</p>
    ${trace(f)}${trace(p)}
    ${delta}
    ${plan.skip.length?'':`<details class="me-study" data-me-panel="study">
      <summary>다른 역에서 출발해도 빨라질까? ${sign('drop')}</summary>
      <div role="status" aria-live="polite"></div></details>`}
    ${evidenceCount(data)}
    ${plan.near && !plan.skip.length?`<p>출구에서 100m 안에 지점이 잡힌 역도 ${leaders}곳에서 ${matches.length}곳으로 늘어요.</p>`:''}
    ${stamp(data)}
    <button type="button" class="me-link" data-me="close">${esc(chosen.name)}에서 만나기</button>
  </div>`
}

// The service ranks are for coffee chains. A row shows the branch we
// would choose if we had only that answer, with these two departures.
const serviceName=name=>name==='Naver AI Briefing'?'네이버 AI 브리핑':name
export function alternatives(data,r,plan,study) {
  const {pick:p}=r
  const {groups,missing}=study
  const rows=groups.map(({item:q,mentions},i)=>{
    const selected=samePlace(p,q)
    const wait=q.wait?(q.arrival[0]<q.arrival[1]?'내가':'친구가')+' '+q.wait+'분 대기':'같이 도착'
    const when=plan.start===undefined?q.at+'분 뒤':clockText(plan.start,q.at)
    const services=mentions.map(({name,rank})=>`<span>${esc(serviceName(name))} ${rank}위</span>`).join('')
    return `<li>
      <button type="button" data-me="answer" data-answer="${i}" aria-pressed="${selected}">
        <span class="me-answer-main"><strong>${esc(spotName(q))}</strong><b>${when}</b></span>
        <span class="me-answer-place"><span>${esc(shopTitle(q))} (${q.walk}m)</span><span>${wait}</span></span>
        <span class="me-mentions">${services}</span>
        <span class="me-answer-end">${selected?sign('check')+' 선택됨':'여기서 만나기 '+sign('next')}</span>
      </button>
      <div class="me-original">${original(q.brand)} <time datetime="${data.week}">측정 주 ${data.week}</time></div>
    </li>`
  }).join('')
  const picked=groups.some(({item})=>samePlace(p,item))
  const both=study.different?.item
  const question=both?`${stationName(p.station)} ${p.exit}번과 ${both.exit}번, 어느 쪽으로 갈까요?`:
    study.stationCount>1?`두 사람이 만날 역이 ${study.stationCount}곳으로 갈려요.`:
    groups.length>1?'같은 역에 다른 카페가 있어요.':'만날 곳이 같아요.'
  const more=r.first && !r.pinned && r.first.at>p.at
  return `<div class="me-answers">
    <p>${esc(question)}</p>
    <p class="me-small">AI마다 추천한 카페 3위 안에서 가장 빨리 만날 지점을 계산했어요. 시간은 예상이에요.</p>
    ${stamp(data)}
    ${picked?'':`<p class="me-small">지금 고른 ${esc(shopTitle(p))} 말고도 이런 곳이 있어요.</p>`}
    <ul>${rows}</ul>
    ${missing.length?`<p class="me-small">조건에 맞는 지점 없음<br>${missing.map(x=>esc(serviceName(x))).join(', ')}</p>`:''}
    ${more?`<button type="button" class="me-outline" data-me="only-first">1위 카페만 고르면 왜 ${r.first.at-p.at}분 더 걸릴까? ${sign('next')}</button>`:evidenceCount(data)}
    <details class="me-answer-leaders" data-me-panel="ranks">
      <summary>AI별 순위와 계산법 ${sign('drop')}</summary>
      <p>“${esc(data.question)}”</p>
      ${data.rows.map(row=>{
        const listed=data.brands.flatMap(b=>b.ranks.filter(x=>x.service===row.name && x.rank<=3).map(x=>({b,rank:x.rank}))).sort((a,b)=>a.rank-b.rank)
        return `<p><b>${esc(serviceName(row.name))}</b><br>${listed.map(({b,rank})=>rank+'위 '+original(b)).join(', ')||'비교할 순위 없음'}</p>`
      }).join('')}
      <p>AI는 브랜드를 골랐어요. 같은 출발 조건에서 지하철과 걷는 시간을 더해 두 사람이 일찍 만날 지점을 골랐어요. 시간이 같으면 대기, 환승, 출구부터의 거리가 작은 순이에요. 1~2분 차이는 배차에 따라 바뀔 수 있어요.</p>
      ${stamp(data)}
    </details>
  </div>`
}

function tryExample(row,gap,walkCap,context) {
  if (!context || !row.example) return ''
  const {a,b,withMention,withoutMention}=row.example
  const {data,root,reverse}=context
  const plan={a:reverse?b:a,b:reverse?a:b,gap:reverse?-gap:gap,near:walkCap===100,brand:'',skip:[]}
  const {pick}=decide(data,plan)
  if (!pick || pick.brand.name!==row.name || pick.at!==withMention ||
      singleLoss(data,plan,pick)?.at!==withoutMention) return ''
  const example=searchHash(data,plan)
  if (!example) return ''
  return out(root+example,`<span>${stationName(plan.a)}과 ${stationName(plan.b)}<br>
    ${withoutMention}분에서 ${withMention}분으로 바뀌는 약속 보기</span> ${sign('go')}`,'class="me-example" data-me-link="example"')
}

export function studyText(report,brand,context) {
  const {gap,walkCap,pairs,earlier,byFiveOrMore,stations:count}=report
  const total=n=>n.toLocaleString('ko-KR')
  const row=report.singleMention.find(x=>x.name===brand)
  const origins=row?Object.keys(row.lateOrigins):[]
  const rule=gap?`출발 차이 ${gap}분`:'동시 출발'
  const intro=`<p>${rule}, 출구에서 ${walkCap}m 이내로 ${count}개 역을 비교했어요. 서로 다른 두 역을 순서대로 고른 <b>${total(pairs)}쌍</b>의 예상 시간이에요.</p>`
  if (!row) return intro+`<p>최다 1위에서 3위 안의 브랜드까지 넓히면 <b>${total(earlier)}쌍</b>이 더 빨리 만나요. 5분 이상 빨라지는 건 ${total(byFiveOrMore)}쌍이에요.</p>`
  const origin=gap && origins.length===1?` 늦게 나오는 사람이 전부 ${esc(origins[0])}에서 출발해요.`:''
  const unchanged=pairs-row.pairs
  const share=(100*unchanged/pairs).toLocaleString('ko-KR',{maximumFractionDigits:2})
  return intro+`<p>${esc(row.name)} 한 건 덕분에 <b>${total(row.pairs)}쌍</b>이 일찍 만나요. 그중 ${total(row.waitMore)}쌍은 한 사람이 더 오래 기다려요. 나머지 ${total(unchanged)}쌍(${share}%)은 만날 시각이 같아요.</p>
    <p>5분 이상 빨라지는 건 <b>${total(row.five)}쌍</b>이에요.${origin}</p>${tryExample(row,gap,walkCap,context)}`
}

export function trial(data,plan,r,previous) {
  const {pick:p,kept,first,selected,unrestricted}=r
  const b=p.brand
  const rows=[evidenceRow(p,r.pinned?'직접 선택':'지금')]
  if (r.pinned && (r.fastest.store!==kept.store || r.fastest.station!==kept.station || kept.store===p.store))
    rows.push(evidenceRow(r.fastest,'가장 빠른 곳'))
  if (p.store!==kept.store || p.station!==kept.station) rows.push(evidenceRow(kept,r.agreed?'받은 약속':'원래'))
  if (!r.pinned) {
    if (selected && unrestricted && p.store!==unrestricted.store) rows.push(evidenceRow(unrestricted,'AI별 3위 안에서'))
    else if (!selected && first && first.store!==p.store) rows.push(evidenceRow(first,'최다 1위'))
  }
  const old=previous && !plan.brand && !plan.skip.length && decide(previous,{...plan,pin:undefined}).pick
  return `<div class="me-trial">
    <p>${stationName(plan.a)}과 ${stationName(plan.b)}, ${delayLabel(plan.gap)}. 먼저 나선 순간부터 두 사람이 모두 도착할 때까지를 비교해요.</p>
    <ol>${rows.join('')}</ol>
    ${rows.length>1 && (p.store!==kept.store || p.station!==kept.station)?'<p>원래 장소는 '+(r.agreed?'친구와 주고받은 곳이에요.':'동시에 출발할 때 가장 일찍 만나는 곳이에요.')+' 지금 출발 차이로 그곳까지 갔을 때와 비교했어요.</p>':''}
    <p>${b.ranks.map(x=>esc(x.service)+' '+x.rank+'위').join(', ')}에 ${original(b)} 이름이 나왔어요. ${stamp(data)}</p>
    <p>AI는 브랜드를 추천했어요. 어디서 만날지 정한 건 행선지예요. ${selected?'고른 브랜드에서': 'AI 한 곳이라도 3위 안에 추천한 브랜드에서'}${plan.near?' 출구와 약 100m 이내인':''} ${r.reachable}개 역, ${r.shops}개 지점을 비교했어요.</p>
    ${first?`<p>AI ${data.rows.length}곳 중 ${first.brand.first}곳이 ${original(first.brand)} 이름을 맨 앞에 올렸어요. ${r.topIds.length>1?'공동 1위인 브랜드 전체에서 가장 이른 지점을 비교해요.':''} ${stamp(data)}</p>`:''}
    ${old?`<p>같은 출발 조건에 지난주 추천을 쓰면 <b>${stationName(old.station)} ${esc(shopTitle(old))}</b>, 약 ${old.at}분 뒤 만나요. ${stamp(previous)}</p>`:''}
    <p class="me-small">원문 링크는 최신 자료로 열릴 수 있어요. 지점과 시각은 각 주의 브랜드를 같은 지도와 같은 이동 기준에 대입한 예상치예요.</p>
  </div>`
}

export function nearby(data,plan,r) {
  const {matches,leaders,extra}=shortWalks(data)
  if (!matches.length || !data.brands[0]?.first) return ''
  const ref=data.brands[0].first
  const names=data.brands.filter(b=>b.first===ref).map(original).join(', ')
  const evidence=extra.slice().sort((a,b)=>Number(b.station===r.pick?.station)-Number(a.station===r.pick?.station))
  return `<details class="me-panel" data-me-panel="rain"><summary>
    <span>${extra.length?'최다 1위만 보면 놓치는 역 '+extra.length+'곳':'출구에서 100m 안에 카페가 있는 역'}</span>${sign('drop')}</summary>
    <div class="me-long">
    <p><b>비 올 때, 출구에서 100m만 걷는다면?</b></p>
    <p>${names} 브랜드가 AI ${data.rows.length}곳 중 ${ref}곳에서 1위였어요. 최다 1위만 고르면 <b>${leaders}개 역</b>, 한 곳이라도 3위 안에 추천한 브랜드까지 보면 <b>${matches.length}개 역</b>에 가까운 지점이 잡혔어요.</p>
    ${stamp(data)}
    <button type="button" data-me="near" class="me-outline" aria-pressed="${!!plan.near}">${sign('rain')} ${plan.near?'100m 제한 풀기':'우리도 100m 안에서 찾기'}</button>
    <p class="me-small">${stations.length}개 역을 같은 조건으로 세고, 환승역도 한 번만 셌어요. 아래는 추가로 찾은 역마다 가장 가까운 지점 한 곳이에요. 빠진 출구나 지점이 있을 수 있어요.</p>
    <ul class="me-list">${evidence.map(({closest:p})=>`<li><b>${spotName(p)}에서 약 ${p.walk}m</b>${pinned(p,esc(shopTitle(p))+' '+sign('go'))}<div class="me-original">${original(p.brand)} <time datetime="${data.week}">측정 주 ${data.week}</time></div></li>`).join('')}</ul>
    </div></details>`
}

export function sources(data,meta) {
  const {root}=meta
  const available=new Set(walks.map(([,store])=>cafes[store][0]))
  const row=b=>`<li><b>${original(b)}</b>
   <div>${b.ranks.map(hit=>esc(hit.service)+' '+hit.rank+'위').join(', ')}</div>
   <p>${b.ambiguous || b.index<0?'지점 대조 불가':!available.has(b.index)?'지점 자료 없음':b.top?'기본 후보':'직접 선택 또는 더 빠를 때 제안'}</p>
    ${!meta.landing?.local && meta.current.brands.some(c=>c.id===b.id)?inside(root,b):''} ${stamp(data)}</li>`
  return `<details class="me-panel" data-me-panel="source" data-edition="${esc(data.ref)}">
    <summary>AI가 추천한 카페와 원문 ${sign('drop')}</summary>
    <div class="me-long">
    <p><b>“${esc(data.question)}”</b></p>
    ${evidenceCount(data)}
    <p>빈 순위는 건너뛰고, 브랜드가 반복되면 앞선 순위만 써요. 비교에서 빠져도 추천이 없다는 뜻은 아니에요.</p>
    <p>표시한 순위는 AI마다 답한 순서예요. 질문 전체 순위와 다를 수 있어요.</p>
    ${meta.landing?.local?'':'<p>역별로 찾기를 누르면 두 출발역, 출발 시각과 도보 조건으로 새 지점을 찾아요. 제외한 지점도 다시 살펴봐요.</p>'}
    ${stamp(data)}<ul class="me-list">${data.brands.map(row).join('')}</ul>
    <p>브랜드 이름은 GenRank.com 상세 페이지로 연결해요. 개별 원문을 확인할 수 없을 때는 질문으로 연결해요. 지난 측정 주의 순서와 현재 원문이 다를 수 있어요.</p></div></details>`
}

export function method(root) {
  return `<details class="me-panel" data-me-panel="how"><summary>예상 시간과 도보 거리 계산법 ${sign('drop')}</summary>
    <div class="me-long">
    <p>원래 장소와 새 장소가 다르면 두 이름을 눌러서 고를 수 있어요. 출발 조건을 다시 바꾸면 가장 일찍 만날 곳으로 돌아가요. 먼저 만나도 한 사람이 더 기다릴 수 있으니 대기 시간도 확인하세요.</p>
    <p>이동 시간에 출발이 늦어진 만큼을 더해요. 두 사람 중 나중에 도착한 시각이 가장 이른 지점을 골라요. 동률이면 대기가 짧은 곳, 합산 환승이 적은 곳, 3위 안에 든 답이 많은 브랜드, 도보가 짧은 곳 순이에요.</p>
    <p>${out('https://data.seoul.go.kr/dataList/OA-12034/S/1/datasetView.do','서울교통공사 역간 소요시간')} 2024년 8월 10일 자료에 있는 1~8호선 구간 ${stations.length}개 역만 계산해요. 9호선, 신분당선, 공항철도와 수도권 전철 일부는 빠져요.</p>
    <p>열차를 처음 기다리는 3분, 중간역 정차 30초씩, 환승 5분씩을 가정해요. 출구까지 최소 3분, 역 중심에서 멀면 분당 75m에 2분을 더한 시간 중 더 긴 쪽을 써요. 바깥도 분당 75m로 걷고 끝에 분 단위로 올려요. 같은 역에서 시작하면 출구와 걷는 시간만 더해요.</p>
    <p>${out('https://www.data.go.kr/data/15083033/fileData.do','소상공인시장진흥공단 상가업소정보')} 2026년 9월 30일 기준 카페 ${cafes.length}곳과 역 출구를 연결했어요. 역마다 브랜드별로 가까운 지점 최대 2곳을 남겼어요. ${walks.length}개 연결에서 주마다 추천에 나온 곳만 골라요.</p>
    <p>${out('https://www.openstreetmap.org/copyright','© OpenStreetMap 기여자')} 2026년 12월 1일 지도와 ${out('https://github.com/graphhopper/graphhopper','GraphHopper')} 보행 경로로 출구에서 건물 좌표까지 최대 420m를 재고, 길과 좌표 사이 짧은 간격은 직선으로 더했어요. 실제 문 위치, 공사와 폐점은 지도에서 확인하세요.</p>
    <p><a href="${esc(root)}lib/coffeestops.mjs" download>출구와 매장 자료 받기</a> / ${out('https://opendatacommons.org/licenses/odbl/1-0/','ODbL 1.0')}</p></div>
  </details>`
}
