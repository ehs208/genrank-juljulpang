import { decision, openingStudy } from './game.mjs'
import { entryFor, topicsKO } from './levels.mjs'
import { candidates as names, comparisonQuestion, serviceName, compareCandidates } from './insights.mjs'
import { courseHash, pairMarker } from './share.mjs'
import { jelly } from './art.mjs'
import { skins, source } from './view.mjs'

const entities = {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}
export const esc=value=>String(value).replace(/[&<>"']/g,c=>entities[c])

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

function credit(board,q) {
  return `<p class="credit"><time datetime="${board.week}">측정 주 ${board.week}</time>
    <a href="${source(board,q.topic)}" target="_blank" rel="noopener noreferrer">출처: GenRank.com</a></p>`
}
function link(root,x,label=x.label) {
  return '<a href="'+root+x.path+'">'+esc(label)+'</a>'
}

function studyText(root,board,page) {
  const {study:s}=page
  if (!s) return ''
  if (!s.comparable) return '<p>이 범위에는 첫 수의 묶음 크기를 비교할 기본판 후보가 없어요.</p>'
  return `<section class="study"><h3>눈앞에 큰 묶음, 먼저 누를까?</h3>
    <p>기본판 후보 ${s.playable}개 중 첫 수의 묶음 크기가 다른 ${s.comparable}개를 끝까지 풀었어요.</p>
    <p><b>작은 묶음이 빠른 판 ${s.smaller}개</b>, 큰 묶음이 빠른 판 ${s.larger}개, 동률은 ${s.equal}개예요.</p>
    ${s.exampleCode?'<a class="journal-action" href="'+root+courseHash(board.reference,s.exampleCode)+'">'+esc(topicsKO[s.example.topic])+'에서 작은 묶음부터, 이 판으로 도전</a>':''}
    <details><summary>어떻게 셌나요?</summary><p>각 판의 맨 아래에서 가장 큰 묶음을 누른 뒤의 최소 횟수와 그보다 작은 묶음부터 누른 경우의 최소 횟수를 비교했어요. 동률이면 보너스와 관계없이 동률로 세요.</p><p>한 질문에서 여러 판이 나올 수 있어요. 맞춤판에서만 나오는 일부 순위 조합은 제외했어요. 사람 수나 품질, 판매량을 뜻하지 않아요.</p></details></section>`
}

function forkText(board,page) {
  const {level,fork}=page
  if (!fork) return ''
  const [a,b]=fork.options
  const turn=fork.i ? (fork.i+1)+'번째 수' : '첫 수'
  const colors=skins(level)
  const routes=fork.options.map(o=>{
    const proof=o.lanes.map((i,j)=>serviceName(board.services[level.rows[i].lane],board.services)+' '+o.ranks[j]+'위')
    const path=o.sequence.map(s=>s.item.name).join(' → ')
    return `<li><span aria-hidden="true">${jelly(colors.get(o.item.id))}</span>
      <div><strong>${esc(o.item.name)}부터 최소 ${o.moves}번</strong>
      <p>${esc(proof.join(', '))}에서 시작해 최고 ${o.score}점</p>
      <details><summary>누르는 순서 보기</summary><p>${esc(path)}</p></details></div></li>`
  }).join('')
  const prefix=fork.prefixSteps.map(step=>step.item.name)
  const difference = a.moves===b.moves ? (a.score-b.score)+'점' : (b.moves-a.moves)+'번'
  return `<section><h3>${turn}로 갈리는 ${difference}</h3>
    ${prefix.length?'<p>먼저 '+esc(prefix.join(' → '))+' 순으로 눌러요.</p>':''}
    <ul class="fork-paths">${routes}</ul>
    <p class="fine">같은 판에서 이후의 수를 최선으로 골랐을 때의 전체 횟수와 점수예요. 순위는 각 AI 답변 안에서의 순번이에요.</p>
    ${credit(board,page.question)}</section>`
}

function pairText(root,board,page) {
  const {pair}=page
  if (!pair) return ''
  const [a,b]=pair.items, [x,y]=pair.earlier, {entry}=pair
  const count=comparisonQuestion(page.question).lines.length
  const marker=entry && pairMarker(entry.level,pair.ids)
  const href=entry && root+courseHash(board.reference,entry.code)+'~'+marker
  const action=entry && marker ? `<a class="journal-action" href="${href}">${entry.split?'순서가 뒤집힌 두 줄로 한 판':'이 둘로 맞춤판 열기'}</a>` : ''
  return `<section><h3>${esc(a.name)} vs ${esc(b.name)}</h3>
    <p>확인한 AI ${count}곳 중 ${x+y}곳이 둘 다 6위 안에 꼽았어요. ${esc(a.name)} 먼저 ${x}곳, ${esc(b.name)} 먼저 ${y}곳이에요.</p>
    ${action}${credit(board,page.question)}</section>`
}

function subject(board,page) {
  const q=page.question
  if (page.kind!=='brand') return ''
  const list=page.visits.map(({name,stop,neighbor})=>{
    const sequence=[stop,neighbor].sort((a,b)=>a.rank-b.rank).map(s=>esc(s.name)+' '+s.rank+'위')
    return '<li><b>'+esc(name)+'</b><span>'+sequence.join(' → ')+'</span></li>'
  }).join('')
  return `<section><h3>${esc(page.label)}, 몇 번째에 나왔을까?</h3>
    <p>답변 ${comparisonQuestion(q).lines.length}개 중 6위 안에서 확인한 ${page.visits.length}개예요. 같은 답변의 다른 이름 하나와 함께 읽어 보세요.</p>
    <ul class="visits">${list}</ul>${credit(board,q)}</section>`
}

function evidence(board,q) {
  const rows=comparisonQuestion(q).lines.map(row=>{
    const name=serviceName(board.services[row.lane],board.services)
    const sequence=row.stops.map(s=>esc(s.name)+' '+s.rank+'위').join(' → ')
    return '<li><b>'+esc(name)+'</b><span>'+sequence+'</span></li>'
  })
  return '<section><h3>'+esc(topicsKO[q.topic])+' 질문에 나온 추천 순서</h3>'+
    '<p>여섯 번째까지 순번을 확인한 이름만 보여 줘요. 비는 순번은 건너뛰었어요.</p>'+
    '<ul class="visits">'+rows.join('')+'</ul>'+credit(board,q)+'</section>'
}

export function journal(root,board,page) {
  const {question:q,links,kind}=page
  const topics=page.questions?.map(topic=>{
    const path=links.find(x=>x.path==='question/'+topic.topic+'/')
    return `<li>${link(root,path,topic.question)}${credit(board,topic)}</li>`
  }).join('')
  const groups=links.filter(x=>x.path.startsWith('category/'))
  const brands=links.filter(x=>x.path.startsWith('brand/'))
  const navLinks=links.filter(x=>!x.path || x.path.startsWith('question/') && !topics)
  const heading=page.heading || (kind==='home'?'어떤 한 수가 달랐을까?' :
    kind==='category'?page.label+' 퍼즐' : kind==='brand'?page.label+' 추천 순서':q.question)
  return `<article id="journal" tabindex="-1" aria-labelledby="journal-title">
    <header><h2 id="journal-title">${esc(heading)}</h2>
    ${kind==='question'&&!page.heading?'':'<p>'+esc(q.question)+'</p>'}
    ${credit(board,q)}</header>
    ${subject(board,page)}
    ${forkText(board,page)}
    ${pairText(root,board,page)}
    ${studyText(root,board,page)}
    ${page.live?evidence(board,q):''}
    ${topics?'<section><h3>다른 질문으로 한 판</h3><ul class="questions">'+topics+'</ul></section>':''}
    ${brands.length?'<section><h3>이름으로 찾아보기</h3><nav>'+brands.map(x=>link(root,x)).join(' ')+'</nav></section>':''}
    <section><h3>줄줄팡에서 더 보기</h3><nav>${[...navLinks,...groups].map(x=>link(root,x)).join(' ')}</nav>
    <p class="fine">GenRank.com 한국어 전국 측정 v${board.version}에서 게임에 쓴 질문과 이름만 봅니다. 원문은 새 측정 주에 바뀔 수 있어요. 특정 브랜드의 품질이나 공식 종합 순위와는 달라요.</p></section>
    <button type="button" class="journal-action" data-jump="game">판으로 돌아가기</button>
  </article>`
}

export function studyOf(pool,subset) {
  const study=openingStudy(subset)
  if (study.example) study.exampleCode='m'+(1+pool.indexOf(study.example))
  return study
}

// The address describes the landing page. After a move to another stage, the
// adjacent explanation follows the actual course, including a friend's edition.
export function playingArticle(root,board,pool,level,{path,index,inCourse}) {
  const q=board.questions.find(x=>x.topic===level.topic)
  const groups=categories.filter(g=>board.questions.some(x=>g.topics.includes(x.topic)))
  const g=groups.find(x=>x.topics.includes(q.topic))
  const items=names(comparisonQuestion(q).lines)
  const kind=inCourse?'question':path.split('/')[0]||'home'
  const item=kind==='brand'?items.find(x=>x.id===path.split('/')[2]):undefined
  const result={kind,question:q,level,fork:decision(level)}
  if (kind==='home' || kind==='category') {
    const all=kind==='home'
    result.label=all?home.label:g.label
    result.questions=all?board.questions:board.questions.filter(x=>g.topics.includes(x.topic))
    result.study=studyOf(pool,all?pool:pool.filter(l=>g.topics.includes(l.topic)))
    result.links=[...(all?groups.map(group):[home]),...result.questions.map(question)]
  } else {
    result.label=item?.name||topicsKO[q.topic]
    result.links=[home,group(g)]
    result.pair=featuredPair(board,pool,q,items,item)
    if (item) {
      result.visits=encounters(board,q,item.id)
      result.links.push(question(q))
      if (result.pair) result.links.push(brand(q,result.pair.items[1]))
    } else {
      result.links.push(...items.map(x=>brand(q,x)))
      result.study=studyOf(pool,pool.filter(x=>x.topic===q.topic))
    }
    if (inCourse) result.heading=(index+1)+'판 '+topicsKO[q.topic]+', 어디서 갈렸을까?'
  }
  return journal(root,board,result)
}
