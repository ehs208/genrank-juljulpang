import {esc} from './article.mjs'
import {tripShell,tripView,tripData,startBallot,landingNote} from './tripview.mjs'
import {tripName,travelFork,previousWeek,pinEntry,together,slate,tripWeeks,readInvite,sharedInvite,nextChoice,followUp,editBallot,filterChoice,pollMessage,shareFact,replacement,draft,readDraft,singleSlot,optionsFor,limitBallot,domestic,withPin,catalogue,islandWeek} from './trip.mjs'
import {travelName,offerRoads} from './crossing.mjs'
import {shortDate,sourceDates} from './tripevidence.mjs'
import {poster} from './postcard.mjs'
import {makeCounter,roadExample} from './tripcount.mjs'
import {replyText,copyReply,manualCopyHint,showReceipt} from './tripreply.mjs'
import {getBoard,validRef} from './http.mjs'
import {breakHash,readBreak,routesAt,placeName} from './roundtrip.mjs'
import {action,reached} from './usage.mjs'

const key='jjp.travel.1'
const stale='받은 투표를 확인할 수 없어요.'
const savedLabel=(poll,n,blocked)=>n?
  (poll.size===1?'답장 '+n+'개':n+'표')+' 이어 세기'+(blocked.length?' (못 가는 섬 '+blocked.length+'곳)':''):
  blocked.length?'못 가는 섬 '+blocked.length+'곳 확인하기':'원래 투표로 답장 세기'
const refresh={
  checking:'새 추천을 확인 중이에요.',waiting:'새 추천을 집계 중이에요.',
  limited:'새 자료 요청 한도에 도달했어요.',failed:'새 자료를 불러오지 못했어요.',
  backup:'저장된 예비판을 열었어요.',incomplete:'새 후보를 만들 만큼 답이 모이지 않았어요.',
  delayed:'새 자료 응답이 늦어요.',ready:'새로운 주의 추천이 도착했어요.',corrected:'이번 주 자료가 바뀌었어요.',
  unconfigured:'새 추천을 받으려면 서버의 API 키 설정을 확인해야 해요.',
  offline:'인터넷 연결이 끊겼어요.',invalid:'새 추천의 날짜와 순서를 확인할 수 없어요.'
}

const statusNames={
  checking:'확인 중',waiting:'집계 중',limited:'요청 한도',delayed:'응답 지연',ready:'새 주 도착',
  corrected:'자료 수정',unconfigured:'키 설정',offline:'연결 끊김',failed:'갱신 실패',
  invalid:'확인 실패',backup:'예비판',incomplete:'자료 부족'
}
export function showStatus(button,state) {
  const label=statusNames[state] || '저장판'
  button.textContent=label
  button.setAttribute('aria-label',label+' 안내 보기')
  button.setAttribute('aria-controls','tr-check')
}

// Only a deliberate change of edition can carry a calculation across a reload.
// No shop, invitation, deadline or timer is copied into a public URL or storage.
export function readCoffeeUpdate(meta,skip=false,nav=globalThis.history,now=Date.now()) {
  try {
    const {coffeeUpdate:pending,...rest}=nav.state || {}
    if (!pending) return null
    nav.replaceState(rest,'')
    const plan=readBreak(pending.route)
    if (skip || !plan || !validRef(pending.to) || !Number.isSafeInteger(pending.at) ||
        pending.at>now || now-pending.at>120000) return null
    const ok=pending.to===meta.reference
    const found=routesAt(meta.current,plan,meta.landing.focus).length
    const message=!ok?'새 판을 확인하지 못해 기존 조건으로 계산했어요.':
      !found?'이 출구에서 새 추천으로 갈 수 있는 길을 찾지 못했어요.':
      placeName(plan)+', '+plan.minutes+'분으로 다시 계산했어요.'
    return {plan,message}
  } catch {return null}
}

function coffeeChange(data,fresh,selection) {
  const {plan,fixed,store,protected:keep}=selection
  if (keep==='timer') return {hold:'진행 중인 타이머를 마친 뒤 다시 확인하세요.'}
  if (keep==='unresolved') return selection.resolve(fresh)?
    {reopen:true,message:'새 자료에서 받은 약속을 확인할 수 있어요.'}:
    {hold:'이 링크를 확인할 수 없어요. 주소를 다시 확인하세요.'}
  if (keep) return {hold:'주고받은 약속은 처음 추천과 시간을 유지해요.'}
  const route=breakHash(plan)
  if (!route || !fresh) return {hold:'출구와 추천을 다시 확인해 주세요.'}
  const focus=data.landing.focus
  const rows=routesAt(fresh,plan,focus)
  const lostBrand=!!focus && !rows.length
  const choices=lostBrand?routesAt(fresh,plan):rows
  if (!choices.length) return {hold:'새 추천에 이 출구의 경로가 없어요. 출구를 바꾸거나 다시 확인하세요.'}
  const lostStore=store!=null && !choices.some(row=>row.store===store)
  const alternate=lostBrand || lostStore
  return {route,fixed,plan,alternate,lostBrand,
    message:alternate?'이 지점의 새 경로가 없어요. 같은 출구에서 다른 카페를 찾을까요?':'출구와 시간은 그대로예요.'}
}

// A matching reference cannot justify a change to the measured answers.
// Compare the rows only. Profile links are embedded in HTML, not in the feed.
function matchingCoffee(current,fresh) {
  return current.week===fresh.week && current.version===fresh.version && current.question===fresh.question &&
    JSON.stringify(current.rows)===JSON.stringify(fresh.rows)
}

export function checkUpdate(host,data,devReady,derive=islandWeek,coffee) {
  const block=host.querySelector('#tr-check')
  let serial=0
  async function inspect(again=false) {
    const ticket=++serial
    function notice(state,retryAt,fresh) {
      if (ticket!==serial) return
      if (coffee) host.querySelector('#cf-recovered')?.remove()
      const when=Number.isSafeInteger(retryAt) && retryAt>Date.now() && retryAt<Date.now()+31*86400000?
        new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'numeric',minute:'2-digit'}).format(Math.ceil(retryAt/60000)*60000):''
      const offer=state==='ready' || state==='corrected'
      const change=offer && coffee && coffeeChange(data,fresh,coffee())
      const open=offer && !change?.hold
      const message=document.createElement('span')
      message.textContent=refresh[state]||refresh.failed
      if (change) message.append(' '+(change.hold || change.message))
      else if (!open && coffee) {
        const week=document.createElement('span')
        week.dataset.cfWeek=''
        week.textContent=coffee().week
        message.append(' ',week,' 측정 자료를 쓰고 있어요. 계산은 그대로예요.')
      } else if (!open) message.append(' 지금 표시된 추천은 계속 쓸 수 있어요.')
      if (when) message.append(' 한국 시간 '+when+' 이후 다시 확인해요.')
      const retry=document.createElement(open && !coffee?'a':'button')
      retry.textContent=open?(change?.reopen?'받은 약속 열기':change?.alternate?'다른 카페 보기':state==='corrected'?'수정된 추천 열기':'새 주 열기'):
        state==='unconfigured'?'설정 후 다시 확인':'다시 확인'
      if (open && !coffee) retry.href=data.root+(derive===islandWeek?'#trip':host.querySelector('.me-page')?'#trip/meet':'')
      else if (open) retry.onclick=()=>{
        // The visitor can edit a plan or start a timer while the notice is up.
        if (ticket!==serial) return
        const next=coffeeChange(data,fresh,coffee())
        if (next.hold || next.alternate!==change.alternate || next.reopen!==change.reopen) {notice(state,retryAt,fresh);return}
        if (next.reopen) {location.reload();return}
        try {
          const oneExit=next.fixed?next.plan.station+'/'+next.plan.exit:null
          const coffeeUpdate={route:next.route,to:fresh.ref,at:Date.now()}
          history.replaceState({...history.state,oneExit,coffeeUpdate},'',next.lostBrand?data.root:location.pathname)
          location.reload()
        } catch {notice('failed')}
      }
      else retry.onclick=()=>{
        if (retry.getAttribute('aria-disabled')==='true') return
        retry.setAttribute('aria-disabled','true')
        inspect()
      }
      const focused=block.contains(document.activeElement)
      block.replaceChildren(message,retry)
      block.hidden=false
      block.dataset.state=state
      if (focused) retry.focus({preventScroll:true})
      const status=host.querySelector('[data-tr-check]')
      status.hidden=false
      showStatus(status,state)
      if (state==='checking' && !again) setTimeout(()=>{if (ticket===serial) inspect(true)},4000)
    }
    const slow=setTimeout(()=>notice('delayed'),4500)
    try {
      const board=await getBoard()
      if (ticket!==serial) return
      const recovering=!block.hidden
      const focused=block.contains(document.activeElement)
      block.hidden=true
      host.querySelector('[data-tr-check]').hidden=true
      const fresh=derive(board)
      const same=data.reference && board.reference===data.reference
      if (!fresh || (coffee && !fresh.brands.some(b=>b.top && b.index>=0 && !b.ambiguous))) notice('incomplete',board.update?.retryAt)
      else if (same && data.current && ((fresh.reference || fresh.ref)!==(data.current.reference || data.current.ref) ||
        (coffee && !matchingCoffee(data.current,fresh)))) notice('invalid')
      else if (devReady && board.reference!==data.reference) devReady(board)
      else if (data.reference && board.reference!==data.reference && board.update?.state!=='backup') {
        notice(board.week>data.week?'ready':board.week===data.week?'corrected':'invalid',undefined,fresh)
      }
      else if (board.update?.state) notice(again && board.update.state==='checking'?'delayed':board.update.state,board.update.retryAt)
      else if (coffee && recovering) {
        // Keep the recovery message beside the retry control, below the actions.
        const note=document.createElement('p')
        note.id='cf-recovered'
        note.textContent='추천을 다시 확인했어요. 출구와 시간은 그대로예요.'
        block.after(note)
        if (focused) {note.tabIndex=-1;note.focus()}
        host.querySelector('#tr-news').textContent=note.textContent
      }
    } catch (e) {
      const state={'missing-key':'unconfigured','invalid-key':'unconfigured',denied:'unconfigured','rate-limit':'limited',quota:'limited','no-game':'incomplete','invalid-data':'invalid',
        timeout:'delayed',network:'offline'}[e.message]
      notice(state||'failed',e.retryAt)
    } finally {clearTimeout(slow)}
  }
  inspect()
  let checked=Date.now()
  document.addEventListener('visibilitychange',()=>{
    if (!document.hidden && Date.now()-checked>=3600000) {checked=Date.now(); inspect()}
  })
}

const restore=weeks=>{
  try {return readDraft(localStorage.getItem(key),weeks)}
  catch {reached('storage_unavailable'); return null}
}
const save=found=>{
  try {
    if (found) localStorage.setItem(key,draft(found))
    else localStorage.removeItem(key)
    return true
  } catch {reached('storage_unavailable'); return false}
}
// Keep an unsent preview on this history entry only. A second tab may
// already have a different ballot in local storage. Never restore its tally.
function keepPreview(found,include,label) {
  const nav=window.history
  try {
    if (!found && !nav.state?.tripPreview) return
    const state={...nav.state}
    if (found) state.tripPreview={saved:draft(found),include,label}
    else delete state.tripPreview
    nav.replaceState(state,'')
  } catch {reached('storage_unavailable')}
}
const namesOf=places=>places.map(p=>travelName(p.name)).join(', ')
const textOf=found=>namesOf(found.picks)
const hasConditions=choice=>!!(choice.only || choice.local || choice.pin || choice.skip.length || choice.away)
export const ballotDates=found=>(found.paired?shortDate(found.paired.prior.week)+', ':'')+shortDate(found.week)

export function roadNote(found) {
  const {choice,depth,rows,missing,picks}=found
  const total=rows.length+missing.length
  const pinned=picks.find(p=>p.id===choice.pin)
  const range=depth+'위 안에서 '
  const coverage='AI 답 '+total+'개 중 '+rows.length+'개를 담았어요.'
  if (pinned) return depth+'위 안에 '+travelName(pinned.name)+'가 나온 답은 '+pinned.hits.length+
    '개예요. 후보 '+picks.length+'곳으로 '+coverage
  const slot=singleSlot(found)
  const one=slot?.choices.length===1 && slot.choices[0]
  return one?travelName(slot.place.name)+' 대신 '+travelName(one.name)+'를 넣어도 '+range+
    '같은 AI 답 '+rows.length+'개를 담아요.':range+coverage
}

export function weekNote(before,next,weeks) {
  const date=shortDate(next.week)
  const {choice}=next
  if (choice.away || before.away) {
    const names=new Map(weeks.flatMap(w=>catalogue(w).map(p=>[p.id,travelName(p.name)])))
    const describe=(pin,skip)=>[pin?names.get(pin)+' 고정':'',skip.length?
      (skip.length===1?names.get(skip[0]):'섬 '+skip.length+'곳')+' 제외':''].filter(Boolean).join(', ')
    const returning=group=>describe(group.pin && group.pin===before.away?.pin?group.pin:'',
      (before.away?.skip || []).filter(id=>group.skip.includes(id)))
    const back=returning(choice)
    const hidden=choice.paused && returning(choice.paused)
    const waiting=choice.away && describe(choice.away.pin,choice.away.skip)
    const notes=[]
    if (back) notes.push(back+' 조건을 다시 적용했어요.')
    if (hidden) notes.push('‘'+(choice.drive?'차로 갈 섬':'국내만')+'’을 적용해 '+hidden+' 조건은 계속 보관해요.')
    if (waiting) notes.push('추천에 없는 섬이라 '+waiting+' 조건을 잠시 보관해요.')
    if (notes.length) return date+'에는 '+notes.join(' ')
  }
  if (choice.only) {
    const n=next.active.length
    const missing=choice.only.length-n
    return missing?date+' 추천에도 있는 '+n+'곳만 봤어요. 나머지 '+missing+'곳은 선택을 유지해요.':
      date+' 추천에서 고른 섬 '+n+'곳만 봤어요.'
  }
  if (choice.drive) return date+' 추천에서 차로 갈 섬을 다시 골랐어요.'
  return ''
}

export function mountTrip() {
  const root=document.documentElement.dataset.site || location.pathname
  let host=document.getElementById('trip')
  const local=!host
  if (!host) {
    document.body.insertAdjacentHTML('afterbegin',tripShell(null,null,root))
    host=document.getElementById('trip')
  }
  const views=host.querySelector('#tr-views')
  const news=host.querySelector('#tr-news')
  const check=host.querySelector('#tr-check')
  let data=JSON.parse(host.querySelector('#tr-data').dataset.editions)
  let weeks=tripWeeks(data.current,data.previous)
  const announce=message=>{news.textContent=message}
  const count=makeCounter(announce,()=>weeks)
  let original,entry,found,received,prior,priorGroup,vote,notice,feedback,changed,history,shown
  let includeFact,avoid
  function explain() {
    return includeFact??true
  }
  function openBallot() {
    count.reset()
    includeFact=undefined
    avoid=[]
    shown=location.href
    const hash=location.hash==='#trip'?'':location.hash
    original=readInvite(hash,weeks)
    entry=hash?pinEntry(hash,weeks):startBallot(data)
    found=original || entry || slate(weeks[0])
    received=!!original
    prior=original || hash?null:restore(weeks) || count.latest(weeks)
    priorGroup=prior && count.group(prior)
    if (entry && prior && !priorGroup) prior=null
    vote=notice=feedback=''
    changed=!!entry
    history=[]
    if (entry) feedback=hash?'이 섬을 꼭 넣어 골랐어요.':landingNote(data)
    if (hash && !original && !entry) {notice=stale; reached('trip_stale')}
    if (!data.current && !local) reached('trip_fallback')
    reached('trip_open')
    if (received) reached('trip_received')
  }
  openBallot()
  const reloading=performance.getEntriesByType?.('navigation')[0]?.type==='reload'
  let reopen=false
  let onPositioned=done=>done()
  if (reloading) {
    // Restoring the old scroll position can place the copy button under
    // a finger, with a different list of islands above the viewport.
    const nav=window.history
    const scrollMode=nav.scrollRestoration
    if (scrollMode) nav.scrollRestoration='manual'
    window.scrollTo(0,0)
    // A reload can apply its saved scroll after the module runs. Let the
    // browser finish restoring before the ballot announces it is ready.
    onPositioned=done=>{
      const settle=()=>{
        window.scrollTo(0,0)
        if (scrollMode) nav.scrollRestoration=scrollMode
        done()
      }
      const frame=()=>document.hidden?settle():requestAnimationFrame(settle)
      if (document.readyState==='complete') frame()
      else window.addEventListener('pageshow',frame,{once:true})
    }
    const previewState=window.history.state?.tripPreview
    if (previewState && !original && (!location.hash || location.hash==='#trip')) {
      const priorView=readDraft(previewState.saved,weeks)
      if (priorView) {
        found=priorView
        count.forSend(found,previewState.label)
        includeFact=previewState.include!==false
        changed=true
        reopen=true
        feedback='미리 보던 투표를 다시 열었어요.'
      } else {
        keepPreview()
        notice='미리 보던 추천 기간이 지나 이번 주 후보를 열었어요.'
      }
    }
  }
  // Keep the displayed group fixed while a new poll with the same choices
  // is filled in here or in a second tab. Only its total may change.
  const checkpoint=()=>({found,group:count.selection(found)})
  const exclusions=(poll,blocked)=>blocked.length===1?
    travelName(poll.picks.find(s=>s.id===blocked[0]).name):'못 가는 섬 '+blocked.length+'곳'
  const transferLabel=(poll,blocked)=>blocked.length?exclusions(poll,blocked)+' 빼고 이번 주 후보 뽑기':'지난 조건을 이번 추천에 적용해 새로 만들기'
  function syncPrior(event) {
    // Group numbers can be reused after a clear or automatic eviction.
    // An old undo step must never bind to that new group.
    for (const step of history) {
      if (step.group && (count.removed(event,step.found,step.group) || !count.has(step.found,step.group))) {
        step.group=0
        step.expired=true
      }
    }
    if (event) count.sync(views,found,event)
    count.invalidate(event)
    if (event && !received) {
      const area=views.querySelector('#tr-manual')
      const link=area?.querySelector('a')
      if (link && !area.hidden && link.href!==tripURL()) {
        area.hidden=true
        area.replaceChildren()
        keepPreview()
        views.querySelector('#tr-sent').textContent='다른 창에서 모임이 삭제됐어요. 새 투표를 미리 확인해 주세요.'
      }
    }
    if (!prior || !priorGroup) return
    const resume=views.querySelector('.tr-again')
    if (!count.has(prior,priorGroup) || count.removed(event,prior,priorGroup)) {
      prior=null
      resume?.remove()
      views.querySelector('.tr-transfer')?.remove()
    } else if (resume) {
      const n=count.total(prior,priorGroup)
      const blocked=count.blocked(prior,priorGroup)
      if (!prior.paired && prior.week.reference!==weeks[0].reference) {
        let transfer=views.querySelector('.tr-transfer')
        if (hasConditions(prior.choice) || blocked.length) {
          if (!transfer) {
            transfer=document.createElement('button')
            transfer.className='tr-transfer'
            transfer.dataset.trTransfer=''
            resume.after(transfer)
          }
          transfer.textContent=transferLabel(prior,blocked)
        } else transfer?.remove()
      }
      resume.querySelector('[data-tr-label]').textContent=savedLabel(prior,n,blocked)
    }
  }
  function draw({replaced,focus,top=false,detail}={}) {
    const again=prior && !received && (!changed || (entry && found===entry))
    const savedTotal=again && priorGroup?count.total(prior,priorGroup):0
    const archived=again && !prior.paired && prior.week.reference!==weeks[0].reference
    const blocked=again && priorGroup?count.blocked(prior,priorGroup):[]
    const conditions=archived && (hasConditions(prior.choice) || blocked.length)
    const dates=again && ballotDates(prior)
    const prepared=again && priorGroup
    const details=again && (prepared?'모임 '+prepared+', ':'')+dates+' 추천, '+textOf(prior)
    views.innerHTML=tripView(data,found,{received,vote,avoid,notice,stale:notice===stale,feedback,replaced,detail,
      canShare:typeof navigator.share==='function',back:history.length>0,revert:!!original,
      details,archived:archived && !savedTotal,transfer:!!conditions,transferLabel:conditions?transferLabel(prior,blocked):undefined,fromSearch:!!entry,
      again:again && (prepared?savedLabel(prior,savedTotal,blocked):
        prior.paired?'두 주 투표 이어 보기':archived?'지난 투표 그대로 열기':'내 후보 이어 보기')})
    count.decorate(views.querySelector('[data-tr-count]'),found)
    views.querySelector('.tr-board').append(check)
    const detailsButton=views.querySelector('[data-tr-check]')
    detailsButton.hidden=check.hidden
    showStatus(detailsButton,check.dataset.state)
    const element=focus && views.querySelector(focus)
    if (element) element.focus({preventScroll:true})
    if (top) window.scrollTo(0,0)
    // Closing a long explanation can move its replacement above the
    // viewport. Keep keyboard focus visible, even in landscape.
    if (element) {
      const list=top && element.closest('.tr-list')
      if (list && list.getBoundingClientRect().height+12<=window.innerHeight &&
          list.getBoundingClientRect().bottom>window.innerHeight)
        list.scrollIntoView({block:'center'})
      const rect=element.getBoundingClientRect()
      if (rect.top<0 || rect.bottom>window.innerHeight)
        element.scrollIntoView({block:'nearest',inline:'nearest'})
    }
  }
  function commit(next,message,focus,options={}) {
    if (!next) {
      reached('trip_impossible')
      feedback='마지막 섬은 남겨 주세요. 조건을 바꾸면 다시 고를 수 있어요.'
      draw({focus})
      announce(feedback)
      return
    }
    keepPreview()
    const before=found
    const replaced=next.ids.filter(id=>!found.ids.includes(id))
    const fresh=next.picks.filter(s=>replaced.includes(s.id))
    changed=true
    notice=''
    if (options.reset) history=[]
    else if (!options.undo) history=[...history.slice(-47),options.before || checkpoint()]
    found=next
    feedback=message || (fresh.length?namesOf(fresh)+' 추가':'후보를 바꿨어요.')
    if (!options.reset) reached('trip_edit')
    const custom=found.paired || hasConditions(found.choice)
    if (!save(options.reset || !custom?null:found)) notice='이 기기에 저장할 수 없어요. 새로고침하거나 창을 닫으면 사라질 수 있어요.'
    if (found.week.reference!==before.week.reference) reached('trip_changed_week')
    draw({focus,replaced:options.reset?[]:replaced,top:options.top,detail:options.detail})
    announce(feedback+' 지금 후보는 '+textOf(found)+'.')
  }
  function choose(changes,message,focus,options) {
    const choice={...found.choice,...changes}
    const next=editBallot(found,Object.hasOwn(changes,'pin')?withPin(choice,changes.pin):choice)
    commit(next,typeof message==='function' && next?message(next):message,focus,options)
  }
  const tripURL=()=>new URL(data.root+sharedInvite(found,count.forSend(found)),location.origin).href
  function content() {
    return received?copyReply(found,vote,avoid):pollMessage(found,tripURL(),explain()?shareFact(found,weeks):'')
  }
  function updatePreview(field,text) {
    field.value=text
    field.style.height='0px'
    field.style.height=(field.scrollHeight+5)+'px'
  }
  const lifespan=()=>'매주 최근 두 주를 남기고, 12/13과 12/20 예시도 보관해요.'+(found.size===1?'':' 링크가 만료돼도 번호로 답할 수 있어요.')
  function rememberPoll() {
    if (received) return
    keepPreview()
    count.reserve(found)
    syncPrior()
    count.sync(views,found)
    if (!save(found) || count.temporary()) notice='새로고침하거나 창을 닫기 전에 투표 링크를 보관해 주세요. 이 기기에 저장할 수 없어요.'
  }
  function preview(manual=false,restoring=false) {
    const area=views.querySelector('#tr-manual')
    const text=content()
    if (!text) return
    if (!manual && !area.hidden) {area.hidden=true;keepPreview();return}
    if (!received && !original) keepPreview(found,explain(),count.forSend(found))
    const tally=views.querySelector('[data-tr-count]')
    if (tally) {
      views.querySelector('#tr-count').hidden=true
      tally.setAttribute('aria-expanded','false')
    }
    area.hidden=false
    const reason=!received && shareFact(found,weeks)
    const alternatives=received?'':`<div class="tr-alternatives">
      <button type="button" data-tr-picture>QR 그림 저장</button>
      <a href="${esc(tripURL())}" target="_blank" rel="noopener noreferrer">친구가 볼 화면 열기</a>
    </div><div class="tr-picture" hidden><div role="status"></div></div>`
    area.innerHTML=`${alternatives}${reason?'<label class="tr-reason"><input type="checkbox" data-tr-reason '+(explain()?'checked':'')+'>고른 이유도 한 줄 넣기</label>':''}<label${manual?' data-tr-failed':''}>${manual?manualCopyHint():'단톡방에 붙여 넣을 글'}<textarea readonly rows="${received?2:found.size+4}"></textarea></label>
      <p>단톡방에 직접 보내 주세요. 서버에는 저장되지 않아요.</p>
      ${received?'':'<p>링크에는 고정하거나 뺀 섬도 포함돼요. '+lifespan()+'</p>'}`
    const field=area.querySelector('textarea')
    updatePreview(field,text)
    if (!received) field.addEventListener('copy',()=>{
      const copied=field.value.slice(field.selectionStart,field.selectionEnd)
      if (!copied.includes(tripURL())) return
      rememberPoll()
      views.querySelector('#tr-sent').textContent=notice.startsWith('새로고침하거나')?
        notice:'이 기기에 투표를 남겼어요. 복사한 글을 단톡방에 붙여 넣으세요.'
    })
    if (restoring) return
    if (manual) {
      field.focus({preventScroll:true})
      field.select()
      reached('trip_manual')
    } else reached('trip_ready')
    const source=views.querySelector('.tr-ticket>.tr-source')
    const fits=source && innerHeight>=460 &&
      field.getBoundingClientRect().top-source.getBoundingClientRect().top<Math.min(innerHeight-140,320)
    const start=fits?source:area
    start.scrollIntoView({block:'start'})
  }
  function savePicture() {
    const area=views.querySelector('#tr-manual')
    if (received || area.hidden) return
    const result=area.querySelector('.tr-picture')
    const message=result.firstElementChild
    result.hidden=false
    result.querySelector('canvas')?.remove()
    const url=tripURL()
    if (area.querySelector('a').href!==url) {
      preview(true)
      views.querySelector('#tr-sent').textContent='모임이 바뀌었어요. 새 링크를 확인해 주세요.'
      return
    }
    try {
      const art=poster(found,url)
      if (!art) throw Error('Image unavailable')
      art.setAttribute('role','img')
      art.setAttribute('aria-label','여행 투표 그림. '+textOf(found)+'. QR과 같은 링크는 친구가 볼 화면 열기에 있어요.')
      result.append(art)
      const a=document.createElement('a')
      a.href=art.toDataURL('image/png')
      if (!a.href.startsWith('data:image/png;base64,')) throw Error('Image unavailable')
      a.download=tripName+'-'+found.week.week+(url.includes('~')?'-'+url.split('~').at(-1):'')+'.png'
      document.body.append(a)
      try {a.click()} finally {a.remove()}
      rememberPoll()
      message.textContent='그림을 보내거나 친구에게 QR을 보여 주세요.'+(notice.startsWith('새로고침하거나')?' '+notice:'')
      action('trip_picture')
    } catch {
      message.textContent='그림을 저장할 수 없어요. 아래 글과 링크를 복사해 주세요.'
    }
    result.scrollIntoView({block:'nearest'})
  }
  async function deliver(share) {
    const text=content()
    const submission=found
    const status=views.querySelector('#tr-sent')
    if (!text || status.dataset.busy) return
    status.dataset.busy='1'
    try {
      if (share) await navigator.share({text})
      else await navigator.clipboard.writeText(text)
      if (!status.isConnected || submission!==found || text!==content()) return
      rememberPoll()
      const area=views.querySelector('#tr-manual')
      if (area.querySelector('[data-tr-failed]')) {
        area.hidden=true
        area.replaceChildren()
      }
      action(share?'trip_share':'trip_copy')
      reached(received?'trip_answer':'trip_sent')
      const group=!received && count.selection(found)
      status.textContent=(group?'모임 '+group+' ':'')+(share?'공유 화면을 열었어요.':received?
        (found.size===1 || vote==='none'?'답장을 복사했어요. 단톡방에 붙여 넣으세요.':'한 표를 복사했어요. 단톡방에 답장해 주세요.'):
        found.size===1?'초대를 복사했어요. 단톡방에 붙여 넣고 참석 여부는 여기서 직접 세세요.':
        '투표를 복사했어요. 단톡방에 붙여 넣고 받은 번호는 여기서 직접 세세요.')+(notice.startsWith('새로고침하거나')?' '+notice:'')
      if (!received) {
        const hint=document.createElement('small')
        hint.textContent=lifespan()
        status.append(hint)
      }
      showReceipt(status)
    } catch (e) {
      if (status.isConnected && submission===found && text===content() && e.name!=='AbortError') {
        status.textContent=''
        preview(true)
      }
    } finally {delete status.dataset.busy}
  }
  function noMatch(week,focus) {
    const transfer=focus==='[data-tr-transfer]'
    const choice=(transfer?prior:found).choice
    const kind=choice.drive?'차로 갈':choice.only?'직접 고른':choice.local?'국내':'조건에 맞는'
    const retry=transfer?'지난 투표를 열어 조건을 바꿔 보세요.':
      found.paired?'‘두 주의 처음 후보로’를 눌러 다시 골라 보세요.':'‘처음부터’를 누르면 조건을 지울 수 있어요.'
    feedback=shortDate(week)+' 추천에 '+kind+' 섬이 남지 않아 지금 투표를 유지했어요. '+retry
    draw({focus,top:true})
    announce(feedback)
  }
  function switchWeek(ref) {
    const week=weeks.find(w=>w.reference===ref)
    if (!week) return
    action('trip_week')
    const blocked=received || found.paired?[]:count.blocked(found)
    const next=blocked.length?followUp(found,blocked,week):slate(week,nextChoice(week,found.choice))
    if (!next) return noMatch(week,found.paired?'[data-tr-single]':'#tr-week')
    if (received) {received=false;vote=''}
    const note=blocked.length?exclusions(found,blocked)+' 제외. '+shortDate(week)+' 추천에서 새로 골랐어요.':
      weekNote(found.choice,next,weeks)
    if (blocked.length) count.startNew(next)
    commit(next,note || shortDate(week)+' 추천으로 바꿨어요.','#tr-week',{top:true})
  }
  function choosePossible() {
    const selected=found.choice.drive || found.choice.only || found.choice.skip.length?found.active.map(p=>p.id):[found.choice.pin]
    const places=optionsFor(found).slice().sort((a,b)=>Number(domestic(b.name))-Number(domestic(a.name)) ||
      a.name.localeCompare(b.name,'ko'))
    const dialog=document.createElement('dialog')
    dialog.className='tr-picker'
    dialog.setAttribute('aria-labelledby','tr-pick-title')
    dialog.innerHTML=`<header><h2 id="tr-pick-title">갈 수 있는 섬만</h2><button data-tr-cancel>닫기</button></header>
      <p>함께 갈 수 있는 섬을 모두 골라요. 여기서 고른 섬으로만 후보를 추려요.</p>
      <div class="tr-pick-nav"><b data-tr-size></b><button data-tr-every>모두 선택</button><button data-tr-empty>${found.choice.pin?'고정만 남기기':'비우기'}</button></div>
      <div class="tr-basket">${places.map(({id,name})=>`<label>
        <input type="checkbox" value="${esc(id)}"${selected.includes(id)?' checked':''}${found.choice.pin===id?' disabled':''}>
        <span>${esc(travelName(name))}${found.choice.pin===id?'<small>고정</small>':''}</span></label>`).join('')}</div>
      <footer><div role="status"></div>${sourceDates(found)}<button type="button" data-tr-apply>선택하기</button></footer>`
    const items=[...dialog.querySelectorAll('input')]
    const status=dialog.querySelector('[role=status]')
    const submit=dialog.querySelector('[data-tr-apply]')
    let next=null
    function refreshList() {
      const ids=items.filter(el=>el.checked).map(el=>el.value)
      dialog.querySelector('[data-tr-size]').textContent=ids.length+'곳 선택'
      next=limitBallot(found,ids)
      submit.disabled=!next
      submit.textContent=!next?'갈 곳을 골라 주세요':next.size===1?'한 곳으로 참석 묻기':next.size+'곳으로 투표 만들기'
      status.textContent=next?(next.paired?'두 주의 ':'')+'AI 답 '+(next.rows.length+next.missing.length)+'개 중 '+next.rows.length+'개 반영. '+
        textOf(next):'섬을 고르면 후보와 반영한 AI 답이 보여요.'
    }
    const close=()=>{dialog.close();dialog.remove();views.querySelector('.tr-manage summary')?.focus({preventScroll:true})}
    dialog.addEventListener('close',()=>{
      if (dialog.isConnected) {
        dialog.remove()
        views.querySelector('.tr-manage summary')?.focus({preventScroll:true})
      }
    },{once:true})
    dialog.addEventListener('change',refreshList)
    dialog.addEventListener('click',event=>{
      const button=event.target.closest('button')
      if (!button) return
      const a=button.dataset
      if ('trCancel' in a) return close()
      if ('trEvery' in a || 'trEmpty' in a) {
        for (const el of items) if (!el.disabled) el.checked='trEvery' in a
        refreshList()
      }
      if ('trApply' in a && next) {
        close()
        action('trip_restrict')
        commit(next,'고른 섬 '+next.active.length+'곳에서만 추렸어요.','.tr-manage summary',{top:true})
      }
    })
    views.append(dialog)
    refreshList()
    dialog.showModal()
    action('trip_limits')
  }
  views.addEventListener('change',event=>{
    const {id,value,checked}=event.target
    if (id==='tr-week') return switchWeek(value)
    if (!received && 'trReason' in event.target.dataset) {
      includeFact=checked
      if (!original) keepPreview(found,explain(),count.forSend(found))
      updatePreview(views.querySelector('#tr-manual textarea'),content())
      return
    }
    if (received && 'trAvoid' in event.target.dataset) {
      const panel=event.target.closest('.tr-cannot')
      if (!vote || !panel || !panel.open) return
      avoid=[...panel.querySelectorAll('input:checked')].map(n=>n.value)
      feedback=replyText(found,vote,avoid)
      panel.querySelector('summary span').textContent=avoid.length?avoid.length+'곳':''
      views.querySelector('.tr-update p').textContent=feedback
      views.querySelector('#tr-sent').textContent=''
      views.querySelector('#tr-manual').hidden=true
      announce(feedback)
      return
    }
    if (received) return
    if ('trBlock' in event.target.dataset) {
      save(found)
      return count(event.target,found).then(()=>syncPrior())
    }
    if (id==='tr-local') {
      const choice=filterChoice(found,checked)
      action('trip_filter')
      const next=editBallot(found,choice)
      const reset=!next || choice.local!==checked
      if (reset) {
        feedback=found.choice.only?'지금 고른 섬은 모두 해외예요. ‘직접 선택’에서 국내 섬을 추가하세요.':
          '국내 섬을 모두 뺐어요. ‘직접 선택’에서 다시 골라 주세요.'
        draw({focus:'#tr-local'})
        announce(feedback)
        return
      }
      const message=choice.paused?.pin?'‘국내만’을 끄면 해외 섬도 다시 고정돼요.':
        checked?'국내 섬이 남은 답 '+next.rows.length+'개를 담았어요.':
        found.choice.paused?.pin?'해외 섬 고정을 되살렸어요.':
        found.choice.paused?.skip.length?'빼 둔 해외 섬은 계속 제외해요.':'해외 섬도 함께 봐요.'
      commit(next,message,'#tr-local')
    }
    if (id==='tr-pin') {
      action('trip_pin')
      choose({pin:value},value?'이 섬을 투표 후보에 고정했어요.':'고정을 풀었어요.','.tr-manage summary')
    }
  })
  const closeChoices=event=>{
    const list=views.querySelector('.tr-manage[open]')
    if (list && !list.contains(event.target)) list.open=false
  }
  document.addEventListener('pointerdown',closeChoices)
  document.addEventListener('focusin',closeChoices)
  views.addEventListener('keydown',event=>{
    const list=event.target.closest('.tr-manage[open]')
    if (event.key==='Escape' && list && !event.target.matches('select')) {
      list.open=false
      list.querySelector('summary').focus()
    }
  })
  views.addEventListener('click',event=>{
    const button=event.target.closest('button,a,summary')
    if (!button || button.disabled || location.href!==shown) return
    const a=button.dataset
    if (button.closest('.tr-picker')) {
      if ('trSource' in a) reached('trip_source')
      return
    }
    if ('trRoad' in a) return action('trip_road_source')
    if (!received && ('trDrive' in a || 'trByCar' in a) && offerRoads(found)) {
      const route={...found.choice,local:true,drive:true}
      const next=slate(found.week,nextChoice(found.week,a.trByCar?withPin(route,a.trByCar):route))
      if (!next) return
      action('trip_drive')
      return commit(next,roadNote(next),'[data-tr-undo]',{top:true})
    }
    if (!received && 'trSample' in a) {
      const example=roadExample(found)
      if (!example || found.week.reference!==data.current?.reference) return
      const before={...checkpoint(),sample:true}
      count.startNew(example.next)
      return commit(example.next,'새 투표는 0표예요. 예시의 표는 가져오지 않았어요.','[data-tr-copy]',{before,top:true})
    }
    if (!received && (a.trPlan==='keep' || a.trPlan==='short')) {
      const fork=travelFork(found)
      if (!fork) return
      const next=fork[a.trPlan]
      action('trip_skip')
      if (a.trPlan==='keep') action('trip_pin')
      const changes=namesOf(next.picks.filter(p=>!found.ids.includes(p.id)))
      const note=a.trPlan==='keep'?travelName(fork.omitted.name)+' 제외. '+travelName(fork.friend.name)+' 고정.':
        namesOf([fork.omitted,fork.friend])+' 대신 '+changes+'.'
      return commit(next,note,'[data-tr-undo]',{top:true})
    }
    if (!received && 'trLimits' in a) {
      button.closest('details').open=false
      return choosePossible()
    }
    if (!received && a.trPrefer && !found.paired && !found.choice.pin && found.active.some(s=>s.id===a.trPrefer)) {
      action('trip_prefer')
      return choose({pin:a.trPrefer},next=>{
        const name=travelName(next.picks.find(s=>s.id===a.trPrefer).name)
        return name+' 고정. '+(next.depth>found.depth?found.depth+'위에서 '+next.depth+'위까지 넓혀 ':'')+
          'AI '+next.rows.length+'곳의 추천을 모두 반영했어요.'
      },'[data-tr-unpin]',{top:true})
    }
    if (!received && a.trHold && found.ids.includes(a.trHold)) {
      action('trip_pin')
      return choose({pin:a.trHold},'이 섬을 투표 후보에 고정했어요.','[data-tr-unpin]')
    }
    if ('trCheck' in a) {
      check.scrollIntoView({block:'center'})
      check.querySelector('button,a')?.focus({preventScroll:true})
      return
    }
    if (!received && (a.trReballot || a.trDetour)) {
      const id=Number(a.trDetour || a.trReballot)
      const plan=count.retry(found,id)
      const alternative=plan?.choices.find(c=>c.place.id===a.trSaveLeader)
      const destination=a.trSaveLeader?alternative?.poll:a.trDetour?plan?.bypass:plan?.next
      if (!destination) {
        count.sync(views,found)
        announce('모임의 답장이 달라졌어요. 다시 확인해 주세요.')
        return
      }
      const before=checkpoint()
      const label=exclusions(found,count.blocked(found,id))
      count.startNew(destination)
      const kept=alternative?.place || plan.winner
      const note=label+(a.trDetour?', 교동도':'')+' 제외. '+(kept && destination.choice.pin===kept.id?travelName(kept.name)+' 고정. ':'')+
        (destination.rows.length<found.rows.length?
          '반영한 AI 답이 '+found.rows.length+'개에서 '+destination.rows.length+'개로 줄었어요. ':'')+
        '원래 표는 모임 '+id+'에 남겼어요.'
      action('trip_repoll')
      return commit(destination,note,'[data-tr-why]',{before,top:true})
    }
    if (!received && a.trRecover) {
      const before=checkpoint()
      const saved=count.recall(a.trRecover,Number(a.trGroup))
      if (saved) {
        action('trip_restore');reached('trip_revisit')
        commit(saved,ballotDates(saved)+' 투표와 집계를 불러왔어요.',saved.paired?'[data-tr-single]':'.tr-manage summary',{before})
        count(views.querySelector('[data-tr-count]'),saved)
      }
      return
    }
    if (!received && ['trCount','trPlus','trMinus','trBatch','trResult','trClear','trFresh'].some(k=>k in a)) {
      keepPreview()
      views.querySelector('#tr-manual').hidden=true
      if ('trCount' in a && prior && priorGroup && !changed && count.has(prior,priorGroup) && !count.total(prior,priorGroup) &&
          draft(found)===draft(prior)) {
        count.restore(prior,priorGroup)
      }
      if ('trPlus' in a || 'trMinus' in a || 'trBatch' in a || 'trFresh' in a) save(found)
      return count(button,found).then(()=>{
        if ('trFresh' in a) {
          feedback='모임 '+count.activeNumber(found)+'에서 새로 세요.'
          const hint=views.querySelector('.tr-update p')
          if (hint) hint.textContent=feedback
          views.querySelector('#tr-sent').replaceChildren()
        }
        syncPrior()
      })
    }
    if ('trSource' in a) return reached('trip_source')
    if ('trMap' in a) {reached('trip_map');action('trip_map');return}
    if ('trPlay' in a) return reached('trip_play')
    if (button.matches('summary') && !button.parentNode.open) {
      if (button.closest('.tr-story,.tr-diff,.tr-trade,.tr-explain,.tr-editions')) reached('trip_evidence')
      const example=button.closest('.tr-sample')
      if (example) requestAnimationFrame(()=>{
        if (example.isConnected && example.open && example.getBoundingClientRect().bottom>innerHeight)
          example.scrollIntoView({block:'start'})
      })
      if (button.closest('.tr-areas')) action('trip_areas')
      if (button.closest('.tr-trade')) {
        action('trip_trade')
        const part=button.closest('.tr-trade')
        requestAnimationFrame(()=>{
          if (!part.isConnected || !part.open) return
          const gap=part.querySelector('[data-tr-prefer]').getBoundingClientRect().bottom-innerHeight
          if (gap>0) window.scrollBy(0,Math.max(0,Math.min(gap+9,part.getBoundingClientRect().top-4)))
        })
      }
      if (button.closest('.tr-editions')) action('trip_editions')
      action('trip_more')
    }
    if ('trExtra' in a) {
      const more=views.querySelector('#tr-extra')
      more.hidden=!more.hidden
      button.setAttribute('aria-expanded',String(!more.hidden))
      if (!more.hidden) {
        reached('trip_evidence')
        action('trip_more')
      }
      return
    }
    if (a.trWhy || a.trOptions) {
      const panel=document.getElementById(button.getAttribute('aria-controls'))
      const open=panel.hidden
      panel.hidden=!open
      for (const link of views.querySelectorAll('[aria-controls="'+panel.id+'"]'))
        link.setAttribute('aria-expanded',String(open))
      if (open) {
        reached('trip_evidence')
        action('trip_more')
        if (panel.querySelector('.tr-switches')) action('trip_options')
        if (a.trOptions && panel.getBoundingClientRect().bottom>window.innerHeight) {
          views.querySelector('[data-tr-why="'+a.trOptions+'"]').focus({preventScroll:true})
          panel.closest('.tr-row').scrollIntoView({block:'start'})
        }
      }
      return
    }
    if (a.trSwap && !received) {
      const slot=singleSlot(found)
      const next=slot?.choices.find(s=>s.id===a.trSwap)
      if (!next) return
      action('trip_swap')
      return choose({pin:next.id},slot.index+1+'번만 '+travelName(next.name)+' 고정. 나머지 번호를 유지하고 '+
        found.depth+'위 안에서 같은 AI 답 '+found.rows.length+'개를 담았어요.',
        '[data-tr-why="'+next.id+'"]',{top:true})
    }
    if ('trSingle' in a && found.paired) {
      if (found.choice.only) return switchWeek(found.week.reference)
      action('trip_week')
      return commit(found.paired.current,'한 주의 후보로 돌아왔어요.','#tr-week',{reset:true,top:true})
    }
    if ('trRebuild' in a && found.paired?.custom && !received) {
      return commit(found.paired.base,'두 주의 처음 후보로 돌아왔어요.','[data-tr-single]',{top:true})
    }
    if (('trBoth' in a || 'trJoin' in a) && !found.paired && !received) {
      const other=previousWeek(found,weeks)
      const extended=other && together(found,slate(other),a.trBoth==='short')
      if (!extended) return
      action('trip_week')
      received=false;vote=''
      return commit(extended,'두 주의 답을 모두 담았어요.','[data-tr-single]',{top:true})
    }
    if ('trCopy' in a || 'trShare' in a) return deliver('trShare' in a)
    if ('trPicture' in a) return savePicture()
    if ('trPreview' in a) return preview()
    if (a.trWeek) return switchWeek(a.trWeek)
    if ('trOriginal' in a && original) {
      received=true; vote=''; avoid=[];feedback=''; notice='';found=original;history=[]
      reached('trip_received');draw({top:true});return
    }
    if (received) {
      if ('trEdit' in a) {
        received=false;vote='';changed=true;feedback='내가 갈 수 있는 섬으로 바꿔 보세요.'
        reached('trip_edit');draw({top:true})
      } else if (found.size>1 && 'trDecline' in a) {
        vote=vote==='none'?'':'none'
        avoid=[]
        feedback=vote?'찬성표 없이 다른 섬을 부탁해요.':''
        if (vote) {reached('trip_vote');action('trip_decline')}
        draw({focus:'[data-tr-decline]'})
        announce(feedback || '다시 한 곳을 골라 주세요.')
      } else if (found.ids.includes(a.trVote) || (found.size===1 && 'trPass' in a)) {
        vote='trPass' in a?'pass':a.trVote
        reached('trip_vote');action('trip_vote')
        avoid=avoid.filter(id=>id!==vote)
        feedback=replyText(found,vote,avoid)
        draw({focus:vote==='pass'?'[data-tr-pass]':'[data-tr-vote="'+vote+'"]'})
        announce(feedback)
      }
      return
    }
    if ('trReset' in a) {
      action('trip_reset')
      count.reset()
      return commit(slate(found.week),'처음 후보로 돌아왔어요. 새 모임은 0표로 시작해요.','.tr-manage summary',{reset:true})
    }
    if (('trResume' in a || 'trExact' in a || 'trTransfer' in a) && prior) {
      action('trip_restore');reached('trip_revisit')
      const transfer='trTransfer' in a
      const before=checkpoint()
      const counting=!transfer && priorGroup && count.restore(prior,priorGroup)
      if (!transfer && priorGroup && !counting) {
        syncPrior()
        announce('이 모임은 더 이상 저장되어 있지 않아요.')
        return
      }
      if (transfer && priorGroup && !count.has(prior,priorGroup)) {
        syncPrior()
        announce('이 모임은 더 이상 저장되어 있지 않아요.')
        return
      }
      const blocked=transfer && priorGroup?count.blocked(prior,priorGroup):[]
      const next=blocked.length?followUp(prior,blocked,weeks[0]):
        transfer?slate(weeks[0],nextChoice(weeks[0],prior.choice)):prior
      if (!next) return noMatch(weeks[0],'[data-tr-transfer]')
      const note=blocked.length?exclusions(prior,blocked)+' 제외. '+shortDate(next.week)+' 추천에서 새로 골랐어요.':
        transfer?weekNote(prior.choice,next,weeks):''
      const previous=blocked.length?{found:prior,group:priorGroup}:before
      if (transfer) count.startNew(next)
      prior=null
      commit(next,transfer?note || '지난 조건을 이번 주에 적용했어요.':ballotDates(next)+' 투표를 그대로 열었어요.',
        next.paired?'[data-tr-single]':'.tr-manage summary',{before:previous,top:transfer})
      if (counting || (!transfer && 'trExact' in a)) count(views.querySelector('[data-tr-count]'),next)
      return
    }
    if ('trUndo' in a && history.length) {
      action('trip_undo')
      const step=history.pop()
      count.rewind(step.found,step.group)
      const id=count.selection(step.found)
      const message=id?'모임 '+id+'로 돌아왔어요.':step.expired?'이전 집계가 지워져 후보만 되돌렸어요.':'한 번 되돌렸어요.'
      if (step.sample) {
        commit(step.found,message,null,{undo:true,top:true})
        const example=views.querySelector('.tr-sample')
        if (example) {
          example.open=true
          example.querySelector('summary').focus({preventScroll:true})
          example.scrollIntoView({block:'nearest'})
        }
        return
      }
      return commit(step.found,message,'[data-tr-skip],.tr-manage summary',{undo:true})
    }
    if ('trUnpin' in a) {
      action('trip_pin')
      return choose({pin:''},'고정을 풀었어요.','.tr-manage summary')
    }
    if (found.ids.includes(a.trSkip)) {
      const item=found.picks.find(s=>s.id===a.trSkip)
      action('trip_skip')
      const omit=found.choice.only?{only:found.choice.only.filter(id=>id!==item.id)}:
        {skip:[...found.choice.skip,item.id]}
      const more={}
      return choose(omit,next=>{
        const note=replacement(found,next,item.id)
        if (note) {
          more.detail=note
          const added=next.picks.filter(p=>!found.ids.includes(p.id))
          const lost=found.picks.filter(p=>p.id!==item.id && !next.ids.includes(p.id))
          if (lost.length===1 && added.length<3) return next.depth+'위까지 보니 '+namesOf(lost)+' 대신 '+namesOf(added)+'.'
          return next.depth+'위까지 보고 '+added.length+'곳을 바꿨어요.'
        }
        const name=travelName(item.name)
        if (next.rows.length<found.rows.length) return name+' 제외로 담을 수 있는 답이 '+next.rows.length+'개예요.'
        if (next.depth>found.depth) return name+' 제외로 '+next.depth+'위까지 봤어요.'
        const fresh=next.picks.filter(p=>!found.ids.includes(p.id))
        if (fresh.length===1) return name+' 제외. '+travelName(fresh[0].name)+' 추가.'
        return name+' 제외. '+next.size+'곳을 남겼어요.'
      },'[data-tr-undo]',more)
    }
  })
  draw()
  if (reopen) preview(false,true)
  delete document.documentElement.dataset.invitation
  onPositioned(()=>{
    document.documentElement.dataset.tripReady=''
    document.dispatchEvent(new Event('game-ready'))
    host.querySelector('#trip-loading').hidden=true
  })
  checkUpdate(host,data,local && (board=>{
    if (changed || received || entry) return
    data=tripData(board,null,root)
    weeks=tripWeeks(data.current,data.previous)
    openBallot()
    draw()
  }))
  // A second invitation can arrive through a same-document navigation.
  // Replace the choices and clear the old vote before another tap can land.
  function navigate() {
    if (location.href===shown) return
    if (location.hash==='#trip/meet' || location.hash.startsWith('#trip/meet/') || location.hash.startsWith('#trip/coffee/') || (!location.hash && (local || document.getElementById('meet-data')))) {
      location.reload()
      return
    }
    if ((location.hash && location.hash!=='#trip' && !location.hash.startsWith('#trip/')) ||
        (!location.hash && new URLSearchParams(location.search).has('play'))) {
      delete document.documentElement.dataset.tripReady
      location.reload()
      return
    }
    keepPreview()
    openBallot()
    draw({top:true})
    announce(received?'새로 받은 투표예요. '+textOf(found):notice || textOf(found))
  }
  window.addEventListener('popstate',navigate)
  window.addEventListener('hashchange',event=>{if (event.newURL===location.href) navigate()})
  window.addEventListener('storage',event=>{
    if (!received && count.changed(event)) {
      syncPrior(event)
    }
  })
}
