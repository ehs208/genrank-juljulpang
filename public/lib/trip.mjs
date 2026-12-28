// A shortlist for a group chat. A check mark means that one of our choices
// appears in that answer. It says nothing about personal tastes or travel cost.
import {solveBallot} from './ballot.mjs'
import {bridgeWeeks,shorterBallot,coverChoices,sameSeries,tradeExample} from './contrast.mjs'
import {examples,islandTag} from './tripweeks.mjs'
import {crossing,roadTrip,travelName} from './crossing.mjs'
import {catalog} from './catalog.mjs'

export const tripName='행선지'
export const tripTitle=tripName+' | 친구들과 떠날 섬 여행 투표'

// A conservative, explicit allowlist for the optional domestic view.
// Do not infer a location from spelling or a Korean-language recommendation.
const korea=new Map(Object.entries({
  제주:'제주특별자치도',제주도:'제주특별자치도',우도:'제주 우도',울릉도:'울릉도',
  남이섬:'남이섬',강화도:'인천 강화도',교동도:'인천 교동도',소매물도:'통영 소매물도',
  선재도:'인천 선재도',청산도:'완도 청산도',거제도:'거제도',남해도:'남해도',
  선유도:'군산 선유도',가파도:'제주 가파도',마라도:'제주 마라도',추자도:'제주 추자도',
  외도:'거제 외도',내도:'거제 내도',지심도:'거제 지심도',거문도:'여수 거문도',
  '거제 해금강':'거제 해금강',해금강:'거제 해금강',외도보타니아:'거제 외도 보타니아'
}))
export const domestic=name=>korea.has(name)
export function mapLink(name) {
  if (domestic(name)) return 'https://map.naver.com/p/search/'+encodeURIComponent(korea.get(name))
  return 'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(name)
}

export function islandWeek(board) {
  const q=board?.questions?.find(q=>q.topic==='island' && q.slug===catalog.island)
  if (!q) return null
  const {week,version,services}=board
  const rows=(q.answers || q.lines).map(({lane,stops})=>({
    service:services[lane], stops:stops.filter(s=>s.rank<=6).map(({id,name,rank})=>({id,name,rank}))
  })).filter(row=>row.stops.length)
  if (!rows.length || rows.length>8 || !solveBallot(rows)) return null
  const reference=islandTag(week,version,q.question,rows)
  const saved=examples.find(item=>item.reference===reference)
  return {week,reference,issue:board.reference,version,question:q.question,rows,origins:{...saved?.origins,...board.origins?.island}}
}

// Prefer a measured edition over a worked example with the same reference.
// Preserve the pair of examples, so a later weekly refresh cannot rewrite it.
export function tripWeeks(current,previous) {
  const all=[current,previous,...examples].filter(Boolean)
  return all.filter((item,i)=>all.findIndex(week=>week.reference===item.reference)===i)
}

export function catalogue(week) {
  const unique=new Map()
  for (const {stops} of week.rows) for (const {id,name} of stops) {
    if (!unique.has(id)) unique.set(id,{id,name})
  }
  return [...unique.values()]
}
export const cleanSlate=()=>({local:false,pin:'',skip:[]})
const sameList=(a,b)=>a.length===b.length && a.every((value,i)=>value===b[i])
const heldPin=choice=>choice.paused?.pin || choice.away?.pin || ''
const heldSkips=choice=>[...(choice.paused?.skip || []),...(choice.away?.skip || [])]

// A deliberate pin change supersedes even a pin hidden on another date.
// Independent exclusions still apply when those islands return.
export function withPin(choice,pin) {
  const next={...choice,pin}
  for (const key of ['paused','away']) if (next[key]?.pin) {
    if (next[key].skip.length) next[key]={pin:'',skip:next[key].skip}
    else delete next[key]
  }
  return next
}

// Only an explicit shortlist restricts future weeks. Ordinary exclusions
// keep allowing newly recommended places. Keep missing picks for the return.
function restricted(pool,choice) {
  const wanted=new Set(choice.only)
  const visible=pool.filter(item=>!choice.local || domestic(item.name))
  const pin=choice.pin || heldPin(choice)
  const selected=pin && wanted.has(pin) && visible.some(item=>item.id===pin)
  const skip=visible.filter(item=>!wanted.has(item.id)).map(item=>item.id)
  const next={local:choice.local,pin:selected?pin:'',skip,only:choice.only}
  if (pin && !selected && wanted.has(pin)) {
    const key=pool.some(item=>item.id===pin)?'paused':'away'
    next[key]={pin,skip:[]}
  }
  return next
}

export function slate(week,choice=cleanSlate()) {
  if (!choice) return null
  const all=catalogue(week)
  if (choice.drive && (choice.only || !choice.local)) return null
  if (choice.only) choice=restricted(all,choice)
  else if (choice.pin && heldPin(choice)) choice=withPin(choice,choice.pin)
  const {pin,skip,local,drive}=choice
  const places=all.filter(item=>drive?crossing(item.name):!local || domestic(item.name))
  const active=places.filter(item=>!skip.includes(item.id))
  if (!active.length || pin && !active.some(s=>s.id===pin)) return null
  const enabled=new Set(active.map(item=>item.id))
  const eligible=week.rows.map(row=>({...row,stops:row.stops.filter(s=>enabled.has(s.id))}))
  const rows=eligible.filter(row=>row.stops.length)
  const missing=eligible.filter(row=>!row.stops.length)
  const pinned=pin?[pin]:[]
  const result=solveBallot(rows,{pinned})
  if (!result) return null
  const {ids,depth}=result
  const find=id=>places.find(item=>item.id===id)
  const picks=ids.map(id=>({...find(id),hits:rows.filter(row=>row.stops.some(s=>s.id===id && s.rank<=depth))}))
  const trace=rows.map(row=>({service:row.service,
    best:row.stops.filter(s=>ids.includes(s.id) && s.rank<=depth).sort((a,b)=>a.rank-b.rank)[0]}))
  const steps=[3,4,5,6].map(limit=>({limit,size:limit===6?result.size:solveBallot(rows,{pinned,limit})?.size}))
  const top=rows.flatMap(row=>row.stops.filter(s=>s.rank<=3))
  const noOverlap=rows.length>1 && top.length && rows.every(row=>row.stops.some(s=>s.rank<=3))
    && new Set(top.map(s=>s.id)).size===top.length
  return {...result,picks,trace,places,active,steps,rows,missing,choice,week,noOverlap,top:top.length,
    fixed:result.mandatory.filter(id=>id!==pin).map(find)}
}

// Show a trade-off only if one new island covers two different answers,
// and keeping the friend's choice completely restores the other picks.
export function travelFork(found) {
  const {week,choice,paired,picks,ids,rows}=found
  if (paired || choice.pin || choice.skip.length || choice.only || choice.drive || choice.local || picks.length<2) return null
  for (const omitted of picks) {
    const skip=[omitted.id]
    const short=slate(week,{...choice,skip})
    if (!short || short.rows.length!==rows.length || short.size>found.size) continue
    const lost=picks.filter(p=>p.id!==omitted.id && !short.ids.includes(p.id))
    if (lost.length!==1) continue
    const friend=lost[0]
    const keep=slate(week,{...choice,skip,pin:friend.id})
    if (!keep || keep.size!==short.size+1 || !ids.every(id=>id===omitted.id || keep.ids.includes(id))) continue
    for (const shared of short.picks.filter(p=>!ids.includes(p.id) && !keep.ids.includes(p.id))) {
      const overlaps=[]
      for (const old of [omitted,friend]) {
        const row=old.hits.find(r=>!overlaps.some(o=>o.service===r.service) &&
          r.stops.some(s=>s.id===shared.id && s.rank<=short.depth) &&
          !r.stops.some(s=>s.id!==shared.id && short.ids.includes(s.id) && s.rank<=short.depth))
        if (row) overlaps.push({service:row.service,rank:row.stops.find(s=>s.id===shared.id).rank})
      }
      if (overlaps.length===2) return {omitted,friend,shared,overlaps,keep,short}
    }
  }
  return null
}

export function tripMeta(board,previous=null) {
  // The island question may be absent even though the other topics updated.
  // Use the same measured week or dated example as the visible ballot.
  const current=islandWeek(board)
  const found=slate(tripWeeks(current,islandWeek(previous))[0])
  const description=found.week.week+(current?' 측정. ':' 측정 보관판. ')+'AI '+found.rows.length+'곳이 6위까지 추천한 섬 '+found.places.length+
    '곳에서 '+found.size+'곳만 뽑았어요. '+(found.active.some(p=>crossing(p.name))?'배 없이 차로 갈 국내 섬을 확인하고 ':'가 본 섬을 빼고 ')+'단톡방에 보낼 투표를 만드세요.'
  return {title:tripTitle,description}
}

// Search visitors can start with the island they looked up already pinned.
// Never substitute a dated example when the requested island has disappeared.
export function islandLanding(board,page) {
  if (!['brand','question'].includes(page.kind) || page.question?.topic!=='island') return null
  const week=islandWeek(board)
  const pin=page.item?.id || ''
  if (!week || (page.kind==='brand' && !pin)) return null
  const found=slate(week,{...cleanSlate(),pin})
  if (!found) return null
  const name=pin?found.picks.find(p=>p.id===pin).name:''
  const title=pin?name+' 포함 섬 여행 투표':week.question+' | 섬 여행 투표'
  const intro=pin?name+' 고정. ':''
  const names=found.picks.map(row=>row.name).join(', ')
  const description=week.week+' 측정. '+intro+'AI '+found.rows.length+'곳의 추천을 '+found.size+'곳으로 줄였어요. '+
    names+'. 지도를 보고 단톡방에 보낼 투표를 만드세요.'
  return {landing:{pin,path:page.path,name,answers:found.rows.length},title,description}
}

// Reference-bound indices keep the invitation short. The receiving browser
// solves the same problem and checks the proposed list before displaying it.
const letters='0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'
export function inviteHash(result) {
  const {week,choice,ids}=result
  const mode=choice.drive?'r':choice.only?(choice.local?'d':'i'):(choice.local?'k':'a')
  const encoded=choice.only?result.active.map(s=>s.id):choice.skip
  if (result.paired) {
    const key=id=>letters[result.places.findIndex(s=>s.id===id)]
    if (result.paired.custom) {
      const {short,prior}=result.paired
      const mask=encoded.reduce((m,id)=>m|(1n<<BigInt(result.places.findIndex(s=>s.id===id))),0n)
      return ['#trip','edit',week.reference,prior.week.reference,(short?'s':'b')+mode,
        choice.pin?key(choice.pin):'-',mask.toString(16),ids.map(key).join('')].join('/')
    }
    return ['#trip',result.paired.short?'short':'both',week.reference,result.paired.prior.week.reference,ids.map(key).join('')].join('/')
  }
  const all=catalogue(week)
  const key=id=>letters[all.findIndex(s=>s.id===id)]
  return ['#trip',week.reference,mode,choice.pin?key(choice.pin):'-',
    encoded.map(key).sort().join('')||'-',ids.map(key).join('')].join('/')
}
// Mix the public ballot with a fresh number for this poll. This label
// helps spot a reply to another invitation. It does not identify a sender.
export function pollCode(found,group) {
  if (!Number.isSafeInteger(group) || group<=0 || group>=1e9 || found.size<2) return ''
  const key=inviteHash(found)
  let n=0
  for (const character of key) n=(Math.imul(n,31)+character.charCodeAt(0))>>>0
  return ((n+Math.imul(group,2654435761))>>>0).toString(36).toUpperCase().padStart(7,'0')
}
export function sharedInvite(found,group) {
  const code=pollCode(found,group)
  return inviteHash(found)+(code?'~'+code:'')
}

export function readInvite(hash,weeks) {
  if (typeof hash!=='string' || hash.length>118) return null
  const code=/~([0-9A-Z]{7})$/.exec(hash)
  const original=readBallot(code?hash.slice(0,-8):hash,weeks)
  if (!original || !code) return original
  return original.size>1?{...original,replyCode:code[1]}:null
}

function readBallot(hash,weeks) {
  if (typeof hash!=='string' || hash.length>110) return null
  if (/^#trip\/edit\/[a-f0-9]{20}\/[a-f0-9]{20}\/[bs][kaid]\/[a-zA-Z0-9-]\/[0-9a-f]{1,16}\/[a-zA-Z0-9]{1,16}$/.test(hash)) {
    const [,,now,then,mode,lock,dropped]=hash.split('/')
    const a=weeks.find(w=>w.reference===now)
    const b=weeks.find(w=>w.reference===then)
    const base=a && b && together(slate(a),slate(b),mode[0]==='s')
    if (!base) return null
    const pin=lock==='-'?'':base.places[letters.indexOf(lock)]?.id
    if (pin===undefined) return null
    const mask=BigInt('0x'+dropped)
    const skip=base.places.filter((_,i)=>mask&(1n<<BigInt(i))).map(p=>p.id)
    const local='kd'.includes(mode[1])
    const found=reshapePair(base,{local,pin,...('id'.includes(mode[1])?{only:skip,skip:[]}:{skip})})
    return found && inviteHash(found)===hash?found:null
  }
  if (/^#trip\/(?:both|short)\/[a-f0-9]{20}\/[a-f0-9]{20}\/[a-zA-Z0-9]{1,16}$/.test(hash)) {
    const [,mode,now,then]=hash.split('/')
    const a=weeks.find(w=>w.reference===now)
    const b=weeks.find(w=>w.reference===then)
    const found=a && b && together(slate(a),slate(b),mode==='short')
    return found && hash===inviteHash(found)?found:null
  }
  if (
      !/^#trip\/[a-f0-9]{20}\/[kaidr]\/[A-Za-z0-9-]\/(?:-|[A-Za-z0-9]{1,48})\/[A-Za-z0-9]{1,9}$/.test(hash)) return null
  const [_,ref,mode,pin,skip,picks]=hash.split('/')
  const week=weeks.find(w=>w.reference===ref)
  if (!week) return null
  const all=catalogue(week)
  const id=k=>all[letters.indexOf(k)]?.id
  const choice={local:mode==='k',pin:pin==='-'?'':id(pin),skip:skip==='-'?[]:[...skip].map(id)}
  if (choice.pin==null || choice.skip.includes(undefined) || new Set(choice.skip).size!==choice.skip.length) return null
  if (mode==='r') {choice.drive=true;choice.local=true}
  if ('id'.includes(mode)) {
    choice.local=mode==='d'
    choice.only=choice.skip
    choice.skip=[]
  }
  const found=slate(week,choice)
  if (!found || choice.skip.some(id=>!found.places.some(p=>p.id===id)) ||
      !sameList(found.ids,[...picks].map(id)) || inviteHash(found)!==hash) return null
  return found
}

export const shortService=name=>({
  'Naver AI Briefing':'네이버 브리핑','Naver AI Tab':'네이버 AI탭','Google AI Overviews':'구글 AI 개요'
})[name] || (/^Claude\b/.test(name)?'Claude':/^GPT-/.test(name)?'ChatGPT':/^Gemini\b/.test(name)?'Gemini':name)

// A place in just one answer can be worth keeping. Offer replacements
// from that same answer only if a normal pin reproduces the entire ballot
// with exactly that number changed, including on the recipient's device.
export function singleSlot(found) {
  if (found.paired || found.size<2 || heldPin(found.choice)) return null
  let best=null
  for (const [index,place] of found.picks.entries()) {
    if (place.hits.length!==1 || (found.choice.pin && found.choice.pin!==place.id)) continue
    const [row]=place.hits
    const pool=row.stops.filter(s=>s.rank<=found.depth)
    if (pool.some(s=>s.id!==place.id && found.ids.includes(s.id))) continue
    const current=pool.find(s=>s.id===place.id)
    const choices=pool.filter(stop=>{
      if (stop.id===place.id) return false
      const test=slate(found.week,{...found.choice,pin:stop.id})
      return test?.depth===found.depth && test.size===found.size &&
        found.ids.every((id,i)=>test.ids[i]===(index===i?stop.id:id))
    }).sort((a,b)=>a.rank-b.rank)
    if (!best || choices.length>best.choices.length)
      best={index,place,service:shortService(row.service),source:row.service,rank:current.rank,choices}
  }
  return best
}

// Match a first-screen claim to the exact week, rank cutoff and constraints.
export function weeklyLead(found,weeks) {
  if (found.paired || found.choice.only || found.choice.local || found.choice.pin || found.choice.skip.length || found.choice.away) return null
  const prev=previousWeek(found,weeks)
  if (!prev) return null
  const prior=slate(prev)
  const pair=prior && bridgeWeeks(found,prior)
  if (!pair?.add.length) return null
  const depth=pair.depth??found.depth
  const extra=pair.add.map(id=>prior.places.find(p=>p.id===id).name)
  const title=!pair.carry && !pair.overlap && prior.count>1?
    '지난주 '+prior.count.toLocaleString('ko-KR')+'개 조합, 이번엔 왜 0개일까?':
    pair.carry && pair.carry.max<found.rows.length && pair.carry.min===pair.carry.max?
      '지난주 표로는 AI 답 '+found.rows.length+'개 중 '+pair.carry.max+'개만':''
  if (!title) return null
  return {title,prior,pair,depth,extra}
}

export function shareFact(found,weeks=[]) {
  const fact=reasonFor(found,weeks)
  if (!fact || roadTrip(found)) return fact
  return '빈 순위와 중복 순위를 빼고, '+fact
}

function reasonFor(found,weeks) {
  const {depth,paired,choice,rows,picks,missing}=found
  if (roadTrip(found)) return '배 없이 차로 가는 길이 있어. '+picks.map(p=>{
    const road=crossing(p.name)
    return road.name+' ('+road.via+(road.note?', '+road.note:'')+')'
  }).join(', ')
  if (found.size===1) return ''
  if (missing.length) return '조건에 맞는 곳이 남은 AI 답 '+rows.length+'개만 모았어. 전체는 '+(rows.length+missing.length)+'개야.'
  if (paired) {
    const {pair,short,custom}=paired
    if (!short && !custom && pair.add.length===1 && pair.missed.length===1) {
      const extra=picks.find(p=>p.id===pair.add[0])
      return extra.name+' 한 곳으로 지난주 '+shortService(pair.missed[0])+'까지 담았어. 두 주 '+depth+'위 안의 AI 답 '+rows.length+'개가 다 들어가!'
    }
    return '두 주 모두 '+depth+'위까지 봤어. AI 답 '+rows.length+'개마다 적어도 한 곳은 여기 있어.'
  }
  const trade=tradeExample(found)
  if (trade) {
    const name=travelName(trade.added.name)
    const providers=trade.gained.map(s=>shortService(s.service)).join(', ')
    const suffix=/[가-힣]$/.test(name) && (name.charCodeAt(name.length-1)-44032)%28?'을':'를'
    return depth+'위까지 봤어. '+travelName(trade.old.name)+' 대신 '+name+suffix+' 넣으면 '+providers+' 추천까지 담겨.'
  }
  const lead=weeklyLead(found,weeks)
  if (lead && !lead.pair.carry) {
    return depth+'위까지 봤어. 지난주 '+lead.prior.count.toLocaleString('ko-KR')+'개 조합 중 이번에도 AI 답 '+rows.length+'개를 모두 담는 건 없어서 다시 골랐어.'
  }
  if (lead?.pair.carry) return '지난주 후보는 이번 '+lead.depth+'위 안에 든 답 '+rows.length+'개 중 '+lead.pair.carry.max+'개에만 나와. 그래서 새로 골랐어.'
  if (!choice.only && !choice.local && !choice.pin && choice.skip.length===1) {
    const original=slate(found.week)
    const skipped=original.picks.find(p=>p.id===choice.skip[0])
    const added=picks.filter(p=>!original.ids.includes(p.id))
    if (skipped && added.length===2 && original.size===found.size)
      return skipped.name+' 빼니까 '+added.map(p=>p.name).join(', ')+' 두 곳이 새로 들어왔어. '+depth+'위 안에서 AI '+rows.length+'곳이 추천한 섬을 하나씩은 남겼어.'
  }
  if (choice.pin) {
    const slot=singleSlot(found)
    if (slot) return slot.service+' 추천 '+slot.rank+'위가 '+slot.place.name+'! 나머지 후보는 '+slot.service+'의 '+depth+'위 안에 없었어.'
  }
  if (!choice.pin) {
    const rare=picks.find(p=>p.hits.length===1&&!p.hits[0].stops.some(s=>s.rank<=depth && found.ids.includes(s.id)&&s.id!==p.id))
    if (rare) return depth+'위까지 보니 '+rare.name+' 덕분에 '+shortService(rare.hits[0].service)+' 답도 담겼어.'
  }
  return 'AI '+rows.length+'곳의 추천을 '+depth+'위까지 봤어. 각자 추천한 곳을 하나씩은 남겼어.'
}

export function pollMessage(found,link,reason=shareFact(found)) {
  const rows=found.picks.map(({name},i)=>(i+1)+'. '+travelName(name))
  const header=found.size>1?'우리 어디로 갈까? 한 곳 골라 줘. 못 가는 곳도 알려 줘!':'여기 어때? 같이 갈지 답장해 줘!'
  const meta=[found.choice.drive?'차로 갈 섬':found.choice.local?'국내만':'',found.choice.pin?'후보로 고정한 섬 '+travelName(found.picks.find(p=>p.id===found.choice.pin).name):'',
    found.choice.only?'직접 선택 (고른 섬 '+found.active.length+'곳)':found.choice.skip.length?'이미 뺀 섬 '+found.choice.skip.length+'곳':''].filter(Boolean).join(', ')
  const dates=(found.paired?found.paired.prior.week.week+', ':'')+found.week.week
  const source='출처: GenRank.com '+dates+' 측정'+(reason.startsWith('빈 순위와 중복 순위')?'':' (빈 순위와 중복 순위 제외)')
  return [header,...(meta?[meta]:[]),...rows,...(reason?[reason]:[]),source,found.paired?'두 주의 추천과 지도 보기':'지도와 추천 근거 보기',link].join('\n')
}
export function voteMessage(found,id) {
  if (found.size===1) {
    if (id===found.ids[0]) return travelName(found.picks[0].name)+', 나도 갈게!'
    return id==='pass'?travelName(found.picks[0].name)+', 이번엔 어려워.':''
  }
  const i=found.ids.indexOf(id)
  if (i<0) return ''
  return (i+1)+'번 '+travelName(found.picks[i].name)+'에 한 표!'
}

// Make a separate ballot. Excluding a destination never reallocates its
// votes. An explicit shortlist stays closed to places outside that list.
export function followUp(found,blocked,week=found.week,keep='') {
  if (!Array.isArray(blocked) || !blocked.length || blocked.some(id=>!found.ids.includes(id))) return null
  const skip=new Set(blocked)
  const original=found.choice
  let choice=skip.has(original.pin)?withPin(original,''):{...original}
  if (keep) {
    if (skip.has(keep) || !found.ids.includes(keep) || (choice.pin && choice.pin!==keep) ||
        heldPin(choice) || week!==found.week) return null
    choice=withPin(choice,keep)
  }
  if (choice.only) {
    choice.only=choice.only.filter(id=>!skip.has(id))
    if (!choice.only.length) return null
  } else choice.skip=[...new Set([...choice.skip,...skip])]
  if (found.paired) return week===found.week?editBallot(found,choice):null
  return slate(week,nextChoice(week,choice))
}

export function nextChoice(week,choice) {
  const all=catalogue(week)
  const next=choice.only?restricted(all,choice):partition(all,choice)
  // Never relax the organizer's conditions to make an empty date work.
  return slate(week,next)?next:null
}

function partition(all,choice) {
  const places=new Map(all.map(item=>[item.id,item]))
  const empty=()=>({pin:'',skip:[]})
  const next={local:choice.local,...empty()}
  if (choice.drive) {next.drive=true;next.local=true}
  const paused=empty(),away=empty()
  function group(id) {
    const place=places.get(id)
    if (!place) return away
    const hidden=choice.drive?!crossing(place.name):choice.local && !domestic(place.name)
    return hidden?paused:next
  }
  const pin=choice.pin || heldPin(choice)
  if (pin) group(pin).pin=pin
  for (const id of new Set([...choice.skip,...heldSkips(choice)])) group(id).skip.push(id)
  if (paused.pin || paused.skip.length) next.paused=paused
  if (away.pin || away.skip.length) next.away=away
  return next
}

export function filterChoice(found,local) {
  const choice={...found.choice,local}
  if (choice.only) return restricted(poolOf(found),choice)
  return partition(found.paired?found.places:catalogue(found.week),choice)
}

// A domestic invitation contains only the conditions in effect. Save the
// organizer's other choices on this device, never in a friend's link.
export function draft(found) {
  const {choice}=found
  if (choice.only) {
    // Keep the full selection on this device. A friend sees only this vote.
    if (!heldPin(choice) && found.active.length===choice.only.length) return inviteHash(found)
    return 'only:'+JSON.stringify([inviteHash(found),choice.only,heldPin(choice)])
  }
  if (choice.away || (choice.drive && choice.paused)) {
    // Bind hidden IDs to the exact public ballot. Their order is immaterial
    // even when one date splits them differently across the two groups.
    return 'away:'+JSON.stringify([inviteHash(found),heldPin(choice),heldSkips(choice).sort()])
  }
  if (!choice.paused) return inviteHash(found)
  const all=filterChoice(found,false)
  return 'local:'+inviteHash(editBallot(found,all))
}
export function readDraft(value,weeks) {
  if (typeof value==='string' && value.startsWith('away:') && value.length<=8192) {
    try {
      const data=JSON.parse(value.slice(5))
      if (!Array.isArray(data) || data.length!==3) return null
      const [hash,pin,skip]=data
      const vote=readInvite(hash,weeks)
      if (!vote || vote.paired || vote.choice.only || typeof pin!=='string' ||
          (pin && vote.choice.pin) || !Array.isArray(skip)) return null
      const hidden=pin?[pin,...skip]:skip
      if (!hidden.length || new Set(hidden).size!==hidden.length ||
          hidden.some(id=>typeof id!=='string' || !id || vote.places.some(p=>p.id===id))) return null
      // Older weeks can expire. Keep the visible vote and still-known IDs.
      const known=new Set(weeks.flatMap(w=>catalogue(w).map(p=>p.id)))
      const away={pin:known.has(pin)?pin:'',skip:skip.filter(id=>known.has(id))}
      const restored=slate(vote.week,partition(catalogue(vote.week),{...vote.choice,away}))
      return restored && inviteHash(restored)===hash?restored:null
    } catch {return null}
  }
  if (typeof value==='string' && value.startsWith('only:') && value.length<=8192) {
    try {
      const [hash,only,pin]=JSON.parse(value.slice(5))
      const vote=readInvite(hash,weeks)
      if (!vote?.choice.only || !Array.isArray(only) || !only.length || only.length>62 ||
          new Set(only).size!==only.length || typeof pin!=='string' || (pin && !only.includes(pin))) return null
      const known=new Set(weeks.flatMap(w=>catalogue(w).map(s=>s.id)))
      if (!only.every(id=>known.has(id))) return vote
      const restored=editBallot(vote,{...vote.choice,only,pin:pin || vote.choice.pin})
      return restored && inviteHash(restored)===hash?restored:null
    } catch {return null}
  }
  if (typeof value!=='string' || !value.startsWith('local:')) return readInvite(value,weeks)
  const all=readInvite(value.slice(6),weeks)
  if (!all || all.choice.local) return null
  const choice=filterChoice(all,true)
  return choice.paused?editBallot(all,choice):null
}

// Every newly chosen island should have a reason. An answer already
// represented by a different pick is not lost when this pick is omitted.
export function replacement(before,after,removed) {
  if (!after || before.week.reference!==after.week.reference) return ''
  const named=p=>({...p,name:travelName(p.name)})
  const lost=before.picks.filter(p=>p.id!==removed && !after.ids.includes(p.id)).map(named)
  const added=after.picks.filter(p=>!before.ids.includes(p.id)).map(named)
  if (!lost.length || !added.length) return ''
  const lostRows=new Set(lost.flatMap(p=>p.hits.filter(row=>!row.stops.some(s=>
    s.id!==p.id && before.ids.includes(s.id) && s.rank<=before.depth)).map(r=>r.service)))
  const reasons=added.map(p=>{
    const needed=p.hits.filter(row=>!row.stops.some(s=>s.id!==p.id && after.ids.includes(s.id) && s.rank<=after.depth))
    const fills=needed.filter(row=>lostRows.has(row.service))
    return {id:p.id,name:p.name,hits:p.hits.length,needed,fills}
  })
  const first=reasons.find(item=>item.fills.length)
  if (lost.length===1 && first && !after.paired) {
    if (after.depth<before.depth && reasons.length===2) {
      const kept=after.rows.filter(row=>row.stops.some(s=>s.id===lost[0].id && s.rank<=after.depth))
      const other=reasons.find(item=>item!==first)
      if (kept.length && kept.length<first.hits && other.needed.length===1 &&
          kept.every(row=>first.needed.some(r=>r.service===row.service))) {
        return lost[0].name+' 대신 '+first.name+' (AI '+kept.length+'곳 → '+first.hits+'곳). '+
          shortService(other.needed[0].service)+' 답도 담으려고 '+other.name+' 추가.'
      }
    }
    if (first.hits>1 && reasons.length===2 && after.depth>before.depth) {
      const other=reasons.find(item=>item!==first)
      if (other.needed.length===1) {
        const row=other.needed[0]
        const stop=row.stops.find(item=>item.id===other.id)
        if (stop) return lost[0].name+' 대신 '+first.name+' (AI '+first.hits+'곳). '+shortService(row.service)+' 답도 담으려고 '+stop.rank+'위 '+other.name+' 추가.'
      }
    }
    const which=first.hits===1?shortService(first.fills[0].service):'AI '+first.hits+'곳'
    const rest=reasons.filter(item=>item!==first).map(item=>item.name+' ('+(item.needed.length===1?
      shortService(item.needed[0].service):'다른 답 '+item.needed.length+'개')+')')
    return lost[0].name+' 대신 '+[first.name+' ('+which+')',...rest].join(', ')+' 추가.'
  }
  return lost.map(s=>s.name).join(', ')+'도 빠지고 '+added.map(p=>p.name).join(', ')+' 추가. 남은 답 '+after.rows.length+'개를 담았어요.'
}

// Preserve the visible choices when extending a ballot across two weeks.
// This extension can be larger than the unconstrained joint minimum.
export function together(current,prior,short=false) {
  const full=bridgeWeeks(current,prior)
  if (!full?.add.length) return null
  const pair=short?shorterBallot(current,prior,full):full
  if (!pair) return null
  const places=[...new Map([...prior.places,...current.places].map(p=>[p.id,p])).values()]
  if (places.length>letters.length) return null
  const ids=short?pair.ids:current.ids.concat(pair.add)
  const depth=pair.depth ?? current.depth
  const rows=[current,prior].flatMap(r=>r.rows.map(row=>({...row,period:r.week})))
  const picks=ids.map(id=>({...places.find(p=>p.id===id),hits:rows.filter(row=>row.stops.some(s=>s.id===id && s.rank<=depth))}))
  return {week:current.week,choice:cleanSlate(),paired:{current,prior,pair,short},size:ids.length,depth,
    places,active:places,rows,missing:[],ids,picks}
}

// The original, unedited invitation keeps its historical link. Edited ballots
// recompute across the same rank range and keep the dates in each answer.
export function reshapePair(found,choice) {
  if (!found?.paired) return null
  const {current,prior,short}=found.paired
  const base=found.paired.custom?found.paired.base:found
  if (choice.only) choice=restricted(poolOf(base),choice)
  const {pin,skip,local}=choice
  if (!pin && !skip.length && !local && !choice.only) return base
  const allowed=base.places.filter(p=>(!local || domestic(p.name)) &&
    base.rows.some(row=>row.stops.some(s=>s.id===p.id && s.rank<=base.depth)))
  const active=allowed.filter(p=>!skip.includes(p.id))
  if (!active.length || new Set(skip).size!==skip.length || skip.some(id=>!allowed.some(p=>p.id===id)) ||
      (pin && !active.some(p=>p.id===pin))) return null
  const eligible=base.rows.map(row=>({...row,stops:row.stops.filter(s=>s.rank<=base.depth && active.some(p=>p.id===s.id))}))
  const rows=eligible.filter(row=>row.stops.length)
  const missing=eligible.filter(row=>!row.stops.length)
  const pair=coverChoices(rows,base.depth,base.ids,pin)
  if (!pair) return null
  const {ids,size}=pair
  const picks=ids.map(id=>({...base.places.find(p=>p.id===id),hits:rows.filter(row=>row.stops.some(s=>s.id===id))}))
  return {...base,ids,size,rows,picks,active,choice,missing,paired:{current,prior,pair,short,custom:true,base}}
}

// A two-week invitation has a fixed rank cutoff. A single-week one
// can use every observed rank, including domestic choices hidden for now.
function poolOf(found) {
  if (!found.paired) return catalogue(found.week)
  const base=found.paired.base || found
  return base.places.filter(p=>base.rows.some(r=>r.stops.some(s=>s.id===p.id && s.rank<=base.depth)))
}
export function optionsFor(found) {
  if (found.choice.drive) return found.places
  return poolOf(found).filter(p=>!found.choice.local || domestic(p.name))
}

export function limitBallot(found,selected) {
  const pool=optionsFor(found)
  const wanted=new Set(selected)
  if (!wanted.size || wanted.size!==selected.length || found.choice.pin && !wanted.has(found.choice.pin) ||
      selected.some(id=>!pool.some(item=>item.id===id))) return null
  const choice={...found.choice,only:[...selected]}
  delete choice.drive
  return editBallot(found,choice)
}

export function editBallot(found,choice) {
  return found.paired?reshapePair(found,choice):slate(found.week,choice)
}

export function previousWeek(found,weeks) {
  const prior=weeks.find(w=>Date.parse(found.week.week)-Date.parse(w.week)===7*86400000)
  return sameSeries(found.week,prior)?prior:undefined
}

export function pinEntry(hash,weeks) {
  if (!/^#trip\/pick\/[a-f0-9]{20}\/[a-f0-9]{12}$/.test(hash)) return null
  const [,,ref,pin]=hash.split('/')
  const week=weeks.find(w=>w.issue===ref)
  return week?slate(week,{...cleanSlate(),pin}):null
}
