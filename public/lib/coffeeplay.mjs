import {surprises,questionSource,voteBasis,voteReach,offerLabel,homeDecision,decisionCard,decisionCutoff,decisionShortage} from './replyview.mjs'
import {replyController,replyRoute,sentReply} from './replyplay.mjs'
import {replyBoard,replyTarget,exitAtDelay,exitSchedule,orderWindows,orderImpact} from './replytime.mjs'
import {esc} from './article.mjs'
import {stations,stationIndex,stationName,linesAt} from './rail.mjs'
import {sample} from './coffeesample.mjs'
import {coffeeWeek} from './meet.mjs'
import {matches,meetData} from './meetview.mjs'
import {tripShell} from './tripview.mjs'
import {checkUpdate,readCoffeeUpdate} from './tripplay.mjs'
import {action,reached} from './usage.mjs'
import {sign} from './metroart.mjs'
import {street} from './street.mjs'
import {coffeePage,coffeeQuestion,cfResult,clockAction,cfDetails,cfTimes,compareWays,pairEditor,placeButtons,source,brandLink,branchLink,storeMap,directions,walkBasis} from './coffeeview.mjs'
import {chainName,placeName,availableExits,branchName,outAndBack,breakFor,homeBreak,validBreak,breakHash,readCoffeeLink,coffeeLink,readCoffeeChoice,saveCoffeeChoice,fallbackTrip,selectedCafe,revisitTime,
  beginWalk,readWalk,remaining,survey,furtherChoice,exitMessage,sharedStops,pairAt,pairMessage,pairedTrip} from './roundtrip.mjs'

const savedKey='hsj.exits.1',timerKey='hsj.return.1',scopeKey='hsj.return.exit.1'
// Keep the original timer readable by older clients. Match this preference
// only to its own walk, including when the home page opens in another tab.
const scopeOf=t=>[t.ref,t.start,t.end,t.store,t.plan.station,t.plan.exit].join('/')
const get=key=>{try {return localStorage.getItem(key)} catch {return null}}
const put=(key,val)=>{
  try {
    if (val==null) localStorage.removeItem(key)
    else localStorage.setItem(key,val)
    return true
  } catch {return false}
}
function listSaved() {
  try {
    const entries=JSON.parse(get(savedKey))
    return Array.isArray(entries)?entries.slice(0,5).map(readCoffeeChoice).filter(Boolean):[]
  } catch {return []}
}
const sameDoor=(a,b)=>a.station===b.station && a.exit===b.exit
const buttons=(key,label,cls='')=>`<button type="button" data-cf="${key}" class="${cls}">${label}</button>`
const clock=ms=>{
  const d=new Date(ms+32400000)
  return d.toISOString().slice(11,19)
}
// Departure includes the exact cutoff. A smaller fraction of a second
// must never round up to a whole minute that the visitor no longer has.
function timeLeft(ms) {
  if (ms>0 && ms<1000) return '1초 미만'
  const seconds=Math.max(0,Math.floor(ms/1000))
  return String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0')
}
function departure(ms) {
  if (ms<0) return '시간 부족'
  if (!ms) return '바로 출발'
  return (ms>=1000 && ms<60000?Math.floor(ms/1000)+'초':timeLeft(ms))+' 여유'
}
const setText=(node,text)=>{if (node && node.textContent!==text) node.textContent=text}
const nextTick=ms=>ms>0?ms%1000 || 1:1000
const emit=k=>action('meet_cup_'+k)
const minutes=(min,max,unit='분')=>Array.from({length:max-min+1},(_,i)=>[min+i,(min+i)+unit])
const select=(plan,name,label,pairs)=>`<label>${label}
  <select id="cf-${name}">${pairs.map(([v,text])=>`<option value="${v}"${plan[name]===v?' selected':''}>${text}</option>`).join('')}</select></label>`
const quick=['당산','대림','강남','성수','왕십리','홍대입구','광화문','건대입구','종로3가','서울역','사당','공덕'].map(stationIndex)

function surveyText(meta,plan) {
  const data=meta.current
  const stats=survey(data,meta.previous,plan)
  const num=n=>n.toLocaleString('ko-KR')
  const changes=stats.examples.sort((a,b)=>Number(!!a.old)-Number(!!b.old))
  const list=(items,extra=false)=>`<ul class="cf-jumps">${items.map(({station,exit,old,pick})=>
    `<li><button type="button" data-cf="jump" data-station="${station}" data-exit="${exit}">
       ${stationName(station)} ${exit}번 ${sign('next')}</button>
       <span>${extra?pick.brand.ranks[0].rank+'위 ':((old?brandLink(old.brand):'없음')+' → ')}${pick?brandLink(pick.brand):'없음'}</span>
    </li>`).join('')}</ul>`
  const rest=changes.slice(stats.appeared)
  const shared=stats.common
  const counts=(title,s)=>`<tr><th scope="row">${title}</th><td>${num(s.appeared)}</td><td>${num(s.changed)}</td><td>${num(s.disappeared)}</td></tr>`
  const breakdown=`<table class="cf-week-counts"><caption>출구별 첫 추천 변화</caption>
    <thead><tr><th scope="col">비교 대상</th><th scope="col">신규</th><th scope="col">변경</th><th scope="col">사라짐</th></tr></thead>
    <tbody>${counts('전체 답',stats)}${shared?.count?counts('공통 AI '+shared.count+'곳',shared):''}</tbody></table>
    ${shared && !shared.count?'<p>두 주 모두 비교할 수 있는 AI가 없어요.</p>':''}`
  const panel=meta.previous?`<h3>새로 가능해진 출구 ${num(stats.appeared)}곳</h3>
    <p><time>${meta.previous.week}</time> AI ${meta.previous.rows.length}곳 → <time>${data.week}</time> AI ${data.rows.length}곳</p>
    ${list(changes.slice(0,Math.min(stats.appeared,20)))}
    ${stats.appeared>20?'<p>처음 20곳만 표시해요.</p>':''}
    ${breakdown}
    ${rest.length?`<details data-cf-panel="more"><summary>그 밖에 달라진 출구 ${num(rest.length)}곳 ${sign('drop')}</summary>
      ${list(rest.slice(0,20))}${rest.length>20?'처음 20곳만 표시해요.':''}</details>`:''}
    <p>두 주에 같은 지점이 나온 출구 ${num(stats.held-stats.bothEmpty)}곳, 두 번 모두 후보가 없던 출구 ${num(stats.bothEmpty)}곳이에요. 원문은 최신 자료로 열려요.</p>`:''
  return `<p>3위까지 보면 ${plan.minutes}분 안에 다녀올 곳을 ${num(stats.fits)}개 출구에서 찾았어요. 기준은 주문 ${plan.order}분, 여유 ${plan.spare}분, 분당 ${plan.speed}m예요.</p>
    ${panel}
    ${stats.extended?`<details data-cf-panel="wider"><summary>4~6위로 넓히면 ${num(stats.extended)}곳 추가 ${sign('drop')}</summary>
      <p>이번 주 답의 3위 안에서는 어렵지만, 그 뒤 순위에 다녀올 수 있는 카페가 있는 출구예요.</p>
      ${list(stats.furtherExamples.slice(0,20),true)}${stats.extended>20?'처음 20곳만 표시해요.':''}</details>`:''}
    <p>확인한 ${num(stats.exits)}개 출구 중 AI가 3위 안에 꼽은 브랜드의 경로가 있는 곳은 ${num(stats.compared)}곳이에요.</p>
    ${stats.top&&stats.present?`<p>1위 표가 가장 많은 ${brandLink(stats.top)}의 경로를 찾은 ${num(stats.present)}개 출구 중 ${num(stats.late)}곳에서 이 브랜드는 시간이 부족해요.
    그중 ${num(stats.backup)}곳은 다른 추천 카페가 가능해요.</p>`:''}
    ${stats.mixedStations?`<p>같은 매장인데도 출구에 따라 ${plan.minutes}분 안에 다녀올 수 있는지가 달라진 역은 ${num(stats.stationCount)}개 중 ${num(stats.mixedStations)}개예요.</p>`:''}
    ${stats.switchPairs?`<p>같은 두 출구라도 카페를 바꾸면 시간 안에 되는 쪽이 뒤집혀요. 두 매장까지 네 길을 모두 확인한 경우로, ${num(stats.switchStations)}개 역에서 ${num(stats.switchPairs)}쌍이에요.${meta.previous?` 직전 자료와 비교해 새로 생긴 조합은 ${num(stats.addedPairs)}쌍, 사라진 조합은 ${num(stats.lostPairs)}쌍이에요.`:''}</p>`:''}
    ${meta.previous?'<p>매장의 개업, 폐업과는 무관해요. 같은 거리로 두 주의 추천을 비교했어요.</p>':''}`
}
export function mountCoffee() {
  const root=document.documentElement.dataset.site || location.pathname
  let host=document.getElementById('trip')
  const local=!host
  if (local && typeof __USAGE_ORIGIN__!=='string') {
    document.body.insertAdjacentHTML('afterbegin',tripShell(sample,null,root,null,{kind:'home',local:true}))
    host=document.getElementById('trip')
  }
  if (!host) return
  const $=s=>host.querySelector(s)
  const printed=$('#meet-data')
  let entered=location.href, picker, clearViewport
  const navigate=()=>{if (entered!==location.href) location.reload()}
  window.addEventListener('hashchange',navigate)
  window.addEventListener('popstate',()=>{
    if (picker && entered===location.href) {
      picker=null
      modal.close()
    } else navigate()
  })
  if (!printed) {
    const link=new URL(root,location.href)
    if (location.href!==link.href) location.replace(link)
    return
  }
  let meta=JSON.parse(printed.dataset.meet), data=meta.current,focus=meta.landing.focus || ''
  // Validate the incoming fragment before a saved choice updates the address.
  const incoming=location.hash
  const published=meta
  const earlier=meta.previous || meta.archive
  const openedAt=Date.now()
  let reply=replyRoute(data,incoming,openedAt)
  const fromLink=readCoffeeLink(incoming)
  const atHome=!incoming && meta.landing.kind==='home'
  const running=readWalk(get(timerKey),[data,earlier],openedAt)
  // A question belongs to this history entry. Another tab can share a
  // running clock, but it cannot replace the question or its deadline.
  const currentSent=reply===undefined && sentReply(data,openedAt)
  const oldSent=reply===undefined && !currentSent && earlier && sentReply(earlier,openedAt)
  const sent=currentSent || oldSent
  // Starting a walk consumes this entry's confirmed time. If it is still
  // here, even a clock for the very same shop belongs to another visit.
  const held=history.state?.coffeeWait
  const savedVisit=!incoming && readCoffeeChoice(history.state?.coffeeVisit)
  const confirms=p=>p && held?.route===breakHash(p) &&
    Number.isSafeInteger(held.at) && Number.isSafeInteger(held.end) && held.at>0 &&
    held.end>=held.at+p.minutes*60000 && held.end<held.at+(p.minutes+1)*60000
  const confirmed=held?.page===incoming && confirms((fromLink || savedVisit)?.plan)
  // An ended visit owns its result even while another tab times the same route.
  const mark=history.state?.coffeeEnd
  const ended=!confirmed && !sent && reply===undefined && mark?.page===incoming &&
    Number.isSafeInteger(mark.end) && mark.end>0 && openedAt>=mark.end+300000 && readCoffeeLink(mark.route)
  const ongoing=!confirmed && !sent && !ended && running && (atHome || incoming===coffeeLink(running.timer.plan,running.timer.store))?running:null
  // The update handoff is consumed once. Keep the resulting calculation
  // with this history entry while the address has no route of its own.
  const occupied=!!(incoming || ongoing || sent || ended)
  const carried=readCoffeeUpdate(meta,occupied)
  const visit=carried || (!occupied && savedVisit)
  // Check a dated link against its own edition, including after a weekly
  // change. A plan without a dated link still opens the current answers.
  if (earlier && !reply) {
    if (reply===null) reply=replyRoute(earlier,incoming,openedAt)
    if (reply || oldSent || ongoing?.data===earlier || (ended && mark.ref===earlier.ref)) {
      data=earlier
      meta={...published,current:data,previous:null,archive:published.current}
    }
  }
  const replyItem=reply?.options[reply.id??0]
  const pickedReply=replyItem && {plan:{...reply.plan,exit:replyItem.exit},store:replyItem.store}
  const last=atHome && !occupied && !visit?listSaved()[0]:null
  const initial=pickedReply || sent || ended || fromLink || ongoing?.timer || visit || last
  let plan=initial?.plan || (meta.landing.kind==='home'?homeBreak():breakFor(data,focus)), result=outAndBack(data,plan,focus)
  let manual=selectedCafe(data,plan,initial?.store,focus)
  let invite=pairedTrip(data,plan,manual,fromLink?.other)
  const exitKey=()=>plan.station+'/'+plan.exit
  const oneExit=history.state?.oneExit
  // A restriction for another station says nothing about this exit.
  const scope=oneExit===exitKey()?true:oneExit===null?false:undefined
  let ownScope=!!(last || reply || sent || fromLink || visit || scope!==undefined)
  // The shared clock supplies its initial scope. Only a choice made on
  // this history entry for this exact walk can supersede it on reload.
  const localScope=ongoing && history.state?.coffeeScope===scopeOf(ongoing.timer)
  let fixed=!invite && !focus && meta.landing.kind==='home' && (
    reply?.fixed ?? sent?.fixed ?? visit?.fixed ??
    (ongoing && !localScope?get(scopeKey)===scopeOf(ongoing.timer):scope ?? last?.fixed ?? false))
  function setFixed(value,timer) {
    fixed=value
    const state={...history.state,oneExit:value?exitKey():null}
    if (timer) state.coffeeScope=scopeOf(timer)
    if (visit && !location.hash) state.coffeeVisit=saveCoffeeChoice({plan,fixed})
    try {history.replaceState(state,'')} catch {}
  }
  if (reply || sent || last || ongoing || visit) setFixed(fixed)
  let changed=false,origin,modal,active,tickId,displayed,sessionOnly
  // An invitation carries a duration. The recipient has to confirm it locally.
  let sharedBudget=!!invite
  // Only this history entry owns a confirmed deadline. An ordinary link
  // opened elsewhere still carries just the route and the displayed minutes.
  const restore=!reply && !sent && (carried?confirms(plan):confirmed)
  let estimatedAt=restore?held.at:reply?.start??openedAt
  let lockedEnd=restore?held.end:null
  const meetingEnd=()=>lockedEnd??estimatedAt+plan.minutes*60000
  function saveEstimate() {
    if (!lockedEnd && !history.state?.coffeeWait) return
    const state={...history.state}
    if (lockedEnd) state.coffeeWait={page:location.hash,route:breakHash(plan),at:estimatedAt,end:lockedEnd}
    else delete state.coffeeWait
    try {history.replaceState(state,'')} catch {}
  }
  function estimate(at=Date.now(),end=null) {
    estimatedAt=at
    lockedEnd=end
    saveEstimate()
    if (lockedEnd) {
      clearComparison()
      labelBudget()
    }
    refreshMeeting()
  }
  // A rounded-down display can leave a fraction of a minute unshown.
  // Keep the exact end without putting a future start in a link or timer.
  function meeting(now) {
    if (!lockedEnd) return {route:plan,at:estimatedAt}
    const minutes=plan.minutes+Number(now>=estimatedAt && lockedEnd>now+plan.minutes*60000)
    return {route:minutes===plan.minutes?plan:{...plan,minutes},at:lockedEnd-minutes*60000}
  }
  function questionPlan(now) {
    const {route,at}=meeting(now)
    const store=route===plan?manual?.store:chosen()?.store
    return {route,at,store:store??null}
  }
  // Follow the current row only for an automatic recommendation. A chosen
  // branch, an agreed route or an open confirmation retains its own store.
  function clockTarget(now) {
    if (!lockedEnd || manual || !$('.rt-board')) return chosen()
    return result.rows.find(row=>row.fits && lockedEnd-now>=row.need*60000) || chosen()
  }
  // The input remains the budget used for the comparison. Only a confirmed
  // end time turns the home page into a countdown. Never move that end while
  // previewing a delay or opening a question.
  let meetingTick,previousTick
  function refreshMeeting() {
    clearTimeout(meetingTick)
    if (!lockedEnd || $('.rt-sent,.cf-running')) return
    const now=Date.now()
    const left=lockedEnd-now
    const delay=previewDelay()
    const budget=delay?Math.min(left,(plan.minutes-delay)*60000):left
    const spare=row=>budget-row.need*60000
    const picked=chosen()
    const board=$('.rt-board')
    setText($('.cf-setup h1'),left>0?'약속까지 '+timeLeft(left):'약속이 끝났어요')
    setText($('#cf-budget'),'설정 시간')
    const go=$('#cf-result [data-cf=go]')
    if (go && !active) {
      const target=clockTarget(now)
      const check=spare(picked)<0 || now-estimatedAt>=30000
      setText(go,!check?'시계 시작':manual || target!==picked?chainName(target.brand.name)+' 시간 확인':'약속 시각 확인')
    }
    const outcome=$('.cf-ticket .cf-outcome')
    if (outcome && picked) {
      const scope=outcome.querySelector('button')
      if (scope) setText(scope,plan.minutes+'분 기준 추천 비교')
      else if (!picked.fits && left>0) setText(outcome,Math.ceil(-spare(picked)/60000)+'분 부족해요')
      else setText(outcome,departure(spare(picked)))
    }
    if (board && !board.classList.contains('rt-short')) {
      const schedule=exitSchedule(data,plan,manual?.store)
      const rows=schedule.map(s=>s.item)
      const best=rows.find(row=>spare(row)>=0)
      const {options}=replyBoard(data,plan,manual?.store,fixed)
      const other=options.find(o=>o.exit!==plan.exit)
      const outcome=homeDecision(schedule,other,delay,budget,!!manual)
      const current=outcome.step?.item || outcome.alternate
      const decision=board.querySelector('[data-decision-store]')
      const store=String(current?.store??''), exit=current?.exit??''
      if (decision.dataset.decisionStore!==store || decision.dataset.decisionExit!==exit || decision.querySelector('[data-extended]')) {
        const focused=decision.contains(document.activeElement)?document.activeElement:null
        decision.dataset.decisionStore=store
        decision.dataset.decisionExit=exit
        decision.innerHTML=decisionCard(data,plan,outcome,budget)
        if (focused) {
          const action=focused.matches('.rt-map')?'.rt-map':focused.matches('a')?'[data-cf-link=source]':'.rt-rank'
          const target=decision.querySelector(action) || decision.querySelector('h2')
          target.focus({preventScroll:true})
        }
      }
      if (current) setText(decision.querySelector('[data-decision-cutoff]'),
        decisionCutoff(spare(current))+(outcome.alternate?', ':''))
      const shortage=decision.querySelector('[data-decision-shortage]')
      if (shortage) setText(shortage,decisionShortage(outcome.first,budget))
      for (const button of board.querySelectorAll('.rt-stop [data-cf=here-route]')) {
        const row=rows.find(item=>item.store===Number(button.dataset.store))
        const when=spare(row)<0?'마감':row===best?(delay?'이때':'지금'):'다음'
        const last=departure(spare(row))
        setText(button.querySelector('.rt-when'),when)
        setText(button.querySelector('.rt-until-text'),last)
        button.setAttribute('aria-label',when+', '+plan.exit+'번 출구에서 '+branchName(row)+' 길 보기, '+last+', 왕복 '+row.need+'분')
      }
      for (const button of views.querySelectorAll('#cf-wait-controls [data-wait]')) {
        const n=Number(button.dataset.wait)
        const first=rows.find(o=>o.wait>=n && left>=o.need*60000)
        const hint=button.querySelector('[data-wait-shop]')
        if (hint) hint.hidden=!first || first.brand.id===best?.brand.id
        button.setAttribute('aria-label','친구 답장 '+(n?n+'분 뒤':'지금')+', '+(first?branchName(first):'AI 3위 안에서 시간 부족'))
      }
      const alternate=board.querySelector('.rt-local [data-cf=other-route]')
      if (alternate) {
        setText(board.querySelector('.rt-last b'),'다른 출구')
        const text=alternate.querySelector('span').firstChild
        setText(text,other.exit+'번 '+chainName(other.brand.name)+', '+departure(spare(other)))
      } else if (board.querySelector('.rt-last b')) {
        setText(board.querySelector('.rt-last b'),best?'더 늦으면':'마감')
      }
      for (const option of board.querySelectorAll('.rt-option')) {
        const row=options.find(o=>o.store===Number(option.querySelector('button').dataset.store))
        option.dataset.after=spare(row)<0?'closed':spare(row)?'open':'leave'
        setText(option.querySelector('.rt-wait'),departure(spare(row)))
      }
      if (delay && left<(plan.minutes-delay)*60000) {
        setText(board.querySelector('[data-decision-left]'),left>0?timeLeft(left)+' 남음':'')
        const walk=board.querySelector('.rt-slip [data-cf=later-walk]')
        const route=replyTarget(options,delay)
        if (walk) {
          walk.hidden=!!outcome.alternate
          walk.disabled=!route || spare(route)<0
          if (route) setText(walk,route.exit+'번 '+chainName(route.brand.name)+' 길 보기, '+departure(spare(route)))
        }
        setText(board.querySelector('[data-cf=apply-delay]'),(plan.minutes-delay)+'분 기준 AI 추천 비교')
      }
      const button=board.querySelector('[data-cf=ask]')
      if (button) {
        const {route,at,store}=questionPlan(now)
        const start=Math.floor(at/1000)*1000
        const candidates=replyBoard(data,route,store,fixed).options
        const available=candidates.filter(o=>now>=start && now<start+o.wait*60000)
        const label=available.length?offerLabel(available,fixed,route.exit):'질문 마감 확인'
        if (button.innerHTML!==label) button.innerHTML=label
        button.disabled=!candidates.some(o=>o.wait>0)
      }
    }
    refreshComparison(left)
    if (left>0) meetingTick=setTimeout(refreshMeeting,previousTick===now?250:nextTick(left))
    previousTick=now
  }
  function refreshComparison(left) {
    const basis=$('[data-cf-timed-basis]')
    if (!basis) return
    basis.hidden=false
    setText(basis,'설정한 '+plan.minutes+'분으로 순위와 출구 수를 비교해요. '+(left>0?'실제로는 '+timeLeft(left)+' 남았어요.':'약속 시각이 지났어요.'))
    const card=$('[data-decision-store]')
    const selected=card?(card.dataset.decisionExit===plan.exit?Number(card.dataset.decisionStore):null):chosen()?.store
    for (const row of views.querySelectorAll('#cf-details [data-cf-timed]')) {
      const need=Number(row.dataset.cfTimed)
      const fits=left>=need*60000
      const status=row.querySelector('[data-cf-timed-state]')
      const short=left>0 && need>plan.minutes?Math.ceil((need*60000-left)/60000)+'분 부족':'출발 마감'
      setText(status,fits?'지금 가능':short)
      const button=row.querySelector(':scope > [data-cf=choose]')
      if (!button) continue
      const focused=button===document.activeElement
      button.hidden=button.disabled=!fits
      if (focused && !fits) status.focus({preventScroll:true})
      const pressed=button.getAttribute('aria-pressed')
      const matches=fits && Number(button.dataset.store)===selected
      if (pressed!==null && pressed!==String(matches)) {
        button.setAttribute('aria-pressed',String(matches))
        button.innerHTML=(matches?'선택됨':'이곳으로 바꾸기')+' '+sign(matches?'check':'next')
      }
    }
  }
  // Compare a first edit with this visit's starting budget. A stored choice
  // always takes precedence as the baseline, never as today's input.
  let baseline={plan,store:manual?.store??null}
  const requests=replyController({open,$,root,emit,savedPlaces,openRoute,startWalk:walkAfterReply,
    setScope(value) {
      changeScope(value)
      origin=$('[data-cf=ask]')
    }})
  const chosen=()=>manual||result.pick||result.closest
  const views=$('#tr-views'),updateBlock=$('#tr-check')
  const notify=message=>{const n=$('#cf-notice');n.textContent=message;n.hidden=!message}
  const announce=s=>{$('#tr-news').textContent=s}
  const resume=raw=>readWalk(raw,[meta.current,meta.previous||meta.archive],Date.now())
  function placeStatus() {
    const controls=$('#cf-wait-controls')
    const tools=$('#cf-result .rt-tools')
    const sign=$('.cf-heading [data-exit-sign]')
    if (sign) {
      sign.textContent=plan.exit
      sign.setAttribute('font-size',String(plan.exit).length>2?'21':'30')
    }
    if (tools) controls.replaceChildren(tools)
    else if (!$('.rt-decision')) controls.replaceChildren()
    // Keep the retry and recovery messages below the buttons as the feed changes.
    const actions=!reply && $('.rt-board .rt-quiet-actions')
    if (actions) actions.after(updateBlock)
    else $('#cf-details').before(updateBlock)
  }
  function dismiss() {
    if (!picker) {modal.close();return}
    if (picker!=='closing') history.back()
    picker='closing'
  }
  function build() {
    views.innerHTML=coffeePage(meta,plan,result,manual,invite,fixed)
    modal=$('#cf-dialog')
    placeStatus()
    modal.addEventListener('toggle',event=>{
      const panel=event.target
      if (!panel.open || !panel.matches('.rt-method')) return
      const summary=panel.querySelector('summary')
      const bottom=panel.querySelector('p').getBoundingClientRect().bottom
      const below=bottom-modal.getBoundingClientRect().bottom+12
      const above=summary.getBoundingClientRect().top-modal.querySelector('.cf-modal-top').getBoundingClientRect().bottom
      if (below>0) modal.scrollTop+=Math.min(below,above)
    },true)
    modal.addEventListener('cancel',event=>{
      if (!picker) return
      event.preventDefault()
      dismiss()
    })
    modal.addEventListener('close',()=>{
      if (modal.open) return
      stopDialog()
      picker=null
      clearViewport?.()
      requests.stop()
      const clockClosed=!!$('#cf-ticking')
      modal.replaceChildren()
      const focused=document.activeElement
      if (clockClosed && active) $('#cf-resume')?.focus()
      else if ($('.rt-sent') && !origin?.closest('.rt-sent')) $('#rt-heading').focus({preventScroll:true})
      else if (!clockClosed && focused && focused!==document.body && focused!==origin) return
      else if (origin?.isConnected && origin!==document.body) origin.focus({preventScroll:true})
      else if (clockClosed) ($('[data-cf=go]') || $('[data-cf=finish-plan]') || $('#cf-minutes')).focus({preventScroll:true})
    })
    modal.addEventListener('click',event=>{
      if (event.target!==modal) return
      const b=modal.getBoundingClientRect()
      if (event.clientX<b.left || event.clientX>b.right || event.clientY<b.top || event.clientY>b.bottom) dismiss()
    })
    bindMinutes()
    updateField()
    updateLinks()
    savedLabel()
    if (carried) notify(carried.message)
    if (reply) {
      const anchor=document.createElement('button')
      anchor.dataset.cf='read-reply'
      anchor.type='button'
      anchor.textContent='받은 커피 약속 다시 보기'
      $('#cf-notice').after(anchor)
      const home=document.createElement('a')
      home.href=root
      home.textContent='새 약속 계산하기'
      home.className='rt-home'
      anchor.after(home)
      views.classList.add('rt-inbox')
      notify('기한은 친구가 처음 보낸 시각을 기준으로 해요.')
    } else if (reply===null) notify('커피 약속을 열 수 없어요. 날짜와 기기 시각을 확인하거나 새 링크를 받아 주세요.')
    else if (incoming && !fromLink) notify('이 출구 주소를 확인할 수 없어 예시를 열었어요.')
    else if (initial?.store!=null && !manual) notify('선택한 지점을 이번 자료에서 찾지 못해 같은 출구로 다시 계산했어요.')
  }
  let refreshDialog,dialogTick
  function stopDialog() {
    clearTimeout(dialogTick)
    refreshDialog=null
  }
  function watchDialog(deadline,render) {
    let previous
    refreshDialog=()=>{
      clearTimeout(dialogTick)
      if (!modal.open) return
      const now=Date.now()
      render(now,deadline-now)
      dialogTick=setTimeout(refreshDialog,previous===now?250:nextTick(deadline-now))
      previous=now
    }
    refreshDialog()
  }
  function open(name,html,selector='[data-cf=close]') {
    stopDialog()
    clearViewport?.()
    if (!modal.open) origin=document.activeElement
    modal.onscroll=null
    modal.classList.remove('cf-scrolled')
    modal.innerHTML=`<div class="cf-modal-top"><h2 id="cf-dialog-name">${esc(name)}</h2>
      <button type="button" data-cf="close" aria-label="닫기">${sign('close')}</button></div>
      <div class="cf-box">${html}</div>`
    if (!modal.open) modal.showModal()
    modal.scrollTop=0
    $(selector)?.focus({preventScroll:true})
  }
  function updateField() {
    const input=$('#cf-minutes')
    input.value=plan.minutes
    input.setAttribute('aria-valuenow',plan.minutes)
    labelBudget()
    input.setAttribute('aria-valuetext',plan.minutes+'분')
    for (const b of views.querySelectorAll('[data-cf=preset]')) b.setAttribute('aria-pressed',String(Number(b.dataset.minutes)===plan.minutes))
    $('[data-cf=less]').disabled=plan.minutes===3
    $('[data-cf=more]').disabled=plan.minutes===45
  }
  function updateLinks() {
    const hash=coffeeLink(plan,manual?.store,invite?.there.exit)
    for(const l of views.querySelectorAll('[data-cf-link=branch],[data-cf-link=all],[data-cf-keep]')) {
      l.hash=l.hasAttribute('data-cf-keep')?hash:breakHash(plan)
    }
    if ((changed || (initial && !reply && !visit && !ended)) && hash!==location.hash) {
      try {
        // The input's undo snapshot can still refer to the old entry.
        const state=history.state
        history.replaceState(state?.coffeeVisit?{...state,coffeeVisit:null}:state,'',hash)
        entered=location.href
      } catch {}
    }
    if (lockedEnd) saveEstimate()
  }
  function showAnswer(key) {
    const list=$('#cf-service')
    if (!list || !Array.from(list.options).some(o=>o.value===key)) return
    list.value=key
    for(const el of views.querySelectorAll('[data-cf-answer]')) el.hidden=el.dataset.cfAnswer!==key
  }
  function refreshDetails() {
    const list=$('#cf-details')
    const expanded=[...list.querySelectorAll('[open][data-cf-panel]')].map(x=>x.dataset.cfPanel)
    const service=$('#cf-service')?.value
    list.innerHTML=cfDetails(meta,plan,result,chosen())
    showAnswer(service)
    for(const name of expanded) {
      const area=list.querySelector('[data-cf-panel="'+name+'"]')
      if (area) area.open=true
    }
    if (lockedEnd) refreshComparison(lockedEnd-Date.now())
    updateLinks()
  }
  function announceChoice() {
    if ($('.rt-board.is-later')) {announceDelay();return}
    const row=chosen()
    announce(placeName(plan)+', '+plan.minutes+'분. '+(row?branchName(row)+' 약 '+row.need+'분. '+(row.fits?'가능해요.':(-row.spare)+'분 부족해요.'):'경로를 찾지 못했어요.'))
  }
  const previewDelay=()=>Number($('.rt-board.is-later')?.dataset.delay || 0)
  function showDelay(minutes) {
    const delay=Math.min(minutes,plan.minutes-1)
    const resultNode=$('#cf-result')
    resultNode.innerHTML=cfResult(meta,plan,result,manual,invite,fixed,delay)
    placeStatus()
    const board=$('.rt-board')
    const useRemaining=plan.minutes-delay>=3?
      `<button class="rt-compare-later" type="button" data-cf="apply-delay">남은 ${plan.minutes-delay}분으로 AI 추천 비교 ${sign('next')}</button>`:''
    if (!board) {
      if (!delay) return
      const row=chosen(), left=plan.minutes-delay
      const status=row?esc(branchName(row))+' 왕복 '+row.need+'분, '+(row.need-left)+'분 부족':'이 출구에서 확인한 길이 없어요.'
      $('#cf-result').insertAdjacentHTML('afterbegin',`<section class="rt-board rt-short is-later" data-delay="${delay}">
        <div class="rt-switch"><span>${delay}분 뒤 <strong>${left}분 남음</strong></span>
          <button type="button" data-cf="later" aria-pressed="true"><span>지금 보기</span></button>
        </div><p>${status}</p>${useRemaining}<div class="cf-note">${source(data)}</div></section>`)
      return
    }
    const adjust=board.querySelector('.rt-adjust')
    if (adjust && delay && !manual && !lockedEnd && !active && !sharedBudget) {
      const extra=furtherChoice(data,{...plan,minutes:plan.minutes-delay})
      if (extra) {
        adjust.dataset.extended='true'
        adjust.innerHTML=`주문 ${plan.order}분, ${extra.brand.ranks[0].rank}위 ${esc(chainName(extra.brand.name))} ${extra.need}분 보기 ${sign('drop')}`
      }
    }
    if (delay && useRemaining) board.querySelector('.rt-preview-note').insertAdjacentHTML('beforebegin',useRemaining)
  }
  function applyWait(next,kind,store=null) {
    const deadline=meetingEnd(),fromLink=sharedBudget
    showDelay(0)
    apply(next,kind,store)
    const at=Math.min(deadline-plan.minutes*60000,Date.now())
    estimate(at,at+plan.minutes*60000)
    sharedBudget=fromLink
  }
  function previewReply(minutes) {
    showDelay(minutes)
    if (active || sharedBudget) labelTimer()
    if (active) updateClock()
    else savedLabel()
  }
  function changeScope(value) {
    ownScope=true
    const delay=previewDelay()
    const paths=$('.rt-alternatives')?.open
    const comparing=$('.rt-slip')?.open
    setFixed(value,sameWalk()?active.timer:null)
    previewReply(delay)
    if (paths && $('.rt-alternatives')) $('.rt-alternatives').open=true
    if (comparing && $('.rt-slip')) $('.rt-slip').open=true
    const button=$('[data-cf=fixed-exit]')
    if (!fixed && !$('.rt-board:not(.rt-short),.cf-running')) {
      button?.remove()
      $('[data-cf=exit]').focus({preventScroll:true})
    } else button?.setAttribute('aria-pressed',String(!fixed))
    if (delay && $('.rt-board')) announceDelay()
    else announce(fixed?plan.exit+'번 출구에서만 출발해요.':'다른 출구도 함께 비교해요.')
    emit(fixed?'fixed':'flexible')
  }
  function announceDelay() {
    const result=$('.rt-decision,.rt-short')
    if (result) announce((previewDelay()?'답장이 '+previewDelay()+'분 뒤라면, ':'지금, ')+result.innerText)
  }
  function currentWeek() {
    if (data!==earlier) return
    meta=published
    data=published.current
    const week=updateBlock.querySelector('[data-cf-week]')
    if (week) week.textContent=data.week
  }
  function apply(next,kind='',chosenStore=null,{savedFixed=false,wait=previewDelay()}={}) {
    if (!validBreak(next)) return
    if ($('.cf-ended')) {
      markWalk(null)
      currentWeek()
      estimate()
    }
    $('.cf-time').style.paddingTop=''
    picker=null
    requests.reset()
    if (modal.open) modal.close()
    const previousExit=plan.exit
    const changedPlace=!sameDoor(plan,next)
    if (fixed && changedPlace && !['exit','station','flip','save_use'].includes(kind)) setFixed(false)
    const before=chosen()
    const lockedStore=!changedPlace && (kind==='time' || kind==='tune')?manual?.store:chosenStore
    if (plan.minutes!==next.minutes || kind==='save_use') {
      estimate()
      sharedBudget=false
    }
    const paired=invite && next.station===plan.station && [invite.a.exit,invite.b.exit].includes(next.exit)
    plan=next
    if (kind==='save_use') setFixed(savedFixed && !focus && meta.landing.kind==='home')
    else if (kind==='flip' || (fixed && changedPlace)) setFixed(true)
    changed=true
    result=outAndBack(data,plan,focus)
    manual=kind==='expand'?furtherChoice(data,plan,result):
      selectedCafe(data,plan,lockedStore,focus)
    const localPair=kind==='detour' || kind==='pair_use' || invite?.local
    const keep=paired && manual && (manual.store===invite.here.store || kind==='exchange') && kind!=='save_use'
    if (kind==='detour') {
      invite=pairedTrip(data,plan,manual,previousExit)
    } else if (kind==='pair_use') {
      const {a,b}=previewPair.pair
      invite=pairedTrip(data,plan,manual,plan.exit===a.exit?b.exit:a.exit)
    } else {
      invite=keep?pairedTrip(data,plan,manual,plan.exit===invite.a.exit?invite.b.exit:invite.a.exit,invite.a.exit):null
    }
    if (invite && localPair) invite={...invite,local:true}
    if (changedPlace || kind!=='time') baseline={plan,store:manual?.store??null}
    notify(lockedStore!=null && !manual?'선택한 지점을 이번 자료에서 찾지 못해 같은 출구로 다시 계산했어요.':'')
    updateField()
    const delay=['time','tune','exit','station'].includes(kind)?wait:0
    const comparing=!!$('.rt-slip[open]') && !changedPlace && !previewDelay()
    const expanded=!!$('.cf-journey[open]') && !changedPlace
    const paths=!!$('.rt-alternatives[open]') && (kind==='tune' || comparing || expanded)
    showDelay(delay)
    if (paths && $('.rt-alternatives')) $('.rt-alternatives').open=true
    if (comparing && $('.rt-slip')) $('.rt-slip').open=true
    if (expanded && $('.cf-journey')) $('.cf-journey').open=true
    const board=!!$('#cf-result .rt-board:not(.rt-short)')
    if (kind==='flip' && board) $('[data-cf=later] span').textContent='2분 더'
    if (kind==='save_use' || kind==='flip' || changedPlace || !!$('[data-cf=fixed-exit]')!==(board||fixed))
      $('#cf-location').innerHTML=placeButtons(plan,fixed,board || fixed)
    savedLabel()
    if (active || sharedBudget) labelTimer()
    if (active) updateClock()
    refreshDetails()
    if (kind && kind!=='detour') emit(kind)
    if (kind==='other') notify(placeName(plan)+'에서 출발할 때예요. 출구를 옮기는 시간은 따로 잡으세요.')
    if (before?.store!==chosen()?.store) emit('change')
    if (!result.pick && !manual) emit(result.closest?'short':'empty')
    if (kind==='exchange' || kind==='detour') {
      const target=$('[data-cf=answer-exits]')
      target?.focus({preventScroll:true})
      target?.scrollIntoView({block:'nearest'})
    }
    if (kind==='swap_exit') $('[data-cf=swap-exit][aria-pressed=true]')?.focus({preventScroll:true})
    const target={station:'exit',exit:'exit',save_use:'station',jump:'exit',other:'exit',pair_use:'go',flip:'go',choose:'go',expand:'go',tune:'tune',time:'more'}[kind]
    if (target && !document.activeElement?.matches('#cf-minutes,[data-cf=less],[data-cf=more],[data-cf=preset]')) {
      const matching=views.querySelectorAll('[data-cf='+target+']:not(:disabled)')
      const button=[...matching].find(el=>!el.closest('details:not([open])')) || $('#cf-minutes')
      button.focus({preventScroll:true})
    }
    if (['jump','choose','flip','exit','other','station','save_use','reset','expand'].includes(kind)) window.scrollTo(0,0)
    announceChoice()
  }
  // A map is a preview. Only the explicit start button applies its branch
  // and time budget. A live request always keeps the time on the actual link.
  let previewWalk=null
  function openRoute(row,delay=0,request=null,changeAt=0,from=request?.plan || plan) {
    const minutes=from.minutes-delay
    const next={...from,exit:row.exit,minutes}
    const name=esc(chainName(row.brand.name))
    const start=minutes<row.need?(row.need-minutes)+'분 부족해요.':minutes===row.need?'바로 출발해야 해요.':(minutes-row.need)+'분 여유가 있어요.'
    const same=!request && row.exit!==from.exit && selectedCafe(data,from,row.store)
    const contrast=same?' 같은 매장까지 '+from.exit+'번은 '+same.need+'분.':''
    const alt=(request?.fixed??fixed)?'':contrast+' 출구 간 이동은 별도예요.'
    const later=changeAt>delay?changeAt-delay:0
    const windowHint=later?' '+(delay?'추가 ':'')+later+'분 뒤에는 '+(minutes===later+row.need?'바로 출발해야 해요.':(minutes-later-row.need)+'분 여유예요.'):''
    const deadline=meetingEnd()
    const info=request?`<span data-sent-left></span> / 왕복 ${row.need}분${alt}`:
      `${delay?'':'지금 '}남은 ${minutes}분 중 왕복 ${row.need}분. ${start}${windowHint}${alt}`
    const routes=!request && !delay && groupsAt(from.station).find(rows=>rows[0].store===row.store)
    const other=routes && replyBoard(data,plan,manual?.store??null,fixed).options.find(item=>item.exit!==plan.exit)
    const second=routes && routes.some(x=>x.exit===other?.exit)?other.exit:null
    const title=request?.row?row.exit+'번에서 합의한 길':request?'채팅으로 답이 왔다면':delay?delay+'분 뒤 출발한다면':row.exit+'번에서 다녀오기'
    const label=request?'처음 약속 시각 유지':(delay?minutes+'분 남을 때 기준':'지금부터 '+minutes+'분')
    const action=request?row.exit+'번 '+name+' 출발':(minutes-row.walk-next.spare)+'분 뒤 가게에서 출발'
    const button=minutes>=row.need?
      `<button data-cf="route-start" type="button" class="cf-main cf-route-start">
        <span>${action}</span><small>${label}, 알림 없이 시간 재기</small>
      </button>`:''
    const route={row,next,request,deadline,at:estimatedAt,delay,check:!!lockedEnd}
    previewWalk=route
    const hint='<span class="cf-down">아래에 약도<span data-route-hint>'+(button && !active?'와 시간 재기':'')+'</span> '+sign('drop')+'</span>'
    const controls=request?button:'<div data-route-action>'+button+'</div>'
    open(title,`<p><span data-route-info>${info}</span>${hint}</p>`+directions(next,row,data,!!routes,second,controls))
    // The map keeps its own deadline. A clock in another tab changes only
    // the available action, even when that clock starts after the map opens.
    let running=false
    if (request) {requests.tick();emit('sent_route')}
    else watchDialog(deadline,(now,left)=>{
      if (running!==!!active) {
        const slot=$('[data-route-action]')
        const focused=slot.contains(document.activeElement)
        running=!!active
        slot.innerHTML=running?buttons('resume','복귀 시계 보기','cf-main'):button
        setText($('[data-route-hint]'),button && !running?'와 시간 재기':'')
        if (focused) (slot.firstElementChild || $('[data-cf=close]')).focus({preventScroll:true})
      }
      const elapsed=now-(route.at+delay*60000)
      const late=left<row.need*60000
      if (!route.check && !running && now>=route.at && elapsed<30000 && (elapsed<=0 || !late)) return
      route.check=true
      const status=left<=0?'약속이 끝났어요.':timeLeft(left)+' 남음, 왕복 '+row.need+'분.'+(late?' 시간이 부족해요.':'')
      const assumption=delay && left>minutes*60000?' '+delay+'분 대기를 가정한 길이에요.':''
      setText($('#cf-dialog-name'),clock(deadline)+' 약속')
      setText($('[data-route-info]'),status+assumption+alt)
      setText($('.cf-route-start span'),'약속 시각 확인')
      setText($('.cf-route-start small'),'남은 시간 다시 확인, 알림 없이 시간 재기')
    })
    emit('walk')
  }
  function startRoute() {
    const route=previewWalk
    if (!route || !modal.open) return
    const {row,next,request,deadline,at,delay}=route
    if (request) {
      const now=Date.now()
      if (requests.canLeave(request,row,now)) walkAfterReply(next,row,request.start,now,request.fixed)
      else requests.tick()
      return
    }
    readExisting()
    if (active) {showClock(true);return}
    if (!modal.open) return
    const pick=selectedCafe(data,next,row.store)
    if (!pick?.fits || !validBreak(next)) return
    refreshDialog?.()
    const now=Date.now()
    const planned=deadline-next.minutes*60000
    // A preview is not elapsed time. Starting early would otherwise subtract
    // the projected wait from the meeting itself. A duration-only invitation
    // already has a separate step to confirm how many minutes are left.
    const fromLink=sharedBudget
    const early=delay>0 && now<planned
    const confirm=route.check || (early && !fromLink)
    const original=confirm && early?{...next,minutes:next.minutes+delay}:next
    const anchor=delay?Math.max(at,Math.min(deadline-original.minutes*60000,now)):at
    const end=confirm || !delay?deadline:anchor+next.minutes*60000
    const preserve=confirm || delay || now>end-row.need*60000
    apply(original,'choose',row.store)
    if (preserve) estimate(anchor,end)
    sharedBudget=fromLink
    emit('route_go')
    if (confirm && !fromLink) {
      confirmMinutes(pick,{deadline},next.minutes)
      return
    }
    startClock(delay && now>planned && now-planned<30000?'original':'',now)
  }
  // Back closes an uncommitted search. After confirmation it returns to
  // the previous calculation, including its exit restriction.
  function beginPicker() {
    if (modal.open) return
    try {
      history.pushState(history.state,'',location.href)
      picker='open'
    } catch {}
  }
  function pickStation() {
    beginPicker()
    open('역 검색',`<input id="cf-search" type="search" autocomplete="off" aria-label="역 이름 또는 역과 출구" placeholder="역 이름 또는 군자역 4번" enterkeyhint="search">
      <div id="cf-found"></div>`,'#cf-search')
    const input=$('#cf-search')
    const list=$('#cf-found')
    const line=s=>linesAt[s].join(', ')+'호선'
    const hit=s=>`<button type="button" data-cf="station-hit" data-station="${s}">${stationName(s)}
      <span>${line(s)}</span></button>`
    function search() {
      const typed=input.value.normalize('NFKC').trim()
      const explicit=typed.match(/^(.+?)\s+(\d+(?:-\d+)?)\s*번(?:\s*출구)?$/)
      const short=typed.match(/^(.+?역)(\d+(?:-\d+)?)\s*번(?:\s*출구)?$/) ||
        typed.match(/^(.+?)\s+(\d+(?:-\d+)?)$/)
      const withExit=stationIndex(typed)<0?(explicit || (short && stationIndex(short[1])>=0?short:null)):null
      const q=withExit?.[1]??typed
      const items=q?matches(q):quick
      const exact=stationIndex(q)
      const station=exact>=0?exact:items.length===1?items[0]:null
      const rest=items.filter(s=>s!==station)
      const unknownExit=station!==null && withExit && !availableExits(station).includes(withExit[2])
      const first=station!==null?`<div class="cf-match" role="status"><strong>${stationName(station)}</strong> ${line(station)}
        ${unknownExit?'<p>입력한 출구의 길이 없어요. 아래에서 출구를 고르세요.</p>':''}</div>
        ${exitChoices(station,true,withExit?.[2])}`:''
      const more=q?'':`<details><summary>전체 ${stations.length}개 역 보기 ${sign('drop')}</summary>
        ${stations.map((_,i)=>i).sort((a,b)=>stations[a].localeCompare(stations[b],'ko')).map(hit).join('')}</details>`
      list.innerHTML=items.length?first+more+(q?'':'<p>예시 역</p>')+rest.map(hit).join(''):
        '<p role="status">역을 찾지 못했어요. 서울 지하철 1~8호선 일부를 지원해요.</p>'
      modal.scrollTop=0
    }
    // The keyboard may reduce only the visual viewport on phones.
    const screen=window.visualViewport
    const fit=()=>{
      modal.style.maxHeight=Math.floor(screen.height*.96)+'px'
      modal.classList.toggle('cf-compact',screen.height<390)
    }
    if (screen) {
      fit()
      screen.addEventListener('resize',fit)
      clearViewport=()=>{
        screen.removeEventListener('resize',fit)
        modal.style.removeProperty('max-height')
        modal.classList.remove('cf-compact')
        clearViewport=null
      }
    }
    input.addEventListener('input',search)
    input.addEventListener('keydown',e=>{
      if (e.isComposing || e.key!=='Enter') return
      e.preventDefault()
      list.querySelector('button')?.focus()
    })
    search()
    emit('search')
  }
  // Editing a pair is a preview. Only the explicit selection changes the trip.
  let previewPair
  function groupsAt(station) {
    return sharedStops(data,{...plan,station},focus)
  }
  function editPair(station,store,first,second,field) {
    const groups=groupsAt(station)
    const pair=pairAt(groups,store,first,second)
    if (!pair) return
    const trip={...plan,station,exit:pair.a.exit}
    const moved=(first && first!==pair.a.exit) || (second && second!==pair.b.exit) ||
      (store!=null && store!==pair.a.store)
    const warning=moved?'<p role="status">이전 선택에 두 길이 없어 비교할 수 있는 조합을 띄웠어요.</p>':''
    previewPair={trip,pair}
    open(stationName(station)+' 두 출구 비교',warning+pairEditor(data,trip,groups,pair,focus),
      field?'[data-pair-field='+field+']':'[data-cf=close]')
    emit(field?'pair_edit':'pair_open')
    if (field) announce($('.cf-verdict').textContent)
  }
  function exitChoices(station,inline=false,firstExit) {
    const preview=previewDelay()
    const budget=plan.minutes-preview
    const all=availableExits(station)
    const doors=all.includes(firstExit)?[firstExit,...all.filter(exit=>exit!==firstExit)]:all
    const items=doors.map(exit=>{
      const next={...plan,station,exit}
      const info=outAndBack(data,next,focus)
      const current=station===plan.station && exit===plan.exit
      const peer=station===plan.station && exit===invite?.there.exit
      const row=preview && current && manual?exitSchedule(data,next,manual.store).find(s=>s.until>=preview)?.item || manual:
        preview?exitAtDelay(data,next,preview,focus):
        current?chosen():peer?invite.there:info.pick || info.closest
      return {exit,row}
    })
    const tip=`<p>출구별 추천과 예상 시간 (${preview?preview+'분 뒤, ':''}${budget}분 기준)</p>`
    const brands=new Map(items.flatMap(({row})=>row?[[row.brand.id,row.brand]]:[]))
    const body=items.map(({exit,row})=>{
      const current=station===plan.station && exit===plan.exit
      return `<button type="button" data-cf="door" data-station="${station}" data-exit="${exit}" aria-pressed="${current}">
        ${exit}번${row?`<small>${esc(row.brand.name)}</small>`:''}<small data-fits="${!!row && row.need<=budget}">${row?row.need+'분'+(row.need<=budget?' 가능':' 필요'):'경로 없음'}</small></button>`
    }).join('')
    const compare=!preview && groupsAt(station).length?
      `<button type="button" data-cf="pair" data-station="${station}" class="cf-pair-change">같은 카페로 두 출구 비교 ${sign('next')}</button>`:''
    return `${inline?'':compare+tip}
     <div class="cf-doors">${body}</div>
     ${inline?tip+compare:''}
     ${source(data)}
     ${brands.size?`<div class="cf-origin-list">${[...brands.values()].map(brandLink).join(' ')}</div>`:''}
     <small>확인된 출구만 표시해요. 역 안에서 이동하는 시간은 제외해요.</small>`
  }
  function pickExit(station) {
    beginPicker()
    open(stationName(station)+' '+linesAt[station].join(', ')+'호선',exitChoices(station)+buttons('station','역 다시 고르기'))
    emit('doors')
  }

  async function copyExits(button,confirmed=false) {
    const home=new URL(root,location.href)
    const reply=button.dataset.cf==='answer-exits'
    const answering=reply && !invite?.local
    if (reply && !confirmed && Date.now()-estimatedAt>=60000) {
      open('지금도 '+plan.minutes+'분 남았나요?',
        '<p>제안에는 약속 시각이 없어요. 늦게 봤다면 시간을 줄여 주세요.</p>'+
        buttons('adjust-time','남은 시간 바꾸기','cf-main')+
        buttons('send-as-is',plan.minutes+'분 기준으로 '+(answering?'답장':'제안')+' 복사','cf-new-time')+source(data))
      emit('time_check')
      return
    }
    const text=reply?pairMessage(data,plan,home,invite,invite.here):button.closest('.cf-picker')?
      pairMessage(data,previewPair.trip,home,previewPair.pair):exitMessage(data,plan,home,focus)
    const note=reply?$('#cf-answer-note'):$('#cf-copy-note')
    if (!text || !note) return
    button.disabled=true
    note.replaceChildren()
    try {
      await navigator.clipboard.writeText(text)
      note.textContent=answering?plan.exit+'번 답장을 복사했어요. 미리보기 그림은 예시예요.':'약속 문구와 링크를 복사했어요. 미리보기 그림은 기본 예시예요.'
      emit(answering?'pair_reply':'copy')
    } catch {
      note.textContent='아래 문구를 직접 복사해 주세요. 미리보기 그림은 기본 예시예요.'
      const field=document.createElement('textarea')
      field.setAttribute('aria-label','두 출구의 시간과 만날 출구 제안')
      field.readOnly=true
      field.rows=6
      field.value=text
      note.append(field)
      if (note.isConnected && (reply || modal.open)) {field.focus();field.select()}
      emit('manual')
    } finally {
      button.disabled=false
      if (note.isConnected && (reply || modal.open)) note.scrollIntoView({block:'nearest'})
    }
  }

  function orderGuide() {
    // Keep an explicit branch, a running clock or a confirmed deadline.
    // These views already have dedicated recalculation and conflict checks.
    if (manual || lockedEnd || active || invite || focus || sharedBudget) return tune()
    const delay=previewDelay()
    const steps=orderWindows(data,plan,delay)
    const left=plan.minutes-delay
    if (!steps.length && !furtherChoice(data,{...plan,minutes:left,order:1})) return tune()
    const rows=steps.map(({from,until,row},i)=>{
      const range=from===until?from:from+'~'+until
      const value=i?from:until
      return `<div class="cf-window">
        <button type="button" data-cf="order-set" data-minutes="${value}" data-start="${from}" data-end="${until}"
          aria-label="${range}분 ${esc(branchName(row))}, 주문 ${value}분으로 보기">
          <span>${range}분</span> ${esc(branchName(row))}
        </button>${brandLink(row.brand,'원문')}
      </div>`
    }).join('')
    const limit=steps.at(-1)?.until || 0
    open('주문에 몇 분 걸릴까요?',`<div class="cf-orders">
      <div class="cf-thresholds">
      <p>${placeName(plan)}${delay?', 답장 '+delay+'분 뒤':''}, ${left}분 남았을 때</p>
      ${rows}
      ${limit<20?`<p class="cf-limit">${limit+1}분부터는 AI 3위 안에 후보가 없어요.</p>`:''}
      </div>
      ${select(plan,'order','줄 서서 받기까지',minutes(1,20))}
      <button type="button" data-cf="order-apply" class="cf-main"></button>
      <div class="cf-impact" role="status"></div>
      ${source(data)}</div>`)
    const field=$('#cf-order')
    const update=()=>{
      const order=Number(field.value)
      const step=steps.find(s=>s.until>=order)
      for (const button of modal.querySelectorAll('[data-cf=order-set]'))
        button.setAttribute('aria-pressed',String(order>=Number(button.dataset.start) && order<=Number(button.dataset.end)))
      const confirm=$('[data-cf=order-apply]')
      const trial={...plan,minutes:left,order}
      const extra=!step && furtherChoice(data,trial)
      confirm.disabled=!step && !extra
      confirm.dataset.extra=extra?'true':'false'
      confirm.textContent=step?order+'분으로 '+chainName(step.row.brand.name)+' 보기':
        extra?extra.brand.ranks[0].rank+'위 '+chainName(extra.brand.name)+' 왕복 '+extra.need+'분 보기':
        '6위까지 봐도 시간이 부족해요'
      const other=order!==plan.order?order:order<=18?order+2:order-2
      const {shorter,longer,possible,changed,lost,recovered}=orderImpact(data,plan,delay,other)
      const recovery=recovered.length?`<details><summary>6위까지 보면 ${recovered.length}곳은 다시 가능 ${sign('drop')}</summary>
        <p>주문 ${longer}분, 여유 ${plan.spare}분, 분당 ${plan.speed}m 기준</p>
        <ul>${recovered.map(({station,exit,row})=>`<li>${esc(placeName({station,exit}))}<br>${row.brand.ranks[0].rank}위 ${esc(branchName(row))} 왕복 ${row.need}분 ${brandLink(row.brand,'원문')}</li>`).join('')}</ul>
        ${source(data)}</details>`:''
      $('.cf-impact').innerHTML=`<strong>${left}분 안에 왕복, 주문 ${shorter}분 → ${longer}분</strong>
        <p>AI 3위 안에서 갈 수 있던 출구 ${possible.toLocaleString('ko-KR')}곳 중 ${changed}곳은 추천이 바뀌고 ${lost}곳은 후보가 사라져요.</p>${recovery}`
    }
    field.addEventListener('change',update)
    update()
  }

  function tune() {
    const shown=$('[data-decision-store]')
    const exit=shown?.dataset.decisionExit || plan.exit
    const row=shown?shown.dataset.decisionStore && selectedCafe(data,{...plan,exit},Number(shown.dataset.decisionStore)):chosen()
    const detail=row?`<p>${esc(exit)}번 걷기 ${2*row.walk}분 + 주문 ${plan.order}분 + 여유 ${plan.spare}분 = ${row.need}분</p>`:''
    const pinned=manual?`<p>직접 고른 ${esc(branchName(manual))}에서 다시 계산해요.</p>`:''
    open('시간을 어떻게 잡을까요?',`${pinned}${detail}${select(plan,'order','주문하고 받기',minutes(1,20))}
      ${select(plan,'spare','여유 시간',minutes(0,10))}
      ${select(plan,'speed','걷는 속도',[[60,'분당 60m'],[75,'분당 75m'],[90,'분당 90m']])}
      <p>걸음은 편도마다 분 단위로 올려요. 대기 줄과 신호에 맞춰 넉넉히 잡으세요.</p>
      ${buttons('apply','다시 계산','cf-main')}`)
    emit('settings')
  }
  const snapshotKey=saveCoffeeChoice
  // A route below third place is an explicit alternative, never a silent
  // replacement for a pinned shop. List its rank wherever we preview it.
  function savedShop(week,p,store,only='') {
    if (!week) return null
    if (store!=null) return selectedCafe(week,p,store,only)
    const result=outAndBack(week,p,only)
    return result.pick || furtherChoice(week,p,result)
  }
  const extraRank=x=>x && !x.brand.top?x.brand.ranks[0].rank+'위까지 보면 ':''
  function savedPreview({plan:p,store}) {
    const weekly=w=>savedShop(w,p,store,focus)
    const old=weekly(meta.previous),now=weekly(data)
    return {old,now,change:meta.previous && old?.store!==now?.store}
  }
  function clearComparison() {
    const comparison=$('.cf-shift')
    comparison.textContent=''
    comparison.removeAttribute('data-late')
  }
  function savedLabel() {
    const entries=listSaved()
    const n=entries.filter(p=>savedPreview(p).change).length
    const label=n?'내 출구 '+n+'곳 변화':entries.length?'내 출구 '+entries.length:'내 출구'
    const button=$('[data-cf=saved]')
    button.querySelector('span').textContent=label
    button.setAttribute('aria-label',label+', 출구와 단골 저장')
    const quick=$('[data-cf=usual]')
    if (!quick) return
    const saved=entries.find(entry=>sameDoor(entry.plan,plan))
    quick.hidden=!!invite || !!saved && snapshotKey(saved)===snapshotKey({plan,store:storeToSave(),fixed})
    const restoreLabel=saved && saved.plan.order!==plan.order && saved.plan.minutes===plan.minutes?
      '주문 '+saved.plan.order+'분 복원':saved?'평소 '+saved.plan.minutes+'분 복원':plan.minutes+'분 저장'
    quick.querySelector('span').textContent=restoreLabel
    quick.setAttribute('aria-label',placeName(plan)+' '+quick.querySelector('span').textContent)
    clearComparison()
    if (active || $('.cf-running')) return
    const comparison=$('.cf-shift')
    setText($('.cf-setup h1'),coffeeQuestion)
    const weekly=$('.rt-new')
    if (weekly) weekly.hidden=false
    const short=$('.cf-ticket[data-fit=false] .cf-outcome')
    if (short && chosen()) short.textContent=(saved?.store===chosen().store?'단골은 ':'지금은 ')+(-chosen().spare)+'분 부족해요'
    labelBudget()
    if (lockedEnd) {refreshMeeting();return}
    if (invite || reply || previewDelay() || $('.rt-sent')) return
    const base=saved || baseline
    const {plan:usual,store}=base
    if (!sameDoor(usual,plan)) return
    const regular=store===null?outAndBack(data,usual).pick:selectedCafe(data,usual,store)
    const today=regular && selectedCafe(data,plan,regular.store)
    const title=x=>x?chainName(x.brand.name)+' '+x.need+'분':'후보 없음'
    const changedTime=usual.minutes!==plan.minutes
    if (today && !today.fits && regular.fits) {
      if (short && today.store===chosen().store) return
      comparison.dataset.late='true'
      const prefix=saved?(store===null?'평소 '+usual.minutes+'분엔 가능했던 ':'단골 '):usual.minutes+'분엔 가능했던 '
      comparison.textContent=prefix+chainName(regular.brand.name)+' '+(-today.spare)+'분 부족'
    } else if (saved && today && !regular.fits && today.fits) {
      comparison.textContent='오늘은 '+title(today)+' 가능'
    } else if (changedTime && regular && result.pick && regular.store!==result.pick.store && !manual) {
      comparison.textContent=usual.minutes+'분엔 '+chainName(regular.brand.name)+', 지금은 '+title(result.pick)
    } else if (saved && meta.previous && !manual && !meta.archive) {
      const before=outAndBack(meta.previous,plan).pick
      if (before?.store!==result.pick?.store) {
        if (weekly) weekly.hidden=true
        const previous=Date.parse(data.week)-Date.parse(meta.previous.week)===7*86400000?'지난주':'이전 측정'
        comparison.textContent=previous+' '+title(before)+', 이번 주 '+title(result.pick)
      }
    }
  }
  const storeToSave=()=>manual?.store ?? (focus?chosen()?.store:null) ?? null
  function savedPlaces() {
    const entries=listSaved()
    const shown=(x,w)=>`<div><time datetime="${w.week}">${w.week}</time> ${x?extraRank(x)+brandLink(x.brand)+' '+esc(x.shop[1]||x.shop[2])+' '+x.need+'분'+(x.fits?'':' (시간 부족)'):'후보 없음'}</div>`
    const rows=entries.map((entry,i)=>{
      const {plan:p}=entry
      const {old,now,change}=savedPreview(entry)
      const encoded=snapshotKey(entry)
      return `<div class="cf-saved">
        <button type="button" data-cf="recall" data-plan="${encoded}">${placeName(p)}${entry.fixed?'만':''}<br>${p.minutes}분${p.order!==3?', 주문 '+p.order+'분':''}${i===0?' (첫 화면)':''} ${sign('next')}</button>
        <button type="button" data-cf="forget" data-plan="${encoded}" aria-label="${placeName(p)} 지우기">지우기</button>
        <div class="cf-recent">${change?shown(old,meta.previous):''}${shown(now,data)}</div>
      </div>`
    }).join('')
    const present=entries.some(x=>sameDoor(x.plan,plan))
    const name=storeToSave()!==null?esc(branchName(chosen())):'매주 새 추천'
    const pin=storeToSave()===null && chosen() && (entries.length<5 || present)
    const regular=pin?buttons('pin',esc(chainName(chosen().brand.name))+' 단골로 저장','cf-new-time'):''
    const rushed={...plan,minutes:plan.minutes-2}
    const usual=pin && !focus && validBreak(rushed) && selectedCafe(data,rushed,chosen().store)
    const other=usual && !usual.fits && (outAndBack(data,rushed).pick || (!fixed && fallbackTrip(data,rushed,usual)))
    const preview=other?`<p class="cf-late-example">${rushed.minutes}분만 남는 날엔 ${other.exit || plan.exit}번에서 ${brandLink(other.brand)} ${other.need}분${other.exit?'<small>출구 간 이동 시간 제외</small>':''}</p>`:''
    open('내 출구',`<p>다시 열면 맨 위 출구부터 보여요.</p>
     ${rows}${focus?'<p>지금은 이 브랜드만 찾아요. 첫 화면은 모든 브랜드를 비교해요.</p>':''}
     <p>${placeName(plan)}${fixed?'만':''}, ${plan.minutes}분, 주문 ${plan.order}분<br>${name}</p>
     ${entries.length>=5 && !present?'<p>다섯 개까지 저장할 수 있어요. 먼저 한 곳을 지워 주세요.</p>':buttons('save',present?'지금 조건으로 바꿔 저장':'첫 화면으로 저장','cf-main')}
     ${regular}${preview}
     <p id="cf-save-status" role="status"></p>${source(data)}`)
    emit('saved')
  }
  // Keep the static prediction out of the running walk, including at 00:00.
  function markWalk(timer) {
    if (sessionOnly || (!timer && !history.state?.coffeeEnd)) return
    // Remember only this entry's end, including when the page sleeps
    // through cleanup. Opening the ordinary link anew is a fresh visit.
    const coffeeEnd=timer?{page:location.hash,route:coffeeLink(timer.plan,timer.store),ref:timer.ref,end:timer.end}:null
    try {history.replaceState({...history.state,coffeeEnd},'')} catch {}
  }
  const sameWalk=()=>active && !lockedEnd && !reply && !$('.rt-sent,.cf-ended') && sameDoor(active.timer.plan,plan) &&
    ['minutes','order','speed','spare'].every(key=>plan[key]===active.timer.plan[key]) && active.timer.store===chosen()?.store
  function timedRoute() {
    if (!sameWalk()) return false
    const {timer,pick,data:week}=active
    markWalk(timer)
    $('#cf-result').innerHTML=`<section class="cf-ticket cf-running">
      <h2>${branchLink(pick)}</h2>
      <p>${placeName(timer.plan)} 복귀 <b>${clock(timer.end)}</b></p>
      <div class="cf-links">${buttons('clock-route',sign('map')+' 길 보기') }
        ${buttons('go',clockAction(pick,true))}</div>
      ${buttons('finish-plan','타이머 끝내고 새로 계산')}
      <div class="cf-note">${source(week)}</div>
    </section>`
    placeStatus()
    return true
  }
  // A confirmed meeting keeps counting down beside a different walk.
  function labelTimer() {
    if (!active && lockedEnd) return refreshMeeting()
    if (active) clearComparison()
    if (timedRoute()) {
      $('.cf-setup h1').textContent='출발할 때 정한 약속'
      labelBudget()
      return
    }
    if (active) $('.cf-setup h1').textContent='다른 조건 미리보기'
    const when=$('.rt-board:not(.is-later) .rt-when')
    if (when) when.textContent=active?'비교':'지금'
    const button=$('#cf-result [data-cf=go]')
    if (button) button.innerHTML=sharedBudget && !active?
      '<span>남은 시간 확인</span><small>확인 후 시간 재기</small>':clockAction(chosen(),!!active,$('.rt-board')?plan.exit:'')
    labelBudget()
    if (lockedEnd) refreshMeeting()
  }
  function labelBudget() {
    $('#cf-budget').textContent=active?(sameWalk()?'설정 시간':'비교 시간'):lockedEnd?'설정 시간':reply && !changed?'처음 정한 시간':sharedBudget?'제안 기준':!invite && listSaved().some(x=>sameDoor(x.plan,plan))?'오늘 남은 시간':'약속까지'
    $('#cf-minutes').setAttribute('aria-label',active || lockedEnd?'계산에 쓴 시간':sharedBudget?'제안받은 시간, 지금 남은 시간으로 바꾸기':'약속까지 남은 시간')
    for(const [key,word] of [['less','줄이기'],['more','늘리기']]) {
      $('[data-cf='+key+']').setAttribute('aria-label',(active || lockedEnd?'설정':'남은')+' 시간 1분 '+word)
    }
  }
  function showEnded(end,pick,week) {
    clearComparison()
    $('.cf-setup h1').textContent='출발할 때 정한 약속'
    $('#cf-budget').textContent='설정 시간'
    $('#cf-result').innerHTML=`<section class="cf-ticket cf-running cf-ended">
      <h2>${placeName(plan)} 약속이 끝났어요</h2>
      <p>${pick?branchLink(pick):''} ${clock(end)}</p>
      ${buttons('finish-plan','새 약속 계산하기')}
      <div class="cf-note">${source(week)}</div>
    </section>`
    placeStatus()
  }
  function clearClock(expired=false) {
    const ended=expired && sameWalk()?active:null
    if (tickId) clearInterval(tickId)
    tickId=0
    active=null
    displayed=null
    sessionOnly=false
    refreshDialog?.()
    if ($('#cf-resume')) {
      $('#cf-resume').remove()
      if ($('.cf-ended')) return
      if (ended) {
        showEnded(ended.timer.end,ended.pick,ended.data)
        return
      }
      markWalk(null)
      if (data===earlier && !reply && !$('.rt-sent')) {
        currentWeek()
        apply(plan,'reset')
        return
      }
      if ($('.cf-running')) showDelay(0)
      savedLabel()
      labelTimer()
    }
  }
  function updateClock() {
    if (!active) return
    const now=Date.now()
    const {timer,pick}=active
    const adjust=$('.rt-adjust[data-extended]')
    if (adjust) {
      delete adjust.dataset.extended
      adjust.textContent='주문 '+plan.order+'분 바꾸기'
    }
    const {stage,label}=remaining(timer,now)
    const before=stage==='buy'
    const text=before?'가게에서 나설 때까지':stage==='return'?'출구로 돌아가세요':'약속 시각이 됐어요'
    const banner=$('#cf-resume')
    if (banner) {
      const name=sameWalk()?'':placeName(timer.plan)+' '+clock(timer.end)+' / '
      const words=name+branchName(pick)+'\n'+text+' '+label
      if (banner.textContent!==words) banner.textContent=words
    }
    if (displayed!==stage) {
      if (displayed && stage==='return') emit('turn')
      if (displayed && stage==='over') emit('over')
      displayed=stage
      announce(text)
    }
    if (stage==='over') {
      const finish=$('[data-cf=finish-plan]')
      if (finish && finish.textContent!=='새 약속 계산하기') finish.textContent='새 약속 계산하기'
      const resume=$('#cf-result [data-cf=go]')
      if (resume && resume.textContent!=='복귀 시계 보기') resume.textContent='복귀 시계 보기'
    }
    if (now>=timer.end+300000) {
      // A map or confirmation may have opened before this clock started.
      if (!lockedEnd && !refreshDialog) estimate(now)
      forgetClock()
      if (modal.open && $('#cf-ticking')) modal.close()
      clearClock(true)
      return
    }
    const counter=$('#cf-ticking')
    if (!counter) return
    counter.textContent=label
    $('#cf-stage').textContent=text
    $('#cf-leave').hidden=!before
    const record=$('#cf-record')
    const reset=$('[data-cf=queue-reset]')
    if (reset) reset.hidden=!before
    if ($('[data-cf=queue-start]')) record.hidden=!before
    const summary=$('#cf-now')
    if (summary) setText(summary,text+' '+label+' / 약속 '+clock(timer.end))
    const ending=$('#cf-record-until')
    if (ending && active.orderStart!=null)
      setText(ending,clock(Math.min(timer.end+300000,active.orderStart+1200000)))
    if (active.orderStart!=null && active.orderEnd==null)
      setText($('#cf-elapsed'),timeLeft(now-active.orderStart))
    const conflict=$('#cf-conflict')
    if (conflict) conflict.hidden=stage==='over'
    $('#cf-return').textContent=before?'약속 '+clock(timer.end)+', 돌아오는 길에 '+(pick.walk+timer.plan.spare)+'분을 남겨요.':
      stage==='return'?'약속 '+clock(timer.end)+', '+placeName(timer.plan)+'로 돌아가요.':'타이머를 마치고 새로 계산할 수 있어요.'
    const scene=modal.querySelector('[data-scene]')
    scene.dataset.scene=stage
    const elapsed=Math.max(0,now-timer.start)
    const part=before?Math.min(1,elapsed/(pick.walk*60000)):Math.max(0,1-(now-timer.turn)/(pick.walk*60000))
    const walker=scene.querySelector('[data-walker]')
    const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches
    walker.setAttribute('transform','translate('+Math.round(225+266*(reduce?(before?1:0):part))+' 178) scale('+(before?1:-1)+' 1)')
    for(const [i,leg] of [...walker.querySelectorAll('[data-foot]')].entries()) {
      const angle=reduce || !part || part===1?0:Math.sin(elapsed/320)*22*(i?-1:1)
      leg.setAttribute('transform','rotate('+angle+' 0 -28)')
    }
  }
  let rawClock=null
  // Keep taps in this tab and on this one walk. The only value that can
  // survive the walk is the whole-minute allowance explicitly saved below.
  function orderRecord() {
    const box=$('#cf-record')
    if (!box || !active) return
    const {timer,orderStart,orderEnd,data:week}=active
    const cutoff=`<small>${clock(timer.end+300000)}에 미저장 기록이 사라져요.</small>`
    if (orderStart==null) {
      box.innerHTML=buttons('queue-start','줄 서기 시작')+'<small>주문 시간을 이 탭에서 재요.</small>'
      return
    }
    if (orderEnd==null) {
      box.innerHTML=buttons('queue-end','커피 받았어요')+'<small>줄 선 시간 <span id="cf-elapsed"></span>. <span id="cf-record-until"></span>까지 재요.<br>새로고침하면 측정이 사라져요.</small>'
      return
    }
    const elapsed=orderEnd-orderStart
    const order=Math.ceil(elapsed/60000)
    if (elapsed<1000 || order>20) {
      box.innerHTML='<p>1초부터 20분까지 잴 수 있어요.</p>'+buttons('queue-reset','다시 재기')
      return
    }
    const saved=listSaved().find(x=>sameDoor(x.plan,timer.plan))
    const setting={plan:{...(saved?.plan || timer.plan),order},store:saved?.store??null,
      fixed:saved?.fixed??(sessionOnly?active.fixed:get(scopeKey)===scopeOf(timer))}
    const next=setting.plan
    const row=savedShop(week,next,setting.store)
    const result=row?.fits?extraRank(row)+branchLink(row)+' 왕복 '+row.need+'분':
      setting.store!=null?'단골까지 시간 부족':'AI 6위 안에 후보 없음'
    const scope=setting.store!=null?'단골 유지':'모든 후보에 적용'
    box.innerHTML=`<p>줄 서서 받기까지 <b>${timeLeft(Math.ceil(elapsed/1000)*1000)}</b></p>
      <p>${placeName(next)}에서 ${next.minutes}분 남으면<br>${result}</p>
      ${buttons('queue-save','다음부터 주문 '+order+'분으로 저장')}
      <small>${scope}. 이 기기의 첫 출구로 저장해요.</small>
      <span id="cf-save-feedback" role="status"></span>
      ${buttons('queue-reset','다시 재기')}${cutoff}`
    active.setting=setting
    active.previousChoice=saved?snapshotKey(saved):null
  }
  function measureOrder(key) {
    if (!active || !$('#cf-record')) return
    if (!sessionOnly && rawClock!==get(timerKey)) {readExisting();return}
    const now=Date.now()
    updateClock()
    if (!active || key==='queue-reset' && now>=active.timer.turn) return
    if (key==='queue-save') {
      const {setting,previousChoice}=active
      if (!setting) return
      const entries=listSaved()
      const current=entries.find(x=>sameDoor(x.plan,setting.plan))
      const next=entries.filter(x=>x!==current)
      const box=$('#cf-record')
      if (previousChoice!==(current?snapshotKey(current):null)) {
        orderRecord()
        updateClock()
        $('#cf-save-feedback').textContent='다른 창에서 조건이 바뀌었어요. 다시 확인해 주세요.'
      } else if (next.length>=5 || !put(savedKey,JSON.stringify([snapshotKey(setting),...next.map(snapshotKey)]))) {
        $('#cf-save-feedback').textContent=next.length>=5?'내 출구가 다섯 곳 찼어요. 한 곳을 지운 뒤 다시 저장하세요.':'이 기기에 저장할 수 없어요. 주문 시간을 기억해 두세요.'
      } else {
        box.textContent='주문 '+setting.plan.order+'분으로 저장했어요. 현재 시계는 그대로예요. 다음 약속은 내 출구에서 열 수 있어요.'
        active.savedOrder=box.textContent
        offerNextVisit()
        savedLabel()
      }
      return
    }
    if (key==='queue-start') {
      if (now<active.timer.start || now>=active.timer.turn) {updateClock();return}
      active.orderStart=now
    } else if (key==='queue-end') {
      if (active.orderStart==null) return
      active.orderEnd=now
    } else {
      delete active.orderStart
      delete active.orderEnd
      delete active.setting
    }
    orderRecord()
    updateClock()
    $('#cf-record button:not([hidden])')?.focus({preventScroll:true})
    // Return instructions stay ahead of a future preference.
    if (key==='queue-end' || key==='queue-reset') modal.scrollTop=0
  }
  function offerNextVisit() {
    const button=$('#cf-dialog [data-cf=stop]')
    if (button && active?.savedOrder && sameWalk() && !focus && meta.landing.kind==='home') {
      button.textContent='끝내고 주문 '+active.setting.plan.order+'분 적용'
      button.dataset.nextVisit='true'
    }
  }
  function showClock(already=false) {
    if (!active) return
    const {timer,pick,data:d}=active
    open(placeName(timer.plan)+' 복귀',`<div class="cf-count">
      ${already?'<p id="cf-conflict" role="status">진행 중인 타이머예요. 새로 시작하려면 이 타이머를 끝내세요.</p>':''}
      <h3 id="cf-stage"></h3><strong role="timer" id="cf-ticking"></strong>
      <small class="cf-assumption">${walkBasis(timer.plan)}</small>
      ${street(timer.plan.exit,pick.metres,'ready')}
      <b>${branchLink(pick)}</b>
      <p id="cf-leave">${clock(timer.turn)}에 가게에서 나와요.</p>
      <p id="cf-return"></p>
      <div id="cf-record"></div>
      <div>${storeMap(pick,'지도 열기')} ${buttons('stop','타이머 끝내기')}</div>
      <small>${sessionOnly?'이 탭을 닫거나 새로고침하면 타이머가 사라져요. ':''}이 화면에서만 시간을 보여 줘요. 소리나 잠금 화면 알림은 없어요.</small>
      ${source(d)}</div>`)
    const summary=document.createElement('span')
    summary.id='cf-now'
    summary.setAttribute('aria-hidden','true')
    $('#cf-dialog-name').after(summary)
    modal.onscroll=()=>modal.classList.toggle('cf-scrolled',modal.scrollTop>105)
    if (active.savedOrder) {
      $('#cf-record').textContent=active.savedOrder
      offerNextVisit()
    }
    else orderRecord()
    updateClock()
  }
  function resumeClock(openNow=false) {
    if (tickId || !active) return
    if (!$('#cf-resume')) {
      const banner=document.createElement('button')
      banner.type='button'
      banner.id='cf-resume'
      banner.dataset.cf='resume'
      $('.cf-header').after(banner)
    }
    labelTimer()
    refreshDialog?.()
    tickId=setInterval(updateClock,250)
    updateClock()
    if (openNow && active) showClock()
  }
  function syncScope() {
    if (ownScope || changed || !atHome || !sameWalk()) return
    const only=get(scopeKey)===scopeOf(active.timer)
    if (fixed===only) return
    setFixed(only)
    $('#cf-location').innerHTML=placeButtons(plan,fixed,true)
  }
  function readExisting() {
    if (sessionOnly) return
    const raw=get(timerKey)
    if (rawClock===raw && tickId) {updateClock();return}
    const reopened=modal.open && !!$('#cf-ticking')
    if (reopened) modal.close()
    clearClock(active && Date.now()>=active.timer.end+300000)
    rawClock=raw
    active=resume(raw)
    if (active) {syncScope();resumeClock(reopened)}
  }
  function confirmMinutes(picked,{deadline},freshMinutes=plan.minutes) {
    const initial=clock(deadline)
    open('약속 시각이 맞나요?',`<p>처음 계산한 약속은 <b>${initial}</b>예요.</p>
      <p><span data-left></span><span data-trip-need> ${branchLink(picked)}까지 다녀오려면 ${picked.need}분이 필요해요.<span data-late></span></span></p>
      <div data-keep="${picked.store}" data-fresh-minutes="${freshMinutes}"></div>
      ${buttons('fresh','지금부터 '+freshMinutes+'분 재기 (<span data-new-end></span> 복귀)','cf-new-time')}${source(data)}`)
    const keep=$('[data-keep]')
    watchDialog(deadline,(now,left)=>{
      setText($('[data-new-end]'),clock(now+freshMinutes*60000))
      const minutes=Math.floor(left/60000)
      const fits=minutes>=picked.need
      setText($('[data-left]'),left<=0?'처음 잡은 약속 시각이 지났어요.':timeLeft(left)+' 남음.')
      $('[data-trip-need]').hidden=left<=0
      setText($('[data-late]'),fits?'':' 지금 출발하면 늦어요.')
      const key=fits?'original':minutes>=3?'recalculate':''
      if ((keep.firstElementChild?.dataset.cf || '')!==key) {
        const focused=keep.contains(document.activeElement)
        keep.innerHTML=key?buttons(key,'','cf-main'):''
        if (focused) $('[data-cf=close]').focus({preventScroll:true})
      }
      setText(keep.firstElementChild,fits?initial+'까지 시간 재기':minutes+'분으로 다시 계산')
    })
    emit('time_check')
  }
  function rememberClock(timer,pick) {
    estimate(timer.start)
    rawClock=JSON.stringify(timer)
    sessionOnly=!put(timerKey,rawClock)
    if (!sessionOnly) put(scopeKey,fixed?scopeOf(timer):null)
    active={pick,data,timer,fixed}
  }
  function forgetClock() {
    if (sessionOnly || rawClock!==get(timerKey)) return
    put(timerKey,null)
    if (get(scopeKey)===scopeOf(active.timer)) put(scopeKey,null)
  }
  function walkAfterReply(next,item,start,now,only) {
    readExisting()
    if (active) {showClock(true);return}
    const timer=beginWalk(data,next,item,now,'',start+next.minutes*60000)
    if (!timer) return
    reply=undefined
    apply(next,'',item.store)
    setFixed(only)
    if ($('[data-cf=fixed-exit]')) $('[data-cf=fixed-exit]').setAttribute('aria-pressed',String(!fixed))
    views.classList.remove('rt-inbox')
    $('.rt-home')?.remove()
    $('[data-cf=read-reply]')?.remove()
    rememberClock(timer,item)
    emit('ask_go')
    emit('go')
    resumeClock(true)
  }
  function startClock(mode='',now=Date.now()) {
    const confirmation=mode && $('#cf-dialog[open] [data-keep]')
    const picked=confirmation?selectedCafe(data,plan,Number(confirmation.dataset.keep),focus):clockTarget(now)
    const freshMinutes=confirmation?Number(confirmation.dataset.freshMinutes):plan.minutes
    if (!picked?.fits) return
    if (reply && !changed && !active) {requests.receive(data,reply);return}
    if (sessionOnly && active) {showClock(true);return}
    readExisting()
    if (active) {
      showClock(true)
      announce('먼저 시작한 타이머를 열었어요.')
      return
    }
    if (sharedBudget && mode!=='fresh') {
      open('지금도 '+plan.minutes+'분 남았나요?',
        '<p>링크에는 만날 시각이 없어요. 늦게 열었다면 남은 시간을 줄여 주세요.</p>'+
        buttons('adjust-time','남은 시간 바꾸기','cf-main')+
        buttons('fresh','지금부터 '+plan.minutes+'분 재기','cf-new-time')+source(data))
      emit('time_check')
      return
    }
    const {route,at}=meeting(now)
    const budget=revisitTime(route,at,now)
    if (mode==='recalculate') {
      if (budget.minutes<3) {confirmMinutes(picked,budget,freshMinutes);return}
      if (now<estimatedAt) {confirmMinutes(picked,budget,freshMinutes);return}
      apply({...plan,minutes:Math.min(45,budget.minutes)},'time')
      estimate(now,budget.deadline)
      return
    }
    const original=mode==='original' || (lockedEnd && mode!=='fresh')
    const tooLate=budget.minutes<picked.need || now<estimatedAt
    const changedShop=picked.store!==chosen()?.store
    if (mode!=='fresh' && (tooLate || (!mode && (changedShop || now-estimatedAt>=30000)))) {
      confirmMinutes(picked,budget,freshMinutes)
      return
    }
    const timed=original?route:freshMinutes===plan.minutes?plan:{...plan,minutes:freshMinutes}
    const timer=beginWalk(data,timed,picked,now,picked.brand.top?focus:picked.brand.id,original?budget.deadline:undefined)
    if (!timer) return
    if (timed!==plan || changedShop) apply(timed,'choose',picked.store)
    sharedBudget=false
    rememberClock(timer,picked)
    emit('go')
    resumeClock(true)
  }
  function stop() {
    if (sessionOnly || rawClock===get(timerKey)) {
      if (!lockedEnd) estimate()
      forgetClock()
      clearClock()
      rawClock=null
      modal.close()
      emit('stop')
      notify('타이머를 마쳤어요.')
      return
    }
    readExisting()
    notify('다른 탭에서 바꾼 타이머를 확인하세요.')
  }
  build()
  if (sent) {requests.watch(data,sent);emit('sent_resume')}
  if (ended) showEnded(mark.end,manual,data)
  readExisting()
  if (ended && !active) {
    const stale=readWalk(rawClock,[data],mark.end)
    if (stale && stale.timer.end===mark.end && coffeeLink(stale.timer.plan,stale.timer.store)===mark.route) {
      put(timerKey,null)
      if (get(scopeKey)===scopeOf(stale.timer)) put(scopeKey,null)
      rawClock=null
    }
  }
  if (sharedBudget) labelTimer()
  if (reply) requests.receive(data,reply)
  if (active) emit('resume')
  else if (last) emit('revisit')
  const boardChanged=()=>{if (active) updateClock();refreshMeeting();refreshDialog?.();requests.refresh()}
  window.addEventListener('pageshow',()=>{readExisting();boardChanged()})
  document.addEventListener('visibilitychange',boardChanged)
  window.addEventListener('storage',event=>{
    if (event.key===timerKey || !event.key) readExisting()
    if (event.key===scopeKey) syncScope()
    if (event.key===savedKey || !event.key) {
      savedLabel()
      if (modal.open && $('#cf-save-status')) savedPlaces()
    }
  })
  function bindMinutes() {
    const field=$('#cf-minutes')
    field.readOnly=false
    let editing
    field.addEventListener('focus',()=>field.select())
    // A touch browser can move the caret again after focus.
    field.addEventListener('click',()=>setTimeout(()=>{
      if (document.activeElement===field && !editing) field.select()
    },0))
    function readMinutes() {
      const raw=field.value.normalize('NFKC').trim().replace(/\s*분$/,'')
      const n=Number(raw)
      return /^\d{1,2}$/.test(raw) && n>=3 && n<=45?n:null
    }
    function invalidMinutes(invalid) {
      if (invalid===field.hasAttribute('aria-invalid')) return
      if (invalid) {
        field.setAttribute('aria-invalid','true')
        field.setAttribute('aria-describedby','cf-notice')
        notify('3~45분 사이의 정수를 입력하세요.')
      } else {
        field.removeAttribute('aria-invalid')
        field.removeAttribute('aria-describedby')
        notify('')
      }
      for (const node of [$('#cf-result'),$('#cf-details')]) node.inert=invalid
    }
    function editMinutes() {
      if (!editing) editing={plan,estimatedAt,lockedEnd,sharedBudget,changed,delay:previewDelay(),
        href:location.href,state:history.state,notice:$('#cf-notice').textContent}
      const n=readMinutes()
      // Do not publish a prefix such as 4 or 10 while the field says 46 or 100.
      if (n===null && plan.minutes!==editing.plan.minutes) {
        const raw=field.value
        restoreEdit(editing)
        field.value=raw
      }
      invalidMinutes(n===null)
      // A first digit can shorten the preview. The next digit still belongs
      // to the same edit, so use the delay selected before typing.
      if (n!==null && n!==plan.minutes) apply({...plan,minutes:n},'time',null,{wait:editing.delay})
    }
    function restoreEdit(old) {
      if (old.plan.minutes!==plan.minutes) apply(old.plan,'time')
      if (old.delay!==previewDelay()) previewReply(old.delay)
      ;({estimatedAt,lockedEnd,sharedBudget,changed}=old)
      if (lockedEnd) {
        clearComparison()
        labelBudget()
        refreshMeeting()
      }
      notify(old.notice)
      try {
        history.replaceState(old.state,'',old.href)
        entered=location.href
      } catch {}
    }
    function finishMinutes(cancel=false) {
      const old=editing
      editing=null
      const invalid=readMinutes()===null
      invalidMinutes(false)
      if (old && (cancel || invalid || readMinutes()===old.plan.minutes)) {
        restoreEdit(old)
        if (!cancel && invalid) notify('3~45분만 입력할 수 있어 '+old.plan.minutes+'분으로 되돌렸어요.')
      }
      updateField()
      if (sharedBudget) labelTimer()
    }
    field.addEventListener('input',e=>{if (!e.isComposing) editMinutes()})
    field.addEventListener('compositionend',editMinutes)
    field.addEventListener('blur',()=>finishMinutes())
    field.addEventListener('keydown',e=>{
      if (e.isComposing || e.keyCode===229) return
      if (e.key==='Escape' || e.key==='Enter') {
        e.preventDefault()
        finishMinutes(e.key==='Escape')
        field.select()
        return
      }
      const keys={ArrowUp:1,ArrowRight:1,ArrowDown:-1,ArrowLeft:-1,Home:3-plan.minutes,End:45-plan.minutes}
      if (!Object.hasOwn(keys,e.key) || e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return
      e.preventDefault()
      field.value=String(Math.max(3,Math.min(45,plan.minutes+keys[e.key])))
      editMinutes()
      field.select()
    })
  }
  function guardCalculation(event) {
    const element=event.target
    const area=element.closest?.('[data-cf-general]')
    if (!area && !element.closest?.('[data-cf=recall]')) return
    const question=views.classList.contains('rt-inbox') || $('.rt-sent')
    const behindPreview=$('.rt-board.is-later') &&
      (area?.id==='cf-details' || area?.id==='cf-result' && !element.closest('.rt-board'))
    if (question || behindPreview) {
      event.preventDefault()
      event.stopImmediatePropagation()
    }
  }
  for (const event of ['click','pointerdown','keydown','input','compositionend','change']) {
    views.addEventListener(event,guardCalculation,true)
  }
  // A touch may blur an invalid field and uncover an old action before
  // the click arrives. That same gesture must never start the old plan.
  let blockedTap=false
  views.addEventListener('pointerdown',e=>{
    blockedTap=$('#cf-minutes').hasAttribute('aria-invalid') && !e.target.closest('.cf-time')
  },true)
  views.addEventListener('keydown',()=>{blockedTap=false},true)
  views.addEventListener('click',e=>{
    if (!blockedTap) return
    blockedTap=false
    e.preventDefault()
    e.stopPropagation()
  },true)
  views.addEventListener('change',e=>{
    if (e.target.id==='rt-delay') {
      previewReply(Number(e.target.value))
      const target=$('#rt-delay') || $('[data-cf=later]') || $('#cf-minutes')
      target.focus({preventScroll:true})
      target.scrollIntoView({block:'nearest'})
      announceDelay()
      return
    }
    const field=e.target.dataset.pairField
    if (field && previewPair) {
      const {trip,pair:{a,b}}=previewPair
      const value=e.target.value
      const first=field==='a'?value:field==='b' && value===a.exit?b.exit:a.exit
      const second=field==='b'?value:field==='a' && value===b.exit?a.exit:b.exit
      editPair(trip.station,field==='store'?Number(value):a.store,first,second,field)
      return
    }
    if (e.target.id==='cf-service') {
      showAnswer(e.target.value)
      emit('service')
      return
    }
  })
  views.addEventListener('toggle',e=>{
    const d=e.target
    if (!d.isConnected || !d.open || !d.dataset.cfPanel) return
    if (d.dataset.cfPanel==='week') {
      $('#cf-survey').innerHTML=surveyText(meta,plan)
      updateLinks()
    }
  },true)
  views.addEventListener('click',e=>{
    const link=e.target.closest('[data-cf-link]')
    if (link) emit(link.dataset.cfLink)
    const summary=e.target.closest('summary')
    if (summary && summary.parentElement.dataset.cfPanel && !summary.parentElement.open) emit(summary.parentElement.dataset.cfPanel)
    const b=e.target.closest('button') || (!link && e.target.closest('.cf-contrast')?.querySelector('[data-cf=compare]'))
    if (!b || b.disabled) return
    if (b.hasAttribute('data-tr-check')) {
      $('#tr-check').scrollIntoView({block:'center'})
      $('#tr-check :is(button,a)')?.focus()
      return
    }
    const {cf,station,exit,minutes,store,plan:encoded}=b.dataset
    if (b.dataset.rt) {requests.press(b);return}
    switch(cf) {
      case 'wait':case 'later': {
        const wait=Number(b.dataset.wait || 0)
        previewReply(wait)
        const target=$('.rt-tools [data-wait="'+wait+'"]') || $('[data-cf=later]') || $('#cf-minutes')
        window.scrollTo(0,0)
        target.focus({preventScroll:true})
        target.scrollIntoView({block:'nearest'})
        const result=$('.rt-decision h2')
        if (result && result.getBoundingClientRect().bottom>innerHeight)
          result.scrollIntoView({block:'nearest'})
        if ($('.rt-board')) announceDelay()
        else announceChoice()
        if (wait) emit('ask_preview')
        break
      }
      case 'apply-delay': {
        // Replace the preview first so a new time cannot be counted twice.
        const delay=previewDelay()
        if (!delay || plan.minutes-delay<3) break
        applyWait({...plan,minutes:plan.minutes-delay},'time')
        const panel=$('#cf-details [data-cf-panel=why]')
        panel.open=true
        const header=panel.querySelector('summary')
        header.focus({preventScroll:true})
        header.scrollIntoView({block:'nearest'})
        announce(plan.minutes+'분 기준으로 추천을 다시 계산했어요.')
        break
      }
      case 'later-walk': {
        const rows=replyBoard(data,plan,manual?.store??null,fixed).options
        const row=store?rows.find(item=>item.store===Number(store)):replyTarget(rows,previewDelay())
        if (!row) break
        openRoute(row,previewDelay())
        break
      }
      case 'fixed-exit':changeScope(!fixed);break
      case 'sent-route':requests.route(Number(b.dataset.item),openRoute);break
      case 'new-plan':
        requests.reset()
        emit('sent_new')
        if (data===earlier) {
          currentWeek()
          apply(plan)
        } else placeStatus()
        estimate()
        previewReply(0)
        notify('새 약속까지 남은 시간을 정하세요. 이미 보낸 링크의 시각은 바뀌지 않아요.')
        $('#cf-minutes').focus()
        break
      case 'ask':
        if (active) {showClock(true);break}
        if (reply && !changed) requests.receive(data,reply)
        else {
          const {route,at,store}=questionPlan(Date.now())
          requests.ask(data,route,store,fixed,at,!!lockedEnd)
        }
        break
      case 'read-reply':requests.receive(data,reply);break
      case 'sample': {
        const brand=data.brands.find(item=>item.id===b.dataset.brand)
        const source=questionSource(data), basis=voteBasis(data,brand,brandLink)
        const chart=brand?voteReach(data,plan,previewDelay(),brandLink):''
        open('어떤 답을 비교했나요?',brand?basis+chart+source:source+basis)
        break
      }
      case 'reversals':
        open('답장을 '+(previewDelay()||2)+'분 기다리면',surprises(data,plan,brandLink,previewDelay()||2))
        emit('reversals')
        break
      case 'flip':
        applyWait({...plan,station:Number(station),exit,minutes:plan.minutes-Number(b.dataset.delay)},'flip',Number(store))
        notify('답장에 쓴 '+b.dataset.delay+'분을 뺐어요. '+placeName(plan)+'에서 '+plan.minutes+'분 남았어요.')
        break
      case 'here-route': {
        const delay=previewDelay()
        const step=exitSchedule(data,plan,manual?.store).find(s=>s.item.store===Number(store) && s.until>=delay)
        if (step) openRoute(step.item,delay,null,step.from)
        break
      }
      case 'other-route': case 'reply-route': {
        const row=replyBoard(data,plan,manual?.store??null,fixed).options.find(o=>o.store===Number(store))
        if (row) openRoute(row,previewDelay())
        break
      }
      case 'route-start':startRoute();break
      case 'station': pickStation();break
      case 'exit':pickExit(plan.station);break
      case 'doors':pickExit(Number(station));break
      case 'shop-sign': case 'offer': case 'pair': {
        const s=station?Number(station):plan.station
        const here=s===plan.station
        editPair(s,store?Number(store):here?chosen()?.store:null,here?plan.exit:null,exit || (here?invite?.there.exit:null))
        break
      }
      case 'pick-pair': {
        const {trip,pair:{best}}=previewPair
        if (best) {
          apply({...trip,exit:best.exit},'pair_use',best.store)
          notify(placeName(plan)+'에서 출발할 때예요. 출구를 옮기는 시간은 따로 잡으세요.')
        }
        break
      }
      case 'station-hit': {
        $('#cf-search').value=stationName(Number(station))
        $('#cf-search').dispatchEvent(new Event('input'))
        $('#cf-found [data-cf=door]')?.focus({preventScroll:true})
        break
      }
      case 'door':case 'jump': {
        const s=Number(station)
        const keep=cf==='door' && s===plan.station && (plan.exit===exit || invite?.there.exit===exit)
        const selected=keep && manual?manual.store:null
        apply({...plan,station:s,exit},cf==='jump'?'jump':s===plan.station?'exit':'station',selected)
        break
      }
      case 'other':apply({...plan,exit},'other');break
      case 'less': case 'more': {
        // A shorter heading or one fewer exit control must not put a
        // preset under a finger that's still adjusting the minutes.
        const top=b.getBoundingClientRect().top
        apply({...plan,minutes:plan.minutes+(cf==='less'?-1:1)},'time')
        const moved=b.getBoundingClientRect().top-top
        if (moved<0) $('.cf-time').style.paddingTop=-moved+'px'
        else if (moved>0) window.scrollBy(0,moved)
        break
      }
      case 'preset': case 'set':apply({...plan,minutes:Number(minutes)},'time');break
      case 'order':orderGuide();break
      case 'order-set': {
        const field=$('#cf-order')
        field.value=minutes
        field.dispatchEvent(new Event('change'))
        break
      }
      case 'order-apply': {
        const next={...plan,order:Number($('#cf-order').value)}
        const delay=previewDelay(),extra=b.dataset.extra==='true'
        if (delay && extra) {
          const row=furtherChoice(data,{...next,minutes:plan.minutes-delay})
          if (row) openRoute({...row,exit:plan.exit},delay,null,0,next)
          break
        }
        apply(next,extra?'expand':'tune')
        const target=$('.rt-decision h2') || $('[data-cf=walk]') || $('#cf-minutes')
        target.focus({preventScroll:true})
        target.scrollIntoView({block:'nearest'})
        if (delay) announceDelay()
        else announceChoice()
        break
      }
      case 'tune':tune();break
      case 'apply':apply({...plan,order:Number($('#cf-order').value),spare:Number($('#cf-spare').value),speed:Number($('#cf-speed').value)},'tune');break
      case 'scope':open('AI별 가장 가까운 곳',cfTimes(data,plan));emit('scope');break
      case 'exchange':
        if (b.dataset.second) {
          editPair(plan.station,Number(store),plan.exit,b.dataset.second)
          emit('exchange')
        } else if (b.closest('.cf-picker')) {
          const {trip,pair}=previewPair
          editPair(trip.station,Number(store),pair.a.exit,pair.b.exit,'store')
          emit('exchange')
        } else if (invite) apply({...plan,exit},'exchange',Number(store))
        break
      case 'swap-exit':
        if (exit===invite?.there.exit) apply({...plan,exit},'swap_exit',invite.here.store)
        break
      case 'send-as-is': {
        modal.close()
        const answer=$('[data-cf=answer-exits]')
        if (answer) copyExits(answer,true)
        break
      }
      case 'answer-exits':case 'copy-exits':copyExits(b);break
      case 'compare': {
        const item=result.rows.find(x=>x.store===Number(store))
        if (item) {
          open(stationName(plan.station)+'에서 다녀오려면',compareWays(data,plan,item,result))
          emit('compare')
        }
        break
      }
      case 'walk': {
        const item=chosen()
        if ($('.rt-local') && item?.fits && !active) {openRoute({...item,exit:plan.exit});break}
        const canCompare=groupsAt(plan.station).some(rows=>rows[0].store===item.store)
        open('출구부터 카페까지',directions(plan,item,data,canCompare))
        emit('walk')
        break
      }
      case 'detour': {
        const usual=!!manual
        const alternative=!invite && !focus && fallbackTrip(data,plan,chosen())
        if (alternative?.store!==Number(store) || alternative.exit!==exit) break
        apply({...plan,exit},'detour',Number(store))
        notify('오늘은 '+exit+'번에서 출발해요. 출구 간 이동은 별도예요.')
        emit(usual?'today':'other')
        break
      }
      case 'today-route':
        if (!invite && manual && !manual.fits && result.pick?.store===Number(store))
          openRoute({...result.pick,exit:plan.exit})
        break
      case 'today': {
        if (invite || !manual || manual.fits || !result.pick || result.pick.store!==Number(store)) break
        const saved=listSaved().find(x=>sameDoor(x.plan,plan))
        apply(plan,'choose',Number(store))
        if (saved) notify(saved.store!==null?'오늘만 바꿨어요. 저장한 단골은 그대로예요.':'오늘만 바꿨어요. 저장한 출구는 그대로예요.')
        emit('today')
        break
      }
      case 'choose': {
        const pick=Number(store)
        if (lockedEnd && b.closest('#cf-details')) {
          const row=selectedCafe(data,plan,pick,focus)
          if (!row || lockedEnd-Date.now()<row.need*60000) {refreshMeeting();break}
        }
        apply(plan,'choose',pick)
        break
      }
      case 'expand':apply(plan,'expand');break
      case 'reset':apply(plan,'reset');break
      case 'saved':savedPlaces();break
      case 'usual':case 'pin':case 'save': {
        const entries=listSaved()
        const current=entries.find(x=>sameDoor(x.plan,plan))
        if (cf==='usual' && current) {
          apply(current.plan,'save_use',current.store,{savedFixed:current.fixed})
          break
        }
        if (cf==='usual' && entries.length>=5) {savedPlaces();break}
        const favorite=cf==='pin'?chosen()?.store:storeToSave()
        if (cf==='pin' && favorite==null) break
        const next=entries.filter(x=>!sameDoor(x.plan,plan))
        if (next.length>=5 || !put(savedKey,JSON.stringify([snapshotKey({plan,store:favorite,fixed}),...next.map(snapshotKey)]))) {
          const message='저장 공간과 이미 저장한 출구를 확인해 주세요.'
          if (cf==='usual') notify(message)
          else $('#cf-save-status').textContent=message
          emit('blocked')
          break
        }
        if (modal.open) modal.close()
        savedLabel()
        if (cf==='usual') $('[data-cf=saved]').focus({preventScroll:true})
        const savedPlace=placeName(plan)+(favorite==null?' 조건':' 단골')
        notify(savedPlace+'을 이 기기에 저장했어요. 다음엔 남은 시간만 바꾸면 돼요.')
        if (favorite!=null) emit('pin')
        emit('save')
        break
      }
      case 'forget': {
        if (put(savedKey,JSON.stringify(listSaved().map(snapshotKey).filter(x=>x!==encoded)))) {
          savedLabel()
          savedPlaces()
          const removed=readCoffeeChoice(encoded)
          const message=removed?placeName(removed.plan)+'를 목록에서 지웠어요.':'저장한 출구를 지웠어요.'
          $('#cf-save-status').textContent=message
          notify(message)
          emit('forget')
        } else $('#cf-save-status').textContent='이 기기에서 지울 수 없어요.'
        break
      }
      case 'recall': {
        const entry=readCoffeeChoice(encoded)
        if (entry) apply(entry.plan,'save_use',entry.store,{savedFixed:entry.fixed})
        break
      }
      case 'adjust-time':
        origin=$('#cf-minutes')
        modal.close()
        origin.focus()
        origin.scrollIntoView({block:'center'})
        break
      case 'clock-route':
        if (active) open('출구부터 카페까지',directions(active.timer.plan,active.pick,active.data,false))
        break
      case 'finish-plan':
        if (active && !$('.cf-ended')) stop()
        if (!active || $('.cf-ended')) {
          estimate()
          currentWeek()
          apply(plan,'reset')
          $('#cf-minutes').focus()
        }
        break
      case 'queue-start':case 'queue-end':case 'queue-save':case 'queue-reset':
        measureOrder(cf)
        break
      case 'go':startClock();break
      case 'original':case 'fresh':case 'recalculate':startClock(cf);break
      case 'resume':
        readExisting()
        if (active) {showClock();emit('resume')}
        break
      case 'stop': {
        const next=b.dataset.nextVisit && sameWalk() && active.savedOrder && active.setting
        stop()
        if (active || !next) break
        if (!listSaved().some(x=>snapshotKey(x)===snapshotKey(next))) {
          notify('저장한 조건이 바뀌었어요. 내 출구에서 다시 확인하세요.')
          break
        }
        currentWeek()
        apply(next.plan,'save_use',next.store,{savedFixed:next.fixed})
        announceChoice()
        break
      }
      case 'close':dismiss();break
    }
  })
  checkUpdate(host,published,local && (board=>{
    if (changed || fromLink || reply || active || modal.open || requests.pending()) return
    const fresh=meetData(board,null,root,{kind:'home',local:true})
    if (!fresh.current) return
    meta=fresh
    data=fresh.current
    result=outAndBack(data,plan,focus)
    manual=selectedCafe(data,plan,initial?.store,focus)
    build()
  }),coffeeWeek,()=>({
    plan,fixed,store:manual?.store,week:data.week,
    protected:active?'timer':reply===null && !changed && location.hash===incoming?'unresolved':
      reply || invite || fromLink?.other!=null || requests.pending()?'invite':'',
    resolve:fresh=>!!replyRoute(fresh,incoming,Date.now())
  }))
  delete document.documentElement.dataset.invitation
  document.documentElement.dataset.tripReady=''
  document.dispatchEvent(new Event('game-ready'))
  $('#trip-loading').hidden=true
  reached('meet_cup_open')
  if (invite) emit('pair_receive')
  if (!result.pick) emit(result.closest?'short':'empty')
}
