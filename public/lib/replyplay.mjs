import {esc} from './article.mjs'
import {stationName} from './rail.mjs'
import {branchName,breakPrefix} from './roundtrip.mjs'
import {brandLink,source,storeMap} from './coffeeview.mjs'
import {replyBoard,replyHash,readReply} from './replytime.mjs'

const minute=60000
const left=(seconds)=>String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0')
const clock=t=>new Date(t+9*3600000).toISOString().slice(11,19)
const until=(session,item)=>session.start+item.wait*minute
const digits=(session,item,now)=>Math.max(0,Math.ceil((until(session,item)-now)/1000))
const waitPath=breakPrefix+'wait/'

export function replyRoute(data,hash,now) {
  if (!hash.startsWith(waitPath)) return
  const parts=hash.split('/pick/')
  const decoded=readReply(data,parts[0],now)
  if (!decoded || parts.length>2 || (parts.length===2 && !/^[01]$/.test(parts[1]))) return null
  const id=parts.length===1?null:Number(parts[1])
  const item=id===null?decoded.options.find(o=>o.wait>0):decoded.options[id]
  if (!item?.wait) return null
  return {...decoded,hash:parts[0],id}
}

// A deadline belongs to the first copy, never to the tab which opens the link.
export function replyController({open,$,root,emit,startWalk,savedPlaces}) {
  let interval,session,outgoing,busy=false
  function stop() {
    clearInterval(interval)
    session=null
  }
  function page(hash) {
    const link=new URL(root,location.href)
    link.hash=hash
    link.search=''
    return link.href
  }
  function update() {
    const area=$('.rt-live')
    if (!area || !$('#cf-dialog[open]')) {stop();return}
    const now=Date.now()
    const {options,start}=session
    let count=0
    for (const node of area.querySelectorAll('[data-count]')) {
      const item=options[Number(node.dataset.count)]
      const seconds=now<start?0:digits(session,item,now)
      if (seconds>0) count++
      const value=seconds?left(seconds):'마감'
      const counter=node.querySelector('output')
      if (counter.textContent!==value) counter.textContent=value
      node.classList.toggle('rt-done',!seconds)
      const select=node.querySelector('button')
      if (select) select.disabled=!seconds || busy
    }
    const any=count>0
    const heading=area.querySelector('[data-rt=available]')
    const result=count?'지금 '+count+'곳 가능':'모두 마감'
    if (heading && heading.textContent!==result) heading.textContent=result
    const copy=area.querySelector('[data-rt=copy]')
    if (copy) copy.disabled=!any || busy
    const note=area.querySelector('[data-rt=limit]')
    note.textContent=now<start?'기기 시각을 확인해 주세요.':any?
      (session.id===null?'시간이 지나면 그 카페는 고를 수 없어요.':'시간 안에 출발해야 해요.'):'시간이 지났어요. 새로 남은 시간을 확인하세요.'
    if (!any) clearInterval(interval)
  }
  function show(data,request,mode) {
    stop()
    session={...request,mode,data}
    const {plan,options,start,id}=session
    const sender=mode==='make',answer=mode==='answer'
    const name=stationName(plan.station)
    const deadline=start?clock(start+plan.minutes*minute):''
    const preview=sender && !start && plan.minutes>2
    const different=options.some(o=>o.exit!==plan.exit)
    const rows=options.map((item,i)=>{
      if (answer && id!==i) return ''
      const label=sender?'':answer?'남은 시간으로 출발':'이걸로 답장 복사'
      return `<div data-count="${i}" class="rt-choice${!item.wait?' rt-done':''}">
        <div><b>${esc(item.exit)}번 출구</b> ${brandLink(item.brand)}<small>${esc(item.shop[1]||item.shop[2])} / 왕복 ${item.need}분</small></div>
        <output aria-live="off">${start?left(digits(session,item,Date.now())):item.wait?item.wait+'분':'마감'}</output>
        ${label?`<button type="button" data-rt="${answer?'go':'choose'}" data-item="${i}" class="cf-main">${label}</button>`:''}
        ${answer?storeMap(item,'지도에서 확인'):''}</div>`
    }).join('')
    open(answer?'친구가 골랐어요':sender?'얼마나 기다릴 수 있을까?':'커피 뭐 마실래?',`
      <div class="rt-live" data-mode="${mode}">
        <p class="rt-deadline">${name} <b>${start?'약속 '+deadline+' (한국 시간)':'약속까지 '+plan.minutes+'분'}</b></p>
        ${sender?'':'<b data-rt="available" role="status"></b>'}
        ${different?'<div class="rt-depart">각 출구에서 왕복, 출구 간 이동 제외</div>':''}
        ${rows}
        <div class="rt-actions">
        ${preview?'<button type="button" data-rt="preview" aria-pressed="false">답장이 2분 뒤에 오면?</button>':''}
        <p data-rt="limit">${start?'':options.some(x=>x.wait===0)?'바로 출발할 곳은 답장으로 고를 수 없어요.':'복사하면 시간이 줄기 시작해요.'}</p>
        ${sender?'<button type="button" class="cf-main" data-rt="copy">'+(start?'같은 링크 다시 복사':'친구에게 보낼 링크 복사')+'</button>':''}
        </div>
        <div data-rt="status" role="status"></div>
        ${sender?`<button type="button" data-rt="keep">다음에도 ${name} ${esc(plan.exit)}번? 출구 저장</button>`:''}
        <small>${answer?'선택한 출구에서 출발해 같은 곳으로 돌아와요.':sender?'복사한 링크는 직접 보내 주세요.':'복사한 답장을 대화방에 직접 보내 주세요.'}
          주문 ${plan.order}분과 여유 ${plan.spare}분 포함. 실제 대기와 영업은 따로 확인하세요.</small>
        ${source(data)}
      </div>`)
    if (start) {interval=setInterval(update,250);update()}
  }
  async function press(button) {
    if (!session || busy || button.disabled) return
    const {rt,item:idx}=button.dataset
    const {data,plan,options,store}=session
    const now=Date.now()
    const item=options[Number(idx)]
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
    if (rt!=='copy' && (!item || now<session.start || now>=until(session,item))) {update();return}
    if (rt==='go') {
      startWalk({...plan,exit:item.exit},item,session.start,now)
      return
    }
    if (rt==='copy' && !session.start) {
      // Messages show whole seconds. A reply must arrive before that second.
      const stamped=Math.floor(now/1000)*1000
      const hash=replyHash(data,plan,stamped,store,session.fixed)
      if (!hash) { $('[data-rt=status]').textContent='자료를 다시 확인해 주세요.';return }
      $('[data-rt=preview]')?.remove()
      session.start=stamped
      session.hash=hash
      outgoing={hash,start:stamped}
      $('.rt-deadline b').textContent='약속 '+clock(now+plan.minutes*minute)+' (한국 시간)'
      button.textContent='같은 링크 다시 복사'
      interval=setInterval(update,500)
    }
    const active=session
    const limit=clock(session.start+plan.minutes*minute)
    const station=stationName(plan.station)
    const available=options.filter(o=>digits(session,o,now)>0)
    const lines=rt==='copy'?
      [station+'에서 커피 사 올게. '+(available.length>1?'어디로 할까?':'여기 어때?'),...available.map(o=>
        o.exit+'번 '+branchName(o)+' / '+clock(until(session,o))+' 전까지 답장'), options.some(o=>o.exit!==plan.exit)?'출구 간 이동은 별도야. 링크에서 남은 시간을 확인해 줘.':'링크에서 남은 시간을 확인해 줘.',page(session.hash)]:
      [station+' '+item.exit+'번에서 보자! '+branchName(item)+' 부탁해.',clock(until(session,item))+' 전까지 출발할 수 있을 때만 사 와 줘.',page(session.hash+'/pick/'+idx)]
    if (rt==='copy' && lines.length===3) {update();return}
    lines.splice(-1,0,'약속 '+limit+' (한국 시간) / 추천 출처: GenRank.com '+data.week)
    const message=lines.join('\n')
    busy=true
    update()
    try {
      await navigator.clipboard.writeText(message)
      emit(rt==='copy'?'ask_copy':'ask_reply')
      if (active!==session) return
      if (rt==='choose') button.textContent=item.exit+'번 답장 복사됨'
      $('[data-rt=status]').textContent=rt==='copy'?'복사했어요. 친구에게 붙여 넣어 주세요.':'답장을 복사했어요. 대화방에 붙여 넣으세요.'
    } catch {
      if (active!==session) return
      const field=document.createElement('textarea')
      field.readOnly=true
      field.rows=5
      field.value=message
      field.setAttribute('aria-label','직접 복사할 내용')
      $('[data-rt=status]').replaceChildren('아래 내용을 직접 복사해 주세요.',field)
      field.focus()
      field.select()
      emit('ask_manual')
    } finally {
      busy=false
      if (active===session) {
        update()
        $('[data-rt=status]')?.scrollIntoView({block:'nearest'})
      }
    }
  }
  return {press,stop,
    ask(data,plan,store,fixed=false) {
      const {options}=replyBoard(data,plan,store,fixed)
      if (!options.some(x=>x.wait>0)) return
      const continuing=outgoing && replyHash(data,plan,outgoing.start,store,fixed)===outgoing.hash &&
        options.some(item=>digits(outgoing,item,Date.now())>0)
      show(data,{plan,options,id:null,store,fixed,...(continuing?outgoing:{})},'make')
      emit('ask')
    },
    receive(data,s) {
      show(data,s,s.id===null?'choose':'answer')
      emit(s.id===null?'ask_receive':'ask_return')
    }}
}
