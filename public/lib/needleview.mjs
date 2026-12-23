import { sleeve, listenAt } from './needle.mjs'
import { brand, esc } from './article.mjs'
import { serviceName } from './insights.mjs'
import { topicsKO } from './levels.mjs'
import { source } from './view.mjs'
import { icon, jelly } from './art.mjs'
import { ring } from './sound.mjs'

const artist=(board,row)=>serviceName(board.services[row.lane],board.services)
const date=day=>day.replaceAll('-','.')
const names=items=>items.map(x=>esc(x.name)).join(', ')
const measure=(before,after,unit)=>(before?before+unit+' → ':'')+after+unit

// The record, pickup arm and lacquer grooves also mark the latest tap.
function player() {
  return `<svg class="disc" viewBox="0 0 122 100" aria-hidden="true">
    <g class="pressing" transform="translate(51 50)">
      <circle r="47" fill="#302038" stroke="#ffca59" stroke-width="3"/>
      <g fill="none" stroke="#705069" stroke-width="1.1">${[25,29,32,36,40,43].map(r=>'<circle r="'+r+'"/>').join('')}</g>
      <path d="M-39-20A44 44 0 0 1-22-38L-13-21A25 25 0 0 0-21-12ZM19 36A41 41 0 0 0 38 18L24 9A24 24 0 0 1 10 21Z" fill="#fff8dd" opacity=".39"/>
      <circle r="22" fill="#ff8291"/><circle r="17" stroke="#b63651" stroke-width="1.5" fill="none"/>
      <path d="M-10-5Q-8-10-6-5M6-5Q8-10 10-5M-7 5Q0 13 7 5" stroke="#3b253b" stroke-width="2.8" fill="none" stroke-linecap="round"/>
      <circle r="3.4" fill="#fff6cf"/></g>
    <g stroke="#35233d" stroke-width="2.7" stroke-linejoin="round">
      <path d="M102 15V47L83 67" stroke-width="10" fill="none"/>
      <path d="M102 15V47L83 67" stroke="#fff3ce" stroke-width="5" fill="none"/>
      <circle cx="102" cy="15" r="11" fill="#ffcc4f"/><circle cx="102" cy="15" r="4" fill="#fff2ce" stroke-width="1.5"/>
      <path d="m89 53 10 10-18 17-11-10z" fill="#7cded0"/></g>
  </svg>`
}

function proof(board,record,old,week,title) {
  const solution=(data,when,side)=>{
    const rows=data.rows.flatMap((row,i)=>{
      const depth=data.best[i]
      return depth?[{name:esc(artist(board,row)),depth,picks:names(row.stops.slice(0,depth))}]:[]
    })
    const cost=rows.map(r=>r.name+' '+r.depth+'칸').join(' + ')
    const steps=rows.map(r=>'<li>'+r.name+' '+r.depth+'위까지 ('+r.picks+')</li>').join('')
    return '<div data-solution="'+side+'"'+(side==='past'?' hidden':'')+'>'+
      '<h3>'+date(when)+' 풀이</h3><p>'+cost+' = '+data.minimum+'칸</p>'+
      '<p>'+title+' '+data.total+'개를 찾는 최단 조합은 '+data.ways+'가지예요.</p>'+
      '<p>2위까지만 보면 '+data.pair.length+'개예요. '+names(data.pair)+'.</p>'+
      '<p>모두 찾는 최소 '+data.minimum+'칸의 예시</p><ol>'+steps+'</ol></div>'
  }
  const joined=old && record.newNames(old)
  const news=joined?.length?'<p>'+date(board.week)+'에 2위 안에 새로 들어온 이름은 '+names(joined)+'예요.</p>':''
  return '<details class="dig-proof"><summary>어떻게 '+record.minimum+'칸에 다 찾을까?</summary>'+
    solution(record,board.week,'now')+(old?solution(old,week,'past'):'')+news+
    '<p>각 AI를 건너뛰거나 1위, 2위, 3위까지 읽는 '+record.scanned.toLocaleString('en-US')+
    '가지를 모두 셌어요. 같은 이름을 또 읽어도 한 칸을 써요.</p></details>'
}

export function digPoster(board,group,before,previousWeek,then,now) {
  const {q,rows}=group
  const record=sleeve(rows)
  if (!record) return {jump:'',html:''}
  const old=before && sleeve(before)
  const title=q.topic==='music'?'앱':'이름'
  const count=measure(old?.pair.length,record.pair.length,'개')
  const cost=measure(old?.minimum,record.minimum,'칸')
  const origin=esc(source(board,q.topic))
  const when=(old?date(previousWeek)+' / ':'')+date(board.week)
  // Only connect the two costs when the same rows changed in opposite directions.
  const contrast=old && (old.minimum-record.minimum)*(then-now)<0
  const beats=measure(then,now,'박')
  const caption=contrast?'같은 '+title+' '+record.total+'개, 순서만 바뀐 두 주':''
  const change=contrast?'찾기 '+old.minimum+'→'+record.minimum+'칸|합주 '+then+'→'+now+'박':''
  const nav='<button type="button" class="dig-open" data-jump="dig">'+
    (contrast?'<span>'+cost+' 찾기</span>':icon('note')+'<span>2위까지만 보면? '+count+'</span>')+
    icon('next')+'</button>'
  const compare=contrast?'<p>모두 찾기는 '+cost+', 전체 합주는 '+beats+'이 최소예요.</p>'+
    '<button type="button" data-audition>'+icon('play')+'두 주의 합주 듣기</button>':
    '<p>모두 찾는 데 최소 <b>'+cost+'</b></p>'
  const strip=rows.map(row=>{
    const cells=row.stops.map(s=>'<span class="cut">'+esc(s.name)+'</span>').join('')
    return '<button type="button" data-dial="'+row.lane+'" disabled><strong>'+esc(artist(board,row))+'</strong>'+
      cells+'</button>'
  }).join('')
  const sides=old?'<div class="dig-dates" role="group" aria-label="측정 주를 골라 두 기록 비교">'+
    '<button type="button" data-side="past" aria-pressed="false" disabled>'+date(previousWeek)+'</button>'+
    '<button type="button" data-side="now" aria-pressed="true" disabled>'+date(board.week)+'</button></div>':
    '<p class="dig-dates">측정 주 '+date(board.week)+'</p>'
  const premise=old?'각 AI가 고른 상위 세 '+title+'은 두 주 내내 같아요.':rows.length+'곳의 1~3위만 모았어요.'
  return {jump:nav,caption,change,html:`<section id="dig" data-cutoff="2위까지 ${count}" tabindex="-1" aria-labelledby="dig-title">
    <header><button type="button" data-jump="game">${icon('next')}선곡전</button><a href="${origin}" aria-label="${esc(q.question)} 원문, GenRank.com 새 탭" target="_blank" rel="noopener noreferrer">${esc(topicsKO[q.topic])} 원문 ${icon('eject')}</a></header>
    <h2 id="dig-title">${title} ${record.total}개를 <em>${record.minimum}번</em>에 찾을까?</h2>
    <p class="dig-rule">한 줄을 누르면 노란 칸이 열려요.</p>
    ${sides}
    <div class="platter">${player()}<div><strong class="dig-score">0개 / ${record.total}개</strong><span class="dig-spent">0번 누름</span><span class="dig-memory"></span>
    <p class="dig-feedback" role="status" aria-atomic="true">어느 AI부터 볼까요?</p></div></div>
    <div class="deck" role="group" aria-label="추천을 1위부터 한 칸씩 읽기">${strip}</div>
    <div class="dig-tools"><button type="button" data-rewind disabled>한 수 뒤로</button><button type="button" data-clue disabled>다음 한 수</button><button type="button" data-respin disabled>처음부터</button></div>
    <button type="button" data-lineup hidden>${icon('note')}이 셋으로 합주하기</button>
    <div class="collected"></div>
    <div class="dig-fact"><h3>${esc(q.question)}</h3><p>${premise}</p><p>2위까지만 보면 <b>${count}</b></p>${compare}</div>
    ${proof(board,record,old,previousWeek,title)}
    <footer><span>측정 주 ${when}</span><a target="_blank" rel="noopener noreferrer" href="${origin}">출처: GenRank.com</a></footer>
    <button type="button" data-jump="trio">세 줄 골라 합주하기 ${icon('next')}</button>
  </section>`}
}

// Keep a single path for each side. Scores are always rechecked against the
// actual three ranks. Blocking local storage has no effect on the game.
function bestRead(plan,ref,side,path) {
  const key='juljulpang:needle:1:'+side
  let length=0
  try {
    const last=JSON.parse(localStorage.getItem(key))
    if (last?.ref===ref && Array.isArray(last.path) && last.path.length<=18 &&
        listenAt(plan,last.path)?.complete) length=last.path.length
    if (path && (!length || length>path.length)) {
      localStorage.setItem(key,JSON.stringify({ref,path}))
      length=path.length
    }
  } catch { /* No persistent score on this device. */ }
  return length
}

// Only re-anchor a deck that was in view before the layout switched.
// Reading the explanation or another section must not jump back to the puzzle.
function followDeck(root,signal) {
  const landscape=matchMedia('(max-height:570px) and (min-aspect-ratio:5/4)')
  let split=landscape.matches,visible=false
  const observer=new IntersectionObserver(([entry])=>{
    if (split===landscape.matches) visible=entry.intersectionRatio>=0.5
  },{threshold:0.5})
  observer.observe(root.querySelector('.deck'))
  signal.addEventListener('abort',()=>observer.disconnect(),{once:true})
  landscape.addEventListener('change',()=>{
    split=landscape.matches
    if (visible && !root.hidden) root.scrollIntoView({block:'start'})
  },{signal})
}

export function mountNeedle({root,group,board,before,listen,stop,lineup,linkTo,signal}) {
  if (!root) return
  const plans={now:sleeve(group.rows),past:before && sleeve(before)}
  const paths={now:[],past:[]}
  let side='now',plan=plans.now,path=paths.now
  if (!plan) return
  followDeck(root,signal)
  const get=s=>root.querySelector(s)
  const keys=[...root.querySelectorAll('[data-dial]')]
  const undo=get('[data-rewind]'),hint=get('[data-clue]'),reset=get('[data-respin]')
  const cue=get('.dig-feedback'),tray=get('.collected'),band=get('[data-lineup]')
  const switches=[...root.querySelectorAll('[data-side]')]
  const identify=lane=>artist(board,group.rows.find(r=>r.lane===lane))
  const records=new Map()
  for(const row of group.rows) for(const item of row.stops) records.set(item.id,item)
  const complete=[...records.keys()]
  function update(tap=false) {
    const {known,depths,last,finish,complete:done}=listenAt(plan,path)
    for(const [i,key] of keys.entries()) {
      const row=plan.rows[i]
      const depth=depths[i]
      key.classList.remove('suggested')
      key.disabled=done||depth===3
      key.setAttribute('aria-label',identify(row.lane)+', '+(depth===3?'다 읽음':'다음 '+(depth+1)+'위 '+row.stops[depth].name))
      for(const [j,cell] of [...key.querySelectorAll('.cut')].entries()) {
        const name=row.stops[j].name
        if (cell.textContent!==name) cell.textContent=name
        cell.classList.toggle('pressed',j<depth)
        cell.classList.toggle('groove',j===depth && !done)
      }
    }
    get('h2 em').textContent=plan.minimum+'번'
    const best=bestRead(plan,board.reference,side,done?path:null)
    get('.dig-memory').textContent=best?'내 최단 '+best+'번':''
    get('.dig-spent').textContent=path.length+'번 누름'
    get('.dig-score').textContent=known.length+'개 / '+plan.total+'개'
    const exact=finish===plan.minimum
    root.classList.toggle('found',done)
    root.classList.toggle('odd',path.length%2===1)
    const fact=last?(last.again?'이미 모은 '+last.item.name:last.item.name+' 발견!'):''
    cue.textContent=done?(exact?'성공! 가장 짧게 다 모았어요.':'다 모았어요! '+(finish-plan.minimum)+'번 더 줄여 볼까요?'):
      !last?'어느 AI부터 볼까요?':fact+' '+(exact?'남은 기회 '+(finish-path.length)+'번':'지금은 최소 '+finish+'번')
    undo.disabled=reset.disabled=!path.length
    hint.disabled=done
    const chosen=[...new Set(path)]
    band.hidden=!done || chosen.length!==3 || side==='past'
    tray.replaceChildren()
    if (done) for (const item of known) {
      const linked=linkTo && side==='now'
      const tag=document.createElement(linked?'a':'span')
      if (linked) tag.href=linkTo+brand(group.q,item).path
      tag.innerHTML='<i aria-hidden="true">'+jelly(complete.indexOf(item.id)%6)+'</i>'
      tag.append(item.name)
      tray.append(tag)
    }
    if (tap) {
      if (done || last.again) ring(done?'finish':'partial')
      else ring('hit',complete.indexOf(last.item.id)%4+1,1,last.item.rank)
      if (done) {
        const target=band.hidden?reset:band
        target.focus({preventScroll:true})
        target.scrollIntoView({block:'nearest'})
      }
    }
  }
  for(const tab of switches) {
    tab.disabled=!plans[tab.dataset.side]
    listen(tab,()=>{
      stop()
      side=tab.dataset.side
      plan=plans[side]
      path=paths[side]
      get('.dig-proof summary').textContent='어떻게 '+plan.minimum+'칸에 다 찾을까?'
      for(const answer of root.querySelectorAll('[data-solution]')) answer.hidden=answer.dataset.solution!==side
      for(const other of switches) other.setAttribute('aria-pressed',String(other===tab))
      update()
    })
  }
  for(const key of keys) listen(key,()=>{
    stop()
    path.push(+key.dataset.dial)
    update(true)
    if (key.disabled && document.activeElement===document.body && !hint.disabled) undo.focus({preventScroll:true})
  })
  listen(undo,()=>{path.pop();update()})
  listen(reset,()=>{path.length=0;update();keys[0].focus({preventScroll:true})})
  listen(hint,()=>{
    const state=listenAt(plan,path)
    const i=group.rows.findIndex(r=>r.lane===state.next)
    const key=keys[i]
    key.classList.add('suggested')
    cue.textContent=identify(state.next)+' '+(state.depths[i]+1)+'위를 열어 보세요.'
    key.focus({preventScroll:true})
    key.scrollIntoView({block:'nearest'})
  })
  listen(band,()=>lineup([...new Set(path)]))
  update()
}
