// Keep candidates tied to one actual answer set. The branch catalogue
// cannot create a recommendation, even when it contains a nearer shop.
import {chainName,coffeeMeta} from './roundtrip.mjs'
import {sample} from './coffeesample.mjs'
import {replyBoard,exitSchedule,orderWindows} from './replytime.mjs'
export {chainName} from './roundtrip.mjs'
import {chains,cafes,walks,stopEdition} from './coffeestops.mjs'
import {stations,stationIndex,stationName,timetable,accessMinutes} from './rail.mjs'
import {catalog,entityPage} from './catalog.mjs'
export const meetTitle='행선지 | 늦는 친구와 만날 지하철역과 카페 찾기'
export const waitText=n=>n?'약 '+n+'분 대기':'동시 도착 예상'
export const meetRoot='#trip/meet/'
const code=n=>n.toString(36)
export const initial=()=>({a:stationIndex('강남'),b:stationIndex('당산'),gap:15,near:true,brand:'',skip:[]})
const alias=new Map([['메가MGC커피','메가커피'],['메가엠지씨커피','메가커피'],['우지커피','우지'],['하삼동커피','하삼동']])
const validStation=n=>Number.isInteger(n) && n>=0 && n<stations.length
export function coffeeWeek(board) {
  const q=board?.questions?.find(x=>x.topic==='cafe' && x.slug===catalog.cafe)
  if (!q) return null
  const excluded=[]
  const rows=(q.answers || q.lines || []).map(({lane,stops})=>{
    const ranks=stops.filter(s=>Number.isInteger(s.rank) && s.rank>0 && s.rank<=6 &&
      typeof s.name==='string' && s.name.trim() && /^[0-9a-f]{12}$/.test(s.id))
    const picks=ranks.filter(s=>ranks.filter(x=>x.rank===s.rank).length===1)
    return {name:board.services[lane],picks:picks.map(({name,id,rank})=>({name,id,rank}))}
  }).filter(row=>{
    if (!row.name) return false
    if (new Set(row.picks.map(p=>p.id)).size>=2) return true
    excluded.push({name:row.name,brand:row.picks[0]?.name,first:row.picks.find(p=>p.rank===1)?.name})
    return false
  })
  if (!rows.length || new Set(rows.map(r=>r.name)).size!==rows.length) return null
  const items=new Map()
  for (const row of rows) for (const p of row.picks) {
    if (!items.has(p.id)) {
      const key=alias.get(p.name)||p.name
      const page=entityPage(board.origins?.cafe?.[p.id])
      items.set(p.id,{name:p.name,id:p.id,index:chains.indexOf(key),ranks:[],page})
    }
    const item=items.get(p.id)
    if (item.name!==p.name) return null
    const earlier=item.ranks.find(s=>s.service===row.name)
    if (earlier) earlier.rank=Math.min(earlier.rank,p.rank)
    else item.ranks.push({service:row.name,rank:p.rank})
  }
  const brands=[...items.values()]
  for (const brand of brands) {
    brand.ranks.sort((a,b)=>a.rank-b.rank)
    brand.top=brand.ranks.filter(r=>r.rank<=3).length
    brand.first=brand.ranks.filter(r=>r.rank===1).length
    // Do not pool separate answer IDs that map to the same physical chain.
    if (brands.some(item=>item.id!==brand.id && item.index===brand.index)) brand.ambiguous=true
  }
  brands.sort((a,b)=>b.first-a.first || b.top-a.top || a.ranks[0].rank-b.ranks[0].rank || a.index-b.index)
  const omitted=board.services.filter(name=>name && !rows.some(row=>row.name===name))
  return {week:board.week,ref:board.reference,version:board.version,question:q.question,rows,brands,omitted,...(excluded.length?{excluded}:{})}
}

// The public question showed one ranked brand in this excluded answer.
// Match all the comparison ranks, not just the date or the service count.
// Never feed this observation back into the weekly route calculation.
export function originalCoffeeVote(data) {
  if (data.week!=='2026-12-27' || data.version!=='7.3' || data.excluded?.length ||
      data.omitted?.length!==1 || data.omitted[0]!=='Naver AI Tab') return null
  const checked=coffeeWeek(sample)
  if (data.week!==checked.week || data.version!==checked.version || data.question!==checked.question ||
      data.rows.length!==checked.rows.length || data.brands.length!==checked.brands.length) return null
  const matches=data.rows.every(({name,picks},i)=>{
    const row=checked.rows[i]
    return name===row.name && picks.length===row.picks.length && picks.every(({id,name,rank},j)=>
      id===row.picks[j].id && name===row.picks[j].name && rank===row.picks[j].rank)
  })
  if (!matches || data.brands.some((b,i)=>b.id!==checked.brands[i].id || b.first!==checked.brands[i].first || b.top!==checked.brands[i].top)) return null
  return {name:'Naver AI Tab',brand:'메가커피',first:'메가커피'}
}

const eligible=item=>item.index>=0 && !item.ambiguous
const order=(x,y)=>x.at-y.at || x.wait-y.wait || x.changes-y.changes ||
  y.brand.top-x.brand.top || x.walk-y.walk || x.station-y.station || x.store-y.store
export function compareTimes(item,gap) {
  const one=item.minutes[0]+Math.max(-gap,0)
  const two=item.minutes[1]+Math.max(gap,0)
  return {...item,arrival:[one,two],at:Math.max(one,two),wait:Math.abs(one-two)}
}

const maxSkips=6
const validPlace=x=>x===undefined || Boolean(x && validStation(x.station) &&
  Number.isInteger(x.store) && x.store>=0 && x.store<cafes.length)
export const samePlace=(a,b)=>a?.station===b?.station && a?.store===b?.store
// Keep the earliest meeting. Each person can offer to arrive first.
export const oppositeWait=(a,b)=>!!(a && b && a.at===b.at &&
  (a.arrival[0]-a.arrival[1])*(b.arrival[0]-b.arrival[1])<0)
export function validPlan(plan) {
  return !!plan && validStation(plan.a) && validStation(plan.b) && Number.isInteger(plan.gap) &&
    Math.abs(plan.gap)<=45 && validPlace(plan.before) && validPlace(plan.pin) &&
    (plan.start===undefined || (Number.isInteger(plan.start) && plan.start>=0 && plan.start<1440)) &&
    (plan.near===undefined || typeof plan.near==='boolean') && typeof plan.brand==='string' && (!plan.brand || /^[0-9a-f]{12}$/.test(plan.brand)) &&
    Array.isArray(plan.skip) && plan.skip.length<=maxSkips && new Set(plan.skip).size===plan.skip.length &&
    plan.skip.every(x=>Number.isInteger(x) && x>=0 && x<cafes.length)
}
export function optionsForMeeting(data,plan) {
  if (!data || !validPlan(plan)) return []
  const brands=new Map(data.brands.filter(eligible).map(item=>[item.index,item]))
  const ta=timetable(plan.a),tb=timetable(plan.b)
  const pool=[]
  for (const [station,store,exit,walk,offset] of walks) {
    const branch=cafes[store]
    const brand=brands.get(branch[0])
    if (!brand || plan.skip.includes(store) || (plan.near && walk>100)) continue
    const times=[ta.journey[station],tb.journey[station]]
    if (!times.every(t=>Number.isFinite(t.seconds))) continue
    const minutes=times.map(t=>accessMinutes(t.seconds,walk,offset))
    const changes=times[0].changes+times[1].changes
    pool.push(compareTimes({station,store,exit,walk,offset,branch,brand,minutes,changes},plan.gap))
  }
  return pool
}
// One answer is one set of eligible chains. Resolve ties without counting
// mentions by the other services. Stations and exits come from our model.
const byArrival=(x,y)=>x.at-y.at || x.wait-y.wait || x.changes-y.changes ||
  x.walk-y.walk || x.station-y.station || x.store-y.store
export function answerRoutes(data,plan) {
  if (!data?.rows?.length || !validPlan(plan)) return []
  const pool=optionsForMeeting(data,plan).filter(x=>!plan.brand || x.brand.id===plan.brand)
  return data.rows.map(({name})=>{
    let item=null,rank=null
    for (const candidate of pool) {
      if (item && byArrival(candidate,item)>=0) continue
      const mention=candidate.brand.ranks.find(x=>x.service===name && x.rank<=3)
      if (!mention) continue
      item=candidate
      rank=mention.rank
    }
    return {name,item,rank}
  })
}

export function meetingChoices(data,plan,pick) {
  const answers=answerRoutes(data,plan)
  const groups=[]
  for (const {name,item,rank} of answers) {
    if (!item) continue
    const group=groups.find(x=>samePlace(x.item,item))
    if (group) group.mentions.push({name,rank})
    else groups.push({item,mentions:[{name,rank}]})
  }
  groups.sort((a,b)=>byArrival(a.item,b.item))
  const others=groups.filter(x=>!samePlace(x.item,pick))
  const same=others.filter(x=>x.item.station===pick?.station)
  const different=same.find(x=>x.item.exit!==pick.exit)
  const noWait=others.find(x=>x.item.wait===0)
  const stations=new Set(groups.map(x=>x.item.station))
  return {answers,groups,different,noWait,stationCount:stations.size,
    matched:answers.filter(x=>x.item).length,
    missing:answers.filter(x=>!x.item).map(x=>x.name)}
}

export function decide(data,plan) {
  const all=optionsForMeeting(data,plan)
  const selected=data?.brands.find(b=>b.id===plan?.brand)
  const showing=plan?.brand?all.filter(c=>c.brand.id===plan.brand):all.filter(c=>c.brand.top)
  const best=items=>items.reduce((first,x)=>!first || order(x,first)<0?x:first,null)
  const fastest=best(showing)
  if (!fastest) {
    const canWalk=!!plan?.near && optionsForMeeting(data,{...plan,near:false}).some(c=>plan.brand?c.brand.id===plan.brand:c.brand.top)
    return {selected,empty:true,canWalk}
  }
  const simultaneous=best(showing.map(c=>compareTimes(c,0)))
  // A revised offer keeps the actual old place, even when the user
  // excludes it or changes brand. Price it with today's departure times.
  const old=plan.before
  const agreed=old?optionsForMeeting(data,{...plan,skip:[],near:false})
    .find(c=>c.station===old.station && c.store===old.store):null
  const kept=agreed || compareTimes(simultaneous,plan.gap)
  // A traveller may prefer the first café even when arriving there takes
  // longer. Only a branch still eligible under these filters can be chosen.
  const pinned=plan.pin && !samePlace(plan.pin,fastest) && showing.find(c=>samePlace(c,plan.pin))
  const pick=pinned || fastest
  const popular=data.brands[0]?.first || 0
  const topIds=data.brands.filter(b=>b.first===popular && popular).map(b=>b.id)
  const first=best(all.filter(c=>topIds.includes(c.brand.id)))
  // If someone volunteers to arrive early, minimize their wait too.
  // Keep a simultaneous arrival or a real invitation as the default.
  const opposite=item=>!agreed && item?.wait?best(all.filter(c=>
    c.brand.id===item.brand.id && c.station!==item.station && oppositeWait(c,item))):null
  const firstOther=opposite(first)
  const paired=selected && (samePlace(first,fastest)?firstOther:opposite(fastest))
  const choice=pinned || paired || showing.find(c=>samePlace(c,kept) && !samePlace(c,fastest))
  const unrestricted=best(all.filter(c=>c.brand.top))
  // Keep the default rule, but surface a faster option further down the list.
  // The same exits, walking limit and rejected shops still apply.
  const expanded=selected || pinned?null:best(all)
  const beyond=expanded && expanded.at<fastest.at?expanded:null
  const alternative=best(showing.filter(c=>c.store!==pick.store))
  const same=best(showing.filter(c=>c.station===pick.station && c.store!==pick.store))
  return {pick,kept,agreed,simultaneous,first,firstOther,topIds,unrestricted,beyond,alternative,same,selected,fastest,pinned,choice,
    reachable:new Set(showing.map(c=>c.station)).size,shops:new Set(showing.map(c=>c.store)).size,
    chains:new Set(showing.map(c=>c.brand.id)).size}
}
export function exclude(plan,store) {
  if (plan.skip.includes(store) || plan.skip.length>=maxSkips) return null
  return {...plan,skip:[...plan.skip,store]}
}
export function shopTitle(item) {
  const [,branch,address]=item.branch
  return chainName(item.brand.name)+' '+(branch || address)
}
// Use the first detail that makes the two meeting places distinct.
export function stopLabel(p,other) {
  if (p.station!==other.station) return stationName(p.station)
  if (p.exit!==other.exit) return p.exit+'번 출구'
  if (chainName(p.brand.name)!==chainName(other.brand.name)) return chainName(p.brand.name)
  if (p.branch[1] && p.branch[1]!==other.branch[1]) return p.branch[1]
  return p.branch[2]
}
export const spotName=p=>stationName(p.station)+' '+p.exit+'번 출구'
export function exitNote(p) {
  const named=/(\d+)번\s*출구/.exec(p.branch[1])?.[1]
  return named && named!==String(p.exit)?named+'번은 지점 이름에 들어간 번호, 거리는 '+p.exit+'번 출구 기준':''
}
export const mapUrl=p=>'https://map.naver.com/p/search/'+encodeURIComponent(p.branch[2]+' '+chainName(p.brand.name))
export const delayLabel=gap=>gap===0?'동시에 출발':(gap>0?'친구가 ':'내가 ')+Math.abs(gap)+'분 늦게 출발'

// An internal café search keeps the two departure inputs in their own
// order. Only an invitation switches the reader to the other traveller.
const searchRoot=meetRoot+'from/'+stopEdition+'/'
export function searchHash(data,plan) {
  if (!data?.ref || !validPlan(plan)) return ''
  const fields=[plan.a,plan.b,plan.gap,plan.near?1:0,plan.start??'x']
  return searchRoot+data.ref+'/'+fields.join('.')
}
export function readSearch(hash,editions) {
  if (typeof hash!=='string' || hash.length>96 || !hash.startsWith(searchRoot)) return null
  const [ref,fields]=hash.slice(searchRoot.length).split('/')
  const data=editions.find(e=>e?.ref===ref)
  if (!data || !fields) return null
  const [a,b,gap,near,start]=fields.split('.')
  const plan={a:Number(a),b:Number(b),gap:Number(gap),near:near==='1',brand:'',skip:[]}
  if (start!=='x') plan.start=Number(start)
  return searchHash(data,plan)===hash?{data,plan}:null
}

// A link only contains public station and shop indices, the departure gap
// and the week. Reject new datasets that would silently move a meeting.
export function meetHash(data,plan,item) {
  if (!data || !validPlan(plan) || !item) return ''
  if (plan.pin && !samePlace(item,plan.pin)) return ''
  const spec=[(plan.pin?'P':'')+(plan.near?'N':'')+code(plan.a),code(plan.b),code(plan.gap+45),plan.brand||'x',
    plan.skip.map(code).join('_')||'X',code(item.station),code(item.store)].join('-')
  const time=plan.start===undefined?'':'~'+code(plan.start)
  const before=plan.before===undefined?'':'!'+code(plan.before.station)+'_'+code(plan.before.store)
  return meetRoot+stopEdition+'/'+data.ref+'/'+spec+time+before
}
export function readMeeting(hash,editions) {
  if (typeof hash!=='string' || hash.length>128 || !hash.startsWith(meetRoot+stopEdition+'/')) return null
  const [ref,spec,more]=hash.slice(meetRoot.length+stopEdition.length+1).split('/')
  if (more!==undefined || !/^[a-f0-9]{20}$/.test(ref) || !spec) return null
  const data=editions.find(item=>item?.ref===ref)
  if (!data) return null
  const [current,prior]=spec.split('!')
  const [core,minute]=current.split('~')
  const [from,b,t,brand,skip,stationCode,storeCode]=core.split('-')
  const a=from.replace(/^P/,'')
  if (!brand || !skip) return null
  const dec=n=>parseInt(n,36)
  const plan={...(a.startsWith('N')?{near:true}:{}),a:dec(a.replace(/^N/,'')),b:dec(b),gap:dec(t)-45,brand:brand==='x'?'':brand,skip:skip==='X'?[]:skip.split('_').map(dec)}
  if (from.startsWith('P')) plan.pin={station:dec(stationCode),store:dec(storeCode)}
  if (minute!==undefined) plan.start=dec(minute)
  if (prior!==undefined) {
    const [station,store]=prior.split('_').map(dec)
    plan.before={station,store}
  }
  if (!validPlan(plan)) return null
  const result=decide(data,plan)
  if ((plan.before && !result.agreed) || (plan.pin && !result.pinned)) return null
  return meetHash(data,plan,result.pick)===hash?{data,plan,result}:null
}

// A blank field means a relative meeting. Incomplete or impossible
// times must never turn into a relative invitation by accident.
export function departureMinutes(value) {
  const text=value.normalize('NFKC').trim()
  if (!text) return undefined
  if (text.length>24) return null
  const explicit=text.match(/^(오전|오후)?\s*(\d{1,2})(?::(\d{2})|시(?:\s*(\d{1,2})분)?)\s*(am|pm)?$/i)
  if (!explicit && !/^\d{4}$/.test(text)) return null
  if (explicit?.[1] && explicit[5]) return null
  let hour=Number(explicit?explicit[2]:text.slice(0,2))
  const minute=Number(explicit?(explicit[3]??explicit[4]??0):text.slice(2))
  const period=explicit?.[1] || explicit?.[5]?.toLowerCase()
  if (period) {
    if (hour<1 || hour>12) return null
    hour=hour%12+(['pm','오후'].includes(period)?12:0)
  }
  return hour<24 && minute<60?hour*60+minute:null
}

export const clockText=(start,offset=0)=>{
  const mins=start+offset
  const two=x=>String(x).padStart(2,'0')
  return (mins>=1440?'다음 날 ':'')+two(Math.floor(mins/60)%24)+':'+two(mins%60)
}
// When replying, the other person's scheduled departure stays fixed.
// Moving either the slider or the ten-minute shortcut adjusts my time.
export function replyStart(start,priorGap,nextGap) {
  return (1440+start+Math.max(0,priorGap)-Math.max(0,nextGap))%1440
}
// First change of the recommended station if the later person slips
// again. A tie can move the recommendation without saving a minute.
export function nextChange(data,plan) {
  if (!plan.gap || plan.pin || Math.abs(plan.gap)>=45) return null
  const next=changes(data,plan).find(row=>row.from>Math.abs(plan.gap))
  if (!next) return null
  const time=plan.start===undefined?'':clockText(plan.start,next.from)
  const delay=next.from-Math.abs(plan.gap)
  return {station:next.station,gap:Math.sign(plan.gap)*next.from,time,delay}
}
export function changeHint(data,plan,letter=false) {
  const next=nextChange(data,plan)
  if (!next) return ''
  const person=plan.gap<0?'내가':letter?'네가':'친구가'
  const when=next.time?next.time+'에 나오면':next.delay+'분 더 늦으면'
  // Price the original shop at the new departure time as well. A new
  // station can merely swap who waits, even if the train times differ.
  const current=decide(data,plan).pick
  const later=decide(data,{...plan,gap:next.gap}).fastest
  if (!current || !later || later.station!==next.station) return ''
  const saving=compareTimes(current,next.gap).at-later.at
  const prefix=person+' '+when+' '
  if (!saving) {
    const both=stationName(current.station)+'도 '+stationName(next.station)+'도 '
    const time=next.time?clockText(plan.start,later.at)+'쯤 만나':'만날 때는 같아'
    return prefix+both+time+(letter?'.':'요.')
  }
  return prefix+stationName(next.station)+'에서 약 '+saving+'분 일찍 만나'+(letter?'.':'요.')
}
export function meetingText(data,plan,result,url) {
  const p=result.pick
  if (!p) return ''
  const timed=plan.start!==undefined
  const times=p.minutes.map((_,i)=>{
    const from=stationName(i?plan.b:plan.a)
    const shift=Math.max(0,i?plan.gap:-plan.gap)
    return (i?'너는 ':'나는 ')+from+'에서 '+(timed?clockText(plan.start,shift)+'에 ':shift?shift+'분 늦게 ':'')+'출발'
  })
  const reason=p.wait?(p.arrival[0]<p.arrival[1]?'내가':'네가')+' '+p.wait+'분쯤 먼저 도착해.':'거의 같이 도착해.'
  const when=timed?clockText(plan.start,p.at)+'쯤 만나자.':(plan.gap?'첫 출발 기준으로':'같이 출발해서')+' 약 '+p.at+'분 뒤에 만나자.'
  const was=result.agreed && result.kept
  const eta=item=>timed?clockText(plan.start,item.at)+'쯤':item.at+'분 뒤'
  const priorName=was && shopTitle(was)===shopTitle(p)?shopTitle(was)+' ('+stopLabel(was,p)+')':was && shopTitle(was)
  const change=was && (was.station!==p.station || was.store!==p.store)?
    '이 시간에 나가면 원래 '+priorName+'에선 '+eta(was)+', 여기선 '+eta(p)+'에 만나.':''
  return [shopTitle(p)+'에서 볼까?',change || when,...times,
    spotName(p)+'에서 약 '+p.walk+'m',exitNote(p),p.branch[2],reason,changeHint(data,plan,true),
    timed?'도착 시각은 배차와 걷는 속도에 따라 달라져.':'',
    '출처: GenRank.com '+data.week+' 측정, 서울교통공사, 소상공인시장진흥공단, © OpenStreetMap 기여자',
    '지도 보기, 출발 시간 바꿔 답장하기',url].filter(Boolean).join('\n')
}

// Count each station once, even at interchanges or with two branches.
// A missing match means a gap in this catalogue, never that a shop is closed.
export function shortWalks(data) {
  const highest=data?.brands[0]?.first
  const match=new Map(data?.brands.filter(b=>eligible(b) && b.top).map(b=>[b.index,b]))
  const byStation=new Map()
  for (const [station,store,exit,walk] of walks) {
    const branch=cafes[store],brand=match.get(branch[0])
    if (!brand || walk>100) continue
    const slot=byStation.get(station) || {station,leader:null,closest:null}
    const item={station,store,exit,walk,branch,brand}
    if (!slot.closest || walk<slot.closest.walk) slot.closest=item
    if (highest && brand.first===highest && (!slot.leader || walk<slot.leader.walk)) slot.leader=item
    byStation.set(station,slot)
  }
  const matches=[...byStation.values()],extra=matches.filter(v=>!v.leader)
  return {matches,extra,leaders:matches.length-extra.length}
}

export function meetingPage(board,page) {
  const {kind,item,question:q,path}=page
  if (kind!=='home' && !(kind==='category'?path==='category/food/':q?.topic==='cafe')) return
  const data=coffeeWeek(board)
  if (!data || !data.brands.some(b=>eligible(b) && b.top)) return
  return coffeeMeta(data,page,replyBoard,exitSchedule,orderWindows)
}

// A platform changes when a later departure gives a different station
// the earliest joint arrival. Price each route once, then vary only the gap.
export function changes(data,plan,late=plan.gap<0?-1:1) {
  const pool=optionsForMeeting(data,plan).filter(c=>plan.brand?c.brand.id===plan.brand:c.brand.top)
  const intervals=[]
  for (let i=0;i<=45 && pool.length;i++) {
    const gap=late*i
    let best
    for (const c of pool) {
      c.at=Math.max(c.minutes[0],c.minutes[1]+gap)+Math.max(0,-gap)
      c.wait=Math.abs(c.minutes[0]-c.minutes[1]-gap)
      if (!best || order(c,best)<0) best=c
    }
    // A chosen tied meeting is still earliest at this exact departure gap.
    // All other minutes show the result of changing the departure time.
    if (gap===plan.gap && plan.pin) {
      const chosen=pool.find(c=>samePlace(c,plan.pin))
      if (chosen && chosen.at===best.at) best=chosen
    }
    const prev=intervals.at(-1)
    if (prev?.station===best.station) prev.until=i
    else intervals.push({station:best.station,from:i,until:i})
  }
  return intervals
}
