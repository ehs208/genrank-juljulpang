import { decision, openingStudy } from '../../public/lib/game.mjs'
import { candidates as names, comparisonQuestion, serviceName, compareCandidates } from '../../public/lib/insights.mjs'
import { validBoard, weekAt } from '../../public/lib/http.mjs'
import { buildRun, candidates, entryFor, topicsKO } from '../../public/lib/levels.mjs'
import { host, label, DAY } from '../source/edition.mjs'

export function siteUrl(input) {
  if (typeof input!=='string' || !/^https:\/\/[a-z0-9.-]+(?:\/[a-z0-9_-]+)*\/?$/i.test(input)) {
    throw Error('SITE_URL must be an HTTPS site or a directory on it')
  }
  const base = new URL(input)
  if (!host(base.hostname)) throw Error('Invalid public hostname')
  return base.href.endsWith('/') ? base.href : base.href+'/'
}

function project(board, archive, now) {
  const {week,reference,version,questions,services} = board
  if (!validBoard(board,archive?reference:'',now) || !services.every(s=>label(s,120)) ||
      !buildRun(board)) throw Error('Unplayable edition')
  function lines(rows) {
    return rows.map(({lane,domains,stops})=>{
      if (!domains.every(d=>host(d)===d) || !stops.every(s=>label(s.name,120))) throw Error('Invalid answer')
      return {lane,domains:[...domains],stops:stops.map(({id,name,rank})=>({id,name,rank}))}
    })
  }
  return {
    state:archive?'archive':'cached',reason:archive?'previous':'',week,reference,version,services:[...services],
    questions:questions.map(({topic,slug,question,lines:rows,answers})=>{
      if (!label(question,500)) throw Error('Invalid question')
      const q={topic,slug,question,lines:lines(rows)}
      if (answers) q.answers=lines(answers)
      return q
    })
  }
}

// Build only a complete current edition. If a collection fails, the previously
// published site remains usable with a visible date until the client expiry.
export function release(board, previous, now=Date.now()) {
  if (!['live','cached'].includes(board?.state) || board.week!==weekAt(now)) throw Error('No current issue')
  if (previous && (previous.week!==weekAt(now-7*DAY) || previous.reference===board.reference)) {
    throw Error('Invalid previous issue')
  }
  return {current:project(board,false,now),previous:previous ? project(previous,true,now) : null}
}

export const categories=[
  {slug:'food',label:'먹거리와 커피',topics:['pizza','ramen','cafe']},
  {slug:'leisure',label:'영화와 음악, 웹소설',topics:['movie','music','novel']},
  {slug:'travel',label:'도시와 섬 여행',topics:['city','island']}
]
export const home={path:'',label:'기본 7판'}
export const group=g=>({path:'category/'+g.slug+'/',label:g.label})
export const question=q=>({path:'question/'+q.topic+'/',label:topicsKO[q.topic]})
export const brand=(q,item)=>({path:'brand/'+q.topic+'/'+item.id+'/',label:item.name})

export function encounters(board, q, id) {
  const {lines} = comparisonQuestion(q)
  return lines.flatMap(row=>{
    const hit=row.stops.findIndex(s=>s.id===id)
    if (hit<0) return []
    const name=serviceName(board.services[row.lane],board.services)
    const stop=row.stops[hit]
    const neighbor=row.stops[hit===0?1:hit-1]
    return [{name,stop,neighbor,lane:row.lane}]
  })
}

// Prefer a comparison that can be seen in both directions on the opening board.
export function featuredPair(board, pool, q, items, item) {
  const {lines}=comparisonQuestion(q)
  let best, max=-1
  for (const [i,a] of (item?[item]:items).entries()) for (const b of (item?items:items.slice(i+1))) {
    if (a.id===b.id) continue
    const ids=[a.id,b.id]
    const {earlier:[x,y]}=compareCandidates(lines,ids)
    if (!x && !y) continue
    const weight=x+y+(x&&y?10:0)
    if (weight<=max) continue
    max=weight
    best={items:[a,b], ids, earlier:[x,y]}
  }
  if (!best) return
  const entry=pool && entryFor(board,pool,q.topic,best.ids)
  return {...best,entry}
}

function summary(page,board) {
  const {kind,label,question:q,item,study,visits,level}=page
  const name=topicsKO[q.topic]
  const turn=level ? name+' 젤리 '+level.total+'개를 '+level.par+'번에 비워 보세요.' : '확인된 AI별 추천 순서를 살펴보세요.'
  const week=board.week+' 측정'
  if (kind==='brand') {
    const first=visits[0]
    return [label+'의 '+name+' 추천 순서와 퍼즐',
      week+' '+name+' 질문에서 '+item.name+' 이름을 확인한 답변은 '+visits.length+'개예요. '+first.name+' '+first.stop.rank+'위. '+turn]
  }
  if (kind==='question') return [name+' AI 추천 퍼즐 | '+q.question,
    week+' '+q.question+' AI 답변 '+comparisonQuestion(q).lines.length+'개의 순서를 담았어요. '+turn]
  const text=study.comparable ? '첫 묶음의 크기를 고를 수 있는 '+study.comparable+'판 중 '+study.smaller+'판은 작은 묶음부터 누르는 게 빨라요.' :
    '실제 추천으로 만든 기본판 후보 '+study.playable+'개를 살펴보세요.'
  if (kind==='category') return [label+' AI 추천 퍼즐',week+' '+label+' 질문 '+page.questions.length+'개. '+text+' '+turn]
  return ['줄줄팡! | AI 추천 젤리 퍼즐',week+' AI 추천 순서가 바뀌면 공략도 달라져요. '+text+' '+turn]
}

export function pagePlan(board) {
  const pool=candidates(board), run=buildRun(board,0,pool)
  if (!run) throw Error('No weekly course')
  const pages=[]
  const questions=board.questions
  const groups=categories.filter(g=>questions.some(q=>g.topics.includes(q.topic)))
  const forLevel=level=>questions.find(q=>q.topic===level.topic)
  function add(data) {
    const {level,code}=data.entry ?? {}
    const page={...data,level,code,question:data.question??forLevel(level)}
    const [title,description]=summary(page,board)
    const key=page.path.slice(0,-1).replaceAll('/','-')||'home'
    page.title=page.kind==='home' ? title : title+' | 줄줄팡!'
    page.description=description
    page.image='og/'+board.reference+'-'+key+'.png'
    page.fork=level && decision(level)
    pages.push(page)
  }
  add({...home,kind:'home',entry:{level:run[0],code:0},study:openingStudy(pool),questions,
    links:[...groups.map(group),...questions.map(question)]})
  for (const g of groups) {
    const subset=questions.filter(q=>g.topics.includes(q.topic))
    const groupPool=pool.filter(l=>g.topics.includes(l.topic))
    const study=openingStudy(groupPool)
    const entry=study.example ? {level:study.example,code:'m'+(pool.indexOf(study.example)+1)} :
      subset.map(q=>entryFor(board,pool,q.topic)).find(Boolean)
    add({...group(g),kind:'category',entry,question:entry?forLevel(entry.level):subset[0],study,
      questions:subset,links:[home,...subset.map(question)]})
    for (const q of subset) {
      const items=names(comparisonQuestion(q).lines)
      const pair=featuredPair(board,pool,q,items)
      const study=openingStudy(pool.filter(l=>l.topic===q.topic))
      add({...question(q),kind:'question',entry:entryFor(board,pool,q.topic),question:q,pair,study,
        links:[home,group(g),...items.map(item=>brand(q,item))]})
      for (const item of items) {
        const pair=featuredPair(board,pool,q,items,item)
        const visits=encounters(board,q,item.id)
        const entry=entryFor(board,pool,q.topic,[item.id])
        add({...brand(q,item),kind:'brand',entry,question:q,item,pair,visits,
          links:[home,group(g),question(q),...(pair?[brand(q,pair.items[1])]:[])]})
      }
    }
  }
  return pages
}
