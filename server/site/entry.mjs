import {esc,question,brand,categories,group} from '../../public/lib/article.mjs'
import {topicsKO} from '../../public/lib/levels.mjs'
import {comparisonQuestion} from '../../public/lib/insights.mjs'
import {source} from '../../public/lib/view.mjs'
import {entityPage} from '../source/links.mjs'
import measured from './entities.json' with {type:'json'}
import {apps} from '../../public/lib/ranks.mjs'

// Make the search result useful before any script, on the same page as its puzzle.
export function entryGuide(base,board,page) {
  if (page.kind==='home') return ''
  const {question:q,kind,item,questions}=page
  const origin=(topic,what='출처: GenRank.com')=>`<a class="entry-original" href="${esc(source(board,topic))}" target="_blank" rel="noopener noreferrer">${esc(what)}</a>`
  const link=(data,text)=>`<a href="${esc(base+data.path)}">${esc(text || data.label)}</a>`
  const week=`<time datetime="${board.week}">측정 주 ${board.week}</time>`
  const wrap=(title,body,credit,more='')=>`<section class="entry-guide" aria-labelledby="entry-title" data-kind="${kind}">
    <h2 id="entry-title">${esc(title)}</h2>${body}
    <div class="entry-credit">${week} ${credit}</div>${more}</section>`
  if (kind==='category') {
    const subjects=questions.map(row=>link(question(row))).join(' ')
    const sources=questions.map(row=>origin(row.topic,topicsKO[row.topic])).join(' ')
    return wrap(page.label,`<nav aria-label="질문별 퍼즐">${subjects}</nav>`,
      `<span>출처: GenRank.com</span>`,`<div class="entry-more">질문 원문 ${sources}</div>`)
  }
  const rows=comparisonQuestion(q).lines
  const topic=topicsKO[q.topic]
  if (kind==='brand') {
    const found=rows.flatMap(line=>line.stops.filter(s=>s.id===item.id).map(s=>s.rank))
    const top=found.filter(n=>n<=3).length, best=Math.min(...found)
    const seen=rows.length===found.length?'답변 '+rows.length+'개 모두에 등장':'답변 '+rows.length+'개 중 '+found.length+'개에 등장'
    const text=`<p>${link(question(q))} ${seen}. 첫 세 자리에 ${top}번, 가장 앞선 순서는 ${best}위예요.</p>`
    const links=page.entityLinks || (board.week==='2026-12-20' ? measured : null)
    const url=entityPage(links?.[q.topic]?.[item.id])
    const external=url?`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">GenRank 이름별 순위</a>`:''
    const id=q.topic==='music'?apps.findIndex(a=>a.name===item.name):-1
    const join=id<0?'':`<a href="${esc(base)}#apps/${id}${id===0?1:0}">이 앱으로 9초 합주 만들기</a>`
    return wrap(item.name,text,origin(q.topic),`<div class="entry-more">${external} ${join || link(question(q),'다른 이름 보기')}</div>`)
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
    `<div class="entry-more">${link(group(category))} / ${esc(topic)}</div>`)
}
