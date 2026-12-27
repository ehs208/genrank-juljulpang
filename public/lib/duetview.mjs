import { bluffDeck } from './bluff.mjs'
import { bluffView } from './bluffview.mjs'
import { el, button, symbol, stageView, skins, source } from './view.mjs'
import { destinations } from './players.mjs'
import { glove, jelly } from './art.mjs'
import { initial } from './game.mjs'
import { topicsKO } from './levels.mjs'
import { serviceName } from './insights.mjs'
import { firstMoves, searches, session, replayMix, mixHash, matchup, alternatives, lostTurn, finding, changedRank, openingChange, practiceTurn } from './duet.mjs'
import { ring, setStage, playRecording } from './sound.mjs'
import { scoreNotes, synthesize, encodeWav } from './chorus.mjs'

const artist=(board,row)=>serviceName(board.services[row.lane],board.services)
const prompt='친구와 두 판씩, 덜 누른 쪽이 선곡!'
const rule='맨 아래 하나를 콕! 같은 이름은 함께 팡!'
const saveWarning='저장 실패! 새로고침하면 최근 수가 사라져요.'

function label(player) {
  const record=el('span','vinyl')
  record.setAttribute('aria-hidden','true')
  record.innerHTML='<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="48" fill="#35233d"/>'+
    '<g fill="none" stroke="#70516c" stroke-width="2">'+
    [29,34,39,44].map(r=>'<circle cx="50" cy="50" r="'+r+'"/>').join('')+'</g>'+
    '<path d="M7 35Q11 20 30 9L40 27Q30 31 28 42ZM93 66Q88 81 70 91L61 73Q71 69 72 59Z" fill="#fff" opacity=".34"/>'+
    '<circle cx="50" cy="50" r="24" fill="'+(player===1?'#ff899d':'#8bdcd8')+'"/>'+
    '<circle cx="50" cy="50" r="6" fill="#fff5c7" stroke="#41253a" stroke-width="2"/></svg>'
  return record
}

function mascot(player) {
  const art=el('div','dj')
  art.setAttribute('aria-hidden','true')
  art.innerHTML=jelly(player===1?0:1)+
    '<svg viewBox="0 0 140 100" class="phones"><g fill="none" stroke-linecap="round">'+
    '<path stroke="#42293f" stroke-width="12" d="M10 68C8-7 132-7 130 68"/>'+
    '<path stroke="#fff3b0" stroke-width="5" d="M10 66C8-9 132-9 130 66"/></g>'+
    '<g stroke="#3e2c42" stroke-width="4" fill="#ffcb4f">'+
    '<rect x="3" y="50" width="19" height="33" rx="8"/><rect x="118" y="50" width="19" height="33" rx="8"/></g></svg>'
  art.append(label(player))
  return art
}

function trackButton(count) {
  return button(count?'선곡표 '+count:'선곡표','tracks','list')
}

// Render this same component for the first HTML, screenshots and live play.
export function duelStage(board,match,player=1,trackCount=0,stage=player-1,showTracks=!!trackCount) {
  const level=match.boards[stage%2]
  const colors=skins({rows:match.boards.flatMap(b=>b.rows)})
  const view=stageView(level,board,0,null,'duet',{score:0},[],colors)
  const {root,title,tip}=view
  root.classList.add('duet')
  root.dataset.player=player
  const playerTag=root.querySelector('.step')
  playerTag.replaceChildren(label(player),player+(stage<2?'P 첫 판':'P 끝판'))
  const subject=root.querySelector('.subject')
  subject.dataset.action='lines'
  subject.title='AI별 추천 순서와 측정 원문 보기'
  subject.setAttribute('aria-description','AI 추천 원문과 순서 보기')
  subject.replaceChildren(topicsKO[level.topic]+' / AI 추천순',symbol('search'))
  const total=root.querySelector('.money')
  const original=el('a','origin','원문')
  original.href=source(board,level.topic)
  original.setAttribute('aria-label',topicsKO[level.topic]+' 추천 원문, GenRank.com 새 탭')
  original.target='_blank'
  original.rel='noopener noreferrer'
  original.append(symbol('eject'))
  total.replaceChildren(original)
  const caption=root.querySelector('.occasion')
  const controls=root.querySelector('.controls')
  const second=showTracks?trackButton(trackCount):button('대결 고르기','pickmatch','compare')
  second.setAttribute('aria-haspopup','dialog')
  controls.replaceChildren(button('혼자 7판','solo','star'),second)
  const instruction=el('div','press-here')
  const hand=el('span')
  hand.setAttribute('aria-hidden','true')
  hand.innerHTML=glove()
  instruction.append(hand,tip)
  view.machine.after(instruction)
  if (stage>0 && match.changed>=0) {
    view.nodes[match.changed].rail.classList.add('switch-lane')
  }
  function update(state,motion=false,temporary=false) {
    view.update(state,'',-1,motion)
    caption.hidden=false
    instruction.classList.toggle('first-touch',!state.path.length)
    if (state.removed===level.total) {
      title.textContent=state.path.length+'번에 다 비웠어!'
      tip.textContent=temporary?saveWarning:['친구에게 폰을 건네주세요.','이제 두 판을 맞바꿔요.','1P에게 폰을 돌려주세요.','다음 곡을 고를 사람은?'][stage]
      caption.hidden=true
    } else if (state.path.length) {
      title.replaceChildren(player+'P, ',el('em','',(level.total-state.removed)+'개'),' 남았어!')
      tip.textContent=rule
      caption.textContent=stage===0 && state.path.length===1?'한 수에 한 박! 끝나면 둘의 합주를 들어요.':
        ['이 판을 비우고 폰을 넘겨요.','이 판 다음엔 1P가 푼 판에 도전해요.',
        '이 판을 비우면 1P 차례예요.','다 비우면 두 판 합계로 승부해요.'][stage]
    } else {
      title.replaceChildren(['다음 곡은 ','이번엔 ','판 바꿔서 ','마지막은 '][stage],
        el('em','',!stage?'누가 틀까?':player+'P 차례!'))
      tip.textContent=rule
      caption.textContent=!stage?prompt:stage>=2?'친구가 푼 판이에요. 두 판 합계로 승부해요.':
        match.changed<0 ? '같은 판을 좌우만 바꿨어요.' :
        artist(board,match.boards[0].rows[match.changed])+' 대신 '+artist(board,level.rows[match.changed])+' 한 줄만 바뀌었어요.'
      if (!stage && root.querySelector('.quick-open') && level.topic==='music' &&
          new Set(level.rows.map(row=>row.stops[0].id)).size===2) {
        title.replaceChildren('두 개부터 눌러도 ',el('em','','질까?'))
        caption.textContent='직접 두 판씩, 덜 누른 쪽이 선곡!'
      }
    }
    if (temporary && !caption.hidden && (state.path.length || stage)) caption.textContent=saveWarning
  }
  update(initial(level))
  return {root,update,pop:view.pop}
}

function stamp(board,topic) {
  const p=el('p','duet-source')
  const link=el('a','','출처: GenRank.com')
  link.href=source(board,topic)
  link.rel='noopener noreferrer'
  link.target='_blank'
  p.append('측정 주 '+board.week+' ',link)
  return p
}

function answerLines(board,level,changed) {
  const box=el('div','duet-lines')
  box.append(el('h3','',board.questions.find(q=>q.topic===level.topic).question),
    el('p','','각 AI의 답변에 나온 순서예요. 맨 아래가 1위예요.'))
  const list=el('ol')
  for (const [i,row] of level.rows.entries()) {
    const line=el('li')
    const provider=el('b','',artist(board,row)+(i===changed?' (교체)':''))
    provider.title=board.services[row.lane]
    line.append(provider,el('p','',row.stops.map(s=>s.rank+'위 '+s.name).join(' → ')))
    list.append(line)
  }
  box.append(list,stamp(board,level.topic))
  return box
}

function passScreen(duo) {
  const box=el('section','handoff')
  const art=el('div','handoff-art')
  art.append(mascot(1),symbol('next'),mascot(2))
  const same=duo.match.kind==='repeat'
  const i=duo.stage
  const title=['2P에게 폰을 넘겨요','이제 판을 맞바꿔요','1P에게 폰을 넘겨요'][i]
  const info=[same?'같은 판을 좌우만 바꿨어요.':'AI 한 줄만 바뀌어요.',
    '2P가 그대로 1P의 첫 판을 풀어요.','이번에는 2P가 풀었던 판이에요.'][i]
  const note=duo.temporary?saveWarning:['두 판 모두 최소 '+duo.match.boards[0].par+'번. 기록은 잠시 비밀!',
    '같은 두 판을 풀고 합계로 겨뤄요.','다 비우면 두 사람의 합주가 완성돼요.'][i]
  if (i===1) art.replaceChildren(mascot(2),symbol('replay'),mascot(1))
  if (i===2) art.replaceChildren(mascot(2),symbol('next'),mascot(1))
  box.append(art,el('h2','',title),el('p','',info),el('p','',note),
    button(['2P 시작','2P 한 판 더','1P 마지막 판'][i],'pass','next','primary'))
  return box
}

function lineSummary(board,match) {
  if (match.changed<0) return '같은 판, 반대 방향'
  return match.boards.map(l=>artist(board,l.rows[match.changed])).join(' → ')
}

function turnName(turn) {
  return turn.player+'P '+(turn.start?(turn.start+1)+'번째 수':'첫 수')
}

function practiceView(board,duo,turn,proof) {
  const {level,record,slot,chosen}=turn
  const {winner,taps}=duo.result
  const colors=skins({rows:duo.match.boards.flatMap(b=>b.rows)})
  const view=stageView(level,board,0,null,'duet',{score:0},[],colors)
  const zone=el('section','practice')
  const lead=el('div','practice-info')
  const title=el('h3','',turnName(turn)+'부터 다시 두기')
  const last=el('p')
  const tally=el('div','practice-tally')
  const score=el('strong','practice-progress')
  score.setAttribute('role','status')
  tally.append(el('span','','실전 '+record+'번'),score,el('span','','목표 '+level.par+'번'))
  const finish=el('div','practice-end')
  finish.tabIndex=-1
  const reset=el('button','practice-reset','되감기')
  const skip=el('button','practice-skip','풀이 보기')
  const buttons=el('div','practice-buttons')
  reset.prepend(symbol('replay'))
  skip.append(symbol('next'))
  buttons.append(reset,skip)
  lead.append(title,last,tally)
  zone.append(lead,view.machine,finish,buttons)
  const refresh=motion=>{
    view.update(turn.state,'',-1,motion)
    const current=turn.state.path.length
    score.textContent='연습 '+current+'번'
    last.textContent=turn.pick===null?'아까는 '+chosen+'. 이번엔?':'아까는 '+chosen+', 이번엔 '+turn.pick
    const result=turn.result
    view.machine.hidden=!!result
    finish.hidden=!result
    if (!result) return
    const outcome=result.winner?result.winner+'P 승리':'동점'
    const original=winner?winner+'P가 골라요.':'한 곡씩 골라요.'
    finish.replaceChildren(mascot(turn.player),
      el('strong','','연습 합계 '+result.taps.join(' 대 ')+', '+outcome+'!'),
      el('p','','실제 기록은 '+taps.join(' 대 ')+'. 다음 곡은 그대로 '+original))
    finish.focus({preventScroll:true})
  }
  let next=0
  for (const [i,{target}] of view.nodes.entries()) {
    delete target.dataset.col
    target.dataset.try=i
    target.onclick=e=>{
      if (performance.now()<next || !turn.tap(i)) return
      next=performance.now()+135
      refresh(true)
      if (!e.detail && target.disabled && finish.hidden) view.machine.querySelector('button:enabled')?.focus({preventScroll:true})
    }
  }
  reset.onclick=()=>{
    next=0
    turn.reset()
    refresh(false)
    view.machine.querySelector('button:enabled')?.focus({preventScroll:true})
    zone.scrollIntoView({block:'nearest'})
  }
  skip.onclick=()=>{
    proof.focus({preventScroll:true})
    proof.scrollIntoView({block:'start'})
  }
  zone.dataset.round=slot<2?'첫 판':'끝판'
  refresh(false)
  return zone
}

export function proofView(board,duo,{counts,byTopic,flipShapes}) {
  const box=el('div','switch-proof')
  const {match,paths}=duo
  const {boards,kind}=match
  const headline=kind==='flip'?'맨 아래는 같은데 최선의 첫 수는 반대!' :
    kind==='partial'?'맨 아래가 같아도 최선의 첫 수가 달라져요' :
    kind==='same'?'한 줄을 바꿔도 첫 수는 그대로!' : '두 판을 처음부터 풀어 보면'
  const explanation=el('h3','',headline)
  explanation.tabIndex=-1
  const turn=practiceTurn(match,paths)
  if (turn) box.append(practiceView(board,duo,turn,explanation))
  box.append(explanation)
  if (match.changed>=0) box.append(el('p','switch-label',lineSummary(board,match)))
  const topic=byTopic[boards[0].topic]
  if (topic && (kind==='flip'||kind==='partial')) box.append(el('p','sample',
    topicsKO[boards[0].topic]+' '+topic.total+'쌍 중 '+(kind==='flip'?'완전 반전 '+topic.flip:'일부 겹침 '+topic.partial)+'쌍'))
  const proof=boards.map(firstMoves)
  for (const [i,level] of boards.entries()) {
    const block=el('section','move-proof')
    const name=match.changed<0?(i+1)+'번째 판':artist(board,level.rows[match.changed])+' 판'
    const attempts=i===0?[paths[0],paths[2]]:[paths[3],paths[1]]
    block.append(el('h3','',name+'  '+attempts.map((path,k)=>(k+1)+'P '+path.length+'번').join(' / ')))
    if (match.changed>=0) {
      const old=level.rows[match.changed]
      block.append(el('p','order',old.stops.map(t=>t.name).join(' → ')))
    }
    for (const [k,path] of attempts.entries()) {
      const miss=lostTurn(level,path)
      if (!miss) continue
      const when=miss.i===0?'첫 수':(miss.i+1)+'번째 수'
      block.append(el('p','lost-move',(k+1)+'P의 '+when+'에서 '+miss.chosen+' 대신 '+miss.alternate+
        '부터 누르면 최소 횟수가 '+miss.lost+'번 줄어요.'))
    }
    for (const option of proof[i]) {
      const row=el('details')
      const summary=el('summary',option.moves===level.par?'best-start':'')
      summary.append(el('span','',option.item.name+' '+option.count+'개부터'),el('b','','최소 '+option.moves+'번'))
      const route=el('ol','move-route')
      for (const move of option.sequence) {
        const pieces=move.lanes.map((k,j)=>artist(board,level.rows[k])+' '+move.ranks[j]+'위')
        const line=el('li')
        line.append(el('strong','',move.item.name+' '+move.lanes.length+'개'),el('p','',pieces.join(', ')))
        route.append(line)
      }
      row.append(summary,route)
      block.append(row)
    }
    box.append(block)
  }
  box.append(el('p','explain','첫 수만 고정하고 남은 수를 가장 적게 눌렀을 때의 전체 횟수예요. 각 줄을 누르면 순위와 경로가 열려요.'),
    stamp(board,boards[0].topic))
  const question=board.questions.find(q=>q.topic===boards[0].topic)
  const lanes=match.changed<0?[]:boards.map(l=>l.rows[match.changed].lane)
  const {pairs,apart,example}=alternatives(question,{lanes})
  if (example) {
    const panel=el('section','next-names')
    panel.append(el('h3','',example[0].stops[0].name+' 다음엔 네 가지 선택'),
      el('p','','1위가 같은 AI '+pairs+'쌍 중 '+apart+'쌍은 2위와 3위가 하나도 겹치지 않아요.'))
    for (const row of example) panel.append(el('p','',artist(board,row)+'  '+row.stops.slice(1).map(s=>s.rank+'위 '+s.name).join(', ')))
    panel.append(stamp(board,boards[0].topic))
    box.append(panel)
  }
  if (counts.total) {
    box.append(el('p','study-result',board.week+' 측정 '+counts.total+'쌍 중 최선의 첫 수가 완전히 뒤집힌 건 '+counts.flip+'쌍. '+finding({counts,byTopic,flipShapes})),
      el('p','explain','전체 질문에서 판 크기와 맨 아래 이름별 개수가 같고, AI 하나만 다르며, 둘 이상을 고를 수 있는 기본판끼리 비교했어요. 최소 횟수를 만드는 첫 이름이 하나도 겹치지 않을 때만 뒤집힌 걸로 세요.'))
    const table=el('section','topic-counts')
    table.append(el('h3','','질문별 비교와 원문'),el('p','order','측정 주 '+board.week+'  출처: GenRank.com'))
    for (const [topic,part] of Object.entries(byTopic)) {
      const a=el('a','')
      a.href=source(board,topic)
      a.rel='noopener noreferrer'
      a.target='_blank'
      a.append(el('b','',topicsKO[topic]),el('span','',part.total+'쌍 중 반전 '+part.flip+'쌍'),symbol('eject'))
      table.append(a)
    }
    box.append(table)
  }
  return box
}

function choosePlayer(board,track,services,openPairs) {
  const list=el('div','player-search')
  const q=board.questions.find(row=>row.topic==='music')
  list.append(el('h3','',track.player+'P가 고른 곡, '+track.title),
    el('p','',q.question))
  const links=el('div','player-urls')
  const examples=services.filter(s=>s.rank<3)
  const deeper=services.filter(s=>s.rank===3)
  if (examples.length && deeper.length) list.append(el('p','player-fact',
    '2위에서 멈추면 '+deeper.map(s=>s.item.name).join(', ')+' 추천을 놓쳐요.'))
  for (const {item,rank,lane,label,href} of services) {
    const a=el('a')
    a.href=href
    a.rel='noopener noreferrer'
    a.target='_blank'
    const info=el('span')
    info.append(el('b','',item.name),el('small','',artist(board,{lane})+' '+rank+'위'))
    const action=el('strong','',label==='YouTube'?'YouTube에서 찾기':'곡 찾기')
    a.setAttribute('aria-label',item.name+', '+artist(board,{lane})+' '+rank+'위. '+label+'에서 '+track.title+' 찾기, 새 탭')
    action.append(symbol('eject'))
    a.append(info,action)
    links.append(a)
  }
  if (openPairs) {
    const play=el('button','player-pair','두 앱을 고르면 어느 AI에 같이 뜰까?')
    play.type='button'
    play.onclick=()=>openPairs(track)
    list.append(play)
  }
  list.append(links,el('p','player-caveat','1~3위에 나온 앱 중 검색 가능한 곳만 골랐어요. 가장 앞에 나온 예시를 하나씩 표시해요.'))
  const sleeve=document.getElementById('dig')
  if (sleeve && !sleeve.hidden && document.getElementById('trio')?.dataset.topic===q.topic) {
    const jump=el('button','player-dig',sleeve.querySelector('h2').textContent+' 직접 도전')
    jump.type='button'
    jump.dataset.jump='dig'
    jump.onclick=()=>jump.closest('dialog').close()
    list.append(jump)
  }
  return list
}

function findTrack(track,more) {
  const picked=el('div','picked')
  picked.dataset.player=track.player
  picked.append(el('b',track.title.length>9?'wide-name':'',track.player+'P  '+track.title))
  const links=el('div','search-links')
  for (const {label,href} of searches(track.title)) {
    const a=el('a','',label)
    a.append(el('span','search-verb','에서 찾기'))
    a.setAttribute('aria-label',track.title+', '+label+'에서 찾기, 새 탭')
    a.href=href
    a.target='_blank'
    a.rel='noopener noreferrer'
    a.append(symbol('eject'))
    links.append(a)
  }
  if (more) {
    const option=el('button','more-players','전체 '+more.count+'곳')
    option.type='button'
    option.setAttribute('aria-label',track.title+', 추천 앱 '+more.count+'곳에서 찾기')
    option.setAttribute('aria-haspopup','dialog')
    option.onclick=more.open
    option.append(symbol('next'))
    links.append(option)
    links.classList.add('multi')
  }
  picked.append(links)
  return picked
}

function trackList(duo,update) {
  const list=el('section','playlist')
  const fill=()=>{
    list.replaceChildren()
    if (duo.erasePending) {
      const note=el('p','duet-unsaved','이 화면에서만 뺐어요. 새로고침하면 뺀 곡이 다시 보일 수 있어요.')
      note.setAttribute('role','alert')
      const retry=el('button','soft','바뀐 선곡표 다시 저장')
      retry.type='button'
      retry.onclick=()=>{
        if (!duo.retryErase()) {
          note.textContent='아직 저장할 수 없어요. 새로고침하면 뺀 곡이 다시 보일 수 있어요.'
          return
        }
        update()
        fill()
        const saved=el('p','explain','바뀐 선곡표를 저장했어요.')
        saved.setAttribute('role','status')
        list.prepend(saved)
        list.querySelector('button').focus()
      }
      list.append(note,retry)
    }
    if (duo.canReturn) list.append(button('직전 결과와 합주로 돌아가기','previous-duet','replay','soft'),
      el('p','explain','새 대결의 첫 수를 두거나 곡을 빼기 전까지 돌아갈 수 있어요.'))
    if (!duo.tracks.length && !duo.erasePending) list.append(el('h3','','아직 고른 곡이 없어요'),
      el('p','','대결에서 이긴 사람이 다음 곡을 담아요. 비기면 한 곡씩!'))
    for(const [i,track] of duo.tracks.entries()) {
      const row=el('div','track-item')
      const erase=el('button','erase','빼기')
      erase.dataset.erase=i
      erase.setAttribute('aria-label',track.title+' 빼기')
      erase.onclick=()=>{
        if (duo.erase(i)) {
          update()
          fill()
          const options=list.querySelectorAll('.erase')
          const next=options[Math.min(i,options.length-1)] || list.querySelector('button')
          next.focus({preventScroll:true})
        }
      }
      row.append(findTrack(track),erase)
      list.append(row)
    }
    const keep=duo.erasePending?'':duo.temporary?'기록을 저장할 수 없어요. 새로고침하거나 이 화면을 나가면 최근 선택이 사라져요.':
      '이 탭에 두 판 대결의 최근 30곡과 이번 선곡을 보관해요.'
    list.append(el('p','explain',keep+' 검색은 직접 누른 사이트에서 열려요.'),
      button('돌아가기','dismiss','','primary'))
  }
  fill()
  return list
}

function listenLabel(player,text,icon,active) {
  const title=el('span','',text)
  if (!active) title.append(el('small','','한 수에 한 박'))
  player.replaceChildren(symbol(icon),title)
  player.setAttribute('aria-pressed',String(active))
}

function recordingStrip(duo) {
  const notes=scoreNotes(duo.match,duo.paths)
  const strip=el('div','listen-board')
  const beats=el('div','score-beats')
  beats.setAttribute('aria-hidden','true')
  for (const moves of notes.parts) {
    const track=el('span')
    for (const chord of moves) {
      const beat=el('i')
      beat.dataset.height=Math.max(...chord.map(n=>n.rank))
      track.append(beat)
    }
    beats.append(track)
  }
  const listen=button('','listen','','listen')
  listenLabel(listen,'우리 합주 듣기','play',false)
  const save=button('WAV 저장','wav','download','save-clip')
  const share=button('합주 링크','mix','','mix-link')
  share.setAttribute('aria-haspopup','dialog')
  share.prepend(beats)
  strip.append(listen,share,save)
  return strip
}

function outcome(board,duo,picker,hasQuick) {
  const {winner,taps,rounds}=duo.result
  const box=el('section','duet-result')
  const intro=el('div','result-title')
  intro.append(mascot(winner||duo.remaining?.[0]||1),el('h2','',winner?winner+'P가 선곡할 차례!':'비겼어! 한 곡씩'))
  const line=el('div','score-line')
  for (const [i,n] of taps.entries()) {
    const b=el('b',winner===i+1?'won':'')
    const breakdown=el('span','addends',rounds[i].join('+')+'=')
    b.append(label(i+1),el('span','',(i+1)+'P'),breakdown,el('strong','',n+'번'))
    line.append(b)
  }
  const panel=el('div','pick-song')
  if (duo.temporary) {
    const warning=el('p','duet-unsaved',duo.erasePending?'저장 실패! 뺀 곡이 다시 보일 수 있어요. 선곡표에서 다시 저장해 주세요.':'저장 실패! 새로고침하면 최근 기록이 사라져요.')
    warning.setAttribute('role','alert')
    panel.append(warning)
  }
  const who=duo.remaining?.[0]
  if (who) {
    const input=el('input')
    input.id='song'
    input.type='text'
    input.maxLength=80
    input.placeholder='가수나 곡 제목'
    input.autocomplete='off'
    input.enterKeyHint='done'
    const picked=duo.currentTracks[0]
    const turn=el('div','pick-turn')
    const title=el('label','',who+'P'+(picked?' 차례':'가 고를 곡'))
    title.htmlFor='song'
    title.prepend(label(who))
    turn.append(title)
    if (picked) {
      const prior=el('span','prior-song',picked.player+'P  '+picked.title)
      prior.title=prior.textContent
      turn.append(prior)
    }
    const controls=el('div','pick-controls')
    const save=button('담기','record','note','primary')
    input.onkeydown=e=>{
      if (!e.isComposing && e.key==='Enter') { e.preventDefault(); save.click() }
    }
    controls.append(input,save)
    const note=el('p','track-note',!winner&&hasQuick?'두 곡을 담고 한 수 승부로 순서를 정해요.':(!winner&&!picked?'두 곡을 담고':'곡을 담고')+' 검색할 앱을 골라요.')
    note.id='pick-note'
    input.setAttribute('aria-describedby',note.id)
    panel.append(turn,controls,note)
  } else if (duo.album) {
    box.classList.add('album')
    intro.querySelector('h2').textContent='둘이 만든 합주'
    panel.append(el('p','album-note',(winner?winner+'P 승리':'무승부')+'! 두 사람의 연주를 차례로 듣고 함께 들어요.'))
  } else {
    const music=board.questions.find(q=>q.topic==='music')
    for (const track of duo.currentTracks) {
      const services=destinations(music,track.title)
      const more=services.some(s=>s.label!=='YouTube' && s.label!=='멜론')
      panel.append(findTrack(track,more?{count:services.length,open:()=>picker(track,services)}:null))
    }
  }
  const compare=el('div','song-proof')
  const routes=duo.match.boards.map(firstMoves)
  const difference=openingChange(duo.match,routes)
  const flip=duo.match.kind==='flip'
  const split=duo.match.kind==='partial'
  const pair=flip ? duo.match.boards.map(l=>l.rows[duo.match.changed]) : []
  const sameFirst=flip && pair.every(r=>r.stops.length===3) && alternatives({lines:pair}).apart
  const title=sameFirst?'1위만 같아요  ':flip ? '최선의 첫 수  ' : split ? '최선의 첫 수 '+routes.map((r,i)=>r.filter(o=>o.moves===duo.match.boards[i].par).length+'개').join(' → ')+'  ' : ''
  const choice=flip ? routes.map(r=>r[0].item.name+' 먼저').join(' → ') :
    split ? difference.name+'부터 '+difference.moves.join('번 → ')+'번' :
    '두 판 모두 최소 '+duo.match.boards[0].par+'번'
  const explain=flip ? difference.name+'부터 '+difference.moves.join('번 → ')+'번, 왜?' : '첫 수별 최소 횟수 비교'
  const answer=el('a','',lineSummary(board,duo.match))
  answer.href=source(board,duo.level.topic)
  answer.rel='noopener noreferrer'
  answer.target='_blank'
  answer.setAttribute('aria-description','GenRank.com에서 추천 원문을 새 탭으로 열기')
  answer.append(' 원문',symbol('eject'))
  const heading=el('p','',title)
  heading.append(answer)
  const turn=practiceTurn(duo.match,duo.paths)
  const tryAgain=turn?turnName(turn)+'부터 다시 두기':explain
  const open=button(tryAgain,'proof','next','open-proof')
  open.setAttribute('aria-haspopup','dialog')
  const unique=flip && routes.every(r=>r[0].moves<r[1].moves)
  const first=unique && routes.map(r=>r[0].item.name).join(' → ')
  const clue=first && first.length<=24?'최선의 첫 수는 '+first:
    turn?turn.record+'번 걸린 판을 '+turn.level.par+'번에?':choice
  compare.append(heading,el('strong','',clue),open)
  const actions=el('div','duet-actions')
  if (duo.album) actions.append(button('혼자 7판','solo','star'),button('내 선곡전','duet','note'))
  else actions.append(trackButton(duo.tracks.length),button('한 판 더','round','replay'))
  box.append(intro,line,panel,recordingStrip(duo),compare,actions)
  return box
}

function chooseMatch(board,book,duo,syncSource,onStart) {
  const body=el('div','match-picker')
  const topics=new Set(book.games.map(g=>g.a.topic))
  const active=duo.phase!=='done' && (duo.stage||duo.state.path.length)
  body.append(el('p','',topics.size+'가지 주제, AI 조합 '+book.games.length+'쌍이에요. 최소 횟수가 같은 두 판을 번갈아 풀어요.'))
  if (book.variety<book.games.length) body.append(el('p','variety','줄의 위치와 AI 이름을 빼면 '+book.variety+'가지 배열이에요.'))
  const field=(name,id)=>{
    const label=el('label','',name)
    const select=el('select')
    select.id=id
    label.append(select)
    body.append(label)
    return select
  }
  const topic=field('어떤 AI 추천으로 겨룰까요?','duet-topic')
  for (const key of topics) topic.add(new Option(topicsKO[key],key))
  topic.value=duo.match.boards[0].topic
  const variant=field('바꿔 볼 한 줄과 판 크기','duet-variant')
  const preview=el('div','preview-duel')
  preview.setAttribute('aria-live','polite')
  body.append(preview)
  if (active) body.append(el('p','match-warning','시작하면 지금 누른 기록은 지워져요. 담아 둔 곡은 남아요.'))
  const start=button('이 두 판으로 시작','match','next','primary')
  start.onclick=()=>onStart(Number(variant.value))
  body.append(start)
  const date=document.body.dataset.encore
  if (date && (!location.hash || location.hash==='#duel')) {
    const open=el('a','encore-link',date.replaceAll('-','.')+' 앙코르 대결 열기')
    open.href='#encore-'+date
    body.append(open)
  }
  function check() {
    const q=board.questions.find(q=>q.topic===topic.value)
    const selected=matchup(book,Number(variant.value))
    const rows=selected.boards[0].rows
    const rank=changedRank(selected)
    const description=!rank?'똑같은 판의 좌우를 바꿔요.':
      rank===1?'AI 하나가 달라져 첫 추천도 달라요.':(rank-1)+'위까지 같고 '+rank+'위가 달라요.'
    preview.replaceChildren(el('b','','두 판 모두 최소 '+selected.boards[0].par+'번'),el('p','',description),
      el('p','','첫 판의 맨 아래  '+rows.map(r=>r.stops[0].name).join(' / ')))
    if (selected.changed>=0) {
      const kept=rows.filter((r,i)=>i!==selected.changed)
      preview.append(el('p','','그대로인 '+(kept.length===2?'두':'세')+' 줄  '+kept.map(r=>artist(board,r)).join(' / ')))
    }
    const link=el('a','insights-link',q.question+' 원문')
    link.href=source(board,q.topic)
    link.target='_blank'
    link.rel='noopener noreferrer'
    preview.append(link)
    syncSource(link.href)
  }
  function refresh() {
    variant.replaceChildren()
    let count=0
    for (const [index,{a}] of book.games.entries()) if (a.topic===topic.value) {
      const match=matchup(book,index)
      const change=lineSummary(board,match)
      const kept=match.boards[0].rows.filter((r,i)=>i!==match.changed)
      const size=a.rows.length+'×'+a.rows[0].stops.length
      const names=kept.map(r=>artist(board,r)).join(' / ')
      variant.add(new Option(++count+'. '+change+' ('+size+')  '+names,String(index),false,index===duo.index))
    }
    check()
  }
  topic.onchange=refresh
  variant.onchange=check
  refresh()
  return body
}

export function duetGame({board,book,onBoard,main,sheet,dialog,nudge,burst,footer,syncSource,article,encore,mix,pairs}) {
  const duo=mix ? replayMix(book,mix) : session(book,(encore?'encore:':'')+board.reference)
  if (!duo) return null
  let view,lock=0,timer=0,clip,playing,frame=0
  const quick=pairs && !mix ? bluffDeck(book) : []
  // A dated encore keeps its own progress, but shares the same puzzle.
  // Don't reveal either route until both players have finished.
  const other=quick.length && board.reference===document.body.dataset.recording ?
    session(book,(encore?'':'encore:')+board.reference) : null
  const underway=game=>game && game.phase!=='done' && (game.stage>0 || game.state.path.length>0)
  const locked=()=>quick.length>0 && !!(underway(duo) || underway(other))
  let activeSong,hand
  function openPairs(track) {
    if (!pairs) return
    playing?.stop()
    const songs=duo.currentTracks||[]
    const pick=track||songs.find(t=>t.player===activeSong)||songs[0]
    dialog('우리 앱, 둘 다 뜰까?',pairs.launch(pick,songs,player=>{activeSong=player}))
    syncSource(pairs.origin)
  }
  function picker(track,services) {
    playing?.stop()
    dialog('어디서 찾을까요?',choosePlayer(board,track,services,pairs?openPairs:null))
    syncSource(source(board,'music'))
  }
  function recording() {
    return clip??=synthesize(scoreNotes(duo.match,duo.paths))
  }
  function listen() {
    if (playing) return playing.stop()
    const player=main.querySelector('.listen')
    const strokes=[...main.querySelectorAll('.score-beats span')]
    const audio=recording()
    const update=(text,icon,active)=>listenLabel(player,text,icon,active)
    const reset=()=>{
      playing=null
      cancelAnimationFrame(frame)
      strokes.forEach(s=>s.querySelector('.playing')?.classList.remove('playing'))
      update('우리 합주 듣기','play',false)
    }
    playing=playRecording(audio,reset)
    if (!playing) {
      update('재생 다시 시도','play',false)
      nudge('이 브라우저에서 바로 듣지 못했어요. WAV 파일로 저장할 수 있어요.')
      return
    }
    let last=-1
    const tick=()=>{
      if (!playing) return
      const beat=Math.floor(playing.elapsed()*audio.rate/audio.stride)
      if (beat!==last) {
        const part=Math.floor(beat/audio.beats)
        if (part!==Math.floor(last/audio.beats)) {
          update(['1P 연주 중','2P 연주 중','둘이 합주 중'][part]||'마치는 중','stop',true)
        }
        strokes.forEach((row,p)=>{
          row.querySelector('.playing')?.classList.remove('playing')
          if (p===part||part===2) row.children[beat%audio.beats]?.classList.add('playing')
        })
        last=beat
      }
      frame=requestAnimationFrame(tick)
    }
    tick()
  }
  const level=()=>duo.level
  function offerQuick() {
    if (!quick.length || !view || duo.stage) return
    const goal=view.root.querySelector('.goal')
    goal.querySelector('[data-action="bluff"]')?.remove()
    const later=locked()
    const offer=button('한 수 승부','bluff','',later?'quick-later':'quick-open')
    offer.setAttribute('aria-haspopup','dialog')
    offer.append(el('small','',later?'전환 안내':'한 번씩 선택'))
    offer.title=later?'지금 대결을 이어 가거나 그만두고 전환해요.':'첫 수를 숨기면 친구가 AI 한 줄을 골라요.'
    goal.append(offer)
  }
  function show(focus=true) {
    playing?.stop()
    clearTimeout(timer)
    burst.clear()
    lock=0
    main.inert=false
    setStage(duo.player-1)
    const phase=duo.phase
    if (phase==='play') {
      const tracks=duo.tracks.length
      view=duelStage(board,duo.match,duo.player,tracks,duo.stage,!!tracks || duo.canReturn || duo.temporary)
      if (encore) {
        const home=button('기본 대결로','duet','replay')
        view.root.querySelector('[data-action=solo]').replaceWith(home)
      }
      if (pairs && !duo.stage) {
        const controls=view.root.querySelector('.controls')
        const pair=button('짝 맞히기','pairs','','pair-open')
        pair.firstElementChild.prepend(el('span','pair-kind','앱 '))
        pair.setAttribute('aria-haspopup','dialog')
        pair.setAttribute('aria-label','앱 짝 맞히기, 우리 앱 둘 다 뜰까?')
        controls.classList.add('with-pairs')
        controls.children[0].after(pair)
      }
      offerQuick()
      view.update(duo.state,false,duo.temporary)
      main.replaceChildren(view.root)
      if (!duo.state.removed) onBoard?.(board,level())
    } else {
      view=null
      main.replaceChildren(phase==='pass'?passScreen(duo):outcome(board,duo,picker,quick.length && !locked()))
    }
    if (phase==='done' && pairs) {
      const group=el('div','result-extras')
      const action=button('앱 짝 맞히기','pairs','','pair-result')
      action.setAttribute('aria-haspopup','dialog')
      action.prepend(el('b','',pairs.deck.total+'쌍'))
      group.append(action)
      // A finished duel can only open the decider for its own two songs.
      if (quick.length && !locked() && duo.currentTracks.length===2) {
        const name=duo.firstTrack ? duo.firstTrack+'P 먼저, 순서 다시 정하기' : '두 곡 순서 정하기'
        const play=button(name,'bluff','','bluff-result')
        if (duo.firstTrack) play.onclick=()=>{hand=null}
        play.setAttribute('aria-haspopup','dialog')
        group.append(play)
      }
      const picked=main.querySelector('.pick-song')
      if (picked.querySelector('.picked+.picked')) picked.after(group)
      else main.querySelector('.duet-result').append(group)
    }
    footer()
    article(duo.match,book,phase==='done')
    if (focus) {
      window.scrollTo(0,0)
      main.focus({preventScroll:true})
      nudge((phase==='play'?duo.player+'P 차례. ':'')+main.querySelector('h2').textContent)
    }
  }
  // A double tap on the handoff button can otherwise enter the other
  // player's first move at the same coordinates on the new board.
  function startTurn() {
    show()
    const stage=view.root
    stage.inert=true
    stage.setAttribute('aria-disabled','true')
    lock=performance.now()+420
    timer=setTimeout(()=>{
      stage.inert=false
      stage.removeAttribute('aria-disabled')
    },420)
    ring('start')
  }
  function tap(col) {
    if (!view || performance.now()<lock) return
    const turn=duo.tap(col)
    if (!turn) return
    const {step,state}=turn
    lock=performance.now()+135
    const size=step.lanes.length
    view.pop(step,burst)
    step.ranks.forEach((rank,i)=>ring('hit',i+1,size,rank))
    if (size>1) ring('clear',size,size)
    view.update(state,true,duo.temporary)
    if (!duo.stage && state.path.length===1) {
      hand=null
      if (quick.length) { offerQuick(); footer() }
    }
    if (!duo.temporary && state.path.length===1 && !duo.stage && duo.phase==='play') {
      const name=[...step.item.name].length<=10?step.item.name+' ':''
      view.root.querySelector('.occasion').textContent=name+size+'개 팡! 한 수에 한 박!'
    }
    nudge(step.item.name+' '+size+'개. '+(level().total-state.removed)+'개 남음')
    if (duo.phase!=='play') {
      timer=setTimeout(()=>{
        show()
        ring(duo.phase==='done'?'fever':'clear')
        if (duo.phase==='done') burst(main.querySelector('.dj'),1,true)
      },480)
    }
  }
  const actions={
    pairs(){openPairs()},
    bluff(){
      if (!quick.length) return
      if (locked()) {
        const swap=underway(duo) && !underway(other) && duo.phase==='play' && duo.stage===0 && !duo.temporary
        const note=el('p','explain',swap ?
          '한 수 승부에는 풀이가 나와요. 전환하면 지금 대결의 기록은 지워지고, 선곡표는 남아요.' :
          '첫 수의 풀이가 나와서 두 사람의 대결이 끝나야 열려요.')
        const resume=button('대결 이어 하기','dismiss','next','primary')
        resume.onclick=()=>{
          sheet.close()
          if (underway(duo)) main.focus({preventScroll:true})
          else location.hash=encore?'#duel':'#encore-'+board.week
        }
        if (swap) {
          const change=el('button','quick-switch','대결 그만두고 한 수 승부')
          change.onclick=()=>{
            if (!duo.leave()) {
              note.textContent='기록을 지울 수 없어요. 지금 대결을 마쳐 주세요.'
              change.remove()
              return
            }
            hand=null
            show(false)
            actions.bluff()
          }
          dialog('대결을 바꿀까요?',note,resume,change)
        } else dialog('대결을 먼저 마쳐요',note,resume)
        return
      }
      playing?.stop()
      const songs=duo.currentTracks
      const key=JSON.stringify([...songs].sort((a,b)=>a.player-b.player))
      if (!hand || hand.index!==duo.index || hand.songs!==key) {
        const onOrder=player=>{
          if (!duo.orderTracks(player)) return
          activeSong=player
          show(false)
          syncSource(pairs.origin)
          return !duo.temporary
        }
        hand={index:duo.index,songs:key,
          view:bluffView(board,quick,pairs.group,pairs.before,songs,onOrder)}
      }
      dialog(songs.length===2?'어느 곡부터 들을까?':'한 수 승부',hand.view)
      syncSource(pairs.origin)
    },
    pickmatch(){
      playing?.stop()
      dialog('대결 고르기',chooseMatch(board,book,duo,syncSource,index=>{
        if (!duo.next(index)) return
        activeSong=hand=null
        sheet.close()
        clip=null
        startTurn()
      }))
    },
    listen,
    mix(){
      if (!duo.result) return
      const url=new URL(location.pathname,location.origin)
      url.hash=mixHash(board,duo,document.body.dataset.recording)
      const body=el('div','mix-sheet')
      const note=el('p','','두 사람이 누른 순서와 결과만 열려요. 고른 곡과 선곡표는 담지 않아요.')
      const field=el('input')
      field.id='mix-url'
      field.value=url.href
      field.readOnly=true
      field.setAttribute('aria-label','우리 합주 주소')
      field.onclick=()=>field.select()
      const copy=button('링크 복사','copy-mix','','primary')
      const message=el('p','explain',board.reference===document.body.dataset.recording?
        '이날의 앙코르 판으로 다시 들어요.':'이 판을 보관하는 동안 열려요. 오래 간직하려면 WAV로 저장하세요.')
      message.setAttribute('role','status')
      copy.onclick=async()=>{
        try {
          await navigator.clipboard.writeText(url.href)
          message.textContent='합주 링크를 복사했어요.'
        } catch {
          field.focus()
          field.select()
          message.textContent='주소를 길게 눌러 직접 복사해 주세요.'
        }
      }
      const actions=el('div','mix-actions')
      if (typeof navigator.share==='function') {
        const send=button('친구에게 합주 보내기','share-mix','','primary')
        send.onclick=async()=>{
          send.disabled=true
          try {
            await navigator.share({title:'줄줄팡! 우리 합주',url:url.href})
            message.textContent='합주 링크를 공유했어요.'
          } catch (error) {
            if (error.name!=='AbortError') message.textContent='공유 창을 열지 못했어요. 링크 복사를 눌러 주세요.'
          } finally {send.disabled=false}
        }
        copy.className='soft'
        actions.append(send)
      }
      actions.append(copy)
      body.append(note,field,actions,message)
      dialog('우리 합주 링크',body)
    },
    wav(){
      const a=el('a')
      const blob=new Blob([encodeWav(recording())],{type:'audio/wav'})
      const url=URL.createObjectURL(blob)
      a.href=url
      a.download='줄줄팡-'+board.week+'-'+(duo.index+1)+'.wav'
      document.body.append(a)
      a.click()
      a.remove()
      setTimeout(()=>URL.revokeObjectURL(url),60000)
    },
    pass(){if (duo.pass()) startTurn()},
    'previous-duet'(){
      if (!duo.back()) return
      sheet.close()
      clip=null
      show()
      window.scrollTo(0,0)
    },
    round(){duo.next();clip=activeSong=hand=null;startTurn()},
    tracks(){dialog('두 사람의 선곡표',trackList(duo,()=>show(false)))},
    proof(){
      if (duo.phase!=='done') return
      const proof=proofView(board,duo,book)
      const part=proof.querySelector('.practice')
      dialog(part?part.dataset.round+' 연습과 풀이':'첫 수를 바꿔 보면',proof)
      const modal=proof.closest('dialog')
      const shortcuts=new AbortController()
      if (part) modal.addEventListener('keydown',e=>{
        if (e.repeat || e.isComposing || e.altKey || e.ctrlKey || e.metaKey || !/^[1-4]$/.test(e.key)) return
        const target=part.querySelector('[data-try="'+(Number(e.key)-1)+'"]:enabled')
        if (!target || !target.offsetHeight) return
        const rect=target.getBoundingClientRect()
        if (!target.contains(document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2))) return
        e.preventDefault()
        target.click()
      },{signal:shortcuts.signal})
      modal.addEventListener('close',()=>{shortcuts.abort();proof.remove()},{once:true})
    },
    lines(){dialog('이 판의 AI 추천',answerLines(board,level(),duo.stage?duo.match.changed:-1))},
    record(){
      const input=main.querySelector('#song')
      if (!input) return
      const player=duo.remaining[0]
      if (duo.record(input.value)) {
        hand=null
        const name=input.value.trim()
        show()
        nudge('선곡표에 '+name+' 담았어요.')
        ring('tap')
        main.querySelector('.picked[data-player="'+player+'"] a, #song')?.focus({preventScroll:true})
      } else {
        const error='가수나 곡 제목을 입력해 주세요.'
        main.querySelector('.track-note').textContent=error
        input.setAttribute('aria-invalid','true')
        input.focus()
        nudge(error)
      }
    }
  }
  return {show,tap,actions,level,quick:!!quick.length,get quickLocked(){return locked()},album:!!duo.album,stop(){clearTimeout(timer);playing?.stop()},
    idle:()=>duo.phase==='play' && !duo.stage && !duo.state.path.length,
    guide:()=>[el('h3','','스피커 하나, 친구 둘. 다음 곡은 누가?'),
      el('p','',prompt),el('p','','한 줄은 각 AI의 답변에 나온 순서예요. 맨 아래가 1위예요. '+rule),
      el('p','','한 판씩 푼 뒤 판을 바꿔 한 번 더! 두 사람 모두 같은 두 판을 풀어요. 힌트나 무르기 없이 누른 횟수를 더해요. 숫자 키 1~4로도 눌러요.'),
      el('p','','끝나면 둘이 누른 순서가 합주가 돼요. 한 번에 한 박, 추천 1위부터 레, 미, 파샵, 라예요. 같이 터진 젤리는 동시에 울려요. 담은 노래는 녹음하지 않아요.'),
      el('p','','비기면 한 곡씩 담아요. 매주 월요일 새 측정이 준비되면 다음 대결이 열려요.'),
      button('혼자 7판 풀기','solo','star')]}
}
