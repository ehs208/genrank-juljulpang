// Pick a café and return to the same exit. The weekly answer sets decide
// which chains qualify. Walking times come from the dated local footways.
import {cafes,chains} from './coffeestops.mjs'
import {exitWalks,moreCafes,routeEdition} from './exitwalks.mjs'
import {stationIndex,stationName} from './rail.mjs'

export const chainName=n=>({우지:'우지커피',하삼동:'하삼동커피'})[n] || n
const coffeeOffer='커피 사 오려면'
const coffeeAsk='언제 나갈까?'
export const coffeeTitle=coffeeOffer+' '+coffeeAsk+' | 행선지'


const shops=cafes.concat(moreCafes)
const doors=new Map()
for (const [station,exit,routes] of exitWalks) {
  if (!doors.has(station)) doors.set(station,new Map())
  doors.get(station).set(exit,routes)
}
export const availableExits=station=>Array.from(doors.get(station)?.keys()||[])
export const initialBreak=()=>({station:stationIndex('당산'),exit:'4',minutes:10,order:3,spare:2,speed:75})
// The ten-minute comparison is also used on category pages and in studies.
// A fresh home visit starts where waiting can change the best shop in place.
export const homeBreak=()=>({...initialBreak(),station:stationIndex('경복궁'),exit:'1',minutes:12})
export const placeName=plan=>stationName(plan.station)+' '+plan.exit+'번 출구'
export const branchName=item=>chainName(item.brand.name)+' '+(item.shop[1] || item.shop[2])
const valid=(x,a,b)=>Number.isInteger(x) && x>=a && x<=b
export const validBreak=p=>Boolean(p && doors.get(p.station)?.has(p.exit) &&
  valid(p.minutes,3,45) && valid(p.order,1,20) && valid(p.spare,0,10) && [60,75,90].includes(p.speed))
const better=(x,y)=>y.brand.first-x.brand.first || y.brand.top-x.brand.top ||
  x.brand.ranks[0].rank-y.brand.ranks[0].rank || x.metres-y.metres || x.store-y.store

function usable(b) {
  return b && b.index>=0 && b.index<chains.length && !b.ambiguous && b.ranks?.length
}
export function routesAt(data,plan,focus='') {
  if (!validBreak(plan) || !data?.brands?.length) return []
  const allowed=new Map(data.brands.filter(b=>usable(b) && (focus?b.id===focus:b.top>0)).map(b=>[b.index,b]))
  const list=[]
  for (const [store,metres,shape] of doors.get(plan.station).get(plan.exit)) {
    const shop=shops[store],brand=allowed.get(shop[0])
    if (!brand) continue
    const walk=Math.ceil(metres/plan.speed)
    const need=walk*2+plan.order+plan.spare
    const spare=plan.minutes-need
    const turn=plan.minutes-walk-plan.spare
    list.push({store,shop,metres,shape,brand,walk,need,spare,turn,fits:spare>=0})
  }
  return list.sort(better)
}

// Do not silently change a selected exit, even when the next exit is faster.
// A secondary comparison can offer another exit only for a separate trip.
export function outAndBack(data,plan,focus='') {
  const rows=routesAt(data,plan,focus)
  const pick=rows.find(r=>r.fits)
  const closest=rows.reduce((a,b)=>!a || b.metres<a.metres?b:a,null)
  const fastest=pick || closest
  const leader=rows[0]
  const next=rows.find(r=>!r.fits && r.need<=45 && (!pick || better(r,pick)<0))
  return {pick,closest,fastest,rows,leader,next,
    focus:focus?data?.brands?.find(b=>b.id===focus):undefined}
}

// Do not widen the answer set silently. The visitor can choose to look
// beyond third place when every top-three route would miss the deadline.
export function furtherChoice(data,plan,r=outAndBack(data,plan)) {
  if (r.pick || r.focus || !data?.brands) return null
  const extra=data.brands.filter(b=>usable(b) && !b.top && b.ranks[0].rank>=4 && b.ranks[0].rank<=6)
    .flatMap(b=>routesAt(data,plan,b.id)).filter(x=>x.fits)
    .sort((x,y)=>x.brand.ranks[0].rank-y.brand.ranks[0].rank || x.metres-y.metres || x.store-y.store)
  return extra[0] || null
}

export function otherExit(data,plan,result) {
  if (!validBreak(plan)) return null
  const wanted=result.leader
  const list=[]
  for (const exit of availableExits(plan.station)) {
    if (exit===plan.exit) continue
    const here={...plan,exit}
    const alt=outAndBack(data,here,result.focus?.id)
    // The suggested shop has to be visible on both sides of the switch.
    const same=alt.leader && alt.leader.store===wanted?.store &&
      (result.pick || result.closest===wanted) && (alt.pick || alt.closest===alt.leader)
    if (same && alt.leader.fits!==wanted.fits) list.push({exit,item:alt.leader,same:true})
    else if (!result.pick && alt.pick) list.push({exit,item:alt.pick,same:false})
  }
  return list.sort((a,b)=>Number(b.same)-Number(a.same) ||
    (wanted?.fits?b.item.metres-a.item.metres:a.item.metres-b.item.metres))[0]
}

// Group by shop ID, not by chain. A missing route is never a zero-minute walk.
export function sharedStops(data,plan,focus='') {
  const byStore=new Map()
  for (const exit of availableExits(plan.station)) {
    for (const item of routesAt(data,{...plan,exit},focus)) {
      if (!byStore.has(item.store)) byStore.set(item.store,[])
      byStore.get(item.store).push({...item,exit})
    }
  }
  return [...byStore.values()].filter(rows=>rows.length>1).sort((a,b)=>better(a[0],b[0]))
}

const byTime=(a,b)=>a.need-b.need || a.metres-b.metres
export function pairAt(groups,store,first,second) {
  const options=groups.find(rows=>rows[0].store===store) ||
    groups.find(rows=>rows.some(r=>r.exit===first)) || groups[0]
  if (!options) return null
  const a=options.find(r=>r.exit===first) || options.find(r=>r.exit!==second)
  const others=options.filter(r=>r!==a)
  const b=others.find(r=>r.exit===second) || others.sort(byTime)[0]
  return twoExits(a,b,options)
}
function twoExits(a,b,options=[a,b]) {
  const best=byTime(a,b)<=0?a:b
  return {options,a,b,best:best.fits?best:null}
}

// Both shops must have two measured paths. A missing path cannot lose a vote.
export function oppositeShop(data,plan,pair) {
  if (!pair?.best || pair.a.fits===pair.b.fits) return null
  const start=pair.a.fits?pair.b.exit:pair.a.exit
  const finish=pair.best.exit
  const far=routesAt(data,{...plan,exit:finish})
  const choice=routesAt(data,{...plan,exit:start}).find(x=>x.fits &&
    x.brand.index!==pair.best.brand.index && far.some(y=>y.store===x.store && !y.fits))
  return choice?{...choice,exit:start}:null
}

// Count unordered pairs once, even if several different brands work on one side.
export function splitPairs(data,plan) {
  const byPair=new Map(),pairs=new Set(),stations=new Set()
  for (const station of doors.keys()) {
    for (const rows of sharedStops(data,{...plan,station,exit:availableExits(station)[0]})) {
      for (const a of rows) for (const b of rows) {
        if (!a.fits || b.fits) continue
        const key=[station,...[a.exit,b.exit].sort()].join('/')
        const options=byPair.get(key)||[]
        if (options.some(x=>x.exit===b.exit && x.brand.index!==a.brand.index)) {
          pairs.add(key)
          stations.add(station)
        }
        options.push(a)
        byPair.set(key,options)
      }
    }
  }
  return {stations:stations.size,pairs}
}

// Include both conditions in the text. Link cards cannot see the fragment.
export function exitMessage(data,plan,base,focus='') {
  const result=outAndBack(data,plan,focus)
  const next=otherExit(data,plan,result)
  const item=result.leader
  if (!next?.same || next.item.store!==item?.store) return null
  return pairMessage(data,plan,base,twoExits({...item,exit:plan.exit},{...next.item,exit:next.exit}))
}
// A reply may ask for the longer route as long as it still fits.
export function pairMessage(data,plan,base,pair,best=pair?.best) {
  if (!best?.fits || (best!==pair.a && best!==pair.b)) return null
  const {a,b}=pair
  const other=best===a?b:a
  const link=coffeeLink({...plan,exit:best.exit},best.store,other.exit)
  if (!link || a.store!==b.store) return null
  const url=new URL(base)
  url.search=''
  url.hash=link
  const leg=row=>row.exit+'번은 편도 '+row.metres+'m, 총 '+row.need+'분'
  const report=a.fits && b.fits?'둘 다 '+plan.minutes+'분 안에 가능해.':
    '둘 중 '+plan.minutes+'분 안에 되는 건 '+best.exit+'번이야.'
  return [
    stationName(plan.station)+' '+best.exit+'번 출구에서 볼까?',
    branchName(best)+'에 다녀오려면',
    leg(a)+' / '+leg(b),
    report+' 출구 사이 이동은 별도야. 지금 남은 시간은 다시 확인해 줘. 위치와 영업 여부는 지도에서 확인하자.',
    '분당 '+plan.speed+'m, 주문 '+plan.order+'분과 여유 '+plan.spare+'분 포함',
    '시간 계산은 행선지, AI 답변 출처: GenRank.com '+data.week,
    url.href
  ].join('\n')
}

// Start a brand page where a measured branch is within reach, even when
// the chain was only fourth to sixth. Never invent a store for an absent chain.
export function breakFor(data,focus='') {
  const plan=initialBreak()
  if (!focus) return plan
  const b=data?.brands?.find(b=>b.id===focus)
  if (!usable(b)) return plan
  if (outAndBack(data,plan,focus).pick) return plan
  let best
  for (const [station,exit,entries] of exitWalks) for (const [store,metres] of entries) {
    if (shops[store][0]===b.index && (!best || best.metres>metres)) best={station,exit,metres}
  }
  return best?{...plan,station:best.station,exit:best.exit}:plan
}

// Each service keeps its own order. A missing rank stays missing.
export function byService(data,plan) {
  const pool=routesAt(data,plan)
  return data.rows.map(({name})=>{
    const ranks=[]
    for (const brand of data.brands) {
      const hit=brand.ranks.find(r=>r.service===name && r.rank<=3)
      if (hit) ranks.push({rank:hit.rank,brand,item:pool.find(x=>x.brand.id===brand.id)})
    }
    ranks.sort((a,b)=>a.rank-b.rank)
    const quickest=ranks.filter(x=>x.item).sort((a,b)=>a.item.metres-b.item.metres || a.rank-b.rank)[0]
    return {name,ranks,pick:ranks.find(x=>x.item?.fits)?.item,quickest}
  })
}

// Checking what one actual answer changes keeps the geography constant.
export function withoutService(data,service) {
  const brands=data.brands.map(b=>{
    const ranks=b.ranks.filter(r=>r.service!==service)
    return {...b,ranks,first:ranks.filter(r=>r.rank===1).length,top:ranks.filter(r=>r.rank<=3).length}
  }).filter(b=>b.ranks.length)
  return {...data,rows:data.rows.filter(row=>row.name!==service),brands}
}

// Keep the same services on both dates before attributing a difference
// to their answers. A service can drop out without changing its rankings.
export function sameServices(data,previous) {
  if (!previous) return null
  const common=new Set(data.rows.map(r=>r.name).filter(n=>previous.rows.some(r=>r.name===n)))
  if (common.size===data.rows.length && common.size===previous.rows.length) return null
  const restrict=d=>d.rows.reduce((week,{name})=>common.has(name)?week:withoutService(week,name),d)
  return {count:common.size,current:restrict(data),prior:restrict(previous)}
}

export function survey(data,previous,plan) {
  if (!validBreak(plan)) return null
  const best=Math.max(0,...data.brands.map(b=>b.first))
  const tops=data.brands.filter(b=>b.first===best && best)
  const top=tops.length===1?tops[0]:null
  const ok=new Set(),fail=new Set(),branches=new Map()
  const stats={exits:exitWalks.length,compared:0,fits:0,top,present:0,late:0,backup:0,split:0,held:0,
    changed:0,appeared:0,disappeared:0,bothEmpty:0,examples:[],extended:0,furtherExamples:[]}
  for (const [station,exit] of exitWalks) {
    const p={...plan,station,exit}
    const result=outAndBack(data,p)
    const {rows,pick}=result
    for (const row of rows) {
      const key=station+'/'+row.store
      if (!branches.has(key)) branches.set(key,{yes:[],no:[],station})
      branches.get(key)[row.fits?'yes':'no'].push(exit)
    }
    if (!pick) {
      const extra=furtherChoice(data,p,result)
      if (extra) {
        stats.extended++
        stats.furtherExamples.push({station,exit,pick:extra})
      }
    }
    const first=rows.find(x=>x.brand.id===top?.id)
    if (rows.length) stats.compared++
    if (pick) stats.fits++
    if (first) {
      stats.present++
      if (first.fits) ok.add(station)
      else {
        stats.late++
        if (pick) { stats.backup++;fail.add(station) }
      }
    }
    if (previous) {
      const old=outAndBack(previous,p).pick
      if (old?.store===pick?.store) {
        stats.held++
        if (!old) stats.bothEmpty++
      }
      else {
        if (old && pick) stats.changed++
        else if (pick) stats.appeared++
        else stats.disappeared++
        stats.examples.push({station,exit,old,pick})
      }
    }
  }
  stats.split=[...ok].filter(i=>fail.has(i)).length
  // Count a station or exit only once, even if several shops qualify.
  const mixed=[...branches.values()].filter(b=>b.yes.length && b.no.length)
  stats.mixedStations=new Set(mixed.map(b=>b.station)).size
  stats.mixedExits=new Set(mixed.flatMap(b=>b.yes.concat(b.no).map(exit=>b.station+'/'+exit))).size
  stats.stationCount=doors.size
  const flip=splitPairs(data,plan)
  stats.switchStations=flip.stations
  stats.switchPairs=flip.pairs.size
  if (previous) {
    const before=splitPairs(previous,plan)
    stats.addedPairs=[...flip.pairs].filter(key=>!before.pairs.has(key)).length
    stats.lostPairs=[...before.pairs].filter(key=>!flip.pairs.has(key)).length
  }
  const overlap=sameServices(data,previous)
  if (overlap) {
    stats.common={count:overlap.count}
    if (overlap.count) {
      let appeared=0,changed=0,disappeared=0
      for (const [station,exit] of exitWalks) {
        const p={...plan,station,exit}
        const now=outAndBack(overlap.current,p).pick
        const old=outAndBack(overlap.prior,p).pick
        if (now && !old) appeared++
        if (!now && old) disappeared++
        if (old && now && now.store!==old.store) changed++
      }
      Object.assign(stats.common,{appeared,changed,disappeared})
    }
  }
  return stats
}

const token='#trip/coffee/'
export const breakPrefix=token
export function breakHash(plan) {
  return validBreak(plan)?token+routeEdition+'/'+[plan.station,plan.exit,plan.minutes,plan.order,plan.spare,plan.speed].join('.'):''
}
export function readBreak(hash) {
  if (typeof hash!=='string' || hash.length>80 || !hash.startsWith(token+routeEdition+'/')) return null
  const [station,exit,minutes,order,spare,speed]=hash.split('/').at(-1).split('.')
  const p={station:Number(station),exit,minutes:Number(minutes),order:Number(order),spare:Number(spare),speed:Number(speed)}
  return breakHash(p)===hash?p:null
}

// Conditions alone follow the weekly picks. A specific shop is optional.
// The hash contains neither an absolute deadline nor a visitor identifier.
export function coffeeLink(plan,store=null,other=null) {
  const base=breakHash(plan)
  if (!base || store===null) return other===null?base:''
  const connects=exit=>doors.get(plan.station).get(exit)?.some(([i])=>i===store)
  if (!valid(store,0,shops.length-1) || !connects(plan.exit)) return ''
  if (other!==null && (other===plan.exit || !connects(other))) return ''
  return base+'~'+store+(other===null?'':'_'+other)
}
export function readCoffeeLink(hash) {
  if (typeof hash!=='string' || hash.length>96) return null
  const [base,id]=hash.split('~')
  const [raw,other=null]=id===undefined?[]:id.split('_')
  const plan=readBreak(base),store=raw===undefined?null:Number(raw)
  if (!plan || coffeeLink(plan,store,other)!==hash) return null
  return other===null?{plan,store}:{plan,store,other}
}

// The exit restriction belongs to a saved preference, not the public route.
// Older clients wrote a plain route string for every favorite.
export function saveCoffeeChoice({plan,store=null,fixed=false}) {
  const route=coffeeLink(plan,store)
  return route && (fixed?'only:'+route:route)
}
export function readCoffeeChoice(value) {
  if (typeof value!=='string') return null
  const fixed=value.startsWith('only:')
  const entry=readCoffeeLink(fixed?value.slice(5):value)
  return entry && entry.other===undefined?{...entry,fixed}:null
}

// Recompute both walks locally. The link carries no times for either leg.
export function pairedTrip(data,plan,shop,other,original=plan.exit) {
  if (!shop || !other || other===plan.exit) return null
  const alt=selectedCafe(data,{...plan,exit:other},shop.store)
  if (!alt) return null
  const here={...shop,exit:plan.exit},there={...alt,exit:other}
  const pair=original===plan.exit?twoExits(here,there):twoExits(there,here)
  return {...pair,here,there}
}
// Only offer a different meeting exit if there is no option at the usual
// one and we can compare the very same shop from both starting points.
export function fallbackTrip(data,plan,regular) {
  if (!regular || regular.fits) return null
  const here=routesAt(data,plan)
  if (here.some(item=>item.fits)) return null
  const choices=[]
  for (const exit of availableExits(plan.station)) {
    if (exit===plan.exit) continue
    const next={...plan,exit}
    const item=routesAt(data,next).find(x=>x.fits && here.some(y=>y.store===x.store))
    if (item) choices.push({...item,exit})
  }
  return choices.sort(byTime)[0] || null
}
export function selectedCafe(data,plan,store,focus='') {
  if (!Number.isInteger(store) || !coffeeLink(plan,store)) return null
  const brand=data?.brands?.find(b=>usable(b) && b.index===shops[store][0])
  if (!brand || (focus && focus!==brand.id)) return null
  return routesAt(data,plan,brand.id).find(item=>item.store===store)||null
}

// The original estimate can go stale while looking up the route.
export function revisitTime(plan,estimatedAt,now) {
  const deadline=estimatedAt+plan.minutes*60000
  const left=deadline-now
  return {deadline,minutes:Math.max(0,Math.floor(left/60000)),check:now-estimatedAt>=30000 || now<estimatedAt}
}

export function beginWalk(data,plan,pick,start,focus='',end) {
  if (!Number.isSafeInteger(start) || start<0 || !pick?.fits || !validBreak(plan)) return null
  const verified=routesAt(data,plan,focus).find(c=>c.store===pick.store && c.fits)
  if (end===undefined) end=start+plan.minutes*60000
  if (!verified || !Number.isSafeInteger(end) || end<start+verified.need*60000 || end>start+plan.minutes*60000) return null
  return {version:routeEdition,ref:data.ref,plan:{...plan},focus,store:verified.store,start,
    turn:end-(verified.walk+plan.spare)*60000,end}
}
export function readWalk(raw,weeks,now) {
  try {
    if (typeof raw!=='string' || raw.length>580 || !Number.isSafeInteger(now)) return null
    const x=JSON.parse(raw)
    if (!x || !validBreak(x.plan) || typeof x.focus!=='string' || x.version!==routeEdition) return null
    const data=weeks.find(w=>w && w.ref===x.ref)
    if (!data || x.start>now || now>=x.end+300000) return null
    const pick=routesAt(data,x.plan,x.focus).find(r=>r.store===x.store)
    const timer=beginWalk(data,x.plan,pick,x.start,x.focus,x.end)
    return timer && timer.end===x.end && timer.turn===x.turn?{data,timer,pick}:null
  } catch {return null}
}
export function remaining(timer,now) {
  const stage=now<timer.turn?'buy':now<timer.end?'return':'over'
  const until=stage==='buy'?timer.turn:timer.end
  const seconds=Math.max(0,Math.ceil((until-now)/1000))
  return {stage,seconds,label:String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0')}
}


// Previews describe the dated public example. A saved plan, an invitation and
// its clock belong to the visitor and must never be used to make a link card.
export function coffeeMeta(data,page,replyBoard,exitSchedule,orderWindows) {
  const {kind,item,path}=page
  const b=data.brands.find(b=>b.id===item?.id)
  if (item && !b) return
  const focus=b?.id || ''
  const p=kind==='home'?homeBreak():breakFor(data,focus)
  const {pick,closest}=outAndBack(data,p,focus)
  const home=kind==='home',question=kind==='question'
  const name=b?(b.ambiguous?b.name:chainName(b.name)):''
  const place=placeName(p)
  const station=stationName(p.station)
  const rank=b?.ranks[0].rank
  const answers=b?.ranks.length || data.rows.length
  const label=home?coffeeOffer:question?'AI가 고른 저가 커피':b?name:'먹거리와 커피'
  const subtitle=home?coffeeAsk:b?'AI 답변 '+answers+'개에서 최고 '+rank+'위':
    question?'AI 답변 '+answers+'개의 추천 순위':'카페, 피자와 라면 추천'
  const title=home?coffeeTitle:(b?name+(closest?' 지하철 출구별 왕복 시간과 AI 추천 순위':' AI 추천 순위와 다른 카페'):
    question?data.question+' AI 추천 순위와 출구별 왕복 시간':'먹거리와 커피 | 역 근처 카페와 피자, 라면 추천')+' | 행선지'
  const options=home && pick?replyBoard(data,p).options.map(({exit,brand,need,wait})=>
    ({exit,name:chainName(brand.name),need,wait})):[]
  const waiting=options.some(o=>o.wait>0)
  const windows=waiting?orderWindows(data,p):[]
  const orders=windows.length===2 && windows[0].row.brand.id!==windows[1].row.brand.id?
    windows.map(({from,until,row})=>({name:chainName(row.brand.name),from,until})):[]
  const prefix=b?name+' 추천은 AI 답변 '+answers+'개에서 나왔고 최고 '+rank+'위예요. ':
    question?'AI 답변 '+answers+'개의 저가 커피 순위와 지하철 출구별 왕복 시간을 비교해요. ':
    home?'':'카페까지 다녀올 시간을 계산하고 피자와 라면 추천도 살펴보세요. '
  let example,detail,message
  if (waiting) {
    example=station+' 약속까지 '+p.minutes+'분'
    const [first,second]=exitSchedule(data,p)
    const departure=step=>p.exit+'번 '+chainName(step.item.brand.name)+' '+(step.until?step.until+'분까지':'지금 바로')
    detail=departure(second || first)+' 출발'
    const choices=options.map(o=>o.exit+'번 '+o.name+(o.wait?' '+o.wait+'분 안에 답장':' 바로 출발'))
    const note=options.some(o=>o.exit!==p.exit)?' 출구 간 이동 제외.':''
    const queue=orders.length?p.exit+'번에서 주문 '+orders[0].until+'분까지 '+orders[0].name+
      ', '+orders[1].from+'~'+orders[1].until+'분은 '+orders[1].name+'. ':''
    message=example+'이라면? '+queue+'주문 '+p.order+'분 기준 '+(second?departure(first)+', ':'')+detail+'할 수 있어요. '+
      choices.join(', ')+'. 마감 정각에는 답장 없이 바로 출발만 가능해요.'+note
  } else if (pick) {
    example=place+' 예시'
    detail=(b?'편도 '+pick.metres+'m':chainName(pick.brand.name))+' 왕복 '+pick.need+'분'
    message=place+'에서 '+branchName(pick)+'까지 편도 '+pick.metres+'m, 주문과 여유를 포함해 왕복 '+pick.need+'분이에요.'
  } else if (closest) {
    example=place+' 예시'
    detail=p.minutes+'분이면 '+(-closest.spare)+'분 부족'
    message=place+'에서 '+p.minutes+'분 안에 다녀올 추천 카페가 없어요. 가장 가까운 '+branchName(closest)+'도 왕복 '+closest.need+'분이에요.'
  } else {
    example=b?'지점까지 가는 길은 미확인':place+' 경로 미확인'
    detail=b?'AI 추천 순위와 다른 카페 보기':'역과 출구를 바꿔 보세요'
    message=b?'확인된 지점 경로가 없어요. 추천 순위와 다른 브랜드를 살펴보세요.':
      place+'에서 갈 수 있는 상위 3위 카페의 경로가 없어요. 역과 출구를 바꿔 보세요.'
  }
  return {title,description:prefix+message+' '+data.week+' 측정.',
    meeting:{kind,path,focus,answers,label,subtitle,example,detail,exit:p.exit,metres:pick?.metres || 0,
      hasRoute:!!closest,orders,options:waiting?options:[]}}
}
