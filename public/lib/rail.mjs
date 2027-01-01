// Times are for comparing two plans before departure. No live arrivals.
import {stations,tracks} from './platforms.mjs'
export {stations}
export const allowances={board:180,passing:30,change:300,leave:180,metresPerMinute:75}
export const linesAt=stations.map(()=>[])
export const stationIndex=(name)=>{
  const key=String(name).trim().replace(/\s/g,'').replace(/역$/,'')
  const old=new Map([['서울','서울역'],['이수','총신대입구'],['당고개','불암산'],['뚝섬유원지','자양'],
    ['동대문운동장','동대문역사문화공원'],['성내','잠실나루'],['신천','잠실새내']])
  return stations.indexOf(old.get(key) || key)
}
export const stationName=i=>stations[i]==='서울역'?'서울역':stations[i]+'역'
export const lineColors=['','#155193','#137647','#b34b12','#167694','#744693','#8c5728','#636b07','#ad2d60']

// Branch services on line 2 have their own platforms. On line 5 trains
// from either branch can continue west without a change at Gangdong.
function network() {
  const graph=[]
  const platforms=stations.map(()=>[])
  const trunk=tracks.find(([line])=>line==='5')[1]
  const records=[]
  for (const [line,list] of tracks) {
    let stops=list
    if (line==='5' && list[0][0]==='강동')
      stops=[...trunk.slice(0,trunk.findIndex(([s])=>s==='강동')+1),...list.slice(1)]
    if (line==='6') {
      const split=list.findLastIndex(([name])=>name==='응암')
      const inbound=list.slice(split).reverse().map(([s],i,a)=>[s,i?a[i-1][1]:0])
      stops=[...inbound,...list.slice(1)]
    }
    const route=records.length
    records.push({line,stops})
    let before
    const seen=new Map()
    for (const [i,[name,seconds]] of stops.entries()) {
      const station=stations.indexOf(name)
      if (!linesAt[station].includes(line)) linesAt[station].push(line)
      // A train arriving from Gusan leaves for Saejeol. Circling back
      // toward Yeokchon requires the other platform at Eungam.
      let node=line==='6'?undefined:seen.get(station)
      if (node===undefined) {
        node=graph.length
        seen.set(station,node)
        graph.push({line,route,station,links:[]})
        for (const old of platforms[station]) {
          graph[node].links.push({node:old,change:true})
          graph[old].links.push({node,change:true})
        }
        platforms[station].push(node)
      }
      if (i>0) {
        graph[before].links.push({node,seconds})
        if (line!=='6') graph[node].links.push({node:before,seconds})
      }
      before=node
    }
  }
  return {graph,platforms,records}
}
const {graph,platforms,records}=network()
const cache=new Map()
export function timetable(start) {
  if (!Number.isInteger(start) || !platforms[start]) return null
  if (cache.has(start)) return cache.get(start)
  const time=graph.map(()=>Infinity)
  const transfers=graph.map(()=>Infinity)
  const parent=graph.map(()=>-1)
  const pending=new Set()
  const {board,passing,change}=allowances
  for (const i of platforms[start]) {
    time[i]=board-passing
    transfers[i]=0
    pending.add(i)
  }
  const closer=(a,b)=>time[b]<time[a] || (time[b]===time[a] && transfers[b]<transfers[a])?b:a
  while (pending.size) {
    let i=undefined
    for (const v of pending) i=i===undefined?v:closer(i,v)
    pending.delete(i)
    for (const edge of graph[i].links) {
      const j=edge.node
      const t=time[i]+(edge.change?change-passing:edge.seconds+passing)
      const switches=transfers[i]+(edge.change?1:0)
      if (t<time[j] || (t===time[j] && switches<transfers[j])) {
        time[j]=t
        transfers[j]=switches
        parent[j]=i
        pending.add(j)
      }
    }
  }
  const journey=platforms.map((p,to)=>{
    if (to===start) return {seconds:0,changes:0,node:-1}
    const node=p.reduce(closer)
    return {seconds:time[node],changes:transfers[node],node}
  })
  const table={journey,parent}
  if (cache.size>=12) cache.delete(cache.keys().next().value)
  cache.set(start,table)
  return table
}

export function directions(start,end) {
  const book=timetable(start)
  if (!book || !Number.isInteger(end) || !book.journey[end]) return null
  const path=[]
  for (let i=book.journey[end].node;i!==-1;i=book.parent[i]) path.push(graph[i])
  const sections=[]
  for (const step of path.reverse()) {
    if (sections.at(-1)?.route!==step.route || sections.at(-1).via.at(-1)===step.station) sections.push({route:step.route,line:step.line,via:[]})
    sections.at(-1).via.push(step.station)
  }
  return sections.map(({route,line,via})=>{
    const list=records[route].stops
    const branch=line==='2' && list.at(-1)[0]!=='시청'?' 지선':''
    const fork=line==='5' && via.includes(stationIndex('강동')) && via.some(i=>['둔촌동','길동'].includes(stations[i])) &&
      via.indexOf(stationIndex('강동'))<via.length-1 && ['둔촌동','길동'].includes(stations[via[via.indexOf(stationIndex('강동'))+1]])
    const toward=fork?(list.at(-1)[0]==='마천'?'마천':'하남검단산'):stations[via[1]]
    return {line,via,branch,toward}
  })
}

export function accessMinutes(seconds,walk,offset=0) {
  // Keep the numerator integral. Fractional minutes can turn exactly
  // 35 minutes into 35.00000000000001 and cost a full extra minute.
  const speed=allowances.metresPerMinute
  const inside=Math.max(allowances.leave*speed,120*speed+offset*60)
  return Math.ceil((seconds*speed+inside+walk*60)/(60*speed))
}

// Stop events use the same path and dwell times as the comparison.
// The last leg ends at the building, including the rounded walking time.
export function ride(start,end,minutes,delay=0) {
  const book=timetable(start)
  const path=[]
  for (let i=book.journey[end].node;i!==-1;i=book.parent[i]) path.push(i)
  path.reverse()
  const events=[{at:0,station:start,stage:delay?'출발 전':'출발'}]
  if (delay) events.push({at:delay*60,station:start,stage:'출발'})
  let t=delay*60+allowances.board-allowances.passing
  for (let i=1;i<path.length;i++) {
    const now=graph[path[i-1]]
    const hop=now.links.find(x=>x.node===path[i])
    if (hop.change) {
      events.at(-1).stage='환승'
      t+=allowances.change-allowances.passing
    } else {
      t+=hop.seconds+allowances.passing
      events.push({at:t,station:graph[path[i]].station,stage:'통과'})
    }
  }
  events.at(-1).stage='도보'
  events.push({at:(delay+minutes)*60,station:end,stage:'도착'})
  return events
}

// Count only a true extension of the same ride. If the lines diverge,
// say the route changed instead of subtracting unrelated stop counts.
export function extraStops(start,oldStation,newStation) {
  if (oldStation===newStation) return 0
  const trail=station=>directions(start,station).flatMap(part=>part.via.slice(1).map(i=>part.line+'/'+i))
  const a=trail(oldStation),b=trail(newStation)
  return b.length>a.length && a.every((v,i)=>v===b[i])?b.length-a.length:0
}
