import {travelName,crossing} from './crossing.mjs'
import {esc} from './article.mjs'
import {slate,cleanSlate,tripName,mapLink,inviteHash,readInvite,draft,readDraft,followUp,shortService,pollCode} from './trip.mjs'
import {linkOut,shortDate,sourceDates,stampDate} from './tripevidence.mjs'
import {ink} from './ferry.mjs'
import {numberLine,readReplies,replyDraft,manualCopyHint,showReceipt,checkGroup,repeatedText} from './tripreply.mjs'
import {action,reached} from './usage.mjs'

const labels=found=>found.size===1?['갈게','이번엔 어려워']:found.picks.map((p,i)=>(i+1)+'. '+travelName(p.name))
const good=values=>Array.isArray(values) && values.length>=2 && values.length<=16 &&
  values.every(v=>Number.isSafeInteger(v) && v>=0 && v<=999)

const invalidReply='이 투표의 번호와 섬을 확인하세요. '+tripName+'에서 복사한 답장이나 번호만 넣을 수 있어요.'
const blockedNames=(found,blocked)=>found.picks.filter(s=>blocked.includes(s.id)).map(s=>travelName(s.name)).join(', ')
const union=(found,a,b)=>found.ids.filter(id=>a.includes(id) || b.includes(id))
// Preview a complete batch. A rejected entry must never add a valid prefix.
export function batchReplies(found,counts,value,group=1) {
  const {size,picks}=found
  if (!good(counts) || size!==counts.length || typeof value!=='string') return {error:''}
  if (!value || !/[^ ]/.test(value)) return {error:''}
  const checked=checkGroup(found,group,value)
  if (!checked) return {error:invalidReply}
  if (checked.mismatch) return {error:'다른 투표나 모임에서 온 답장이 있어요. 보낸 링크를 확인해 주세요.'}
  value=checked.value
  const plain=!/[^0-9 ]/.test(value)
  const parsed=plain?null:readReplies(found,value)
  if (!plain && !parsed) return {error:invalidReply}
  const numbers=plain?numberLine(size,value):parsed.numbers?parsed.numbers.split(' '):[]
  if (!numbers) return {error:'1부터 '+size+'까지 번호만 '+(size<10?'적어 주세요.':'띄어 써 주세요.')}
  const next=[...counts]
  for (const number of numbers) {
    const index=Number(number)-1
    if (++next[index]>999) return {error:travelName(picks[index].name)+' 합계가 999표를 넘어요.'}
  }
  const line=picks.flatMap(({name},i)=>next[i]>counts[i]?[travelName(name)+' '+(next[i]-counts[i])+'표']:[]).join(', ')
  const result={counts:next,total:numbers.length,line}
  if (!parsed?.blocked.length) return result
  if (!numbers.length) return {...result,blocked:parsed.blocked,line:'모두 못 가는 곳으로 표시해요. 찬성표는 더하지 않아요.'}
  return {...result,blocked:parsed.blocked,line:line+'. 못 가는 곳에 표시할 섬은 '+blockedNames(found,parsed.blocked)+'.'}
}

function batchField(found,group) {
  if (found.size===1) return ''
  const spaced=found.size>=10
  return `<details class="tr-batch" data-batch-group="${group}">
      <summary>답장 한꺼번에 더하기 ${ink('down')}</summary>
      <label for="tr-numbers">복사한 답장은 한 줄씩 넣어요. 번호만 오면 모임을 구분할 수 없어요. ${spaced?'한 줄에 번호가 여럿이면 띄어 써요.':'번호만 쓸 땐 이어 써도 돼요.'}</label>
      <textarea rows="1" id="tr-numbers" data-tr-numbers inputmode="text" autocomplete="off"
        spellcheck="false" autocorrect="off" aria-describedby="tr-batch-preview" placeholder="${spaced?'1 10 2':'121 또는 1 2 1'}"></textarea>
      <div id="tr-batch-preview" data-tr-preview-count aria-live="polite" aria-atomic="true"></div>
      <div data-tr-recheck hidden><button type="button">기존 입력 다시 확인</button></div>
      <label class="tr-repeated" hidden><input type="checkbox" data-tr-repeat><span></span></label>
      <label class="tr-repeated" hidden><input type="checkbox" data-tr-number-ok><span></span></label>
      <button type="button" data-tr-batch disabled>더하기</button>
    </details>`
}

// A new poll may move the remaining island to a different number.
// Plain digits from the previous poll cannot identify the intended island.
export function changedNumbers(found,recent,text) {
  const old=recent.filter(r=>r.marked && r.found.ids.some(id=>found.ids.includes(id)))
  if (!old.length) return ''
  const numbers=new Set(text.split(/\r?\n/).filter(line=>/^[0-9 ]+$/.test(line))
    .flatMap(line=>numberLine(found.size,line) || []).map(Number))
  const names=found.picks.flatMap((p,i)=>numbers.has(i+1) &&
    old.some(r=>r.found.ids[i] && r.found.ids[i]!==found.ids[i])?[(i+1)+'번 '+travelName(p.name)]:[])
  return names.join(', ')
}

// A vote count cannot tell us who sent a message. Ask the organizer
// about a possible repeat without keeping any messages or sender IDs.
export function repeatCheck(text,counts) {
  if (repeatedText(text)) return '똑같은 답장이 있어요. 서로 다른 친구가 보냈어요.'
  const prior=new Set()
  for (const line of text.split(/\r?\n/)) {
    const number=/^([1-9]\d?)번 .+에 한 표!/.exec(line)?.[1]
    if (number && counts[Number(number)-1]) prior.add(number+'번')
  }
  return prior.size?[...prior].join(', ')+'에 이미 표가 있어요. 아직 안 센 답장이 맞아요.':''
}

function prepareBatch(panel,found,counts,label,prior) {
  panel.dataset.batchLabel=String(label)
  const field=panel.querySelector('[data-tr-numbers]')
  const preview=panel.querySelector('[data-tr-preview-count]')
  const button=panel.querySelector('[data-tr-batch]')
  const recheck=panel.querySelector('[data-tr-recheck]')
  const repeat=panel.querySelector('[data-tr-repeat]')
  const confirm=panel.querySelector('[data-tr-number-ok]')
  const parsed=value=>batchReplies(found,counts,value,label)
  let previous=field.value
  function update(result) {
    const duplicate=result.counts && repeatCheck(field.value,counts)
    repeat.nextElementSibling.textContent=duplicate || ''
    repeat.parentElement.hidden=!duplicate
    repeat.checked=false
    const changed=result.counts && changedNumbers(found,prior,field.value)
    confirm.parentElement.hidden=!changed
    confirm.checked=false
    confirm.nextElementSibling.textContent=changed?'번호가 바뀌었어요. '+changed+'에 더할게요.':''
    repeat.onchange=confirm.onchange=()=>{
      button.disabled=!result.counts || !!(duplicate && !repeat.checked || changed && !confirm.checked)
    }
    repeat.onchange()
    button.textContent=result.total?result.total+'표 더하기':result.counts?'못 가는 곳 표시하기':'더하기'
    preview.textContent=result.line || result.error
    field.setAttribute('aria-invalid',String(!!result.error))
  }
  function reject(error) {
    if (field.value!==previous) field.value=previous
    recheck.hidden=!parsed(previous).counts
    update({error:(error || invalidReply)+(previous?' 기존 입력은 남겼어요. 아직 더한 표는 없어요.':'')})
  }
  // Check both the pasted batch and the proposed edit before changing the field.
  function paste(event,text) {
    event.preventDefault()
    const pasted=parsed(text)
    if (!pasted.counts) return reject(pasted.error)
    const {value,selectionStart:start,selectionEnd:end}=field
    const before=value.slice(0,start),after=value.slice(end)
    if (before && after && !before.endsWith('\n') && !after.startsWith('\n')) return reject('줄 끝에 붙여 넣어 주세요.')
    const left=before && !before.endsWith('\n')?before+'\n':before
    const right=after && !after.startsWith('\n')?'\n'+after:after
    const inserted=text.replaceAll('\r\n','\n')
    const next=left+inserted+right
    const result=parsed(next)
    if (!result.counts) return reject(result.error)
    field.value=next
    const caret=left.length+inserted.length
    field.setSelectionRange(caret,caret)
    field.oninput()
  }
  field.onpaste=field.ondrop=event=>paste(event,(event.clipboardData || event.dataTransfer)?.getData('text/plain'))
  field.onbeforeinput=event=>{
    if (event.inputType==='insertFromPaste' || event.inputType==='insertFromDrop') paste(event,event.data)
  }
  field.oninput=event=>{
    if (event?.isComposing) return update({error:''})
    const result=parsed(field.value)
    if (!result.counts && !replyDraft(found,field.value)) return reject(result.error || invalidReply)
    previous=field.value
    recheck.hidden=true
    const lines=/[^0-9 ]/.test(field.value)
    field.rows=lines?Math.min(5,1+field.value.split('\n',4).length):1
    field.classList.toggle('tr-lines',lines)
    update(result)
  }
  field.oncompositionend=()=>field.oninput()
  recheck.onclick=event=>{
    event.stopPropagation()
    field.oninput()
    field.focus({preventScroll:true})
  }
  // A refresh from another tab must not quietly clear a paste warning.
  if (recheck.hidden) field.oninput()
}

// Replies are entered by the organizer. A one-place invitation asks about
// attendance. It has no winning destination, even if everyone says yes.
export function summary(found,counts,blocked=[]) {
  const options=labels(found)
  if (!good(counts) || counts.length!==options.length) return null
  const high=Math.max(...counts)
  const total=counts.reduce((a,b)=>a+b,0)
  if (!total) {
    if (found.size>1 && found.ids.every(id=>blocked.includes(id))) {
      const line='모두 못 가는 곳이에요. 다른 섬을 골라야 해요.'
      return {total,leaders:[],line,message:[line,'이번 후보는 '+blockedNames(found,blocked)+'. 찬성표는 아직 없어요.'].join('\n')}
    }
    return {total,leaders:[],line:'아직 센 답장이 없어요.',message:''}
  }
  if (found.size===1) {
    const only=found.picks[0]
    const line='갈게 '+counts[0]+'명, 이번엔 어려워 '+counts[1]+'명'
    const message=[travelName(only.name)+' 여행 답장 ('+total+'명)',line,...(counts[0]?[mapLink(only.name)]:[])].join('\n')
    return {total,leaders:counts[0]?[only]:[],line,message}
  }
  const score=(items,n)=>(items.length>1?'공동 1위 ':'1위 ')+items.map(p=>travelName(p.name)).join(', ')+' '+n+'표'
  const original=found.picks.filter((p,i)=>counts[i]===high)
  const raw=score(original,high)
  const excluded=blockedNames(found,blocked)
  const remaining=found.picks.filter(p=>!blocked.includes(p.id))
  const votes=p=>counts[found.picks.indexOf(p)]
  const best=Math.max(0,...remaining.map(votes))
  const leaders=best?remaining.filter(p=>votes(p)===best):[]
  const line=!excluded?raw:!remaining.length?'다른 섬을 골라야 해요.':
    best?'남은 후보 중 '+score(leaders,best):'남은 후보는 아직 0표예요.'
  const details=options.map((name,i)=>name+' '+counts[i]+'표')
  const changes=excluded?['원래 '+raw,'못 가는 사람이 있는 곳은 '+excluded+'.']:[]
  const message=['우리 섬 여행 투표 결과 ('+total+'표)',...changes,line,...details,
    ...(leaders.length===1?[travelName(leaders[0].name)+' 지도',mapLink(leaders[0].name)]:[])].join('\n')
  return {total,leaders,line,message,...(excluded?{raw,excluded}:{})}
}

// A ballot and its counters stay on this browser. Store no chat text,
// names of people or visitor identifiers. Reload before applying each tap.
const key='jjp.travel.counts.1'
const validGroup=n=>Number.isSafeInteger(n) && n>0 && n<1000000000
export function counterBook(storage=()=>localStorage) {
  const limit=5
  // A group number may have been used earlier or in another browser.
  // Generate a new local number for the reply label, even with identical
  // choices. Unsent drafts stay in this tab until the invitation is copied.
  const drafts=new Map()
  // A second tab may take the next local group number between preview
  // and copy. Keep the unsent link tied to the ballot in this tab. An
  // older saved group without a label gets its own separate fallback.
  const draftKey=(found,saved)=>saved?'saved:'+saved.hash+':'+saved.group:draft(found)
  function drawNumber() {
    const word=new Uint32Array(1)
    globalThis.crypto.getRandomValues(word)
    return 1+word[0]%999999999
  }
  function labelNumber(found,group,previous) {
    if (found.size<2 || !validGroup(group)) return 0
    const existing=matching(found).find(item=>item.group===group)
    if (existing?.label) return existing.label
    const key=draftKey(found,existing)
    if (!drafts.has(key)) {
      if (drafts.size>=32) drafts.delete(drafts.keys().next().value)
      drafts.set(key,validGroup(previous)?previous:drawNumber())
    }
    return drafts.get(key)
  }
  // Keep one bit per candidate for this group. No names, message text or
  // links between voters and exclusions are stored.
  const blockedIds=(found,bits)=>found.size>1 && bits?found.ids.filter((_,i)=>bits & (1<<i)):[]
  // A copied poll can wait days for its first reply. Empty polls have
  // their own allowance, so making new ones cannot evict a finished tally.
  function trim(list) {
    let empty=0,used=0
    return list.filter(item=>item.counts.some(Boolean) || item.bits?++used<=limit:++empty<=limit)
  }
  let records=[],temporary=false
  function read() {
    if (temporary) return
    try {
      const raw=storage().getItem(key)
      if (!raw) {records=[];return}
      const list=JSON.parse(raw)
      if (!Array.isArray(list)) throw Error('Format')
      records=trim(list.filter(item=>typeof item?.hash==='string' && item.hash.startsWith('#trip/') &&
        item.hash.length<=110 && good(item.counts) &&
        (item.group===undefined || validGroup(item.group))))
        .map(({hash,counts,group=1,local,bits,label})=>({
          hash,counts,group,...(validGroup(label)?{label}:{}),
          ...(Number.isInteger(bits) && bits>0 && bits<2**counts.length?{bits}:{}),
          ...(typeof local==='string' &&
            ((local.startsWith('local:#trip/') && local.length<=116) ||
             ((local.startsWith('only:') || local.startsWith('away:')) && local.length<=8192))?{local}:{})
        }))
    } catch {temporary=true;reached('storage_unavailable')}
  }
  function matching(found) {
    read()
    const hash=inviteHash(found)
    return records.filter(item=>item.hash===hash && summary(found,item.counts))
  }
  function get(found,group=1) {
    const stored=matching(found).find(item=>item.group===group)
    return stored?[...stored.counts]:labels(found).map(()=>0)
  }
  function blocked(found,group=1) {
    return blockedIds(found,matching(found).find(r=>r.group===group)?.bits)
  }
  function put(found,counts,group=1,pending=false,excluded) {
    if (!validGroup(group) || !summary(found,counts)) return
    read()
    const hash=inviteHash(found)
    const label=labelNumber(found,group)
    const old=records.find(item=>item.hash===hash && item.group===group)
    drafts.delete(draftKey(found,old))
    const bits=excluded && found.size>1?found.ids.reduce((n,id,i)=>excluded.includes(id)?n|(1<<i):n,0):old?.bits
    records=records.filter(item=>item.hash!==hash || item.group!==group)
    if (pending || counts.some(Boolean)) {
      // Only this browser can put back the overseas choices paused by
      // the domestic filter. They never enter the invitation or markup.
      const saved=draft(found)
      records.unshift({hash,counts:[...counts],group,...(label?{label}:{}),...(bits?{bits}:{}),...(saved!==hash?{local:saved}:{})})
    }
    records=trim(records)
    if (temporary) return
    try {
      if (records.length) storage().setItem(key,JSON.stringify(records))
      else storage().removeItem(key)
    } catch {temporary=true;reached('storage_unavailable')}
  }
  function recent(weeks) {
    read()
    return records.flatMap(({hash,counts,group,local,bits})=>{
      const privateView=local && readDraft(local,weeks)
      const found=privateView && inviteHash(privateView)===hash?privateView:readInvite(hash,weeks)
      const info=found && summary(found,counts,blockedIds(found,bits))
      return info?[{hash,found,total:info.total,group,counts:[...counts],line:info.line,...(bits?{marked:true}:{})}]:[]
    })
  }
  function nextGroup(found) {
    const groups=matching(found).map(r=>r.group)
    let number=Math.max(0,...groups)+1
    if (!validGroup(number)) {
      number=1
      while (groups.includes(number)) number++
    }
    return number
  }
  function reserve(found,group=nextGroup(found)) {
    const series=get(found,group)
    put(found,series,group,true)
    return group
  }
  return {get,put,blocked,recent,nextGroup,reserve,labelNumber,has:(found,group)=>matching(found).some(item=>item.group===group),latestGroup:found=>matching(found).find(item=>(item.local||item.hash)===draft(found))?.group,latest:weeks=>recent(weeks)[0]?.found || null,get temporary(){return temporary}}
}

export function limits(found,blocked,choice='',group=0) {
  const friend=!!choice
  if (found.size===1) return ''
  const title=friend?'못 가는 곳도 알려 줄래요':'못 가는 사람이 있는 곳'
  const hint=friend?'표시한 섬을 답장에 함께 적어요.':'한 명이라도 못 가는 곳을 빼고 다시 봐요. 표를 고쳐도 이 표시는 남아요.'
  return `<details class="tr-cannot" data-limit-group="${group}">
    <summary>${title}<span>${blocked.length?blocked.length+'곳':''}</span> ${ink('down')}</summary>
    <p>${hint}</p>
    ${found.picks.map(({name,id},i)=>id===choice?'':`<label>
      <input type="checkbox" ${friend?'data-tr-avoid':'data-tr-block'} value="${esc(id)}"${blocked.includes(id)?' checked':''}>
      ${i+1}번 ${esc(travelName(name))}</label>`).join('')}
  </details>`
}

// Preview one new invitation without changing the current tally or silently
// adding an island the organizer did not choose.
export function retryPlan(found,counts,blocked) {
  if (!blocked.length) return null
  const recap=summary(found,counts,blocked)
  if (!recap) return null
  const winner=recap.leaders.length===1?recap.leaders[0]:null
  const secured=winner && followUp(found,blocked,found.week,winner.id)
  const next=secured || followUp(found,blocked)
  if (!next) return null
  const extra=next.picks.filter(s=>!found.ids.includes(s.id))
  const kept=next.picks.filter(s=>found.ids.includes(s.id)).map(s=>s.id)
  const restored=next.rows.filter(row=>!row.stops.some(s=>kept.includes(s.id) && s.rank<=next.depth))
  // A destination veto need not forbid passing through the same island.
  const via=found.picks.some(s=>s.name==='강화도' && blocked.includes(s.id)) &&
    next.picks.find(s=>s.name==='교동도')
  const bypass=via?followUp(next,[via.id]):null
  // A shorter ballot can lose a co-leader even though nobody ruled it out.
  // Preview all losses, and compute each possible tie-break with the same constraints.
  const dropped=found.picks.filter(p=>!blocked.includes(p.id) && !next.ids.includes(p.id))
  const tied=recap.leaders.filter(p=>recap.leaders.length>1 && !next.ids.includes(p.id))
  const choices=tied.flatMap(place=>{
    const poll=followUp(found,blocked,found.week,place.id)
    if (!poll || !poll.ids.includes(place.id)) return []
    const lost=recap.leaders.filter(p=>!poll.ids.includes(p.id))
    return [{place,poll,lost}]
  })
  return {next,extra,restored,winner:secured?winner:null,via,bypass,dropped,tied,choices}
}

// A hypothetical vote, calculated with the same rules as a real group.
// Only the proposed destinations can leave this example. No tally is stored.
export function roadExample(found) {
  const {choice,paired,week}=found
  if (paired || choice.pin || choice.skip.length || choice.only || (choice.local && !choice.drive)) return null
  const road=slate(week,{...cleanSlate(),drive:true,local:true})
  if (!road || road.size!==2) return null
  const [first,second]=road.picks
  const plan=retryPlan(road,[2,1],[first.id])
  if (!plan || plan.via || plan.winner?.id!==second.id || plan.next.size!==2 ||
      plan.extra.length!==1 || plan.restored.length!==1) return null
  const alt=plan.extra[0],row=plan.restored[0]
  const rank=(r,p)=>r?.stops.find(s=>s.id===p.id)?.rank
  const before=rank(road.rows.find(r=>r.service===row.service),first)
  const after=rank(row,alt)
  if (!before || !after || after<=before || row.stops.some(s=>s.rank<after)) return null
  const lost=road.rows.filter(r=>!plan.next.rows.some(t=>t.service===r.service))
  return {first,second,alt,before,after,service:row.service,lost,next:plan.next,initial:road.rows.length}
}

function anotherPoll(found,counts,blocked,group) {
  if (!blocked.length) return ''
  const plan=retryPlan(found,counts,blocked)
  if (!plan) return '<p class="tr-none">남은 후보가 없어요. 위의 ‘직접 선택’에서 다른 섬을 골라 보세요.</p>'
  const {next,extra,restored,winner,via,bypass,dropped,tied,choices}=plan
  const first=next.picks[0]
  const title=next.size===1?travelName(first.name)+' 참석 여부 묻기':
    winner?travelName(winner.name)+' 남기고 다시 뽑기':
    tied.length?next.size+'곳으로 다시 뽑기':'못 가는 곳 빼고 다시 뽑기'
  const additional=extra.map(s=>travelName(s.name)).join(', ')
  const evidence=extra.length===1 && restored.length===1?restored[0]:null
  const detail=evidence?
    shortService(evidence.service)+' '+evidence.stops.find(s=>s.id===extra[0].id).rank+'위 '+additional:additional
  const source=evidence?stampDate(evidence.period || next.week):extra.length?sourceDates(next):''
  const reason=detail?detail+' 추가. ':blocked.includes(found.choice.pin)?'못 가는 섬은 고정을 풀어요. ':''
  const route=via?linkOut(crossing(via.name).url,'교동도는 강화도를 거쳐 가요'+ink('out'),'data-tr-road'):''
  const alternative=bypass?.size===1?'교동도도 빼고 '+travelName(bypass.picks[0].name)+'만 묻기':'교동도도 빼고 다시 뽑기'
  const bypassButton=bypass?`<button data-tr-detour="${group}" type="button">${esc(alternative)} ${ink('right')}</button>`:''
  const names=items=>items.map(p=>esc(travelName(p.name))).join(', ')
  const parts=items=>items.length?`<small>${names(items)}</small>`:''
  const others=dropped.filter(p=>!tied.includes(p))
  const warning=(tied.length?`공동 1위 ${names(tied)}도 빠져요. `:'')+
    (others.length?`함께 빠지는 섬은 ${names(others)}예요.`:'')
  const alternatives=choices.map(({place,poll,lost})=>
    `<button data-tr-reballot="${group}" data-tr-save-leader="${esc(place.id)}" type="button">
      ${esc(travelName(place.name))} 남기고 ${poll.size}곳 ${ink('right')}
      ${parts(poll.picks)}${lost.length?`<small>공동 1위 중 ${names(lost)} 제외</small>`:''}</button>`).join('')
  const change=found.rows.length===next.rows.length?'':`AI 답 ${found.rows.length}개에서 ${next.rows.length}개로 줄어요. `
  return `<div class="tr-newpoll">${warning?`<p class="tr-warning">${warning}</p>`:''}
    <button data-tr-reballot="${group}" type="button">${esc(title)} ${ink('right')}${tied.length?parts(next.picks):''}</button>
    ${alternatives}<p>${esc(tied.length?'':reason)}${change}기존 표는 남기고 새로 시작해요.</p>${source}${route}${bypassButton}</div>`
}

function body(found,counts,temporary,group,saved,blocked,label) {
  const {total,leaders,line,raw,excluded,message}=summary(found,counts,blocked)
  const units=found.size===1?'명':'표'
  const when=(found.paired?shortDate(found.paired.prior.week)+'와 ':'')+shortDate(found.week)
  return `<h3>단톡방 답장 세기 <small>${esc(when)}</small></h3>
    <div class="tr-club"><b>모임 ${group}${label?`<small class="tr-room">${pollCode(found,label)}</small>`:''}</b>${saved?'<button data-tr-fresh>다른 모임은 새로 세기</button>':group>1?'새 모임은 0부터 세요.':''}</div>
    <p>답장마다 +를 눌러요. ${temporary?'저장이 막혀 이 창에서만 세요. 새로고침하면 사라져요.':'이 브라우저에만 최근 집계 5개를 저장해요.'}</p>
    <ol>${labels(found).map((name,i)=>`<li>
      <span>${esc(name)}</span>
      <button data-tr-minus="${i}" aria-label="${esc(name)} 한 ${units} 줄이기" ${!counts[i]?'disabled':''}>−</button>
      <b>${counts[i]}</b>
      <button data-tr-plus="${i}" aria-label="${esc(name)} 한 ${units} 더하기" ${counts[i]===999?'disabled':''}>+</button>
    </li>`).join('')}</ol>
    ${batchField(found,group)}
    ${total || blocked.length?limits(found,blocked,'',group):''}
    <div class="tr-sum">
      ${raw?`<p>원래 ${esc(raw)}<br>못 가는 사람이 있는 곳은 ${esc(excluded)}</p>`:''}
      <strong>${esc(line)}</strong>
      ${total?`<span>총 ${total}${units}</span>`:''}
      ${leaders.map(({name})=>linkOut(mapLink(name),ink('point')+esc(travelName(name))+' 지도','data-tr-map')).join('')}
    </div>
    <button data-tr-result ${message?'':'disabled'}>${ink('copy')} 결과 복사</button>
    <div role="status"></div>
    ${anotherPoll(found,counts,blocked,group)}
    ${saved?'<button data-tr-clear>'+(total || blocked.length?'이 투표 집계 지우기':'대기 중인 모임 지우기')+'</button>':''}`
}

function conditionText(found) {
  const {choice,places,week,paired}=found
  const name=id=>travelName(places.find(item=>item.id===id)?.name)
  const days=paired?paired.prior.week.week.slice(5)+'와 '+week.week.slice(5):week.week.slice(5)
  const parts=[choice.drive?'차로 갈 섬':choice.local?'국내만':'',choice.pin?name(choice.pin)+' 고정':'',
    choice.only?found.active.map(s=>travelName(s.name)).join(', ')+' 중 선택':choice.skip.length?choice.skip.map(name).join(', ')+' 제외':''].filter(Boolean)
  return days+' 추천, '+(parts.join(', ')||'전체')
}

function otherBallots(book,weeks,current,group) {
  const key=inviteHash(current)
  const items=book.recent(weeks).filter(item=>item.hash!==key || item.group!==group)
  if (!items.length) return ''
  const row=({hash,found,total,group,counts,line})=>`<button data-tr-recover="${esc(hash)}" data-tr-group="${group}">
      <b>모임 ${group} (${found.size===1?`답장 ${total}개`:`${total}표`})　${esc(line)}</b>
      <span>${esc(conditionText(found))}</span>
      <span>${found.size===1?esc(travelName(found.picks[0].name)):found.picks.map((p,i)=>esc(travelName(p.name))+' '+counts[i]+'표').join(', ')}</span>
    </button>`
  const pending=items.filter(item=>!item.total && !item.marked)
  const same=items.filter(item=>(item.total || item.marked) && item.hash===key)
  const others=items.filter(item=>(item.total || item.marked) && item.hash!==key)
  return (same.length?`<details class="tr-older" open><summary>이전 모임 이어 세기 ${ink('down')}</summary>${same.map(row).join('')}</details>`:'')+
    (others.length?`<details class="tr-older"><summary>다른 투표 이어 세기 ${ink('down')}</summary>${others.map(row).join('')}</details>`:'')+
    (pending.length?`<details class="tr-older"><summary>첫 답장을 기다리는 투표 ${ink('down')}</summary>${pending.map(row).join('')}</details>`:'')
}

export function makeCounter(announce,weeks) {
  const book=counterBook()
  // A group belongs to this organizer's browser only. A matching link
  // does not mean the organizer is counting replies from the same people.
  const active=new Map()
  // Viewing an empty counter does not reserve a group. Copying an
  // invitation does, even before the first reply arrives.
  function current(found) {
    const id=active.get(draft(found))
    return id===0?book.nextGroup(found):id
  }
  function select(found,id=0) {
    active.set(draft(found),id)
    return current(found)
  }
  const restore=(found,id=book.latestGroup(found))=>{
    if (!validGroup(id) || !book.has(found,id)) return false
    select(found,id)
    return true
  }
  function paint(box,found,counts,group,keepControls=false) {
    const label=book.labelNumber(found,group)
    const markup=body(found,counts,book.temporary,group,book.has(found,group),book.blocked(found,group),label)+otherBallots(book,weeks(),found,group)
    const list=keepControls && box.querySelector('ol')
    if (!list) {
      box.innerHTML=markup
      const panel=box.querySelector('.tr-batch')
      if (panel) prepareBatch(panel,found,counts,label,book.recent(weeks()))
      return
    }
    // Keep the actual buttons under the finger while ties, maps and
    // totals change below them. No focus change on a normal repeat tap.
    const fragment=document.createElement('template')
    fragment.innerHTML=markup
    const next=fragment.content
    const club=box.querySelector('.tr-club')
    club.replaceWith(next.querySelector('.tr-club'))
    // A first write can fail even when all prior reads succeeded.
    box.querySelector('p').replaceWith(next.querySelector('p'))
    list.querySelectorAll('li').forEach((row,i)=>{
      row.querySelector('b').textContent=counts[i]
      row.querySelector('[data-tr-minus]').disabled=!counts[i]
      row.querySelector('[data-tr-plus]').disabled=counts[i]===999
    })
    // A single tap or a storage update can land while the organizer types.
    const panel=box.querySelector('.tr-batch')
    const keep=panel && Number(panel.dataset.batchGroup)===group
    const clear=box.querySelector('.tr-cannot')
    const blocked=clear?.open && Number(clear.dataset.limitGroup)===group
    const editing=blocked && clear.contains(document.activeElement) && document.activeElement.value
    const last=keep?panel:list
    while (last.nextSibling) last.nextSibling.remove()
    const rest=next.querySelector(keep?'.tr-batch':'ol')
    while (rest.nextSibling) box.append(rest.nextSibling)
    if (panel) prepareBatch(box.querySelector('.tr-batch'),found,counts,label,book.recent(weeks()))
    const limits=box.querySelector('.tr-cannot')
    if (blocked && limits) {
      limits.open=true
      if (editing) [...limits.querySelectorAll('input')].find(n=>n.value===editing)?.focus({preventScroll:true})
    }
  }
  function title(trigger,counts,found) {
    const sum=counts.reduce((a,b)=>a+b,0)
    trigger.textContent=sum?'답장 세기 ('+sum+(found.size===1?'명':'표')+')':'답장 세기'
  }
  async function count(button,found) {
    const ticket=button.closest('.tr-ticket')
    const box=ticket.querySelector('#tr-count')
    const trigger=ticket.querySelector('[data-tr-count]')
    const fresh='trFresh' in button.dataset
    const group=fresh?select(found):current(found)||select(found)
    let counts=book.get(found,group)
    let blocked=book.blocked(found,group)
    function draw(keepControls=false) {
      paint(box,found,counts,current(found),keepControls)
      title(trigger,counts,found)
    }
    if (button===trigger) {
      box.hidden=!box.hidden
      trigger.setAttribute('aria-expanded',String(!box.hidden))
      if (box.hidden) {box.replaceChildren();return}
      reached('trip_tally')
      draw()
      box.scrollIntoView({block:'nearest'})
      return
    }
    if (box.hidden) return
    if (fresh) {
      draw()
      box.querySelector('[data-tr-plus]').focus({preventScroll:true})
      announce('새 모임은 0표부터 시작해요. 이전 모임은 아래에서 열 수 있어요.')
      return
    }
    if ('trClear' in button.dataset) {
      if (button.dataset.trClear!=='confirmed') {
        button.dataset.trClear='confirmed'
        button.textContent='한 번 더 누르면 집계를 지워요'
        return
      }
      counts.fill(0)
      book.put(found,counts,group)
      select(found)
      draw()
      box.querySelector('[data-tr-plus]').focus({preventScroll:true})
      announce(book.temporary?'이 창의 집계만 지웠어요. 저장된 집계는 바뀌지 않았어요.':'이 투표의 집계를 지웠어요.')
      return
    }
    if ('trBlock' in button.dataset) {
      const panel=button.closest('.tr-cannot')
      if (!panel?.open || !box.contains(panel) || Number(panel.dataset.limitGroup)!==group ||
          !found.ids.includes(button.value)) {draw();return}
      blocked=button.checked?union(found,blocked,[button.value]):blocked.filter(id=>id!==button.value)
      book.put(found,counts,group,true,blocked)
      select(found,group)
      draw(true)
      announce(summary(found,counts,blocked).line)
      return
    }
    if ('trResult' in button.dataset) {
      const {message}=summary(found,counts,blocked)
      if (!message) return
      draw()
      const status=box.querySelector('[role=status]')
      try {
        await navigator.clipboard.writeText(message)
        status.textContent='결과를 복사했어요. 단톡방에 붙여 넣으세요.'
        showReceipt(status)
        reached('trip_result')
      } catch {
        status.innerHTML='<label>'+manualCopyHint()+'<textarea rows="5" readonly></textarea></label>'
        const field=status.querySelector('textarea')
        field.value=message
        field.style.height=(field.scrollHeight+5)+'px'
        field.focus({preventScroll:true})
        field.select()
        status.scrollIntoView({block:'start'})
        reached('trip_manual')
      }
      return
    }
    const add='trPlus' in button.dataset
    const index=Number(add?button.dataset.trPlus:button.dataset.trMinus)
    let batch
    if ('trBatch' in button.dataset) {
      const panel=button.closest('.tr-batch')
      if (button.disabled || !panel?.open || !box.contains(panel)) return
      if (Number(panel.dataset.batchGroup)!==group) {
        draw()
        announce('모임이 바뀌었어요. 번호를 다시 확인해 주세요.')
        return
      }
      const field=panel.querySelector('[data-tr-numbers]')
      const warning=repeatCheck(field.value,counts)
      const repeat=panel.querySelector('[data-tr-repeat]')
      if (warning && (warning!==repeat.nextElementSibling.textContent || !repeat.checked)) {
        prepareBatch(panel,found,counts,book.labelNumber(found,group),book.recent(weeks()))
        return
      }
      const label=book.labelNumber(found,group)
      batch=batchReplies(found,counts,field.value,label)
      const changed=batch.counts && changedNumbers(found,book.recent(weeks()),field.value)
      if (Number(panel.dataset.batchLabel)!==label) {
        draw(true)
        announce('모임이 바뀌었어요. 답장의 모임 표시를 확인해 주세요.')
        return
      }
      if (changed && !panel.querySelector('[data-tr-number-ok]').checked ||
          !batch.counts || batch.line!==panel.querySelector('[data-tr-preview-count]').textContent) {
        prepareBatch(panel,found,counts,label,book.recent(weeks()))
        return
      }
      button.disabled=true
      field.value=''
      counts=batch.counts
      if (batch.blocked) blocked=union(found,blocked,batch.blocked)
    } else {
      const next=counts[index]+(add?1:-1)
      if (!Number.isInteger(next) || next<0 || next>999) return
      counts[index]=next
    }
    // Correcting the last vote leaves the same group waiting for replies.
    // Only the separate, confirmed clear action removes its record.
    book.put(found,counts,group,true,blocked)
    const {total,line}=summary(found,counts,blocked)
    select(found,group)
    draw(true)
    if (batch) {
      action('trip_batch')
      box.querySelector('[data-tr-preview-count]').textContent=batch.total?
        batch.total+'표를 더했어요.'+(batch.blocked?' 못 가는 곳도 표시했어요.':''):'모두 못 가는 곳으로 표시했어요.'
      announce('총 '+total+'표. '+line)
      return
    }
    // One mark can apply to several friends. Never infer who withdrew.
    const correction=!add && blocked.length?'못 가는 곳 표시는 남아 있어요. 바뀌었다면 직접 풀어 주세요.':''
    if (correction) {
      const limits=box.querySelector('.tr-cannot')
      limits.open=true
      const text=document.createElement('p')
      text.className='tr-correction'
      text.textContent=correction
      limits.querySelector('summary').after(text)
    }
    const next=counts[index]
    const side=(add && next<999) || !next?'plus':'minus'
    if (button.disabled) box.querySelector('[data-tr-'+side+'="'+index+'"]').focus({preventScroll:true})
    announce(labels(found)[index]+' '+next+(found.size===1?'명. 총 ':'표. 총 ')+total+(found.size===1?'명. ':'표. ')+line+' '+correction)
  }
  count.blocked=(found,id=current(found))=>id?book.blocked(found,id):[]
  count.retry=(found,id)=>id && current(found)===id && book.has(found,id)?
    retryPlan(found,book.get(found,id),book.blocked(found,id)):null
  count.startNew=found=>select(found)
  count.forSend=(found,previous)=>book.labelNumber(found,current(found) || book.nextGroup(found),previous)
  count.reserve=found=>select(found,book.reserve(found,current(found)))
  count.has=(found,id)=>id===undefined?!!book.latestGroup(found):book.has(found,id)
  count.group=found=>book.latestGroup(found)
  count.temporary=()=>book.temporary
  count.latest=book.latest
  count.changed=event=>event.key===key || event.key===null
  // Another tab can clear a group and reuse its number. Honor the deletion
  // in the event itself even if storage already holds the next poll.
  count.removed=(event,found,group)=>{
    if (!event || book.temporary) return false
    try {
      const matches=raw=>Array.isArray(raw) && raw.some(item=>item?.hash===inviteHash(found) && (item.group??1)===group)
      return event.key===null || matches(JSON.parse(event.oldValue)) && !matches(JSON.parse(event.newValue))
    } catch {return false}
  }
  count.sync=(views,found,event)=>{
    const box=views.querySelector('#tr-count')
    const trigger=views.querySelector('[data-tr-count]')
    if (!box || !trigger) return
    const selected=active.get(draft(found))
    const removed=selected && (count.removed(event,found,selected) || !book.has(found,selected))
    if (removed) select(found)
    const group=current(found)
    if (!group) return
    const counts=book.get(found,group)
    title(trigger,counts,found)
    if (!box.hidden) paint(box,found,counts,group,!removed)
  }
  count.decorate=(trigger,found)=>{
    const group=current(found)
    if (!trigger) return
    if (group) title(trigger,book.get(found,group),found)
    else if (book.get(found,book.latestGroup(found)).some(Boolean)) trigger.textContent='새 모임 답장 세기'
  }
  count.recall=(hash,group)=>{
    const row=book.recent(weeks()).find(item=>item.group===group && item.hash===hash)
    return row && restore(row.found,group)?row.found:null
  }
  count.activeNumber=current
  count.selection=found=>active.get(draft(found))
  // Rewind only the selection. Totals always come from the current book.
  count.rewind=(found,id)=>{
    if (id===undefined) active.delete(draft(found))
    else if (!id || !restore(found,id)) select(found)
  }
  count.invalidate=event=>{
    for (const [saved,id] of active) {
      if (!id) continue
      const ballot=readDraft(saved,weeks())
      if (!ballot || count.removed(event,ballot,id) || !book.has(ballot,id)) active.delete(saved)
    }
  }
  count.restore=restore
  count.reset=()=>active.clear()
  count.total=(found,id=book.latestGroup(found))=>summary(found,book.get(found,id)).total
  return count
}
