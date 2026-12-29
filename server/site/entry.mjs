import {esc,question,brand,categories,group} from '../../public/lib/article.mjs'
import {topicsKO} from '../../public/lib/levels.mjs'
import {comparisonQuestion} from '../../public/lib/insights.mjs'
import {source} from '../../public/lib/view.mjs'
import {entityPage} from '../../public/lib/catalog.mjs'
import measured from './entities.json' with {type:'json'}
import {apps} from '../../public/lib/ranks.mjs'
import {brandPair,makeOuting} from '../../public/lib/outing.mjs'

// Preserve only validated profile slugs for the names on this page.
export function originIndex(board,page) {
  const source=page.entityLinks
  const recorded=board.week==='2026-12-20' ? measured : null
  if (!source && !recorded) return
  const links={}
  const topics=new Set((page.questions || [page.question]).map(q=>q.topic))
  if (page.kind==='home') for (const key of ['music','cafe','pizza']) topics.add(key)
  for (const q of board.questions) {
    if (!topics.has(q.topic)) continue
    const names={}
    for (const row of q.answers || q.lines) for (const {id} of row.stops) {
      const slug=(source?.[q.topic] ?? recorded?.[q.topic])?.[id]
      if (entityPage(slug)) names[id]=slug
    }
    if (Object.keys(names).length) links[q.topic]=names
  }
  return Object.keys(links).length ? links : undefined
}

// Make the search result useful before any script, on the same page as its puzzle.
export function entryGuide(base,board,page) {
  if (page.kind==='home') return ''
  const {question:q,kind,item,questions}=page
  const origin=(topic,what='출처: GenRank.com')=>`<a class="entry-original" href="${esc(source(board,topic))}" target="_blank" rel="noopener noreferrer">${esc(what)}</a>`
  const link=(data,text)=>`<a href="${esc(base+data.path)}">${esc(text || data.label)}</a>`
  const trip=board.questions.some(q=>q.topic==='island') &&
    (kind==='category'?questions.some(q=>q.topic==='island'):q.topic==='island')
  const poll=trip?`<a data-entry-play href="${esc(base)}${item?'#trip/pick/'+board.reference+'/'+item.id:'#trip'}">${item?'이 섬을 넣어 투표 만들기':'섬 여행 투표 만들기'}</a>`:''
  const week=`<time datetime="${board.week}">측정 주 ${board.week}</time>`
  const wrap=(title,body,credit,more='')=>`<section class="entry-guide" aria-labelledby="entry-title" data-kind="${kind}">
    <h2 id="entry-title">${esc(title)}</h2>${body}
    <div class="entry-credit">${week} ${credit}</div>${more}</section>`
  if (kind==='category') {
    const subjects=questions.map(row=>link(question(row))).join(' ')
    const sources=questions.map(row=>origin(row.topic,topicsKO[row.topic])).join(' ')
    return wrap(page.label,`<nav aria-label="${poll?'여행 투표와 질문별 퍼즐':'질문별 퍼즐'}">${poll} ${subjects}</nav>`,
      `<span>출처: GenRank.com</span>`,`<div class="entry-more">질문 원문 ${sources}</div>`)
  }
  const rows=comparisonQuestion(q).lines
  const topic=topicsKO[q.topic]
  if (kind==='brand') {
    const found=rows.flatMap(line=>line.stops.filter(s=>s.id===item.id).map(s=>s.rank))
    const top=found.filter(n=>n<=3).length, best=Math.min(...found)
    const seen=rows.length===found.length?'답변 '+rows.length+'개 모두에 등장':'답변 '+rows.length+'개 중 '+found.length+'개에 등장'
    const text=`<p>${link(question(q))} ${seen}. 첫 세 자리에 ${top}번, 가장 앞선 순서는 ${best}위예요.</p>`
    const links=board.origins || originIndex(board,page)
    const url=entityPage(links?.[q.topic]?.[item.id])
    const external=url?`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">GenRank 이름별 순위</a>`:''
    const id=q.topic==='music'?apps.findIndex(a=>a.name===item.name):-1
    const outing=makeOuting(board,q.topic)
    const places=brandPair(outing,board,item.id)
    const route=id>=0?'apps/'+id+(id===0?1:0):places?q.topic+'/'+item.id:''
    const label=id>=0?'이 앱으로 첫 곡 내기':q.topic==='pizza'?'이 피자로 내기':'이 카페로 내기'
    const join=route?`<a data-entry-play href="${esc(base)}#${route}">${label}</a>`:''
    const rule=places && outing.excluded?`<p>내기에는 1~3위가 다 보이는 답 ${outing.rows.length}개만 써요.</p>`:''
    return wrap(item.name,text+rule,origin(q.topic),`<div class="entry-more">${external} ${poll || join || link(question(q),'다른 이름 보기')}</div>`)
  }
  const first=new Map()
  for(const {stops} of rows) {
    const item=stops.find(s=>s.rank===1)
    if (!item) continue
    const prev=first.get(item.id)
    first.set(item.id,{item,n:(prev?.n||0)+1})
  }
  const leaders=Array.from(first.values()).sort((a,b)=>b.n-a.n)
  const intro=leaders.length?leaders.slice(0,2).map(({item,n})=>link(brand(q,item))+' '+n+'곳').join(', ')+
    (leaders.length>2?' 외 '+(leaders.length-2)+'개 이름':''):'기록 없음'
  const category=categories.find(g=>g.topics.includes(q.topic))
  return wrap(q.question,`<p>AI ${rows.length}곳의 첫 추천은 ${intro}</p>`,origin(q.topic),
    `<div class="entry-more">${link(group(category))} / ${esc(topic)} ${poll}</div>`)
}
