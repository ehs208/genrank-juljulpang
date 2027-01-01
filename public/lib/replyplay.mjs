import {esc} from './article.mjs'
import {stationName} from './rail.mjs'
import {branchName,chainName,breakPrefix} from './roundtrip.mjs'
import {brandLink,source,storeMap} from './coffeeview.mjs'
import {replyBoard,questionHash,offerHash,readReply,localReply} from './replytime.mjs'
import {questionSource} from './replyview.mjs'

const minute=60000
const copyLabel='이걸로 답장 복사'
const left=(seconds)=>String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0')
const clock=t=>new Date(t+9*3600000).toISOString().slice(11,19)
const until=(session,item)=>session.start+item.wait*minute
// The recipient needs time to reply. A walk agreed on earlier can start
// at the last possible instant, with no extra minute or second added.
const canDepart=(s,item,now)=>now>=s.start && now<=until(s,item)
const digits=(session,item,now)=>Math.max(0,Math.ceil((until(session,item)-now)/1000))
const waitPath=breakPrefix+'wait/'

export function replyRoute(data,hash,now) {
  if (!hash.startsWith(waitPath)) return
  const parts=hash.split('/pick/')
  const decoded=readReply(data,parts[0],now)
  if (!decoded || parts.length>2 || (parts.length===2 && !/^[01]$/.test(parts[1]))) return null
  const id=parts.length===1?null:Number(parts[1])
  if (decoded.offer && id!==0) return null
  // Older one-shop counterproposals have the same address as pick 0 of a
  // fixed question with a manually chosen branch. Only that shop is certain.
  if (!decoded.paired && decoded.fixed && decoded.store!=null && id===0) decoded.options=decoded.options.slice(0,1)
  const item=id===null?decoded.options.find(o=>o.wait>0):decoded.options[id]
  if (!item?.wait) return null
  return {...decoded,hash:parts[0],id}
}

// Keep the invitation on this history entry. Neither a reload nor a second
// copy creates a new meeting. A fresh visit has no such entry.
export function sentReply(data,now) {
  const saved=history.state?.coffeeSent
  if (!saved || saved.page!==location.hash) return
  const request=readReply(data,saved.hash,now)
  if (!request) return
  return {...request,hash:saved.hash,id:null}
}

function writeSent(value) {
  try { history.replaceState({...history.state,coffeeSent:value},'') } catch {}
}

// Only the original choices can be answered directly. A different exit or
// store needs a separate agreement, with the very same meeting deadline.
function atMeetingExit(s,now) {
  const local=localReply(s.data,s,now)
  if (!local) return []
  const {same,pick,rows}=local
  const atHome=row=>s.options.some(o=>o.exit===row.exit && o.store===row.store)
  const alternatives=[]
  const answer=s.id!==null
  const original=s.options[s.id??0]
  if (answer && original.exit===s.plan.exit && same?.fits) return []
  if (!answer && rows.some(row=>row.fits && atHome(row))) {
    // After the first shop closes, the sender can propose the new local
    // pick separately. Never change the choices on the recipient's link.
    if (!s.hash || s.mode==='choose' || canDepart(s,original,now) || !pick || atHome(pick)) return []
  }
  const other=answer?same:rows.find(row=>row.fits && s.options.some(o=>o.store===row.store && o.exit!==row.exit))
  if (other?.fits) alternatives.push({row:other,reason:'같은 지점, 출구 변경'})
  if (pick && (!answer || !other?.fits) && pick.store!==other?.store) {
    const branch=(answer?[original]:s.options).some(o=>o.brand.index===pick.brand.index && o.store!==pick.store)
    alternatives.push({row:pick,reason:atHome(pick)?'처음 제안한 다른 곳':branch?'같은 브랜드, 다른 지점':'새 매장 제안'})
  }
  return alternatives
}

function updateLocal(area,s,now,busy) {
  const box=area.querySelector('[data-local]')
  if (!box || !s.start) return false
  const choices=atMeetingExit(s,now).filter(({row})=>s.mode!=='choose' || now<until(s,row))
  const exit=esc(s.plan.exit)+'번'
  const id=choices.map(({row})=>row.store).join(',') || (now<s.start?'early':'none')
  const original=s.options[s.id??0]
  const changed=original.exit!==s.plan.exit
  const stillOpen=s.options.some(o=>o.exit===s.plan.exit && canDepart(s,o,now))
  const visible=now>=s.start && now<s.start+s.plan.minutes*minute && (choices.length || (s.mode!=='choose' && (changed || !stillOpen)))
  box.hidden=!visible
  if (!visible) {box.dataset.local='';box.replaceChildren();return false}
  if (box.dataset.local!==id) {
    box.dataset.local=id
    const same=changed && localReply(s.data,s,now)?.same
    const reason=changed && !same?'이 지점까지 확인된 길이 없어요.':
      changed && !same.fits?'같은 지점은 왕복 '+same.need+'분이라 늦어요.':''
    const title=`<strong>${s.mode==='choose'?'커피 사 올 사람이 ':''}${exit} 출구에 있다면</strong>`
    box.innerHTML=title+(reason?' <small>'+reason+'</small>':'')+(choices.length?choices.map(({row,reason})=>{
      const label=esc(branchName(row))
      const second=s.mode!=='choose' && replyBoard(s.data,s.plan,row.store,true).options[1]
      const extra=second?`<small data-extra="${until(s,second)}">${esc(branchName(second))}도 함께 질문</small>`:''
      return `<div class="rt-local-choice" data-shop="${row.store}">
        <div>${reason} <b data-cutoff></b></div>
        <div>${brandLink(row.brand)} ${esc(row.shop[1]||row.shop[2])} / 왕복 ${row.need}분, 편도 ${row.metres}m</div>
        <div class="rt-agree">
        ${s.mode==='choose'?'':`<button type="button" data-rt="local-walk" aria-label="${exit} ${label}로 합의했다면 길 보기">합의했다면 길 보기</button>`}
        <button type="button" data-rt="local-copy" aria-label="${exit} ${label} ${s.mode==='choose'?'새 제안':'새 질문'} 복사">${s.mode==='choose'?esc(chainName(row.brand.name))+' 새 제안 복사':'새 질문 복사'}</button>
        </div>${extra}</div>`
    }).join('')+'<small>만날 출구와 매장을 먼저 확인하세요.</small>':
      `<small>${exit}에서 다녀올 시간이 부족해요.</small>`)
  }
  for (const {row} of choices) {
    const node=box.querySelector('[data-shop="'+row.store+'"]')
    const seconds=digits(s,row,now)
    const label=seconds?'출발까지 '+left(seconds):'바로 출발'
    const cutoff=node.querySelector('[data-cutoff]')
    if (cutoff.textContent!==label) cutoff.textContent=label
    const extra=node.querySelector('[data-extra]')
    if (extra) extra.hidden=!seconds || now>=Number(extra.dataset.extra)
    node.querySelector('[data-rt=local-copy]').disabled=busy || !seconds
  }
  return choices.length>0
}

function watchMarkup(data,s) {
  const different=s.options.some(x=>x.exit!==s.plan.exit)
  const end=clock(s.start+s.plan.minutes*minute)
  return `<section class="rt-sent" aria-labelledby="rt-heading">
    <p>${stationName(s.plan.station)} 약속 <b>${end}</b> (한국 시간)</p>
    <h1 id="rt-heading" tabindex="-1">답장이 오면 길을 고르세요</h1>
    <p class="rt-caption">${different?'각 출구에서 출발해요. 출구 간 이동은 별도예요.':'같은 출구로 돌아오는 시간까지 포함했어요.'}</p>
    <div class="rt-departures">
      ${s.options.map((o,i)=>`<button type="button" data-cf="sent-route" data-item="${i}" aria-haspopup="dialog">
        <span class="rt-place"><strong>${esc(o.exit)}번 ${esc(chainName(o.brand.name))}</strong>
        <small>${esc(o.shop[1]||o.shop[2])} / 왕복 ${o.need}분</small></span>
        <span class="rt-until"><small>출발까지</small><output aria-live="off"></output></span>
      </button>`).join('')}
    </div>
    <div data-local hidden></div><div data-local-status role="status"></div>
    <button type="button" class="cf-main" data-cf="ask" aria-haspopup="dialog">처음 질문 다시 보기</button>
    <button type="button" data-cf="new-plan">새 약속 계산하기</button>
    ${source(data)}
  </section>`
}

// A deadline belongs to the first copy, never to the tab which opens the link.
export function replyController({open,$,root,emit,startWalk,savedPlaces,openRoute,setScope}) {
  let interval,session,outgoing,busy=false
  let watching,selected,localWalk
  function reset() {
    if (!outgoing) return
    clearInterval(watching)
    outgoing=selected=null
    $('.rt-sent')?.remove()
    writeSent(null)
  }
  function canLeave(s,item,now=Date.now()) {
    const known=s && ((s===localWalk && item===s.row) || (s===outgoing && s.options.includes(item)))
    return known && canDepart(s,item,now)
  }
  function updateRoute(s,row,now) {
    const counter=$('[data-sent-left]')
    if (!counter) return
    const can=canLeave(s,row,now)
    const seconds=digits(s,row,now)
    const text=!can?'출발 시간이 지났어요.':seconds?'출발까지 '+left(seconds)+' 남았어요.':'바로 출발'
    if (counter.textContent!==text) counter.textContent=text
    $('[data-cf=route-start]').disabled=!can
  }
  function tick() {
    const now=Date.now()
    if (localWalk) updateRoute(localWalk,localWalk.row,now)
    const area=$('.rt-sent')
    if (!outgoing || !area) return
    let canAsk=false,canGo=false
    for (const node of area.querySelectorAll('[data-cf=sent-route]')) {
      const item=outgoing.options[Number(node.dataset.item)]
      const time=now<outgoing.start?0:digits(outgoing,item,now)
      node.disabled=!canLeave(outgoing,item,now)
      if (time) canAsk=true
      if (!node.disabled) canGo=true
      const counter=node.querySelector('output')
      const value=time?left(time):node.disabled?'마감':'바로 출발'
      if (counter.textContent!==value) counter.textContent=value
      node.querySelector('.rt-until small').hidden=!time
      if (item===selected && !localWalk) updateRoute(outgoing,item,now)
    }
    const title=now>=outgoing.end?'약속이 끝났어요':now<outgoing.start?'기기 시각을 확인하세요':canAsk?'답장이 오면 길을 고르세요':
      canGo?'지금 바로 출발만 가능해요':'처음 제안은 마감됐어요'
    const heading=$('#rt-heading')
    if (heading.textContent!==title) heading.textContent=title
    area.querySelector('[data-cf=ask]').hidden=!canAsk
    const local=updateLocal(area,outgoing,now,busy)
    expireCopy(area.querySelector('[data-local-status]'),now)
    if (!canGo && !local && now>=outgoing.end) clearInterval(watching)
  }
  function watch(data,request) {
    if (outgoing?.hash===request.hash) return
    reset()
    outgoing={...request,data,id:null,end:request.start+request.plan.minutes*minute}
    writeSent({page:location.hash,hash:request.hash})
    $('.cf-setup').insertAdjacentHTML('beforebegin',watchMarkup(data,outgoing))
    $('.rt-sent').after($('#tr-check'))
    watching=setInterval(tick,250)
    tick()
  }
  function stop() {
    clearInterval(interval)
    session=localWalk=null
  }
  function page(hash) {
    const link=new URL(root,location.href)
    link.hash=hash
    link.search=''
    return link.href
  }
  function update() {
    if (localWalk) {tick();return}
    const area=$('.rt-live')
    if (!area || !$('#cf-dialog[open]')) {stop();return}
    const now=Date.now()
    const {options,start}=session
    const answering=session.mode==='answer'
    const canReply=o=>now>=start && now<until(session,o)
    const departures=answering?options.filter(o=>canDepart(session,o,now)).length:0
    const any=answering?canDepart(session,options[session.id],now):options.some(canReply)
    for (const node of area.querySelectorAll('[data-count]')) {
      const item=options[Number(node.dataset.count)]
      const seconds=now<start?0:digits(session,item,now)
      const available=answering?any:canReply(item)
      const value=seconds?left(seconds):available?'바로 출발':'마감'
      const counter=node.querySelector('output')
      if (counter.textContent!==value) counter.textContent=value
      node.classList.toggle('rt-done',!available)
      const copied=node.querySelector('[data-rt=choose]')
      if (!available && copied && copied.textContent!==copyLabel) copied.textContent=copyLabel
      for (const select of node.querySelectorAll('button')) select.disabled=!available || busy
    }
    const local=updateLocal(area,session,now,busy)
    const heading=area.querySelector('[data-rt=available]')
    const rescue=area.querySelector('[data-rt=rescue]')
    const other=!any && rescue && options.find(canReply)
    if (rescue) {
      rescue.hidden=!other
      if (other) {
        const value=left(digits(session,other,now))
        const counter=rescue.querySelector('output')
        if (counter.textContent!==value) counter.textContent=value
        rescue.querySelector('button').disabled=busy
      }
    }
    if (heading) {
      const count=options.filter(canReply).length
      const result=answering?(session.single?'':'고른 ')+chainName(options[session.id].brand.name)+(any?' 출발 가능':' 마감'):
        count?'지금 답장 가능 '+count+'곳':'처음 제안 마감'
      if (heading.textContent!==result) heading.textContent=result
      const detail=area.querySelector('[data-rt=departures]')
      if (detail) {
        const summary='처음 '+options.length+'곳 중 '+departures+'곳 출발 가능'
        if (detail.textContent!==summary) detail.textContent=summary
      }
    }
    for (const copy of area.querySelectorAll('.rt-actions button')) copy.disabled=!any || busy
    const status=area.querySelector('[data-rt=status]')
    if (status?.dataset.until && Number(status.dataset.until)<=now) {
      delete status.dataset.until
      status.textContent=any?'시간이 지난 카페가 있어요. 다시 선택하세요.':''
    }
    const note=area.querySelector('[data-rt=limit]')
    note.textContent=now<start?'기기 시각을 확인해 주세요.':other?'약속 시각은 그대로예요. 남은 곳만 다시 물어보세요.':any?
      (session.id===null?'시간이 지나면 그 카페는 고를 수 없어요.':'시간 안에 출발해야 해요.'):'처음 마감은 바뀌지 않아요.'
    const copyHint=area.querySelector('[data-copy-hint]')
    if (copyHint) copyHint.hidden=!any
    if (!any && !other && !local && now>=start) {
      note.textContent=session.mode==='make' && !session.hash?'마감됐어요. 창을 닫고 남은 시간을 다시 정하세요.':
        '마감됐어요. 창을 닫고 새 약속 계산하기를 누르세요.'
      // An unchosen alternative at its cutoff cannot receive a new reply.
      if (departures) {
        const last=options.find(o=>canDepart(session,o,now))
        note.textContent=last.exit+'번 '+branchName(last)+'에서 만나기로 미리 합의했다면 바로 출발하세요. 새 답장은 마감됐어요.'
        return
      }
      clearInterval(interval)
      const remaining=start+session.plan.minutes*minute-now
      if (remaining>0) interval=setTimeout(update,remaining)
      else $('#cf-dialog-name').textContent='약속이 끝났어요'
    }
  }
  function show(data,request,mode) {
    stop()
    session={...request,mode,data}
    const {plan,options,start,id}=session
    const sender=mode==='make',answer=mode==='answer'
    const single=answer && !session.paired && session.fixed && session.store!=null && id===0
    session.single=single
    const name=stationName(plan.station)
    const deadline=start?clock(start+plan.minutes*minute):''
    const preview=sender && !start && plan.minutes>2
    const different=options.some(o=>o.exit!==plan.exit)
    const canShare=typeof navigator.share==='function'
    const adjustable=sender && !session.hash
    const scope=adjustable?`<div class="rt-scope" role="group" aria-label="질문에 담을 출구">
      <button type="button" data-rt="scope" data-fixed="true" aria-pressed="${session.fixed}">${esc(plan.exit)}번에서만</button>
      <button type="button" data-rt="scope" data-fixed="false" aria-pressed="${!session.fixed}">다른 출구도</button>
    </div>`:''
    const fromExit=adjustable?'둘째는 다른 브랜드 중 왕복이 가장 짧아요. ':''
    const linkNote='질문 링크에 출구 범위와 마감이 남아요. 주소창의 링크는 계산 조건만 담아요.'
    const post=(label,key,index='')=>{
      const direct=canShare && key!=='go'
      const attr=index===''?'':` data-item="${index}"`
      const name=index===''?'':` id="rt-action-${index}" aria-labelledby="rt-action-${index} rt-store-${index}"`
      return `<div class="rt-post">
        <button type="button" data-rt="${key}"${attr}${name} class="cf-main">${label}</button>
        ${direct?`<button type="button" data-rt="app"${attr} aria-label="${key==='copy'?'질문':esc(options[index].exit)+'번 '+esc(branchName(options[index]))+' 답장'} 공유하기">공유</button>`:''}
      </div>`
    }
    const other=answer && options.find((o,i)=>i!==id && o.wait>0)
    const rows=options.map((item,i)=>{
      if (answer && id!==i) return ''
      const label=sender?'':answer?item.exit+'번에서 출발':copyLabel
      return `<div data-count="${i}" class="rt-choice${!item.wait?' rt-done':''}">
        <div><b>${esc(item.exit)}번 출구</b> ${brandLink(item.brand)}<small>${esc(item.shop[1]||item.shop[2])} / 왕복 ${item.need}분, 편도 ${item.metres}m</small></div>
        <output aria-live="off">${start?left(digits(session,item,Date.now())):item.wait?item.wait+'분':'마감'}</output>
        ${label?'<span hidden id="rt-store-'+i+'">'+esc(item.exit)+'번 '+esc(branchName(item))+'</span>'+post(label,answer?'go':'choose',i):''}
        ${answer?storeMap(item,'지도에서 확인'):''}</div>`
    }).join('')
    open(session.offer?'친구가 새로 제안했어요':single?'친구가 보낸 지점':answer?'친구가 골랐어요':sender?'얼마나 기다릴 수 있을까?':'커피 뭐 마실래?',`
      <div class="rt-live" data-mode="${mode}">
        <div class="rt-settings">
        <p class="rt-deadline">${name} <b>${start?'약속 '+deadline+' (한국 시간)':'약속까지 '+plan.minutes+'분'}</b></p>
        ${scope}
        </div>
        ${sender?'':'<b data-rt="available" role="status"></b>'}
        ${answer && !single?'<span data-rt="departures"></span>':''}
        ${different?`<div class="rt-depart">${fromExit} 출구 간 이동 제외</div>`:
          !adjustable && session.fixed?`<div class="rt-depart">${esc(plan.exit)}번 출구 고정</div>`:''}
        ${rows}
        <div data-local hidden></div>
        ${other?`<div data-rt="rescue" hidden>
          <strong>${esc(other.exit)}번 ${esc(chainName(other.brand.name))}</strong>
          <output aria-live="off"></output>
          <button type="button" class="cf-main" data-rt="retry">${esc(other.exit)}번으로 다시 물어볼 링크 복사</button>
        </div>`:''}
        <div class="rt-actions">
        ${preview?'<button type="button" data-rt="preview" aria-pressed="false">답장이 2분 뒤에 오면?</button>':''}
        <p data-rt="limit">${start?'':options.some(x=>x.wait===0)?'바로 출발할 곳은 답장으로 고를 수 없어요.':(canShare?'복사나 공유를 누르면 시간이 줄어요.':'복사할 때부터 답장 시간을 재요.')}</p>
        ${sender?post(start && session.hash?'같은 링크 다시 복사':canShare?'질문 링크 복사':'친구에게 보낼 링크 복사','copy'):''}
        </div>
        <div data-rt="status" role="status"></div>
        ${adjustable?'<small class="rt-link-note">'+linkNote+'</small>':''}
        ${sender?`<button type="button" data-rt="keep">다음에도 ${name} ${esc(plan.exit)}번? 출구 저장</button>`:''}
        <small>${answer?'선택한 출구에서 출발해 같은 곳으로 돌아와요.':sender?'<span data-copy-hint>복사한 링크는 직접 보내 주세요.</span>':'<span data-copy-hint>복사한 답장을 대화방에 직접 보내 주세요.</span>'}
          주문 ${plan.order}분과 여유 ${plan.spare}분 포함. 실제 대기와 영업은 따로 확인하세요.</small>
        ${questionSource(data,'AI 답 '+data.rows.length+'개 비교')}
      </div>`)
    if (sender && matchMedia('(max-height:480px) and (min-width:540px)').matches) {
      const keep=$('[data-rt=keep]')
      keep.setAttribute('aria-label',keep.textContent)
      keep.textContent='출구 저장'
      $('#cf-dialog-name').after(keep)
    }
    if (start) {interval=setInterval(update,250);update()}
    else if (!options.some(o=>o.wait>0)) {
      for (const b of $('.rt-actions').querySelectorAll('button')) b.disabled=true
      $('[data-rt=limit]').textContent='이 출구에서는 답장을 기다릴 시간이 없어요.'
    }
  }
  function expireCopy(status,now) {
    if (status?.dataset.until && now>=Number(status.dataset.until)) {
      delete status.dataset.until
      status.textContent=''
    }
  }
  function markCopy(button=null,label='') {
    for (const b of $('#cf-dialog').querySelectorAll('[data-rt=choose]'))
      b.textContent=b===button?label:copyLabel
  }
  function manualCopy(status,message) {
    const field=document.createElement('textarea')
    field.readOnly=true
    field.rows=5
    field.value=message
    field.setAttribute('aria-label','직접 복사할 내용')
    status.replaceChildren('아래 내용을 직접 복사해 주세요.',field)
    field.focus()
    field.select()
    emit('ask_manual')
  }
  async function propose(button) {
    const sent=button.closest('.rt-sent')
    const s=sent?outgoing:session
    const now=Date.now()
    if (!s || !s.start || now<s.start) return
    const store=Number(button.closest('[data-shop]').dataset.shop)
    const entry=atMeetingExit(s,now).find(o=>o.row.store===store)
    if (!entry) {tick();if (session) update();return}
    const {row}=entry
    if (button.dataset.rt==='local-walk' && s.mode!=='choose') {
      selected=null
      clearInterval(interval)
      localWalk={...s,row,fixed:true}
      openRoute(row,0,localWalk)
      interval=setInterval(tick,250)
      return
    }
    if (now>=until(s,row)) {tick();if (session) update();return}
    const {data,plan,start}=s
    // A new question can have a second shop. A counterproposal cannot.
    const counter=s.mode==='choose'
    const hash=counter?offerHash(data,plan,start,store):questionHash(data,plan,start,store,true)
    if (!hash) return
    const available=counter?[row]:replyBoard(data,plan,store,true).options.filter(o=>until(s,o)>now)
    const status=sent?sent.querySelector('[data-local-status]'):$('[data-rt=status]')
    const message=[
      stationName(plan.station)+' '+plan.exit+'번에서 만나자. '+(counter?'다른 길을 제안할게. 괜찮으면 사 와 줘.':'새로 물어볼게.'),
      ...available.map(o=>branchName(o)+' / 왕복 '+o.need+'분, '+clock(until(s,o))+(counter?'까지 출발':' 전까지 답장')),
      '주문 '+plan.order+'분으로 계산했어. 영업과 대기 줄은 따로 확인해야 해.',
      '약속 '+clock(start+plan.minutes*minute)+' (한국 시간) / 추천 출처: GenRank.com '+data.week,
      '공유 그림은 예시야. 위 지점을 봐 줘.',
      page(hash+(counter?'/pick/0':''))
    ].join('\n')
    status.replaceChildren()
    const cutoff=Math.min(...available.map(o=>until(s,o)))
    status.dataset.until=String(cutoff)
    busy=true
    try {
      await navigator.clipboard.writeText(message)
      if (status.isConnected) markCopy()
      if (Date.now()<cutoff) status.textContent='새 링크를 복사했어요. 처음 약속 시각은 그대로예요.'
    } catch {
      if (Date.now()<cutoff && status.isConnected) manualCopy(status,message)
    } finally {
      busy=false
      if (!counter && status.isConnected && Date.now()<cutoff) {
        const reopen=document.createElement('button')
        reopen.type='button'
        reopen.dataset.rt='reopen'
        reopen.textContent='새 질문 다시 보기'
        reopen.onclick=()=>{
          const request=readReply(data,hash,Date.now())
          if (request) show(data,{...request,id:null,hash},'make')
        }
        status.append(reopen)
      }
      if (status.isConnected) status.scrollIntoView({block:'nearest'})
    }
  }

  async function press(button) {
    if (busy || button.disabled || button.dataset.rt==='reopen') return
    if (button.closest('[data-local]')) {
      await propose(button)
      return
    }
    if (!session) return
    const {item:idx}=button.dataset
    const retry=button.dataset.rt==='retry'
    const share=button.dataset.rt==='app'
    const rt=share?(idx===undefined?'copy':'choose'):retry?'copy':button.dataset.rt
    const {data,plan,options,store}=session
    const now=Date.now()
    const item=options[Number(idx)]
    if (retry && (session.mode!=='answer' || now<session.start ||
        digits(session,options[session.id],now)>0 || !options.some(o=>digits(session,o,now)>0))) {update();return}
    if (!session.start && session.mode==='make' && (rt==='copy' || rt==='confirm')) {
      if (rt==='confirm') {
        session.estimatedAt=now
        $('[data-rt=status]').replaceChildren()
        $('[data-rt=copy]').focus()
        return
      }
      if (now-session.estimatedAt>=minute || now<session.estimatedAt) {
        const status=$('[data-rt=status]')
        status.innerHTML=`지금도 ${plan.minutes}분 남았나요?
          <button type="button" data-cf="adjust-time">남은 시간 바꾸기</button>
          <button type="button" data-rt="confirm">네, ${plan.minutes}분 남았어요</button>`
        status.querySelector('button').focus()
        return
      }
    }
    if (rt==='scope' && session.mode==='make' && !session.hash) {
      const fixed=button.dataset.fixed==='true'
      if (fixed===session.fixed) return
      const next=replyBoard(data,plan,store,fixed)
      if (!next.options.length) return
      setScope(fixed)
      show(data,{...session,fixed,options:next.options},'make')
      $('[data-rt=scope][aria-pressed=true]').focus({preventScroll:true})
      return
    }
    if (rt==='keep' && session.mode==='make') {
      stop()
      savedPlaces()
      return
    }
    if (rt==='preview' && !session.start) {
      const later=button.getAttribute('aria-pressed')!=='true'
      button.setAttribute('aria-pressed',String(later))
      button.textContent=later?'지금으로 돌아가기':'답장이 2분 뒤에 오면?'
      const live=$('.rt-live')
      for(const node of live.querySelectorAll('[data-count]')) {
        const option=options[Number(node.dataset.count)]
        const wait=option.wait-(later?2:0)
        node.querySelector('output').textContent=wait>0?wait+'분':'마감'
        node.classList.toggle('rt-done',wait<=0)
      }
      live.querySelector('[data-rt=limit]').textContent=later?'미리보기예요. 복사하면 지금부터 다시 계산해요.':'복사하는 순간부터 시간이 줄어요.'
      emit('ask_preview')
      return
    }
    if (rt==='go') {
      if (!item || !canDepart(session,item,now)) {update();return}
      startWalk({...plan,exit:item.exit},item,session.start,now,session.fixed)
      return
    }
    if (rt!=='copy' && (!item || now<session.start || now>=until(session,item))) {update();return}
    if (rt==='copy' && !session.hash) {
      // Messages show whole seconds. A reply must arrive before that second.
      const stamped=session.start ?? Math.floor(now/1000)*1000
      if (now<stamped || !options.some(o=>now<stamped+o.wait*minute)) {update();return}
      const hash=questionHash(data,plan,stamped,store,session.fixed)
      if (!hash) { $('[data-rt=status]').textContent='자료를 다시 확인해 주세요.';return }
      $('[data-rt=preview]')?.remove()
      const scope=$('.rt-scope')
      if (scope && session.fixed) {
        scope.className='rt-depart'
        scope.removeAttribute('role')
        scope.removeAttribute('aria-label')
        scope.textContent=plan.exit+'번 출구 고정'
      } else scope?.remove()
      session.start=stamped
      session.hash=hash
      watch(data,session)
      $('.rt-deadline b').textContent='약속 '+clock(stamped+plan.minutes*minute)+' (한국 시간)'
      $('[data-rt=copy]').textContent='같은 링크 다시 복사'
      clearInterval(interval)
      interval=setInterval(update,500)
    }
    const active=session
    const limit=clock(session.start+plan.minutes*minute)
    const station=stationName(plan.station)
    const available=options.filter(o=>digits(session,o,now)>0)
    const lines=rt==='copy'?
      [station+(session.fixed?' '+plan.exit+'번에서만 만나자. 커피 사 올게. ':'에서 커피 사 올게. ')+(available.length>1?'어디로 할까?':'여기 어때?'),...available.map(o=>
        o.exit+'번 '+branchName(o)+' / '+clock(until(session,o))+' 전까지 답장'), options.some(o=>o.exit!==plan.exit)?'출구 간 이동은 별도야. 링크에서 남은 시간을 확인해 줘.':'링크에서 남은 시간을 확인해 줘.',page(session.hash)]:
      [station+' '+item.exit+'번에서 보자! '+branchName(item)+' 부탁해.',clock(until(session,item))+'까지 출발할 수 있을 때만 사 와 줘.',page(session.hash+'/pick/'+idx)]
    if (rt==='copy' && (!available.length || now<session.start)) {update();return}
    lines.splice(-1,0,'주문 '+plan.order+'분으로 계산했어. 영업과 대기 줄은 따로 확인해야 해.','약속 '+limit+' (한국 시간) / 추천 출처: GenRank.com '+data.week,'공유 그림은 예시야. 위 지점을 봐 줘.')
    const message=lines.join('\n')
    const status=$('[data-rt=status]')
    status.replaceChildren()
    const cutoff=rt==='copy'?Math.min(...available.map(o=>until(active,o))):until(active,item)
    status.dataset.until=String(cutoff)
    const expired=()=>{
      if (Date.now()<cutoff && Date.now()>=active.start) return false
      status.textContent='마감된 카페가 있어요. 남은 곳을 확인하세요.'
      return true
    }
    busy=true
    update()
    try {
      if (share) {
        await navigator.share({text:message})
        emit(rt==='copy'?'ask_share':'reply_share')
        if (active===session && !expired()) status.textContent='공유 화면을 열었어요.'
        return
      }
      await navigator.clipboard.writeText(message)
      emit(retry?'ask_retry':rt==='copy'?'ask_copy':'ask_reply')
      if (active!==session || expired()) return
      if (rt==='choose') markCopy(button,item.exit+'번 답장 복사됨')
      $('[data-rt=status]').textContent=rt==='copy'?'복사했어요. 친구에게 붙여 넣어 주세요.':'답장을 복사했어요. 대화방에 붙여 넣으세요.'
    } catch (error) {
      if (active!==session || expired()) return
      if (share) {
        status.textContent=error?.name==='AbortError'?'공유를 취소했어요.':'공유를 열 수 없어요. 복사를 이용해 주세요.'
        return
      }
      manualCopy(status,message)
    } finally {
      busy=false
      if (active===session) {
        update()
        const sheet=status.closest('.rt-live[data-mode=make]')
        if (sheet && !status.querySelector('textarea') && matchMedia('(max-height:480px) and (min-width:540px)').matches) {
          sheet.querySelector('.rt-settings').after(status)
          sheet.closest('.cf-box').scrollTop=0
        } else status.scrollIntoView({block:'nearest'})
      }
    }
  }
  return {press,stop,reset,tick,watch,canLeave,
    refresh() {
      tick()
      if (session?.start && !localWalk) update()
    },
    route(index,openRoute) {
      const item=outgoing?.options[index]
      if (item && canLeave(outgoing,item)) {
        selected=item
        openRoute(item,0,outgoing)
      } else tick()
    },
    pending:()=>Boolean(outgoing && Date.now()<outgoing.end),
    ask(data,plan,store,fixed=false,estimatedAt=Date.now(),keepDeadline=false) {
      if (outgoing) {show(data,outgoing,'make');emit('ask');return}
      const {options}=replyBoard(data,plan,store,fixed)
      if (!options.some(x=>x.wait>0)) return
      // A comparison promoted to a real plan already has a deadline,
      // even before the first copy. Start its live preview at that origin.
      const start=keepDeadline?Math.floor(estimatedAt/1000)*1000:undefined
      show(data,{plan,options,id:null,store,fixed,estimatedAt,start},'make')
      emit('ask')
    },
    receive(data,s) {
      if (s.id!==null && Date.now()>=until(s,s.options[s.id]))
        emit(s.options.some(o=>digits(s,o,Date.now())>0)?'ask_other':'ask_late')
      show(data,s,s.id===null?'choose':'answer')
      emit(s.id===null?'ask_receive':'ask_return')
    }}
}
