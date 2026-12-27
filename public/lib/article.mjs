import { decision, openingStudy } from './game.mjs'
import { firstMoves, alternatives, finding } from './duet.mjs'
import { entryFor, topicsKO } from './levels.mjs'
import { candidates as names, comparisonQuestion, serviceName, compareCandidates } from './insights.mjs'
import { courseHash, pairMarker } from './share.mjs'
import { jelly } from './art.mjs'
import { skins, source } from './view.mjs'
import { entityPage } from './catalog.mjs'

const entities = {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}
export const esc=value=>String(value).replace(/[&<>"']/g,c=>entities[c])

export const categories=[
  {slug:'food',label:'먹거리와 커피',topics:['pizza','ramen','cafe']},
  {slug:'leisure',label:'영화와 음악, 웹소설',topics:['movie','music','novel']},
  {slug:'travel',label:'도시와 섬 여행',topics:['city','island']}
]
export const home={path:'',label:'여행 첫 곡 내기'}
export const group=g=>({path:'category/'+g.slug+'/',label:g.label})
export const question=q=>({path:'question/'+q.topic+'/',label:topicsKO[q.topic]})
export const brand=(q,item)=>({path:'brand/'+q.topic+'/'+item.id+'/',label:item.name})

export function rankName(board,topic,item,label=item.name) {
  const url=entityPage(board?.origins?.[topic]?.[item.id])
  return url?`<a class="rank-name" href="${url}" aria-label="${esc(label)} 이름별 순위, GenRank.com에서 열기" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`:esc(label)
}

export function encounters(board, q, id) {
  const {lines} = comparisonQuestion(q)
  return lines.flatMap(row=>{
    const hit=row.stops.findIndex(s=>s.id===id)
    if (hit<0) return []
    const name=serviceName(board.services[row.lane],board.services)
    const stop=row.stops[hit]
    const neighbor=row.stops[hit===0?1:hit-1]
    return [{name,stop,neighbor,lane:row.lane}]
  }).sort((a,b)=>a.stop.rank-b.stop.rank)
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
  const originals=(page.questions||[page.question]).map(q=>
    '<a href="'+source(board,q.topic)+'" target="_blank" rel="noopener noreferrer">'+esc(topicsKO[q.topic])+' 원문</a>').join(' ')
  const sources='<p class="credit"><time datetime="'+board.week+'">측정 주 '+board.week+
    '</time><span>출처: GenRank.com</span> '+originals+'</p>'
  if (!s.comparable) return '<section class="study"><h3>첫 수의 묶음 크기</h3><p>이 범위에는 첫 수의 묶음 크기를 비교할 기본판 후보가 없어요.</p>'+sources+'</section>'
  return `<section class="study"><h3>눈앞에 큰 묶음, 먼저 누를까?</h3>
    <p>기본판 후보 ${s.playable}개 중 첫 수의 묶음 크기가 다른 ${s.comparable}개를 끝까지 풀었어요.</p>
    <p><b>작은 묶음이 빠른 판 ${s.smaller}개</b>, 큰 묶음이 빠른 판 ${s.larger}개, 동률은 ${s.equal}개예요.</p>
    ${sources}
    ${s.exampleCode?'<a class="journal-action" href="'+root+courseHash(board.reference,s.exampleCode)+'">'+esc(topicsKO[s.example.topic])+'에서 작은 묶음부터, 이 판으로 도전</a>':''}
    <details><summary>어떻게 셌나요?</summary><p>각 판의 맨 아래에서 가장 큰 묶음을 누른 뒤의 최소 횟수와 그보다 작은 묶음부터 누른 경우의 최소 횟수를 비교했어요. 동률이면 보너스와 관계없이 동률로 세요.</p><p>한 질문에서 여러 판이 나올 수 있어요. 맞춤판에서만 나오는 일부 순위 조합은 제외했어요. 사람 수나 품질, 판매량을 뜻하지 않아요.</p></details></section>`
}

function duelText(root,board,page) {
  if (!page.duel) return ''
  const {match,counts,byTopic={},finished=false}=page.duel
  const {boards,changed,kind}=match
  const q=page.question
  const names=boards.map(level=>changed<0?'':serviceName(board.services[level.rows[changed].lane],board.services))
  const proof=boards.map(firstMoves)
  const begins=[...proof[0]].sort((a,b)=>a.lanes[0]-b.lanes[0]).map(o=>link(root,brand(q,o.item))+' '+o.count+'개').join(', ')
  const identical=kind!=='swap' && kind!=='repeat'
  const lead=!finished?'같은 두 판, 순서를 바꿔서 한 번씩':kind==='flip'?'맨 아래는 같은데 첫 수가 뒤집혀요' :
    kind==='partial'?'같은 맨 아래, 달라진 최선의 첫 수' :
    kind==='same'?'한 줄이 달라도 최선의 첫 수는 같아요':'같은 횟수로 푸는 두 판'
  const intro=changed<0 ? '두 번째 판은 같은 퍼즐을 좌우로 뒤집었어요.' :
    esc(names[0])+' 대신 '+esc(names[1])+'의 줄을 넣었어요. 나머지 줄은 그대로예요.'
  const roads=proof.map((options,i)=>{
    const moves=options.map(o=>esc(o.item.name)+'부터 최소 '+o.moves+'번').join(', ')
    const route=options[0].sequence.map(step=>esc(step.item.name)+(step.lanes.length>1?' ×'+step.lanes.length:'')).join(' → ')
    const row=changed<0?'':boards[i].rows[changed].stops.map(t=>t.rank+'위 '+esc(t.name)).join(' → ')
    return '<li><b>'+(i+1)+'번 판 '+esc(names[i])+'</b><div>'+row+'<p>'+moves+'.</p><details><summary>가장 짧은 경로 한 가지</summary><p>'+route+'</p></details></div></li>'
  }).join('')
  const refs=Object.entries(byTopic).map(([topic,part])=>
    '<li><a target="_blank" rel="noopener noreferrer" href="'+source(board,topic)+'">'+
    esc(topicsKO[topic])+' 원문</a> '+part.total+'쌍 중 반전 '+part.flip+'쌍</li>').join('')
  const sources=refs?'<details class="topic-counts"><summary>질문별 비교와 원문</summary>'+
    '<p>측정 주 '+board.week+'　출처: GenRank.com</p><ul>'+refs+'</ul></details>':''
  const detail=counts.total?'<p>'+board.week+' 측정에서 기본판의 질문, 가로와 세로 칸 수, 맨 아래 이름과 개수를 고정하고 AI 한 곳만 바꿀 수 있는 '+counts.total+'쌍을 모두 풀었어요. <b>최선의 첫 수가 완전히 뒤집힌 건 '+counts.flip+'쌍</b>이에요. '+counts.partial+'쌍은 일부가 겹쳤고 '+counts.same+'쌍은 가능한 최선의 첫 수가 같았어요.</p>'+
    '<details><summary>어떤 판을 비교했나요?</summary><p>첫 수를 두 이름 이상에서 고를 수 있는 기본판 후보를 비교했어요. 같은 두 판은 순서를 바꿔도 한 번만 셉니다. 모든 첫 수에서 남은 순서를 끝까지 계산해 최소 횟수를 만드는 이름이 하나도 겹치지 않을 때만 뒤집힌 것으로 셌어요. 사람이 실제로 성공한 비율이나 음악 앱의 품질을 뜻하지 않아요.</p></details>':''
  return '<section class="duet-story"><h3>'+lead+'</h3><p>'+intro+'</p>'+
    '<p>'+(identical?'두 판 모두':'첫 판은')+' 맨 아래에 '+begins+'. 두 판 모두 최소 '+boards[0].par+'번이에요.</p>'+
    (finished?'<ul class="visits">'+roads+'</ul>':
      '<p>대결을 마치면 두 사람의 최단 경로와 한 번을 아낄 수 있었던 수가 열려요.</p>')+
    credit(board,q)+detail+(counts.total?'<p>'+esc(finding(page.duel))+'</p>':'')+sources+
    '<p>친구 둘이 스피커 하나로 음악을 듣다가 다음 곡을 서로 고르고 싶을 때, 폰 하나로 두 판씩 풀어 보세요. 판을 맞바꿔서 같은 두 판의 합계로 겨뤄요. 덜 누른 쪽이 곡을 고르고 비기면 한 곡씩 담아요. 결과 화면에서 선곡표에 담고 멜론이나 YouTube에서 바로 찾을 수 있어요.</p>'+
    '<p>둘이 누른 순서가 악보가 돼요. 한 번 누르면 한 박, 젤리의 1위부터 4위가 레, 미, 파샵, 라가 돼요. 함께 터진 젤리는 동시에 울려요. 첫 사람의 연주와 둘째 사람의 연주, 둘을 포갠 합주를 이어 듣거나 WAV로 저장해 보세요.</p>'+
    '<p>매주 월요일 오전 9시부터 새 측정을 확인해요. 검산을 마치면 대결과 혼자 풀 일곱 판이 함께 바뀌어요.</p>'+
    '<a class="journal-action" href="'+root+'#solo">혼자 7판 풀기</a></section>'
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

// A missing second item does not make the next measured item the second.
// Count each (question, entity) once at its earliest observed rank.
export function firstSeen(q) {
  const byId=new Map()
  for(const {lane,stops} of comparisonQuestion(q).lines) {
    for(const {id,name,rank} of stops) {
      if (rank>6) continue
      const hit=byId.get(id)
      if (!hit || rank<hit.rank) byId.set(id,{id,name,rank,lanes:[lane]})
      else if (rank===hit.rank) hit.lanes.push(lane)
    }
  }
  const hits=[...byId.values()]
  const later=hits.filter(item=>item.rank>2).sort((a,b)=>a.rank-b.rank)
  return {hits,later,early:hits.length-later.length}
}

function readingWindow(root,board,page) {
  if (page.questions?.length) {
    const entries=page.questions.map(q=>({q,...firstSeen(q)}))
    const count=key=>entries.reduce((n,r)=>n+key(r),0)
    const total=count(r=>r.hits.length),early=count(r=>r.early)
    if (total===early) return ''
    const most=entries.reduce((a,b)=>a.later.length>=b.later.length?a:b)
    return '<section class="reading-window"><h3>'+entries.length+'개 질문에서 2위까지만 읽으면</h3>'+
      '<p>6위 안에서 확인한 이름 '+total+'개 중 <strong>'+early+'개</strong>가 보여요. 나머지 '+(total-early)+'개는 3위 이후에만 나와요. 같은 이름은 질문마다 한 번씩 셌어요.</p>'+
      '<p>'+link(root,question(most.q))+' 질문에서만 '+most.later.length+'개를 더 만날 수 있어요.</p>'+credit(board,most.q)+
      '<details><summary>질문별로 확인한 이름과 근거</summary><ul class="questions">'+entries.map(({q,hits,early})=>
        '<li>'+link(root,question(q))+' 전체 '+hits.length+'개 중 2위까지 '+early+'개'+credit(board,q)+'</li>').join('')+
      '</ul></details></section>'
  }
  if (page.kind!=='question') return ''
  const q=page.question
  const {hits,later,early}=firstSeen(q)
  if (!later.length) return ''
  const more=later.map(hit=>{
    const lanes=hit.lanes.map(i=>esc(serviceName(board.services[i],board.services))).join(', ')
    return '<li>'+link(root,brand(q,hit))+' <span>'+lanes+' '+hit.rank+'위</span></li>'
  }).join('')
  return '<section class="reading-window"><h3>2위까지 읽으면 '+hits.length+'개 중 '+early+'개</h3>'+
    '<p>나머지 '+later.length+'개는 3위 이후에만 보여요. 6위 안에서 순번이 확인된 이름마다 가장 앞선 자리만 골랐어요.</p>'+
    '<ul class="later-names">'+more+'</ul>'+credit(board,q)+'</section>'
}

function subject(board,page) {
  const q=page.question
  if (page.kind!=='brand') return ''
  const places=q.topic==='cafe' || q.topic==='pizza'
  const list=page.visits.map(({name,stop,neighbor,lane})=>{
    const sequence=[stop,neighbor].sort((a,b)=>a.rank-b.rank).map(s=>rankName(board,q.topic,s)+' '+s.rank+'위')
    const prefix=places && q.lines.find(row=>row.lane===lane)
    const missing=places && !(prefix?.stops.length>=3)
    const answer=missing && (q.answers || q.lines).find(row=>row.lane===lane)
    const gap=answer && [1,2,3].find(n=>!answer.stops.some(s=>s.rank===n))
    const note=gap?' <small>('+gap+'위 미확인, 내기 제외)</small>':''
    return '<li><b>'+esc(name)+'</b><span>'+sequence.join(' → ')+note+'</span></li>'
  }).join('')
  const first=page.visits[0]
  const same=page.visits.filter(v=>v.stop.rank===first.stop.rank).map(v=>esc(v.name)).join(', ')
  return `<section><h3>${esc(page.label)}, 몇 번째에 나왔을까?</h3>
    <p>가장 앞에 나온 곳은 <strong>${same} ${first.stop.rank}위</strong>예요. ${first.stop.rank>2?'2위까지만 읽으면 이 이름은 보이지 않아요.':''}</p>
    <p>답변 ${comparisonQuestion(q).lines.length}개 중 6위 안에서 확인한 ${page.visits.length}개예요. 같은 답변의 다른 이름 하나와 함께 읽어 보세요.</p>
    <ul class="visits">${list}</ul>${credit(board,q)}</section>`
}

function nextNames(root,board,page) {
  if (!page.duel && !['question','brand'].includes(page.kind)) return ''
  const q=page.question
  const {boards,changed}=page.duel?.match??{}
  const lanes=changed>=0?boards.map(l=>l.rows[changed].lane):[]
  const {pairs,apart,example}=alternatives(q,{lanes,first:page.item?.id})
  if (!example) return ''
  const first=example[0].stops[0]
  const list=example.map(({lane,stops})=>{
    const provider=serviceName(board.services[lane],board.services)
    const next=stops.slice(1).map(s=>s.rank+'위 '+link(root,brand(q,s))).join(' → ')
    return '<li><b>'+esc(provider)+'</b><span>'+next+'</span></li>'
  }).join('')
  return '<section class="next-names"><h3>같은 1위 다음에 나온 다른 후보 네 개</h3>'+
    '<p>1위 '+link(root,brand(q,first))+' 말고도 알아보고 싶다면 이 두 답변을 보세요. 2위와 3위가 하나도 겹치지 않아요.</p>'+
    '<ul class="visits">'+list+'</ul><p>이 질문에서 '+(page.item?'이 이름을 첫 번째로 꼽은':'1위가 같은')+
    ' AI '+pairs+'쌍 중 '+apart+'쌍이 그랬어요. 1위부터 3위가 모두 확인된 답변만 두 곳씩 묶었어요.</p>'+credit(board,q)+'</section>'
}

function evidence(board,q) {
  const rows=comparisonQuestion(q).lines.map(row=>{
    const name=serviceName(board.services[row.lane],board.services)
    const sequence=row.stops.map(s=>rankName(board,q.topic,s)+' '+s.rank+'위').join(' → ')
    return '<li><b>'+esc(name)+'</b><span>'+sequence+'</span></li>'
  })
  return '<section><h3>'+esc(topicsKO[q.topic])+' 질문에 나온 추천 순서</h3>'+
    '<p>여섯 번째까지 순번을 확인한 이름만 보여 줘요. 비는 순번은 건너뛰었어요.</p>'+
    '<ul class="visits">'+rows.join('')+'</ul>'+credit(board,q)+'</section>'
}

export function journal(root,board,page,origins) {
  const {question:q,links,kind}=page
  const topics=page.questions?.map(topic=>{
    const path=links.find(x=>x.path==='question/'+topic.topic+'/')
    return `<li>${link(root,path,topic.question)}${credit(board,topic)}</li>`
  }).join('')
  const groups=links.filter(x=>x.path.startsWith('category/'))
  const brands=links.filter(x=>x.path.startsWith('brand/'))
  const navLinks=links.filter(x=>!x.path || x.path.startsWith('question/') && !topics)
  const heading=page.heading || (page.duel?'두 사람의 선곡전, 한 줄의 차이':kind==='home'?'어떤 한 수가 달랐을까?' :
    kind==='category'?page.label+' 퍼즐' : kind==='brand'?page.label+' 추천 순서':q.question)
  const profiles=origins?' data-origins="'+esc(JSON.stringify(origins))+'"':''
  return `<article id="journal" tabindex="-1" aria-labelledby="journal-title"${profiles}>
    <header><h2 id="journal-title">${esc(heading)}</h2>
    ${kind==='question'&&!page.heading?'':'<p>'+esc(q.question)+'</p>'}
    ${credit(board,q)}</header>
    ${duelText(root,board,page)}
    ${subject(board,page)}
    ${readingWindow(root,board,page)}
    ${nextNames(root,board,page)}
    ${page.duel?'':forkText(board,page)}
    ${pairText(root,board,page)}
    ${page.duel && !page.duel.finished?'':studyText(root,board,page)}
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
export function playingArticle(root,board,pool,level,{path,index,inCourse,duel}) {
  const q=board.questions.find(x=>x.topic===level.topic)
  const groups=categories.filter(g=>board.questions.some(x=>g.topics.includes(x.topic)))
  const g=groups.find(x=>x.topics.includes(q.topic))
  const items=names(comparisonQuestion(q).lines)
  const kind=inCourse?'question':path.split('/')[0]||'home'
  const item=kind==='brand'?items.find(x=>x.id===path.split('/')[2]):undefined
  const result={kind,question:q,level,fork:decision(level),duel}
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

// The weekly puzzle is independent of both hands in the ongoing duel.
// Recompute every route locally and remember only a first choice, never an identity.
export function weekPlay(panel,pool,board) {
  const level=pool[Number(panel.dataset.weekLevel.slice(1))-1]
  if (!level || level.key!==panel.dataset.key) return false
  const moves=firstMoves(level)
  const choices=Array.from(panel.querySelectorAll('[data-predict]'))
  const tabs=Array.from(panel.querySelectorAll('button[data-old]'))
  const tables=panel.querySelectorAll('table')
  const reply=panel.querySelector('.week-reply')
  const legend=panel.querySelector('.week-question')
  const key='juljulpang:weekly:1'
  const token=board.reference+'/'+level.key
  const option=id=>moves.find(m=>m.item.id===id)
  let pick
  if (panel.dataset.first) pick=option(panel.dataset.first)
  try {
    const stored=JSON.parse(localStorage.getItem(key))
    if (stored?.token===token) pick=option(stored.id)
  } catch { /* A blocked store does not block play. */ }

  function show(chosen) {
    if (!pick) {
      pick=chosen
      panel.dataset.first=pick.item.id
      try { localStorage.setItem(key,JSON.stringify({token,id:pick.item.id})) } catch { /* Keep the page's choice. */ }
    }
    for (const button of choices) button.setAttribute('aria-pressed',String(button.dataset.predict===chosen.item.id))
    const heading=document.createElement('h3')
    const right=chosen.moves===level.par
    heading.textContent=(right?'정답! ':'')+chosen.item.name+'부터 '+chosen.moves+'번'
    const text=document.createElement('p')
    const next=chosen.sequence[1]
    const help=next && next.lanes.length>1?'다음에 '+next.item.name+' '+next.lanes.length+'개가 모여요. ':''
    text.textContent=right ? help+'같이 터지는 순서를 따라가 보세요.' :
      (chosen.moves-level.par)+'번 더 걸려요. 다른 첫 수를 골라 보세요.'
    const steps=document.createElement('ol')
    for (const move of chosen.sequence) {
      const step=document.createElement('li')
      step.textContent=move.item.name+(move.lanes.length>1?' ×'+move.lanes.length:'')
      steps.append(step)
    }
    const first=document.createElement('small')
    first.textContent='첫 선택은 '+pick.item.name+' ('+pick.moves+'번) / 월요일마다 새 측정을 확인해요.'
    reply.dataset.correct=String(right)
    reply.replaceChildren(heading,text,steps,first)
  }
  const playWeek=panel.querySelector('.play-week')
  const weekTitle=panel.querySelector('#monday-title')
  function toggle(old) {
    const date=board.week.replaceAll('-','.')
    weekTitle.textContent=old?'지난주에는 어떻게 골랐을까?':level.par+'번에 깨려면 뭘 먼저 누를까?'
    playWeek.textContent=old?date+' 판으로 7판 시작':'이 판으로 7판 시작'
    tables.forEach((table,i)=>table.hidden=i!==old)
    for (const tab of tabs) tab.setAttribute('aria-pressed',String(Number(tab.dataset.old)===old))
    for (const button of choices) button.disabled=!!old
    reply.hidden=!!old
    legend.textContent=old?'지난주 비교용이에요. '+date+' 판에서 도전하세요.':'이번 판에서 첫 수를 골라요'
  }
  for (const tab of tabs) {
    tab.disabled=false
    tab.onclick=()=>toggle(Number(tab.dataset.old))
  }
  for (const button of choices) button.onclick=()=>{
    const chosen=option(button.dataset.predict)
    if (!chosen) return
    show(chosen)
    // Reveal the answer to this tap, without scrolling on saved answers.
    const verdict=reply.querySelector('p').getBoundingClientRect()
    if (verdict.bottom>innerHeight-12) window.scrollBy(0,Math.ceil(verdict.bottom-innerHeight+12))
  }
  toggle(0)
  if (pick) show(pick)
  return true
}
