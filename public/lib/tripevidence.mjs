import {esc} from './article.mjs'
import {repeatedRanks,ifIncluded} from './tripcheck.mjs'
import {questionPages,entityPage} from './catalog.mjs'
import {ink} from './ferry.mjs'
import {answersByPlace,crossing,travelName} from './crossing.mjs'
import {catalogue,domestic,shortService,nextChoice,previousWeek,slate,weeklyLead} from './trip.mjs'
import {tradeExample,comparePopularity,bridgeWeeks,shorterBallot,alwaysMissing,separateRows,oldCoverage,oneAnswerChange} from './contrast.mjs'

export const linkOut=(href,body,attrs='')=>`<a href="${esc(href)}" ${attrs} target="_blank" rel="noopener noreferrer">${body}</a>`
export const questionSource=()=>linkOut(questionPages.island,'AI 추천 원문'+ink('out'),
  'data-tr-source aria-label="GenRank.com 섬 질문의 최신 답변 새 창"')
export const stampDate=week=>sources(week)
// One link for the live question. Its current ranking cannot stand in for
// a particular week's saved positions, especially across two different dates.
export function sources(...weeks) {
  return `<div class="tr-source"><span>측정 주 ${weeks.map(w=>`<time datetime="${w.week}">${w.week}</time>`).join(' / ')}</span>${
    linkOut(questionPages.island,'출처: GenRank.com 최신 답변'+ink('out'),'data-tr-source')}</div>`
}
function orderHeading(week,service) {
  const when=`<time datetime="${week.week}">${shortDate(week)}</time>`
  const latest=linkOut(questionPages.island,'최신 답변'+ink('out'),
    'data-tr-source aria-label="GenRank.com 섬 질문의 최신 답변 새 창"')
  return `<div class="tr-order-head"><h4>${when} ${esc(service)}</h4>${latest}</div>`
}
function rankCells(week,row,render) {
  const repeated=repeatedRanks(week,row.service)
  return Array.from({length:6},(_,i)=>{
    const rank=i+1
    if (repeated?.[i]) return `<li><span>${rank}위</span><div>${repeated[i].map(esc).join(', ')} (제외)</div></li>`
    return render(row.stops.find(s=>s.rank===rank),rank)
  }).join('')
}
export function editions(found) {
  const weeks=found.paired?[found.paired.prior.week,found.week]:[found.week]
  return sources(...weeks)+`<div class="tr-editions">${weeks.map(w=>savedWeek(found,w,shortDate(w)+' AI별 추천 순서')).join('')}</div>`
}

function savedWeek(found,w,title) {
  const ranks=week=>week.rows.map(row=>{
    const cells=rankCells(week,row,(s,rank)=>
      `<li${s && found.ids.includes(s.id) && rank<=found.depth?' class="tr-marked"':''}><span>${rank}위</span>${s?esc(s.name):'미확인'}</li>`)
    return `<section>${orderHeading(week,row.service)}<ol>${cells}</ol></section>`
  }).join('')
  return `<details>
    <summary>${title} ${ink('down')}</summary>
    <h3>“${esc(w.question)}”</h3>
    <p>${w.week} 측정 당시 AI ${w.rows.length}곳이 추천한 섬이에요. 1~6위에서 빈칸과 동순위를 빼고 같은 섬을 한 번만 세면 ${catalogue(w).length}곳이에요. 파란색은 투표 후보예요. 링크는 GenRank.com의 최신 답변을 열어요.</p>
    ${ranks(w)}
  </details>`
}

function ruleChange(found) {
  const result=ifIncluded(found)
  if (!result) return ''
  const {before,after}=result
  const count=r=>r.size+'곳씩 '+nf(r.count)+'가지'
  if (found.paired) {
    return `<p class="tr-rule">두 주 모두 ${found.depth}위까지 봤어요. 12/27 Claude의 겹친 순위까지 세면 최소 조합이 ${count(before)}에서 ${count(after)}로 바뀌어요. 실제 투표에선 뺐어요.</p>`
  }
  const other=after.ids.find(id=>!before.ids.includes(id))
  const left=before.ids.filter(id=>!after.ids.includes(id))
  const example=other && left.length===1 && before.size===after.size?
    esc(left[0])+' 대신 '+esc(other)+'도 가능해요.':''
  return `<p class="tr-rule">Claude 1~3위는 두 곳씩 겹쳐 뺐어요. 넣으면 ${nf(before.count)}가지에서 ${nf(after.count)}가지로 늘어요. ${example}</p>`
}

// A time comparison uses today's rank limit for every one of last week's
// choices. Count matching answers separately from matching destinations.
function pastPicks(found,weeks) {
  const last=previousWeek(found,weeks)
  const past=last && slate(last)
  if (!past || past.missing.length) return ''
  const {depth,rows}=found
  const hits=rows.flatMap(row=>{
    const names=row.stops.filter(s=>s.rank<=depth && past.ids.includes(s.id))
    return names.length?[{service:shortService(row.service),names}]:[]
  })
  if (hits.length===rows.length) return ''
  const remaining=new Set(hits.flatMap(row=>row.names.map(s=>s.id)))
  const time=w=>`<time datetime="${w.week}">${shortDate(w)}</time>`
  const overlaps=rows.flatMap(r=>(repeatedRanks(found.week,r.service) || []).slice(0,depth).flat())
  const extra=past.picks.filter(s=>!remaining.has(s.id) && overlaps.includes(s.name))
  if (extra.length && remaining.size===1) {
    const name=esc(travelName(hits[0].names[0].name))
    const list=hits.map(r=>esc(r.service)+' '+r.names[0].rank+'위').join(', ')
    return `<p class="tr-was">${time(last)}에 뽑은 ${names(past.picks)}.<br>${time(found.week)} ${depth}위 안에서 <strong>겹친 순위를 빼면 ${name} 한 곳, 포함하면 ${remaining.size+extra.length}곳</strong>이 남아요. ${name}는 ${list}예요.</p>`
  }
  const scope=`${time(last)}에 뽑은 ${names(past.picks)}. ${time(found.week)} ${depth}위 안에`
  if (remaining.size===1) {
    const name=esc(travelName(hits[0].names[0].name))
    const list=hits.map(r=>esc(r.service)+' '+r.names[0].rank+'위').join(', ')
    return `<p class="tr-was">${scope} 남은 섬은 ${name} 한 곳이에요. ${list}.</p>`
  }
  return `<p class="tr-was">${scope} ${hits.length?'이 중 한 곳이라도 추천한 AI는 '+hits.length+'곳이에요.':'남은 섬은 없어요.'}</p>`
}

// Keep a single disclosure beside the title as selections change.
export function nextReason(found,replaced=[]) {
  const {choice,week,depth,paired,trace}=found
  if (paired || choice.drive || choice.only) return ''
  const line=(service,stop)=>`<li><span>${esc(shortService(service))}</span><b>${stop.rank}위 ${esc(travelName(stop.name))}</b></li>`
  let title,body,receipt
  const incoming=found.picks.filter(p=>replaced.includes(p.id))
  if (choice.local && !choice.pin && !choice.skip.length) {
    title='국내 섬은 누가 추천했을까?'
    body=`우리 후보 중 각 AI가 가장 먼저 추천한 섬이에요.`
    receipt=trace.map(r=>line(r.service,r.best)).join('')
  } else if (choice.skip.length && incoming.length) {
    const added=new Set(incoming.map(p=>p.id))
    const filled=found.rows.filter(row=>!row.stops.some(s=>s.rank<=depth &&
      found.ids.includes(s.id) && !added.has(s.id)))
    if (!filled.length) return ''
    title=incoming.length===1?esc(travelName(incoming[0].name))+' 추천 이유 보기':'새 후보 '+incoming.length+'곳이 들어온 이유'
    body=filled.length===1 && incoming.length===1?
      `남은 섬 중에는 ${esc(shortService(filled[0].service))}의 ${depth}위 안에 든 곳이 없어요.`:
      `새 후보를 넣으면 ${filled.length}개 답에서 ${depth}위 안에 든 섬도 담겨요.`
    const earlier=found.steps.find(s=>s.limit===depth-1)
    if (incoming.length>1 && earlier?.size>found.size) {
      body=`AI 답 ${found.rows.length}개를 담으려면 ${earlier.limit}위까지는 최소 ${earlier.size}곳이 필요해요. ${depth}위까지 보면 ${found.size}곳으로 줄어요.`
    }
    receipt=trace.filter(t=>filled.some(row=>row.service===t.service)).map(r=>line(r.service,r.best)).join('')
  } else return ''
  return `<details class="tr-explain"><summary>${title} ${ink('down')}</summary>
    <p>${body}</p><ol>${receipt}</ol>${stampDate(week)}</details>`
}

export function tradeNote(found,weeks=[]) {
  const example=tradeExample(found)
  if (!example) return ''
  const {old,added,shown,gained}=example
  const {rows,depth}=found
  const name=esc(travelName(old.name)),next=esc(travelName(added.name))
  const others=found.picks.filter(s=>s.id!==added.id).map(s=>esc(travelName(s.name))).join(', ')
  const list=(label,n)=>`<li><span>${label}</span><b>AI 답 ${n}개 반영</b></li>`
  const hits=shown.map(s=>`${esc(shortService(s.service))}의 ${esc(travelName(s.other))}`).join(', ')
  const pinned=slate(found.week,{...found.choice,pin:old.id})
  const result=pinned && pinned.picks.map(p=>esc(travelName(p.name))).join(', ')
  const last=pastPicks(found,weeks)
  const change=ruleChange(found) || rankNote(found)
  const more=gained.map(s=>esc(shortService(s.service))+' '+s.rank+'위').join(', ')
  return `<details class="tr-trade">
    <summary>AI ${shown.length}곳이 추천한 ${name}, 왜 빠졌을까? ${ink('down')}</summary>
    <p>${others}에 한 곳을 더하면</p>
    <ol>${list(name,rows.length-gained.length)}${list(next,rows.length)}</ol>
    <p><strong>${depth}위 안에 ${name} 추천 ${shown.length}번.</strong> ${hits}와 겹쳐요.<br>
      <strong>${next} 추천 ${added.hits.length}번.</strong> ${more}로 빠진 답을 채워요.</p>
    <button type="button" class="tr-quick" data-tr-prefer="${esc(old.id)}">${name} 꼭 넣고 다시 뽑기 ${ink('right')}</button>
    <button type="button" class="tr-extra" data-tr-extra aria-expanded="false" aria-controls="tr-extra">${last?'지난주 후보와 계산 기준':'계산 기준과 다른 후보'} ${ink('down')}</button>
    <div id="tr-extra" hidden>
      ${last}
      ${change}
      ${result?`<p>${name} 고정 후 후보 (${pinned.depth}위까지)<br>${result}</p>`:''}
    </div>
    ${stampDate(found.week)}
  </details>`
}
export function sourceDates(found) {
  const stamp=w=>`<time datetime="${w.week}">${w.week}</time>`
  return `<div class="tr-source tr-pick-source">
    <span>측정 ${found.paired?stamp(found.paired.prior.week)+' / ':''}${stamp(found.week)}</span>
    ${linkOut(questionPages.island,'출처: GenRank.com 최신'+ink('out'),'data-tr-source')}</div>`
}
export const nameLink=(week,place,shown=esc(place.name),title='')=>{
  const url=entityPage(week.origins?.[place.id])
  return linkOut(url||questionPages.island,shown,
    'data-tr-source aria-label="'+esc(title||place.name)+' '+(url?'이름별':'질문')+' 최신 원문, GenRank.com 새 창"')
}
// Keep the source name in the original rankings, even when the ballot adds a location.
const candidateName=place=>esc(travelName(place.name))
const candidateLink=(week,place)=>nameLink(week,place,candidateName(place))
export const names=list=>list.map(candidateName).join(', ')
export const shortDate=week=>week.week.slice(5).split('-').map(Number).join('/')
const nf=n=>n.toLocaleString('ko-KR')

// Look up gaps in the original answer for each service and week still in use.
function rankNote(found,{rows=found.rows,depth=found.depth}={}) {
  let later
  for (const row of rows) {
    const week=row.period || found.week
    const source=week.rows.find(r=>r.service===row.service)
    const used=Math.min(...row.stops.map(s=>s.rank))
    if (!source || used>depth) continue
    const first=Math.min(...source.stops.map(s=>s.rank))
    if (first>(later?.first ?? 1)) later={week,service:row.service,first,used}
  }
  const extra=later?' '+shortDate(later.week)+' '+esc(later.service)+'는 '+later.first+'위부터 '+
    (later.first===later.used?'셌어요.':'확인돼요. 이번 조건에 맞는 첫 추천은 '+later.used+'위예요.'):''
  return `<p class="tr-rule">빈칸은 건너뛰고 같은 순위에 이름이 여럿이면 모두 뺐어요.${extra}</p>`
}

function savedOrder(found,place) {
  const lines=place.hits.map(row=>{
    const week=row.period || found.week
    const original=week.rows.find(r=>r.service===row.service)
    if (!original) return ''
    const cells=rankCells(week,original,(s,rank)=>
      `<li${s?.id===place.id?' class="tr-marked"':''}><span>${rank}위</span>${s?nameLink(week,s):'미확인'}</li>`)
    return `<section><h4>${shortDate(week)} ${esc(row.service)}</h4><ul>${cells}</ul>${stampDate(week)}</section>`
  })
  return `<details class="tr-saved"><summary>${found.paired?'두 주':shortDate(found.week)}에 본 추천 순서 ${ink('down')}</summary>
    <p>측정 당시의 1~6위예요. 밑줄 친 이름을 누르면 최신 원문이 열려요.</p>${lines.join('')}</details>`
}

function traceTable(found) {
  const {week,rows,trace,missing,ids,depth,choice,places}=found
  const marks=trace.map(({service,best})=>`<li>
    <span>${esc(service)}</span><strong>${candidateLink(week,best)}</strong><span>${best.rank}위</span></li>`).join('')
  const skipped=missing.length?`<p>남은 후보가 없는 ${missing.map(r=>esc(r.service)).join(', ')} 답은 제외했어요. 전체 ${week.rows.length}개 중 ${rows.length}개 답을 담았어요.</p>`:''
  const limits=found.steps.map(({size,limit})=>`<div class="${limit===depth?'tr-depth':''}"><dt>${limit}위까지</dt><dd>${size?size+'곳':'불가'}</dd></div>`).join('')
  const samples=week.rows.map(row=>{
    const cells=rankCells(week,row,(s,rank)=>{
      const picked=s && rank<=depth && ids.includes(s.id)
      const off=s && (choice.skip.includes(s.id) || !places.some(t=>t.id===s.id))
      return `<li class="${picked?'tr-marked':off?'tr-cut':''}"><span>${rank}위</span>${s?nameLink(week,s):'<small>미확인</small>'}${picked?'<span class="sr">투표 후보</span>':''}</li>`
    })
    return `<section>${orderHeading(week,row.service)}<ol>${cells}</ol></section>`
  }).join('')
  return `<h3>어느 답에서 나왔나요?</h3>
    <p>6위까지 확인한 섬 ${found.active.length}곳 중 ${depth}위 안에 나온 섬은 ${new Set(rows.flatMap(row=>row.stops.filter(s=>s.rank<=depth).map(s=>s.id))).size}곳이에요. 각 답에서 우리 후보 중 가장 먼저 나온 곳을 표시했어요.</p>
    <ul class="tr-trace">${marks}</ul>${skipped}
    ${stampDate(week)}
    <h3>몇 위까지 보면 충분할까?</h3>
    <p>지금 조건으로 답마다 최소 한 곳을 담는 데 필요한 섬 수예요. 한 섬이 여러 답에 있으면 투표에는 한 번만 넣어요.</p>
    <dl class="tr-limits">${limits}</dl>
    <p>${choice.pin?'꼭 넣을 섬도 범위 안에 나와야 해요. ':''}‘불가’는 그 순위까지로는 조건을 채우지 못한다는 뜻이에요.</p>
    <details class="tr-raw"><summary>AI별 추천 1~6위 보기 ${ink('down')}</summary>
      <h3>“${esc(week.question)}”</h3>
      ${stampDate(week)}
      <p>GenRank v${esc(week.version)} 측정 당시 순서예요. 빈칸은 미확인으로 두고 같은 순위에 여러 이름이 나오면 모두 뺐어요. 원문 링크에는 최신 결과가 열려요.</p>
      <p>밑줄은 원문, 파란 바탕은 이번 후보, 취소선은 조건에서 뺀 섬이에요.</p>
      <div class="tr-samples">${samples}</div>
      <h4>같은 수로 줄였을 때</h4>
      <p>${conditions(found)}처음으로 ${found.size}곳만 남길 수 있는 ${depth}위 안에서 가능한 조합 ${nf(found.count)}개를 비교했어요. 답마다 후보가 처음 나온 순위를 더해 합이 가장 작은 조합을 골랐어요. 이 조합은 ${trace.map(s=>s.best.rank).join(' + ')} = ${found.rankSum}이에요. 동률이면 여러 답에 나온 섬, 더 앞선 순위, 고정된 이름 코드 순으로 정해요.</p>
      ${choice.local?'<p>국내만 고르면 저희가 국내로 확인해 둔 섬만 포함해요. 새로 등장해 아직 구분하지 못한 섬은 전체에서 볼 수 있어요.</p>':''}
      <p>추천은 여행 경비나 안전, 실제 관광객 선호를 뜻하지 않아요.</p>
    </details>`
}

// Only active choices constrain a count. A saved pin on another date does not.
function conditions({choice,places,active}) {
  const name=place=>esc(travelName(place.name))
  const pin=active.find(s=>s.id===choice.pin)
  const parts=[]
  if (pin) parts.push(name(pin)+' 고정')
  if (choice.drive) parts.push('차로 갈 섬만')
  else if (choice.local) parts.push('국내만')
  if (choice.only) parts.push('직접 고른 섬 '+active.length+'곳만')
  else if (choice.skip.length) {
    const skipped=places.filter(s=>choice.skip.includes(s.id))
    if (skipped.length) parts.push((skipped.length>2?'섬 '+skipped.length+'곳':skipped.map(name).join(', '))+' 제외')
  }
  return parts.length?parts.join(', ')+'. ':''
}

function publishedDiscovery(found) {
  const {week,depth,fixed,size,count,noOverlap,top,rows,choice}=found
  const scope=conditions(found)
  if (fixed.length && count>1 && (fixed.length<size || choice.pin)) {
    return `<h3>${names(fixed)}<br>${nf(count)}가지 조합에 전부 등장!</h3>
      <p>${scope}${depth}위 안에서 섬 ${size}곳으로 AI 답 ${rows.length}개를 모두 담는 조합만 셌어요. ${fixed.length>1?'이 중 한 곳이라도':'여기를'} 빼면 같은 조건으로는 모든 답을 담지 못해요.</p>`
  }
  if (noOverlap) return `<h3>3위까지 겹친 섬은 0곳</h3><p>${scope}확인된 이름 ${top}개가 전부 달라요. ${depth}위까지 보면 ${size}곳으로 답 ${rows.length}개를 담을 수 있어요.</p>`
  return `<h3>우리 조건으로 ${nf(count)}가지 조합</h3>
    <p>${scope}${shortDate(week)} 추천을 ${depth}위까지 살펴봤어요. 답 ${rows.length}개를 담으려면 적어도 ${size}곳이 필요해요.</p>`
}


const span=(lo,hi)=>lo===hi?String(lo):lo+'~'+hi
const dots=(all,seen)=>`<span aria-hidden="true" class="tr-dots">${Array.from({length:all},(_,i)=>i<seen?'<i></i>':'<i class="tr-miss"></i>').join('')}</span>`

// This is a separate counterfactual, always at exactly the same rank boundary.
export function difference(found,weeks=[]) {
  const lead=weeklyLead(found,weeks)
  const pop=popularity(found,!!lead)
  if (!lead) return pop
  const {prior,pair,title,extra,depth}=lead
  const count=found.rows.length+prior.rows.length
  const range=pair.carry?
    `지난주 ${prior.depth}위까지 보고 만든 표 ${nf(prior.count)}가지 모두, 이번 주 ${depth}위 안의 추천 ${found.rows.length}개 중 ${pair.carry.max}개만 담아요.`:
    `두 주 모두 ${depth}위까지 봤어요. 지난주 ${prior.size}칸 투표 ${nf(prior.count)}가지 중 이번에도 AI 답 ${found.rows.length}개를 모두 담는 건 없어요.`
  const options=new Set([...prior.places,...found.places].map(p=>p.id))
  const added=extra.map(name=>esc(travelName(name))).join(', ')
  const bonus=options.size<=62?`<button type="button" class="tr-quick" data-tr-join>${ink('add')} ${extra.length===1?added+' 추가해 ':''}두 주 함께 투표하기</button>`:''
  return `<details class="tr-diff tr-flash">
    <summary>지난주와 비교하기 ${ink('down')}</summary>
    <p><strong>${esc(title)}</strong></p>
    <p>${range}</p>${rankNote(found,{depth})}
    ${pair.carry?'':lostAnswer(found,prior)}
    <p>지금 후보에 <strong>${added}</strong> 추가. 두 주의 답 ${count}개를 모두 담아요.</p>
    ${sources(prior.week,found.week)}
    ${bonus}${pop}
  </details>`
}

function popularity(found,inline=false) {
  if (found.paired) return ''
  const data=comparePopularity(found)
  if (!data || !data.maxMissed) return ''
  const {total,complete,cutoff,example,missed,absent,minMissed,maxMissed}=data
  const n=found.rows.length
  const best=n-minMissed
  const other=example.map(id=>found.places.find(item=>item.id===id))
  const bar=(label,items,m)=>`<div class="tr-bar"><p>${label} ${dots(n,m)} <b>${m}/${n}</b></p>
    <span>${names(items)}</span></div>`
  const note=inline?'':rankNote(found)
  const wrap=(title,detail)=>inline?`<div class="tr-pop"><strong>${title}</strong>${detail}</div>`:
    `<details class="tr-diff tr-freq"><summary>${title} ${ink('down')}</summary>${note}${detail}</details>`
  if (!minMissed) return wrap(`${found.depth}위까지 자주 나온 순서로 고르면?`,`
    <p>같은 횟수로 나온 섬까지 따지면 ${nf(total)}가지 조합 중 ${nf(complete)}가지만 답 ${n}개를 모두 담아요. 나머지는 최대 ${maxMissed}개를 놓쳐요.</p>
    ${bar('모두 담기는 예시',other,best)}${stampDate(found.week)}
  `)
  return wrap(`${found.depth}위 안에서 빈도순이면 AI ${span(minMissed,maxMissed)}곳이 빠져요`,`
    <p>${found.depth}위까지 나온 섬 ${new Set(found.rows.flatMap(row=>row.stops.filter(s=>s.rank<=found.depth).map(s=>s.id))).size}곳 중에서 가장 자주 나온 ${found.size}곳만 고르면 어떨까요?</p>
    ${bar('우리 후보',found.picks,n)}
    ${bar('횟수순 예시',other,best)}
    <p>이 예시에서는 ${missed.map(esc).join(', ')} 답이 빠져요.</p>
    <p>최소 ${cutoff}번 나온 섬만 들어가요.${total>1?' 동점까지 따지면 '+nf(total)+'가지, 모든 답을 담는 건 '+nf(complete)+'가지예요.':''}${absent.length && total>1?' '+absent.map(esc).join(', ')+' 답은 매번 빠져요.':''}</p>
    ${stampDate(found.week)}
  `)
}

function slotOptions(found,slot) {
  const {choices,service,source,index,place}=slot
  const popular=comparePopularity(found)
  const missed=popular?.absent.includes(source) && popular.total>1
  const others=found.picks.filter(p=>p.id!==place.id)
  const title=others.length<=3?names(others):'다른 '+others.length+'곳'
  return `<div class="tr-options">
    <strong>${found.choice.pin?'이 섬을 남기면 좋은 이유':'한 번 나왔는데 왜 골랐을까요?'}</strong>
    <p>우리 후보 중 ${esc(service)}의 ${found.depth}위 안에 든 섬은 ${candidateName(place)} 한 곳이에요.</p>
    ${missed?`<p>자주 나온 ${found.size}곳만 뽑으면 동점까지 ${nf(popular.total)}가지 모두 ${esc(service)}의 답이 빠져요.</p>`:''}
    ${choices.length?`<h4>${index+1}번만 바꾸기</h4>
      <p>한 곳을 고정해 다시 뽑아도 ${title} 번호가 그대로인 섬만 보여요. ${found.missing.length?'조건에 맞는 ':''}AI 답 ${found.rows.length}개가 모두 남아요.</p>
      <div class="tr-switches">${choices.map(s=>`<button data-tr-swap="${esc(s.id)}"><span>${s.rank}위</span> ${esc(travelName(s.name))}${ink('right')}</button>`).join('')}</div>`:''}
  </div>`
}
export function why(found,place,slot=null) {
  const {week,depth,paired}=found
  const overlap=place.hits.filter(row=>row.stops.some(s=>s.id!==place.id && found.ids.includes(s.id) && s.rank<=depth)).length
  const rows=place.hits.map(row=>{
    const s=row.stops.find(s=>s.id===place.id)
    return `<li><span>${paired?shortDate(row.period)+' ':''}${esc(row.service)}</span><strong>${s.rank}위</strong></li>`
  }).join('')
  return `<div class="tr-why">
    ${slot?slotOptions(found,slot):''}
    <strong>${candidateName(place)} 추천 근거</strong>
    <p>${depth}위 안에 이 섬이 나온 답은 ${place.hits.length}개예요.</p><ul>${rows}</ul>
    ${overlap?`<p>이 중 ${overlap}개 답에는 우리 후보가 여럿 있어요. 같은 답은 한 번만 세요.</p>`:''}
    ${rankNote(found,{rows:place.hits})}
    ${!paired && found.mandatory.includes(place.id) && found.choice.pin!==place.id?`<p>${conditions(found)}${depth}위 안에서 섬 ${found.size}곳으로 AI 답 ${found.rows.length}개를 담는 ${nf(found.count)}가지 조합에 모두 들어가요.</p>`:''}
    ${savedOrder(found,place)}
    ${paired?sources(paired.prior.week,week):stampDate(week)}
  </div>`
}
function protectedBy(week,ids,depth) {
  return week.rows.filter(r=>r.stops.some(s=>s.rank<=depth && ids.includes(s.id)))
}
function matchingWeeks(found,weeks) {
  const before=previousWeek(found,weeks)
  if (!before) return {prior:null,pair:null}
  const choice=nextChoice(before,found.choice)
  if (!choice || choice.local!==found.choice.local) return {prior:null,pair:null}
  const prior=slate(before,choice)
  return {prior,pair:bridgeWeeks(found,prior)}
}
function lostAnswer(found,prior) {
  const [row]=alwaysMissing(found,prior)
  if (!row) return ''
  const old=prior.rows.find(r=>r.service===row.service)
  const fell=old?.stops.find(s=>s.rank<=prior.depth && prior.ids.includes(s.id) &&
    row.stops.some(t=>t.id===s.id && t.rank>found.depth))
  const now=fell && row.stops.find(s=>s.id===fell.id)
  const impact=fell && oneAnswerChange(found,prior,row.service,fell.id)
  const clue=impact && impact.included>0 && !impact.possible?
    `<p>지난주 ${nf(prior.count)}가지 중 ${candidateName(fell)} 포함은 ${nf(impact.included)}가지예요.
    이번에도 이 답에 ${candidateName(fell)}만 다시 넣어 본다면? 그래도 모두 담는 조합은 0개예요. 다른 AI의 추천도 빠지거든요.</p>`:''
  return `<p>지난주 ${nf(prior.count)}가지 모두 이번 <strong>${esc(row.service)}</strong> 추천에서 ${found.depth}위 안의 섬을 하나도 담지 못해요.${fell?
    ` 이 답에서 ${nameLink(prior.week,fell)} 순위가 ${fell.rank}위에서 ${now.rank}위로 밀려 ${found.depth}위 밖으로 나갔어요.`:''}</p>${clue}`
}
function carryNews(found,prior,pair) {
  const {min,max,all}=pair.carry
  const n=found.rows.length
  const s=prior.count===1?'지난주 투표':`지난주 표 ${nf(prior.count)}가지${min===max?' 모두':''}`
  const h=min===n?'이번 주 답도 모두 담아요':
    `이번엔 ${n}개 답 중 ${span(min,max)}개${max<n?'만':''}`
  return `<h3>${s}<br>${h}</h3>
    <p>${shortDate(prior.week)} 추천 ${prior.depth}위 안에서 ${prior.size}곳으로 줄였던 투표예요.
    같은 섬을 ${shortDate(found.week)} 추천 ${pair.depth}위 안에서 다시 찾았어요.${min!==max?' 모든 답을 담는 건 '+nf(all)+'가지예요.':''}</p>`
}
function alternative(found,prior,pair) {
  const short=shorterBallot(found,prior,pair)
  if (!short) return ''
  const list=[...found.places,...prior.places]
  const added=short.ids.filter(id=>!found.ids.includes(id)).map(id=>list.find(p=>p.id===id))
  const gone=found.picks.filter(p=>!short.ids.includes(p.id))
  return `<p><strong>${short.depth}위까지 보고 다시 고르면 ${short.size}곳</strong></p>
    <p>${gone.length?names(gone)+' 대신 ':''}${names(added)}${added.length?' 추가. ':''}두 주의 답을 모두 담아요.</p>
    <button class="tr-bridge tr-compact" data-tr-both="short">${ink('right')} ${short.size}곳으로 줄여 투표하기</button>`
}
function jointNews(found,prior,pair) {
  const {week,size,rows}=found
  const depth=pair.depth ?? found.depth
  const same=protectedBy(found,prior.ids,depth)
  const n=rows.length+prior.rows.length
  const extra=pair.add.map(id=>prior.places.find(item=>item.id===id))
  const all=found.size+extra.length
  const intro=pair.carry?carryNews(found,prior,pair):`<h3>지난주 ${nf(prior.count)}가지 중<br>이번에도 통하는 건 ${nf(pair.overlap)}가지</h3>
    <p>두 주 모두 ${depth}위까지 봤어요. AI마다 한 곳씩 담도록 섬 ${size}곳을 고르는 방법이 ${shortDate(prior.week)}엔 ${nf(prior.count)}가지, ${shortDate(week)}엔 ${nf(found.count)}가지였어요.</p>`
  const buckets=oldCoverage(found,prior)
  const details=buckets?.filter(Boolean).length>1?`<details class="tr-breakdown">
    <summary>지난주 ${nf(prior.count)}가지가 담은 답의 수 ${ink('down')}</summary>
    <p>${shortDate(week)} 추천 ${depth}위 안의 답 ${rows.length}개 중 몇 개를 담는지 세어 봤어요.</p>
    ${buckets.map((amount,n)=>amount?`<p>${dots(rows.length,n)} ${n}개를 담는 표 <b>${nf(amount)}가지</b></p>`:'').join('')}
  </details>`:''
  const union=new Set([...found.places,...prior.places].map(p=>p.id))
  return `<div class="tr-weekly">
    ${intro}
    ${rankNote(found,{depth})}
    <div class="tr-past">
      <b>${shortDate(prior.week)}의 첫 후보 그대로라면</b>
      <p>${names(prior.picks)}</p>
      <p>${shortDate(prior.week)} ${dots(prior.rows.length,prior.rows.length)} ${prior.rows.length}개 답</p>
      <p>${shortDate(week)} ${dots(rows.length,same.length)} ${same.length}개 답</p>
    </div>
    ${pair.carry?'':!pair.overlap?lostAnswer(found,prior):''}${details}
    ${pair.carry?`<p>이제 두 주 모두 ${depth}위까지 보고 투표를 합쳐 볼게요.</p>`:''}
    ${pair.missed.length?`<p>${pair.carry?'':'반대로 '}이번 후보는 지난주의 ${pair.missed.map(esc).join(', ')} 답을 놓쳐요. 예를 들어 <strong>${names(extra)}</strong>${extra.length===1?' 한 곳':' '+extra.length+'곳'} 더하면 두 주의 답 ${n}개를 다 담아요.</p>`:`<p>이번 후보 그대로 두 주의 답 ${n}개를 다 담아요.</p>`}
    <p>${pair.carry?'두 주 모두 '+depth+'위 안에서 고르면':'두 주를 함께 보면'} 최소 ${pair.size}곳이 필요하고 그런 조합은 ${nf(pair.count)}가지예요.</p>
    ${sources(prior.week,week)}
    ${extra.length && union.size<=62?`<button class="tr-bridge" data-tr-both>${ink('add')} 두 주를 담은 ${all}곳으로 투표하기</button>${alternative(found,prior,pair)}`:''}
  </div>`
}
function crossTable(found,prior) {
  const changed=prior.choice.away || found.choice.away || prior.choice.pin!==found.choice.pin || prior.choice.skip.length!==found.choice.skip.length
  return `<div class="tr-compare">
    <h3>${found.choice.local?'국내 후보':'여행 후보'}가 어떻게 바뀌었을까?</h3>
    ${found.choice.only?'<p>고른 섬 중 각 주의 추천에 있는 곳만 비교해요. 지난주에는 '+prior.active.length+'곳이 있어요.</p>':
      changed?'<p>고정하거나 뺀 섬이 없는 주에는 그 조건을 보관해요. 다시 나오면 적용해요.</p>':''}
    ${[prior,found].map(r=>`<section>
      <div class="tr-history">${savedWeek(r,r.week,shortDate(r.week)+' 추천 '+r.rows.length+'개 답, 당시 순위')}</div>
      <p>${r.picks.map(s=>candidateLink(r.week,s)).join(', ')}</p>
      ${r.missing.length?`<p>포함한 답은 ${r.rows.map(row=>esc(row.service)).join(', ')}예요.</p>`:''}
      <p>${conditions(r)}${r.depth}위 안에서 ${r.size}곳으로 이 답을 모두 담는 방법은 ${nf(r.count)}가지예요.</p>
      ${stampDate(r.week)}</section>`).join('')}
    <button type="button" class="tr-text" data-tr-week="${prior.week.reference}">${shortDate(prior.week)} 후보로 직접 비교하기 ${ink('right')}</button>
  </div>`
}
function bothWeeks(found) {
  const {current,prior,pair,short,custom}=found.paired
  const {ids,depth}=found
  const total=current.rows.length+prior.rows.length
  const apart=separateRows(found.rows,depth,pair.size)
  return `<section class="tr-story">
    <div class="tr-print">두 주 함께</div>
    <h3>답 ${found.rows.length}개를 한 투표에</h3>
    ${ruleChange(found) || rankNote(found)}
    ${custom?`<p>두 주 모두 ${depth}위까지 봤어요. 지금 조건으로 섬이 남은 답은 ${total}개 중 ${found.rows.length}개예요.</p>`:
      short?`<p>두 주 모두 ${depth}위까지 보고 가장 짧은 투표로 다시 골랐어요.</p>`:
      `<p>${shortDate(current.week)}의 후보 ${current.size}곳을 지키면서, 지난 답까지 담으려면 ${pair.add.length}곳을 더 넣어야 해요.</p>`}
    ${[prior,current].map(r=>`<section><h3>${shortDate(r.week)} 추천</h3><ul class="tr-trace">
      ${r.rows.map(row=>{
        const hit=row.stops.filter(s=>s.rank<=depth && ids.includes(s.id)).sort((a,b)=>a.rank-b.rank)[0]
        if (!hit) return `<li><span>${esc(row.service)}</span><strong>후보 없음</strong><span>제외</span></li>`
        return `<li><span>${esc(row.service)}</span><strong>${candidateLink(r.week,hit)}</strong><span>${hit.rank}위</span></li>`
      }).join('')}</ul>${stampDate(r.week)}</section>`).join('')}
    <p>${conditions(found)}같은 질문에서 ${depth}위까지 확인된 이름을 비교했어요. ${custom?'지금 조건에서 남은 답을 담는':'두 주를 모두 담는'} 최소 조합은 ${pair.size}곳씩 ${nf(pair.count)}가지예요.</p>
    ${apart.length?`<details class="tr-method tr-apart"><summary>왜 최소 ${pair.size}곳일까요? ${ink('down')}</summary>
      <p>아래 답끼리는 ${depth}위 안에 같은 섬이 하나도 없어요. 한 곳씩 골라도 벌써 ${pair.size}곳이에요.</p>
      ${apart.map(row=>`<h4>${shortDate(row.period)} ${esc(row.service)}</h4>
        <p>${row.stops.map(s=>nameLink(row.period,s)).join(', ')}</p>`).join('')}
      ${sources(prior.week,current.week)}
    </details>`:''}
    <details class="tr-method"><summary>두 주에 나온 섬과 원문 ${ink('down')}</summary>
      ${[prior,current].map(r=>`<h3>${shortDate(r.week)} 기본 후보</h3>${traceTable(r)}`).join('')}
    </details>
  </section>`
}
function areaStory(found,weeks) {
  const {week,choice,paired}=found
  if (paired || choice.drive || choice.pin || choice.skip.length || choice.only || choice.away) return ''
  const prior=previousWeek(found,weeks)
  if (!prior) return ''
  const pair=answersByPlace([prior,week],domestic)
  if (!pair) return ''
  const group=g=>`<div>
    <b>${g.label}</b>
    <strong>${g.local}<small> / ${g.known}칸</small></strong>
    <div class="tr-stamps" aria-hidden="true">${g.rows.map(r=>r.items.map(s=>
       s?`<i class="${s.local?'tr-korea':''}"></i>`:'<i class="tr-unknown">?</i>').join('')).join('')}</div>
    <span>${10-g.known?'미확인 '+(10-g.known)+'칸':'10칸 모두 확인'}</span>
  </div>`
  const options=pair[0].rows[1].items.filter(s=>s?.local && crossing(s.name))
  const one=options[0]
  const name=one && crossing(one.name)
  const advice=one?`<p>${shortDate(week)} 구글 AI 개요 ${one.rank}위 <strong>${esc(name.name)}</strong>.
    ${linkOut(name.url,name.via+ink('out'),'data-tr-road')} 길로 차를 타고 갈 수 있어요.</p>
    <button class="tr-onward" type="button" data-tr-by-car="${esc(one.id)}">${esc(name.name)} 넣고 차로 갈 섬 보기 ${ink('right')}</button>`:''
  return `<section class="tr-address">
    <h3>같은 구글인데, 국내 섬은 몇 번 나왔을까?</h3>
    <p>${linkOut(questionPages.island,'“'+esc(week.question)+'”'+ink('out'),'data-tr-source')}</p>
    <p>${shortDate(prior)}와 ${shortDate(week)}의 1~5위예요. 같은 섬도 두 주에 나오면 두 번 세요. 빈칸과 중복 순위는 뺐어요.</p>
    <div class="tr-papers">${pair.map(group).join('')}</div>
    ${advice}
    <details class="tr-areas"><summary>두 주의 이름과 순위 확인 ${ink('down')}</summary>
      ${[prior,week].map((w,i)=>`<div class="tr-week-proof">
        ${pair.map(g=>`<h4>${esc(g.rows[i].service)}</h4>
          <ol>${g.rows[i].items.map((s,j)=>`<li>${j+1}위 ${s?nameLink(w,s):'미확인'}${s?.local?' (국내)':''}</li>`).join('')}</ol>`).join('')}
        ${stampDate(w)}</div>`).join('')}
      <p>빈 순위는 분모에서 뺐어요. 국내 목록에 없는 이름을 모두 해외로 분류하진 않아요. 색칠한 칸은 국내, 물음표는 빈 순위예요.</p>
    </details>
    ${sources(prior,week)}
  </section>`
}

export function evidence(found,weeks) {
  if (found.paired) return bothWeeks(found)
  const {week,depth,noOverlap,rows,top,count,fixed}=found
  const pinned=found.picks.find(p=>p.id===found.choice.pin)
  const first=pinned?Math.min(...pinned.hits.flatMap(r=>r.stops.filter(s=>s.id===pinned.id).map(s=>s.rank))):0
  const three=found.steps.find(s=>s.limit===3)
  const gap=first>3?`<p>고정한 섬은 ${first}위부터 나와서 3위 안에서는 고를 수 없어요.</p>`:
    three?.size===rows.length && noOverlap && fixed.length && count>1 && depth>3?
    `<p>3위 안에서 확인한 이름 ${top}개는 하나도 안 겹쳐요. 답 ${rows.length}개를 담으려면 ${rows.length}곳이 필요해요.</p>`:''
  const {prior,pair}=matchingWeeks(found,weeks)
  const changed=!previousWeek(found,weeks) && weeks.some(w=>w.question===week.question && Date.parse(week.week)-Date.parse(w.week)===7*86400000)
  return `<section class="tr-story">
    <div class="tr-print">${shortDate(week)} 섬 소식</div>
    ${areaStory(found,weeks)}
    ${changed?'<p>측정 방식이 바뀌어 지난주 순위와 비교하거나 두 주를 합치지 않았어요.</p>':''}
    ${pair?jointNews(found,prior,pair):''}
    <div class="tr-finding">${publishedDiscovery(found)}${gap}${ruleChange(found) || rankNote(found)}${stampDate(week)}</div>
    <details class="tr-method"><summary>AI ${found.rows.length}곳의 답과 계산 과정 ${ink('down')}</summary>
      ${traceTable(found)}
    </details>
    ${prior?crossTable(found,prior):found.choice.only && previousWeek(found,weeks)?
      '<p>지난주 추천에는 고른 섬이 없어 이번 주 투표만 보여 드려요.</p>':''}
  </section>`
}
