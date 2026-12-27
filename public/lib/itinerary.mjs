// One current decision per subject in this page only. Never reconstruct
// an outing from old scores, keystrokes, incoming links or past weeks.
// A confirmed song, a handoff or a fresh answer replaces that part of the plan.
// Drafts never replace a confirmed title.
import {action,reached} from './usage.mjs'

const names={music:'첫 곡',cafe:'카페',pizza:'피자'}
const picks=new Map()
const subject=item=>item.invite?'선곡권':names[item.topic]

// The last requested copy owns the single status left on screen.
let copyId=0
export function startCopy(note) {
  const id=++copyId
  const scope=note.closest('#tape') || note
  for (const item of scope.querySelectorAll('.tp-copy,.tp-share-note,.out-note,.tp-plan [role=status]')) {
    item.replaceChildren()
  }
  return ()=>id===copyId && note.isConnected
}

let editing=false

export function editSong() {
  editing=picks.has('music')
}

export function forgetSong() {
  editing=false
  picks.delete('music')
}

export function planText(items) {
  return items.map(item=>{
    const next=item.second?'\n두 번째 곡　'+item.second:''
    return subject(item)+'　'+item.title+next+'\n'+item.url
  }).join('\n\n')
}

export function showPlan(after,choice) {
  if (!after?.isConnected) return
  if (choice && Object.hasOwn(names,choice.topic)) picks.set(choice.topic,choice)
  if (choice?.topic==='music') editing=false
  if (after.nextElementSibling?.matches('.tp-plan,.tp-cleared')) after.nextElementSibling.remove()
  if (picks.size<2 && !picks.get('music')?.local) return

  const items=Object.keys(names).filter(k=>picks.has(k)).map(k=>picks.get(k))
  const panel=document.createElement('details')
  panel.className='tp-plan'
  const append=(box,type,text)=>{
    const item=document.createElement(type)
    item.textContent=text
    box.append(item)
    return item
  }
  const topics=items.map(p=>p.second?'두 곡':subject(p))
  append(panel,'summary',topics.join(', ')+(items.length===1?' 링크 보내기':' 함께 보내기'))
  if (editing) append(panel,'p','바꾸기 전 곡이에요. 새 곡을 정하면 여기에 반영돼요.').className='tp-unsaved'
  const list=append(panel,'dl','')
  for (const item of items) {
    const {title,second}=item
    append(list,'dt',subject(item))
    append(list,'dd',title).dir='auto'
    if (second) {
      append(list,'dt','두 번째 곡')
      append(list,'dd',second).dir='auto'
    }
  }
  const item=picks.get('music')
  const included=item?.invite?'선곡권 링크와 ':item?'곡 링크와 ':''
  if (items.length>1) append(panel,'p','위 내용에 '+included+'지도 주소를 붙여요.')
  else append(panel,'p','링크에 두 앱과 곡명이 들어가요. 카페나 피자도 정하면 함께 보낼 수 있어요.')
  append(panel,'p','새로고침하면 목록이 사라져요. 먼저 복사해 두세요.')
  const copy=append(panel,'button',items.length>1?'한 번에 복사':'곡 링크 복사')
  const clear=append(panel,'button','곡과 약속 비우기')
  copy.type=clear.type='button'
  const status=append(panel,'div','')
  status.setAttribute('role','status')
  panel.ontoggle=()=>{if (panel.isConnected && panel.open) reached('plan_open')}
  clear.onclick=()=>{
    picks.clear()
    editing=false
    startCopy(status)
    const root=panel.closest('#tape')
    const note=document.createElement('p')
    note.className='tp-cleared'
    note.textContent='적은 곡과 약속을 비웠어요. 내기 기록은 남아 있어요.'
    panel.replaceWith(note)
    root?.ontapeclear?.(note)
    note.tabIndex=-1
    note.focus({preventScroll:true})
    action('plan_clear')
  }
  copy.onclick=async()=>{
    const text=items.length===1?items[0].url:planText(items)
    const current=startCopy(status)
    try {
      await navigator.clipboard.writeText(text)
      action('plan_copy')
      if (!current()) return
      status.textContent=(items.length===1?'곡 링크를':'위 약속을 모두')+' 복사했어요. 친구에게 붙여 넣어 주세요.'
      reached('use')
    } catch {
      if (!current()) return
      const label=append(status,'label','아래 약속을 길게 눌러 복사해 주세요.')
      const field=append(label,'textarea','')
      field.value=text
      field.readOnly=true
      field.rows=5
      field.addEventListener('click',()=>field.select())
      field.focus()
      field.select()
      action('plan_manual')
    }
    if (status.isConnected) status.scrollIntoView({block:'nearest'})
  }
  after.after(panel)
  return panel
}
