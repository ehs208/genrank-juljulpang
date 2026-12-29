// Search engines get dated evidence even before the player solves a board.
// A refresh changes the directory, every page and all card URLs in one operation.
import { candidates, comparisonQuestion } from '../../public/lib/insights.mjs'
import { decision } from '../../public/lib/game.mjs'
import { topicsKO } from '../../public/lib/levels.mjs'
import { categories, home, group, question, brand, encounters, featuredPair } from '../../public/lib/article.mjs'
import {meetingPage} from '../../public/lib/meet.mjs'
import {tripName,tripMeta,islandLanding} from '../../public/lib/trip.mjs'

export function directory(board) {
  const topics=board.questions
  const groups=categories.filter(g=>topics.some(q=>g.topics.includes(q.topic)))
  const pages=[{...home,kind:'home',question:topics[0],questions:topics,
    links:[...groups.map(group),...topics.map(question)]}]
  for (const g of groups) {
    const questions=topics.filter(q=>g.topics.includes(q.topic))
    pages.push({...group(g),kind:'category',questions,question:questions[0],
      links:[home,...questions.map(question)]})
    for (const q of questions) {
      const items=candidates(comparisonQuestion(q).lines)
      pages.push({...question(q),kind:'question',question:q,items,
        links:[home,group(g),...items.map(item=>brand(q,item))]})
      for (const item of items) {
        pages.push({...brand(q,item),kind:'brand',question:q,item,items,
          links:[home,group(g),question(q)]})
      }
    }
  }
  return pages
}

export const artKey=path=>path.slice(0,-1).replaceAll('/','-')||'home'
export function routePage(board,data,opener,previous=null) {
  if (data.kind==='home' && opener) {
    const {duel,study,weekly}=opener
    const level=duel?.match.boards[0] ?? opener.level
    const question=level && board.questions.find(q=>q.topic===level.topic)
    if (question) data={...data,level,question,study,duel,weekly,fork:decision(level)}
  }
  const {kind,label,question:q,questions,item,items,path}=data
  const page={...data,live:true,entityLinks:opener?.entityLinks}
  const topic=topicsKO[q.topic]
  const measure=board.week+' 측정. '
  let title,detail
  if (items) {
    page.pair=featuredPair(board,null,q,items,item)
    const n=comparisonQuestion(q).lines.length
    if (item) {
      page.visits=encounters(board,q,item.id)
      const first=page.visits[0]
      if (page.pair) page.links=[...page.links,brand(q,page.pair.items[1])]
      title=label+'의 '+topic+' 추천 순서'
      detail=q.question+' '+n+'개 답변 중 '+label+'를 확인한 답변은 '+page.visits.length+'개예요. '+first.name+' '+first.stop.rank+'위.'
    } else {
      title=topic+' AI 추천 퍼즐 | '+q.question
      detail=q.question+' '+n+'개 AI 답변에서 확인한 이름 '+items.length+'개로 순서를 비교하세요.'
    }
  } else if(kind==='home') {
    Object.assign(page,tripMeta(board,previous))
  } else {
    title=label+' AI 추천 퍼즐'
    detail=label+' 주제의 '+questions.length+'개 질문에 나온 추천 순서를 이용해 같은 이름을 한 번에 터뜨려 보세요.'
  }
  const island=islandLanding(board,page)
  if (island) {
    const ranked=!item || q.lines.some(line=>line.stops.some(stop=>stop.id===item.id))
    page.landing=ranked ? island.landing : {...island.landing,record:true}
    page.title=island.title+' | '+tripName
    page.description=island.description
  } else if (kind!=='home') {
    page.description=measure+detail
    page.title=title+' | 줄줄팡!'
  }
  Object.assign(page,meetingPage(board,page))
  page.image='og/'+board.reference+'-'+artKey(path)+'.png'
  return page
}
