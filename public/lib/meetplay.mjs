import {esc} from './article.mjs'
import {tripShell} from './tripview.mjs'
import {checkUpdate,showStatus} from './tripplay.mjs'
import {sample} from './coffeesample.mjs'
import {stationName,stations,stationIndex,ride} from './rail.mjs'
import {decide,exclude,coffeeWeek,delayLabel,shopTitle,spotName,meetHash,readMeeting,searchHash,readSearch,meetingText,clockText,departureMinutes,replyStart,changeHint,oppositeWait,meetingChoices} from './meet.mjs'
import {meetData,meetView,meetingHeading,newPlan,pickers,when,filters,boardScene,destination,follow,
  matches,stationRow,summaryText,nav,stopsByDelay} from './meetview.mjs'
import {choiceProof,alternatives,stamp,brandSource,sources,singleLoss,studyText} from './meetproof.mjs'
import {sign} from './metroart.mjs'
import {reached,action} from './usage.mjs'

const key='hsj.meeting.1'
const mirror=plan=>({...plan,a:plan.b,b:plan.a,gap:-plan.gap})
const plain=(id,body,cls='')=>`<button type="button" data-me="${id}" class="${cls}">${body}</button>`
const emit=k=>action('meet_'+k)
const readSaved=()=>{try {return localStorage.getItem(key)} catch {return null}}
const renewPlan=old=>{
  const {a,b,start,gap,near}=old
  return {a,b,start,gap,near,brand:'',skip:[]}
}
const quick=['강남','당산','종로3가','홍대입구','건대입구','잠실','공덕','서울역','신촌','사당'].map(stationIndex)
function fullscreen(host) {
  delete document.documentElement.dataset.invitation
  document.documentElement.dataset.tripReady=''
  document.dispatchEvent(new Event('game-ready'))
  host.querySelector('#trip-loading').hidden=true
}

export function mountMeeting() {
  const root=document.documentElement.dataset.site || location.pathname
  let host=document.getElementById('trip')
  const local=!host
  // Only the unbundled local server can bootstrap the dated example.
  if (!host && typeof __USAGE_ORIGIN__!=='string') {
    document.body.insertAdjacentHTML('afterbegin',tripShell(sample,null,root,null,{kind:'home',local:true}))
    host=document.getElementById('trip')
  }
  if (!host) return
  const $=selector=>host.querySelector(selector)
  const printed=$('#meet-data')
  if (!printed) {
    const target=new URL(root+location.hash,location.href)
    if (target.href!==location.href) location.replace(target)
    else {
      $('#tr-views').innerHTML=`<section class="me-page me-broken"><h1>지금은 약속을 확인할 수 없어요</h1>
        <p>친구가 보낸 글에서 역과 지점을 확인하세요. 이 주의 카페 자료는 열 수 없어요.</p>
        <a href="${esc(root)}">처음으로</a></section>`
      fullscreen(host)
    }
    return
  }
  let meta=JSON.parse(printed.dataset.meet)
  const book=()=>[meta.current,meta.previous||meta.archive].filter(Boolean)
  let data=meta.current,plan=newPlan(meta),result,received=false,changed=false
  let shown=location.href,frame=0,side,origin,late=1,offered
  const views=$('#tr-views'),news=$('#tr-news')
  const tell=text=>{news.textContent=text}
  let dialog
  const live=(text='')=>{
    const el=$('#me-msg'),past=data!==meta.current
    el.hidden=!text && !past
    el.textContent=text
    if (past) {
      el.append(' 원문은 최신 자료로 열려요.')
      el.insertAdjacentHTML('beforeend',plain('past','당시 순위 보기','me-link')+plain('renew','이번 주로 열기','me-link'))
    }
  }
  function savedState() {
    const have=!!readSaved()
    $('[data-me=saved]').hidden=!have && !result.pick
    $('[data-me=saved] span').textContent=have?'저장한 약속':'약속 저장'
  }
  const home='#trip/meet'
  const href=(hash=home)=>{
    const link=new URL(root,location.href)
    link.hash=hash
    return link.href
  }
  // Only explicit internal searches carry inputs. Fragments do not reach
  // the host. The short fragment opens the two-person planner.
  let searching=false
  function searchFor(next) {
    const token=searchHash(data,next)
    return data===meta.current && token===searchHash(data,newPlan(meta))?home:token
  }
  function followSearch() {
    if (meta.landing?.local) return
    const hash=searchFor(plan)
    $('#me-pick').toggleAttribute('data-search',!!(searching && hash!==home && !received))
    for (const link of views.querySelectorAll('a[data-me-search]')) link.hash=hash
    if (searching && !received && location.hash!==hash) {
      const url=new URL(location.href)
      url.hash=hash
      history.replaceState(null,'',url)
      shown=location.href
    }
  }
  function leaveLink() {
    if (history.state?.hsjRecall) history.replaceState(null,'',location.href)
    if (!location.hash || location.hash===home || searching) return
    history.pushState(null,'',href())
    shown=location.href
  }
  function showAll(feedback='') {
    cancelAnimationFrame(frame)
    dialog?.close()
    result=decide(data,plan)
    late=plan.gap<0?-1:1
    views.innerHTML=meetView(meta,data,plan,result)
    const status=$('#tr-check')
    if (!status.hidden) {
      const alert=$('[data-tr-check]')
      alert.hidden=false
      showStatus(alert,status.dataset.state)
    }
    dialog=$('#me-dialog')
    dialog.addEventListener('close',()=>{
      if (!dialog.open) {
        dialog.replaceChildren()
        if (origin?.isConnected) origin.focus({preventScroll:true})
        else if (origin?.dataset?.me==='letter') $('.me-actions [data-me=letter]')?.focus({preventScroll:true})
      }
    })
    dialog.addEventListener('click',e=>{
      if (e.target!==dialog) return
      const {left,right,top,bottom}=dialog.getBoundingClientRect()
      if (e.clientX<left || e.clientX>right || e.clientY<top || e.clientY>bottom) dialog.close()
    })
    savedState()
    live(feedback)
    tell(result.pick?summaryText(result.pick,plan):'조건에 맞는 지점이 없어요.')
    if (received) {
      views.querySelector('h1').textContent=plan.before?'친구가 바꾼 약속':'친구가 보낸 약속'
      const reply=$('#me-reply')
      reply.hidden=false
      const shift=Math.max(0,Math.min(10,45+plan.gap))
      const possible=shift>0
      views.querySelector('.me-title p').textContent=changeHint(data,plan) ||
        (plan.before===undefined?'내 출발을 바꿔 친구에게 답장해요.':'처음 정했던 곳과 비교하고 답장해요.')
      reply.innerHTML=`<span>내 출발은 <b>${stationName(plan.a)}${plan.start===undefined?'':' '+clockText(plan.start,Math.max(0,-plan.gap))}</b></span>`+
        (possible?plain('extra','나 '+shift+'분 더 늦어 '+sign('next')):'')
    }
    updateRange()
    followSearch()
  }
  function openLink() {
    const inputs=readSearch(location.hash,book())
    const offer=location.hash && readMeeting(location.hash,book())
    // A saved place is private to this browser, never an invitation.
    // A replacement or deletion in another tab invalidates this entry.
    const recalled=(!location.hash || location.hash===home) && history.state?.hsjRecall
    const saved=recalled && recalled===readSaved() && readMeeting(recalled,book())
    if (saved) {
      data=saved.data
      plan=saved.plan
      changed=true
      showAll('저장한 약속을 열었어요.')
    } else if (inputs) {
      searching=true
      data=inputs.data
      plan={...inputs.plan,brand:meta.landing?.focus || ''}
      showAll()
    } else if (offer) {
      data=offer.data
      plan=mirror(offer.plan)
      offered={station:offer.result.pick.station,store:offer.result.pick.store,url:location.href}
      received=true
      reached('meet_received')
      showAll(data!==meta.current?'지난주 자료로 받은 약속이에요.':'')
    } else {
      if (location.hash && location.hash!==home) {
        reached('meet_invalid')
        const div=document.createElement('section')
        div.className='me-page me-broken'
        div.innerHTML=`<h1>받은 장소를 확인할 수 없어요</h1>
          <p>주소가 잘렸거나 보관하는 두 주가 지났을 수 있어요. 친구가 보낸 글에서 역과 지점을 확인해 주세요.</p>
          <a href="${esc(root)}">새 약속 만들기</a>`
        views.replaceChildren(div)
        return false
      }
      showAll()
    }
    reached('meet_open')
    return true
  }
  const same=(a,b)=>a?.station===b?.station && a?.store===b?.store
  function updateRange() {
    const field=$('#me-delay')
    field.value=Math.abs(plan.gap)
    field.setAttribute('aria-valuetext',delayLabel(plan.gap))
    $('[data-me=earlier]').disabled=!plan.gap
    $('[data-me=later]').disabled=Math.abs(plan.gap)>=45
    field.dataset.side=late>0?'b':'a'
  }
  function updateMore() {
    $('#me-steps').innerHTML=stopsByDelay(data,plan,late,result)
    const old=[...views.querySelectorAll('#me-more details[open][data-me-panel]')].map(e=>e.dataset.mePanel)
    $('#me-more').innerHTML=follow(data,plan,result,data===meta.current?meta.previous:null)
    for (const id of old) $('#me-more [data-me-panel="'+id+'"]')?.setAttribute('open','')
    const source=$('[data-me-panel=source]')
    if (source.dataset.edition!==data.ref) {
      const expanded=source.open
      source.outerHTML=sources(data,meta)
      $('[data-me-panel=source]').open=expanded
    }
    $('#me-nav').innerHTML=nav(meta,data,result.pick)
    followSearch()
  }
  function updateReplyTime() {
    if (!offered || received) return
    $('#me-reply span').textContent=plan.start===undefined?'답장하기 전이에요.':
      '친구 '+clockText(plan.start,Math.max(0,plan.gap))+' 고정, 나 '+clockText(plan.start,Math.max(0,-plan.gap))
  }
  function editing(next) {
    if (!offered) return
    next.before={station:offered.station,store:offered.store}
    if (!received) return
    $('#me-reply').innerHTML=`<span></span><a href="${esc(offered.url)}">받은 약속 다시 열기</a>`
    emit('edit')
    received=false
    views.querySelector('h1').textContent='친구에게 보낼 새 약속'
    views.querySelector('.me-title p').textContent='새 장소와 시간은 주소로 답장해야 전달돼요.'
  }
  function price() {
    result=decide(data,plan)
    // A change of week can remove a chain from the candidate set.
    if (plan.before && !result.agreed) delete plan.before
    if (!offered) views.querySelector('.me-title h1').textContent=meetingHeading(meta,result)
  }
  function amend(next,kind,brief=false) {
    if (!next) return
    // A different brand is a different search page. Reloading it must not
    // bring the user back to the previous chain's empty result.
    if (kind==='coupon' && meta.landing?.focus && !offered && data===meta.current &&
        next.brand!==meta.landing.focus && (!next.brand || data.brands.some(b=>b.id===next.brand))) {
      const dest=next.brand?'brand/cafe/'+next.brand+'/':'question/cafe/'
      emit(kind)
      location.assign(new URL(root+dest+searchFor(next),location.href))
      return
    }
    if (!['stay','instead','answer'].includes(kind)) delete next.pin
    const prev=result.pick
    cancelAnimationFrame(frame)
    changed=true
    if (dialog.open) dialog.close()
    const timeEdit=['','extra','jump','delay','on_time','later'].includes(kind)
    editing(next)
    if (offered && timeEdit && plan.start!==undefined) next.start=replyStart(plan.start,plan.gap,next.gap)
    leaveLink()
    plan=next
    if (next.gap) late=Math.sign(next.gap)
    if (offered) updateReplyTime()
    price()
    const pick=result.pick
    live(data!==meta.current?'지난주 자료로 찾고 있어요.':'')
    if (kind==='station' || kind==='swap' || kind==='reset') $('#me-stops').innerHTML=pickers(plan)
    $('#me-when').innerHTML=when(plan,late)
    updateRange()
    $('#me-art').innerHTML=boardScene(result,plan)
    if (pick && prev && pick.station!==prev.station && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      for (const train of views.querySelectorAll('[data-car]:not([data-walk])')) train.animate?.([
        {transform:'translateX(-76px)'},{transform:'translateX(0)'}
      ],{duration:390,easing:'cubic-bezier(.18,.7,.32,1)'})
    }
    $('#me-options').innerHTML=filters(plan,result)
    $('#me-pick').innerHTML=destination(data,result,plan)
    savedState()
    if (brief) return
    updateMore()
    const focus={answer:'.me-actions [data-me=letter]',beyond:'.me-actions [data-me=letter]',instead:'[data-me=stay]',stay:'[data-me=stay]',move:'[data-me=move]',renew:'#me-delay',station:'[data-side="'+side+'"]',swap:'[data-me=swap]',skip:result.alternative && plan.skip.length<6?'[data-me=skip]':'[data-me=restore]',all_stops:'[data-me=skip]',undo:'[data-me=undo]',rain:'[data-me=near]',coupon:'[data-me=coupon]',on_time:'[data-me=zero]'}[kind]
    if (focus) ($(focus)||$('#me-delay')).focus({preventScroll:true})
    if (kind==='station' || kind==='rain' || kind==='coupon') window.scrollTo(0,0)
    if (kind) emit(kind)
    reached('meet_adjusted')
    emit(same(prev,pick)?'same_stop':'change_stop')
    if ((kind==='stay' || kind==='move') && oppositeWait(prev,pick)) {
      emit(prev.wait===pick.wait?'wait_swap':'wait_shift')
    }
    if (!pick) {emit('impossible');reached('meet_empty')}
    tell(pick?summaryText(pick,plan):'조건에 맞는 지점이 없어요.')
  }
  function reset() {
    leaveLink()
    data=meta.current
    plan=newPlan(meta)
    received=false
    offered=undefined
    showAll()
    window.scrollTo(0,0)
    emit('reset')
    tell('처음 출발 조건으로 돌아왔어요.')
  }
  function open(title,body,focus='[data-me=close]') {
    if (!dialog.open) origin=document.activeElement
    dialog.innerHTML=`<div class="me-dialog-head"><h2 id="me-label">${esc(title)}</h2>
      <button type="button" data-me="close" aria-label="닫기">${sign('close')}</button></div>
      <div class="me-dialog-body">${body}</div>`
    if (!dialog.open) dialog.showModal()
    dialog.scrollTop=0
    dialog.querySelector(focus)?.focus({preventScroll:true})
  }
  function chooseStation(which) {
    side=which
    const title=which==='a'?'내 출발역':'친구 출발역'
    open(title,`<div class="me-find">
      <input id="me-query" type="search" aria-label="역 이름" inputmode="search" autocomplete="off" placeholder="역 이름으로 검색">
      <p class="me-small">서울교통공사 1~8호선 운행 구간 ${stations.length}개 역</p></div>
      <div id="me-matches" class="me-rows"></div>`,'#me-query')
    const field=$('#me-query')
    const select=()=>{
      const typed=field.value.trim()
      const hits=matches(typed)
      $('#me-matches').innerHTML=!hits.length?`<p>이 구간에서 찾을 수 없어요. 역 이름만 입력하거나 다른 역을 골라주세요.</p>${plain('clear','전체 역 보기','me-outline')}`:
        (typed?'<h3>검색 결과 '+hits.length+'곳</h3>':'<h3>자주 쓰는 역</h3>'+quick.filter(i=>i>=0).map(stationRow).join('')+'<h3>전체 역</h3>')+hits.map(stationRow).join('')
      dialog.scrollTop=0
    }
    field.oninput=select
    field.onkeydown=e=>{
      if (e.isComposing || e.key!=='Enter' || !field.value.trim()) return
      e.preventDefault()
      const exact=stationIndex(field.value)
      const buttons=$('#me-matches').querySelectorAll('[data-me=choose]')
      if (exact>=0) $('#me-matches [data-i="'+exact+'"]')?.click()
      else if (buttons.length===1) buttons[0].click()
      else buttons[0]?.focus()
    }
    select()
    emit(which==='a'?'first':'second')
  }
  async function compareOrigins(el) {
    const area=el.querySelector('[role=status]')
    if (area.childElementCount || area.hasAttribute('aria-busy')) return
    const active=()=>el.isConnected && dialog.open && el.open
    const week=data,settings=plan
    const brand=singleLoss(week,settings,result.pick)?result.pick.brand.name:null
    area.setAttribute('aria-busy','true')
    area.textContent='출발역을 바꿔 가며 계산하고 있어요.'
    try {
      const {study}=await import('./meetstudy.mjs')
      if (!active()) return
      const report=await study(week,settings,active)
      if (report && active()) area.innerHTML=studyText(report,brand,{data:week,root,reverse:settings.gap<0})
    } catch {
      area.textContent='지금은 계산을 마치지 못했어요. 접었다 다시 열어 보세요.'
    } finally {area.removeAttribute('aria-busy')}
  }
  function coupon() {
    const items=data.brands.map(b=>{
      const info=decide(data,{...plan,brand:b.id,skip:[],pin:undefined})
      const c=info.pick
      const canTrade=c && oppositeWait(c,info.choice)
      return `<div class="me-brand-row"><button type="button" data-me="brand" data-b="${b.id}" aria-pressed="${b.id===plan.brand}" ${!c?'disabled':''}>
        <strong>${esc(b.name)}</strong>
        <span>${canTrade?c.at+'분 뒤, 두 지점 비교':c?stationName(c.station)+' 약 '+c.at+'분 뒤':b.index<0?'지점 자료 없음':'맞는 지점 없음'}</span></button>
        ${brandSource(b)}</div>`
    }).join('')
    open('어느 카페에서 볼까요?',`<p>쿠폰이 있으면 브랜드를 고르세요. 4~6위도 볼 수 있어요.</p>${stamp(data)}
      <div class="me-rows"><button type="button" data-me="brand" data-b="" aria-pressed="${!plan.brand}"><strong>추천 중 가장 빠른 곳</strong><span>AI별 3위 이내</span></button>${items}</div>
      <p class="me-small">${plan.skip.length?'브랜드를 바꾸면 뺀 지점을 다시 포함해요. ':''}쿠폰 사용과 영업은 매장에 확인하세요.</p>`)
    emit('brand')
  }
  function compose() {
    const p=result.pick
    if (!p) return
    const proposed=()=>meetingText(data,plan,result,href(meetHash(data,plan,p)))
    const phone=typeof navigator.share==='function'
    const relative=`시각을 비우면 ‘약 ${p.at}분 뒤’로 보내요.`
    open('친구에게 보낼 약속',`<div class="me-start"><label for="me-clock">먼저 나갈 시각 <small>선택</small></label>
      <input type="text" inputmode="numeric" autocomplete="off" enterkeyhint="done" placeholder="예 1830"
        aria-label="먼저 출발할 시각" aria-describedby="me-threshold" id="me-clock" value="${plan.start===undefined?'':clockText(plan.start)}">
      ${plain('clear-clock','지우기','me-link')}</div>
      <p id="me-threshold" class="me-small" role="status" hidden></p>
      <textarea id="me-letter" aria-label="친구에게 보낼 문구와 주소" readonly rows="7"></textarea>
      <div class="me-share">
        <button type="button" data-me="save" class="me-outline" aria-describedby="me-retention">${sign('save')} 저장</button>
        ${plain('copy',sign('copy')+' 문구 복사',phone?'me-outline':'me-primary')}
        ${phone?plain('share',sign('send')+' 공유','me-primary'):''}
      </div>
      <div id="me-overwrite" hidden>
        <p role="status"></p>
        ${plain('cancel-save','취소','me-outline')}
        ${plain('confirm-save','바꿔 저장','me-primary')}
      </div>
      <a class="me-preview" data-me-link="inspect" target="_blank" rel="noopener noreferrer">친구가 볼 화면 열기 ${sign('go')}</a>
      <p id="me-status" role="status" class="me-small">${plan.start===undefined?relative:'운행과 영업은 따로 확인하세요.'}</p>
      <p class="me-small" id="me-retention">문구를 복사하면 두 출발역과 시각, 고른 지점이 담겨요. 약속은 이 기기에 한 건만 저장돼요. 이번 주와 지난주 약속만 열려요.</p>`)
    const letter=$('#me-letter')
    const copy=$('[data-me=copy]')
    const copyLabel=copy.innerHTML
    const clock=$('#me-clock')
    const preview=$('.me-preview')
    const hint=$('#me-threshold')
    const actions=dialog.querySelectorAll('.me-share button')
    const sending=new Set()
    const save=$('[data-me=save]')
    const overwrite=$('#me-overwrite')
    const cancel=$('[data-me=cancel-save]')
    const confirm=$('[data-me=confirm-save]')
    let replacing
    const hideChoice=()=>{
      replacing=undefined
      overwrite.hidden=true
      $('.me-share').hidden=false
    }
    const changeTime=()=>{
      hideChoice()
      const time=departureMinutes(clock.value)
      const invalid=time===null
      for (const button of actions) button.disabled=invalid || sending.has(button)
      clock.setAttribute('aria-invalid',String(invalid))
      if (invalid) {
        hint.hidden=false
        hint.textContent='예를 들어 오후 6시 반은 1830으로 써요.'
        letter.value=''
        letter.placeholder='시각을 마저 쓰거나 지우면 보낼 문구가 나와요.'
        copy.innerHTML=copyLabel
        preview.removeAttribute('href')
        preview.setAttribute('aria-disabled','true')
        report.textContent='시각을 확인한 뒤 저장하거나 보내세요.'
        return
      }
      preview.removeAttribute('aria-disabled')
      plan={...plan}
      if (time===undefined) delete plan.start
      else plan.start=time
      changed=true
      editing(plan)
      leaveLink()
      updateReplyTime()
      price()
      $('#me-art').innerHTML=boardScene(result,plan)
      updateMore()
      updateLetter()
      $('#me-pick').innerHTML=destination(data,result,plan)
      $('#me-status').textContent=plan.start===undefined?relative:'예상 만남 '+clockText(plan.start,p.at)+', 운행과 영업은 확인하세요.'
      emit('clock')
    }
    clock.oninput=changeTime
    clock.onblur=()=>{
      const value=departureMinutes(clock.value)
      if (value===null) emit('clock_error')
      else clock.value=value===undefined?'':clockText(value)
    }
    clock.onkeydown=e=>{
      if (e.key==='Enter' && !e.isComposing) {
        e.preventDefault()
        if (departureMinutes(clock.value)===null) clock.select()
        else clock.blur()
      }
    }
    $('[data-me=clear-clock]').onclick=()=>{clock.value='';changeTime()}
    const updateLetter=()=>{
      letter.value=proposed()
      copy.innerHTML=copyLabel
      hint.textContent=changeHint(data,plan)
      hint.hidden=!hint.textContent
      preview.href=href(meetHash(data,plan,p))
    }
    updateLetter()
    const report=$('#me-status')
    const check=()=>letter.isConnected && dialog.open
    const send=async(share,button)=>{
      if (button.disabled || !letter.value) return
      sending.add(button)
      button.disabled=true
      const text=letter.value
      try {
        if (share) await navigator.share({text})
        else {
          copy.innerHTML=copyLabel
          await navigator.clipboard.writeText(text)
        }
        if (!check() || letter.value!==text || !overwrite.hidden) return
        if (!share) copy.textContent='복사했어요'
        report.textContent=share?'공유 화면을 열었어요.':'복사했어요. 대화방에 붙여 넣으세요.'
        emit(share?'share':'copy')
        reached('meet_sent')
      } catch(error) {
        if (!check() || letter.value!==text || !overwrite.hidden) return
        if (error?.name==='AbortError') {report.textContent='공유를 취소했어요.';emit('decline');return}
        letter.focus()
        letter.select()
        letter.setSelectionRange(0,text.length)
        report.textContent='위 글을 길게 눌러 복사하거나, 전체 선택 후 복사하세요.'
        emit('manual')
      } finally {
        sending.delete(button)
        button.disabled=!letter.value
      }
    }
    copy.onclick=e=>send(false,e.currentTarget)
    if (phone) $('[data-me=share]').onclick=e=>send(true,e.currentTarget)
    cancel.onclick=()=>{
      hideChoice()
      report.textContent='저장한 약속을 그대로 뒀어요.'
      save.focus()
    }
    function storePlan(expected) {
      if (!letter.value) return
      try {
        const hash=meetHash(data,plan,p)
        const old=localStorage.getItem(key)
        if (old && old!==hash && old!==expected) {
          const previous=readMeeting(old,book())
          const place=previous?shopTitle(previous.result.pick):'지난 약속'
          const time=previous?.plan.start===undefined?'':' '+clockText(previous.plan.start,previous.result.pick.at)
          replacing=old
          overwrite.querySelector('p').textContent=(expected?'저장된 약속이 바뀌었어요. ':'')+
            place+time+' 대신 지금 약속을 저장할까요?'
          $('.me-share').hidden=true
          overwrite.hidden=false
          cancel.focus()
          return
        }
        hideChoice()
        localStorage.setItem(key,hash)
        if (readSaved()!==hash) throw Error()
        report.textContent='이 기기에 저장했어요. 첫 화면의 저장한 약속에서 다시 열어요.'
        savedState()
        emit('save')
        reached('meet_saved')
      } catch {
        hideChoice()
        report.textContent='저장할 수 없어요. 위 문구를 복사해 두세요.'
        reached('storage_unavailable')
      }
      if (expected) save.focus()
    }
    save.onclick=()=>storePlan()
    confirm.onclick=()=>storePlan(replacing)
    emit('preview')
    reached('meet_reached')
  }
  function unchanged(expected) {
    if (readSaved()===expected) return true
    dialog.close()
    savedState()
    live('다른 창에서 약속을 바꿨어요. 저장한 약속을 다시 확인하세요.')
    return false
  }
  function saveHere(expected=null) {
    if (!result.pick || !unchanged(expected)) return
    try {
      const hash=meetHash(data,plan,result.pick)
      localStorage.setItem(key,hash)
      if (readSaved()!==hash) throw Error()
      savedState()
      tell('이 기기에 약속을 저장했어요. 다음 주에도 이 두 역으로 다시 찾을 수 있어요.')
      const saved=$('[data-me=saved] span')
      saved.textContent='저장했어요'
      setTimeout(()=>{if (saved.isConnected && saved.textContent==='저장했어요') savedState()},2100)
      emit('save')
      reached('meet_saved')
    } catch {
      live('저장할 수 없어요. 친구에게 보내기에서 문구를 복사해 두세요.')
      reached('storage_unavailable')
    }
  }
  function recall() {
    const saved=readSaved()
    const last=readMeeting(saved,book())
    const p=last?.result.pick
    open('저장한 약속',p?`<h3>${esc(shopTitle(p))}</h3>
      <p>${spotName(p)}에서 약 ${p.walk}m</p>
      <p>${stationName(last.plan.a)}과 ${stationName(last.plan.b)}, ${delayLabel(last.plan.gap)}.</p>
      ${last.plan.start===undefined?'':`<p>첫 출발 ${clockText(last.plan.start)}, 만날 시각 약 ${clockText(last.plan.start,p.at)}</p>`}
      ${stamp(last.data)}
      ${plain('recall','저장한 지점 열기','me-primary')}
      <p class="me-small">다시 찾으면 두 역과 출발 시각, 도보 조건만 남아요. 고른 브랜드와 제외한 지점은 초기화돼요.</p>
      ${plain('reuse',last.plan.brand?'브랜드 풀고 이번 주로 찾기':'이번 주 추천으로 다시 찾기','me-outline')}`:
      '<p>저장한 자료의 보관 기간이 지났거나 지점이 바뀌었어요.</p>')
    dialog.querySelector('.me-dialog-body').insertAdjacentHTML('beforeend',plain('forget','이 기기에서 지우기','me-link'))
    $('[data-me=forget]').onclick=()=>{
      if (!unchanged(saved)) return
      try {
        localStorage.removeItem(key)
        if (history.state?.hsjRecall) history.replaceState(null,'',location.href)
        savedState()
        dialog.close()
        live('저장한 약속을 지웠어요.')
        emit('forget')
      } catch { live('지금은 저장한 약속을 지울 수 없어요.') }
    }
    if (result.pick && saved!==meetHash(data,plan,result.pick)) {
      dialog.querySelector('.me-dialog-body').insertAdjacentHTML('beforeend',plain('replace','화면에 있는 약속으로 바꿔 저장','me-link'))
      $('[data-me=replace]').onclick=()=>{dialog.close();saveHere(saved)}
    }
    if (!last) return
    function load(renew) {
      if (!unchanged(saved)) return
      received=false
      data=renew?meta.current:last.data
      plan=renew?renewPlan(last.plan):last.plan
      offered=undefined
      changed=true
      searching=renew
      const target=href(renew?searchFor(plan):home)
      const state=renew?null:{hsjRecall:saved}
      const fromOtherPage=location.pathname!==new URL(target).pathname
      if (location.href===target) history.replaceState(state,'',target)
      else history.pushState(state,'',target)
      shown=location.href
      reached('meet_returned')
      emit('restore')
      if (fromOtherPage) { location.reload();return }
      showAll(renew?'두 출발역과 시간 차이를 이번 주에 적용했어요.':'저장한 약속을 열었어요.')
      window.scrollTo(0,0)
    }
    $('[data-me=recall]').onclick=()=>load(false)
    $('[data-me=reuse]').onclick=()=>load(true)
  }
  function replay() {
    const p=result.pick
    const button=$('[data-me=ride]')
    if (!p) return
    if (button.hasAttribute('data-running')) {
      cancelAnimationFrame(frame)
      $('#me-art').innerHTML=boardScene(result,plan)
      $('[data-me=ride]').focus({preventScroll:true})
      return
    }
    const start=performance.now(),duration=6200
    const tracks=[plan.a,plan.b].map((s,i)=>ride(s,p.station,p.minutes[i],Math.max(0,i?plan.gap:-plan.gap)))
    const labels=[...views.querySelectorAll('[data-position]')]
    const cars=[...views.querySelectorAll('[data-car]')]
    const legs=cars.map(car=>[...car.querySelectorAll('[data-step]')])
    const less=matchMedia('(prefers-reduced-motion: reduce)').matches
    button.dataset.running=''
    button.setAttribute('aria-label','재생 중지')
    function tick(now) {
      if (!button.isConnected) return
      const v=Math.max(0,Math.min((now-start)/duration,1))
      const t=Math.round(v*p.at*60)
      button.textContent=Math.floor(t/60)+'분 경과'
      for (const [i,events] of tracks.entries()) {
        const here=events.findLast(e=>t>=e.at)
        const gap=Math.max(0,i?plan.gap:-plan.gap)
        const progress=Math.max(0,Math.min((t-gap*60)/(p.minutes[i]*60),1))
        if (!less) {
          const distance=legs[i].length?34:169
          cars[i].setAttribute('transform','translate('+Math.round(-distance*(1-progress))+' 0)')
          for (const leg of legs[i]) {
            const angle=(Math.cos(progress*4*Math.PI)-1)*19*Number(leg.dataset.step)
            leg.setAttribute('transform','rotate('+angle+' 165 177)')
          }
        }
        const delay=Math.floor((t-events.at(-1).at)/60)
        const tag=here.stage==='도착'?(delay>0?delay+'분 대기':'도착'):here.stage==='통과'?stations[here.station]:here.stage
        labels[i].textContent=(i?'친구 ':'나 ')+tag
      }
      if (v<1) frame=requestAnimationFrame(tick)
      else {
        delete button.dataset.running
        button.setAttribute('aria-label','두 사람의 이동 과정 다시 재생')
        button.innerHTML=sign('play')+' 다시 보기'
        tell('약 '+p.at+'분 뒤 만나요. 둘의 차이는 '+p.wait+'분이에요.')
        emit('finish')
      }
    }
    emit('ride')
    frame=requestAnimationFrame(tick)
  }

  if (!openLink()) { fullscreen(host);window.addEventListener('hashchange',()=>location.reload());return }
  const eventReady=(fn,e)=>{if (e.target.id==='me-delay') fn(e.target)}
  let beforeDrag
  views.addEventListener('input',e=>eventReady(field=>{
    beforeDrag ||= result.pick || {}
    amend({...plan,gap:late*Number(field.value)},'',true)
  },e))
  views.addEventListener('change',e=>eventReady(field=>{
    updateMore()
    emit('delay')
    emit(same(beforeDrag,result.pick)?'same_stop':'change_stop')
    beforeDrag=null
    reached('meet_adjusted')
    if (result.pick) tell(summaryText(result.pick,plan))
  },e))
  views.addEventListener('toggle',event=>{
    const el=event.target
    if (el.open && el.dataset.mePanel && event.isTrusted) {
      emit(el.dataset.mePanel==='rain'?'list':el.dataset.mePanel)
      if (el.dataset.mePanel==='compare') reached('meet_compare')
      if (el.dataset.mePanel==='study') void compareOrigins(el)
    }
  },true)
  views.addEventListener('click',event=>{
    const link=event.target.closest('[data-me-link]')
    if (link && link.getAttribute('aria-disabled')!=='true') emit(link.dataset.meLink)
    const button=event.target.closest('button')
    if (!button || button.disabled) return
    if (button.hasAttribute('data-tr-check')) {
      $('#tr-check').scrollIntoView({block:'center'})
      $('#tr-check :is(a,button)')?.focus()
      return
    }
    const {me,side:which,i,b}=button.dataset
    switch(me) {
      case 'station': chooseStation(which);break
      case 'stay':
        if (result.choice && !result.pinned) {
          const {station,store}=result.choice
          amend({...plan,pin:{station,store}},'stay')
        }
        break
      case 'move': if (result.pinned) amend({...plan},'move');break
      case 'past': {
        const source=$('[data-me-panel=source]')
        source.open=true
        source.querySelector('summary').focus({preventScroll:true})
        source.scrollIntoView({block:'start'})
        break
      }
      case 'renew':
        data=meta.current
        amend(renewPlan(plan),'renew')
        live('출발역과 시간은 그대로 두고 이번 주 추천에서 다시 찾았어요.')
        break
      case 'choose': amend({...plan,[side]:Number(i),skip:[]},'station');break
      case 'clear': $('#me-query').value='';$('#me-query').oninput();$('#me-query').focus();break
      case 'swap': amend({...plan,a:plan.b,b:plan.a},'swap');break
      case 'jump': if (button.getAttribute('aria-pressed')!=='true') {
        amend({...plan,gap:Number(button.dataset.gap)},'jump')
        $('#me-steps button[aria-pressed=true]')?.focus({preventScroll:true})
        if ($('#me-art').getBoundingClientRect().top<0) $('#me-when').scrollIntoView({block:'start'})
      } break
      case 'extra': {
        const shift=Math.min(10,45+plan.gap)
        const next={...plan,gap:plan.gap-shift}
        amend(next,'extra')
        $('#me-delay').focus({preventScroll:true})
        break
      }
      case 'mine': case 'theirs': {
        const sign=me==='mine'?-1:1
        if (late!==sign || !plan.gap) {
          amend({...plan,gap:sign*(Math.abs(plan.gap)||15)},'delay')
          $('[data-me='+me+']').focus({preventScroll:true})
        }
        break
      }
      case 'zero': amend({...plan,gap:plan.gap?0:late*15},plan.gap?'on_time':'later');break
      case 'earlier': case 'later': amend({...plan,gap:late*(Math.abs(plan.gap)+(me==='later'?1:-1))},'delay');break
      case 'only-first':
        open('가장 많이 나온 1위는?',choiceProof(data,result,plan)+
          '<button type="button" data-me="leader" data-answers class="me-outline">AI별 추천으로 돌아가기</button>')
        emit('ranks')
        break
      case 'leader':
        if (button.hasAttribute('data-answers')) {
          open('AI별 추천 카페로 만나면?',alternatives(data,result,plan,meetingChoices(data,plan,result.pick)))
          emit('answers')
        } else open('가장 많이 나온 1위는?',choiceProof(data,result,plan))
        reached('meet_compare')
        emit('compare')
        break
      case 'answer': {
        const group=meetingChoices(data,plan,result.pick).groups[Number(button.dataset.answer)]
        if (!group) break
        const {station,store}=group.item
        if (same(result.pick,group.item)) {dialog.close();break}
        const next={...plan}
        if (same(result.fastest,group.item)) delete next.pin
        else next.pin={station,store}
        if (result.pick.station===station && result.pick.exit!==group.item.exit) emit('new_exit')
        amend(next,'answer')
        $('#me-pick').scrollIntoView({block:'nearest'})
        break
      }
      case 'instead': {
        const alternative=singleLoss(data,plan,result.pick)
        if (!alternative) break
        const {station,store}=alternative
        amend({...plan,pin:{station,store}},'instead')
        $('#me-art').scrollIntoView({block:'nearest'})
        break
      }
      case 'choose-first':
        emit('choose_first')
        amend({...plan,brand:result.first.brand.id},'coupon')
        break
      case 'beyond':
        if (result.beyond) amend({...plan,brand:result.beyond.brand.id},'beyond')
        break
      case 'best': amend({...plan,brand:''},'coupon');break
      case 'coupon': coupon();break
      case 'brand': amend({...plan,brand:b,skip:[]},'coupon');break
      case 'wide': case 'near': amend({...plan,near:!plan.near},'rain');break
      case 'loosen': amend(result.canWalk?{...plan,near:false}:{...plan,brand:'',skip:[]},result.canWalk?'rain':'coupon');break
      case 'skip': amend(exclude(plan,result.pick.store),'skip');break
      case 'undo': amend({...plan,skip:plan.skip.slice(0,-1)},'undo');break
      case 'restore': amend({...plan,skip:[]},'all_stops');break
      case 'letter': compose();break
      case 'saved': if (readSaved()) recall();else saveHere();break
      case 'ride': replay();break
      case 'reset': reset();break
      case 'close': dialog.close();break
    }
  })
  const navigate=()=>{if (location.href!==shown) location.reload()}
  window.addEventListener('hashchange',navigate)
  window.addEventListener('popstate',navigate)
  window.addEventListener('storage',e=>{if (e.key===key) savedState()})
  checkUpdate(host,meta,local && (board=>{
    if (changed || received || searching || dialog.open) return
    const fresh=meetData(board,null,root,{kind:'home',local:true})
    if (!fresh.current || !decide(fresh.current,newPlan(fresh)).pick) return
    meta=fresh
    data=meta.current
    plan=newPlan(meta)
    showAll()
  }),coffeeWeek)
  fullscreen(host)
}
