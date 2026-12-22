import { serviceName } from '../../public/lib/insights.mjs'
import { esc } from '../../public/lib/article.mjs'
import { analyze, topicsKO } from '../../public/lib/levels.mjs'
import { courseHash } from '../../public/lib/share.mjs'
import { source, skins } from '../../public/lib/view.mjs'
import { jelly } from '../../public/lib/art.mjs'

// Match exact service labels, ranks and entity IDs. A lane number is local to one edition.
function weeks(board,previous,topic) {
  if (!previous || Date.parse(board.week)-Date.parse(previous.week)!==7*86400000 ||
      board.version.split('.')[0]!==previous.version.split('.')[0]) return
  const question=board.questions.find(q=>q.topic===topic)
  if (!question) return
  const past=previous.questions.find(q=>q.topic===topic && q.slug===question.slug && q.question===question.question)
  if (!past) return
  const services=new Map(past.lines.map(r=>[previous.services[r.lane],r]))
  return {question,earlier:lane=>services.get(board.services[lane])}
}

function top(row,n) {
  const stops=row?.stops.slice(0,n)
  return stops?.length===n && stops.every((s,i)=>s.rank===i+1) ? stops : null
}
const sameNames=(a,b)=>a.every(x=>b.some(y=>x.id===y.id && x.name===y.name))

export function compareTopThree(board,previous,topic) {
  const pair=weeks(board,previous,topic)
  if (!pair) return null
  const rows=[],leaders=new Map()
  let same=0,reordered=0,changedFirst=0
  for (const line of pair.question.lines) {
    const before=top(pair.earlier(line.lane),3),after=top(line,3)
    if (!before || !after) continue
    const retained=sameNames(before,after)
    if (retained) {
      same++
      if (before.some((s,i)=>s.id!==after[i].id)) reordered++
    }
    if (before[0].id!==after[0].id) changedFirst++
    for (const [key,item] of [['before',before[0]],['after',after[0]]]) {
      if (!leaders.has(item.id)) leaders.set(item.id,{name:item.name,before:0,after:0})
      leaders.get(item.id)[key]++
    }
    rows.push({lane:line.lane,before:before.map(s=>s.name),after:after.map(s=>s.name)})
  }
  if (!rows.length) return null
  const leader=[...leaders.values()].sort((a,b)=>b.before-a.before || a.after-b.after)[0]
  const all=rows.length===board.services.length && rows.length===previous.services.length
  return {count:rows.length,all,same,reordered,changedFirst,leader,rows}
}

function compareLevel(level,pair,week) {
  if (!pair) return
  const rows=[]
  let changed=false
  for (const {lane,stops} of level.rows) {
    const line=pair.earlier(lane)
    const old=top(line,stops.length)
    if (!old || !sameNames(old,stops)) return
    if (stops.some((s,i)=>s.id!==old[i].id)) changed=true
    rows.push({lane,stops:old,domains:line.domains})
  }
  if (!changed) return
  const prior=analyze(level.topic,rows)
  if (!prior) return
  const best=rows.map(r=>r.stops[0]).filter(s=>prior.fastStarts.includes(s.id))
  const switches=best.every(s=>!level.fastStarts.includes(s.id)) &&
    best.some(s=>level.rows.some(r=>r.stops[0].id===s.id))
  return {week,rows,par:prior.par,first:best[0].name,switches}
}

// Prefer a change in the best first move on an equally short puzzle. Both
// weeks must have exactly the same names in each participating AI's column.
export function chooseWeek(board,previous,pool,match) {
  const prior=new Map()
  let best=null,rank=-Infinity
  for (const [i,level] of pool.entries()) {
    if (!level.gap || level.fastStarts.length!==1 || match?.boards.some(b=>b.key===level.key)) continue
    if (!prior.has(level.topic)) prior.set(level.topic,weeks(board,previous,level.topic))
    const past=compareLevel(level,prior.get(level.topic),previous?.week) || null
    const value=(past?100:0)+(past?.switches?80:0)+(past?.par===level.par?40:0)+
      (level.topic==='music'?16:0)+level.gap*2-level.total
    if (value>rank) {
      best={level,code:'m'+(i+1),past}
      rank=value
    }
  }
  if (best?.past) best.story=compareTopThree(board,previous,best.level.topic)
  return best
}

const date=week=>week.replaceAll('-','.')
const artist=(board,lane)=>esc(serviceName(board.services[lane],board.services))
function storyText(board,{story}) {
  if (!story) return ''
  const {count,same,reordered,changedFirst,leader,rows}=story
  let line='같은 질문에 답한 AI '+count+'곳의 변화'
  if (leader.before===count && leader.after<count) {
    const label=esc(leader.name)+' 1위, '
    line=story.all ?
      label+'만장일치에서 '+leader.after+'곳으로' :
      '비교한 '+count+'곳 중 '+label+count+'곳에서 '+leader.after+'곳으로'
  }
  const summary=same===count ?
    'AI '+count+'곳 모두 각자 고른 상위 세 이름이 전주와 같아요. '+(reordered?reordered+'곳에서 순서가 달라졌어요. '+(changedFirst?'그중 '+changedFirst+'곳은 1위도 바뀌었어요.':'1위는 모두 그대로예요.'):'순서도 같아요.') :
    '상위 세 이름이 그대로인 곳은 '+same+'곳이에요. 그중 '+reordered+'곳은 순서만 바뀌었어요.'
  const evidence=rows.map(r=>'<li><b>'+artist(board,r.lane)+'</b><span>전주 '+r.before.map(esc).join(' → ')+
    '</span><span>이번 '+r.after.map(esc).join(' → ')+'</span></li>').join('')
  return '<div class="week-story"><h3>'+line+'</h3><p>'+summary+'</p><details><summary>두 주의 1위부터 3위까지 비교</summary>'+
    '<p>두 주 모두 1위부터 3위가 확인되는 같은 AI끼리 비교했어요.</p><ul>'+evidence+'</ul></details></div>'
}
function grid(board,rows,colors,old=false) {
  const headings=rows.map(row=>'<th scope="col">'+artist(board,row.lane)+'</th>').join('')
  const lines=rows[0].stops.map((_,index)=>{
    const rank=rows[0].stops.length-index
    return '<tr><th scope="row">'+rank+'위</th>'+rows.map(r=>{
      const s=r.stops[rank-1]
      return '<td><span aria-hidden="true">'+jelly(colors.get(s.id))+'</span>'+esc(s.name)+'</td>'
    }).join('')+'</tr>'
  }).join('')
  return '<table'+(old?' hidden':'')+' aria-label="'+(old?'전주':'이번')+' 판"><thead><tr><td></td>'+headings+
    '</tr></thead><tbody>'+lines+'</tbody></table>'
}

export function weekHTML(root,board,task) {
  if (!task) return ''
  const {level,past,code}=task
  const {topic,rows,par,total}=level
  const q=board.questions.find(q=>q.topic===topic)
  const colors=skins(level)
  const choices=new Map(rows.map(r=>[r.stops[0].id,r.stops[0]]))
  const buttons=[...choices.values()].map(s=>'<button type="button" disabled data-predict="'+esc(s.id)+'">'+
    '<span aria-hidden="true">'+jelly(colors.get(s.id))+'</span>'+esc(s.name)+'</button>').join('')
  const compare=past?'<p class="week-rule">AI '+rows.length+'곳, 같은 젤리 '+total+'개예요. 순서만 바뀌었어요. 지난 판은 '+esc(past.first)+
    '부터 '+past.par+'번에 풀 수 있었어요.</p><div class="week-dates"><button disabled type="button" data-old="1" aria-pressed="false">'+
    date(past.week)+'</button><button disabled type="button" data-old="0" aria-pressed="true">'+date(board.week)+'</button></div>':''
  return '<section id="monday" tabindex="-1" data-week-level="'+code+'" data-key="'+esc(level.key)+
    '" aria-labelledby="monday-title"><header><strong>이번 주 한 수</strong><a href="'+source(board,topic)+
    '" target="_blank" rel="noopener noreferrer">'+esc(topicsKO[topic])+' 원문</a></header>'+
    '<h2 id="monday-title">'+par+'번에 깨려면 뭘 먼저 누를까?</h2>'+compare+
    '<div class="week-grid">'+grid(board,rows,colors)+(past?grid(board,past.rows,colors,true):'')+'</div>'+
    '<p class="week-question">이번 판에서 첫 수를 골라요</p><div class="week-choices">'+buttons+'</div>'+
    '<div class="week-reply" role="status"></div><a class="play-week" href="'+root+courseHash(board.reference,code)+
    '">이 판으로 7판 시작</a>'+storyText(board,task)+
    '<p class="week-credit">'+esc(q.question)+'<br>측정 주 '+(past?date(past.week)+' / ':'')+date(board.week)+
    ' <a href="'+source(board,topic)+'" target="_blank" rel="noopener noreferrer">출처: GenRank.com</a></p>'+
    '<button type="button" data-jump="game">선곡전으로 돌아가기</button></section>'
}
