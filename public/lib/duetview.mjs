import { el, button, symbol, stageView, skins, source } from './view.mjs'
import { jelly } from './art.mjs'
import { initial } from './game.mjs'
import { topicsKO } from './levels.mjs'
import { serviceName } from './insights.mjs'
import { firstMoves, searches, session, matchup, alternatives } from './duet.mjs'
import { ring, setStage, playRecording } from './sound.mjs'
import { scoreNotes, synthesize, encodeWav } from './chorus.mjs'

const artist=(board,row)=>serviceName(board.services[row.lane],board.services)
const prompt='친구와 한 판씩, 덜 누른 쪽이 다음 곡을 골라요.'
const rule='맨 아래에서 같은 이름을 한 번에 팡!'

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
export function duelStage(board,match,player=1,trackCount=0) {
  const level=match.boards[player-1]
  const colors=skins({rows:match.boards.flatMap(b=>b.rows)})
  const view=stageView(level,board,0,null,'duet',{score:0},[],colors)
  const {root,title,tip}=view
  root.classList.add('duet')
  root.dataset.player=player
  const playerTag=root.querySelector('.step')
  playerTag.replaceChildren(label(player),player+'P 차례')
  const subject=root.querySelector('.subject')
  subject.dataset.action='lines'
  subject.title='AI별 추천 순서와 측정 원문 보기'
  subject.setAttribute('aria-label',topicsKO[level.topic]+' AI 추천 원문과 순서 보기')
  subject.replaceChildren(topicsKO[level.topic]+' / AI 추천순',symbol('search'))
  const total=root.querySelector('.money')
  total.replaceChildren(symbol('note'),'선곡전')
  const caption=root.querySelector('.occasion')
  const controls=root.querySelector('.controls')
  controls.replaceChildren(button('혼자 7판','solo','star'),trackButton(trackCount))
  if (player===2 && match.changed>=0) {
    view.nodes[match.changed].rail.classList.add('switch-lane')
  }
  function update(state,motion=false) {
    view.update(state,'',-1,motion)
    caption.hidden=false
    if (state.removed===level.total) {
      title.textContent=state.path.length+'번에 다 비웠어!'
      tip.textContent=player===1?'친구에게 폰을 건네주세요.':'다음 곡을 고를 사람은?'
      caption.hidden=true
    } else if (state.path.length) {
      title.replaceChildren(player+'P, ',el('em','',(level.total-state.removed)+'개'),' 남았어!')
      tip.textContent=rule
      caption.textContent=player===1?'한 판이 끝나면 폰을 넘겨요.':'둘 다 비우면 누른 횟수로 승부해요.'
    } else {
      title.replaceChildren(player===1?'다음 곡은 ':'이번엔 ',el('em','',player===1?'누가 틀까?':'2P 차례!'))
      tip.textContent=rule
      caption.textContent=player===1?prompt:match.changed<0 ? '같은 판을 좌우만 바꿨어요.' :
        artist(board,match.boards[0].rows[match.changed])+' 대신 '+artist(board,level.rows[match.changed])+' 한 줄만 바뀌었어요.'
    }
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
  box.append(el('h3','',board.questions.find(q=>q.topic===level.topic).question))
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
  box.append(art,el('h2','','2P에게 폰을 넘겨요'),
    el('p','',same?'같은 줄을 좌우만 바꿨어요.':'AI 한 줄만 바뀌어요.'),
    el('p','','두 판 모두 최소 '+duo.match.boards[0].par+'번. 결과는 끝나고 함께 봐요.'),
    button('2P 시작','pass','next','primary'))
  return box
}

function lineSummary(board,match) {
  if (match.changed<0) return '같은 판, 반대 방향'
  return match.boards.map(l=>artist(board,l.rows[match.changed])).join(' → ')
}

export function proofView(board,duo,counts) {
  const box=el('div','switch-proof')
  const {match,paths}=duo
  const {boards,kind}=match
  const headline=kind==='flip'?'맨 아래는 같은데 최선의 첫 수는 반대!' :
    kind==='partial'?'맨 아래가 같아도 최선의 첫 수가 달라져요' :
    kind==='same'?'한 줄을 바꿔도 첫 수는 그대로!' : '두 판을 처음부터 풀어 보면'
  box.append(el('h3','',headline))
  if (match.changed>=0) box.append(el('p','switch-label',lineSummary(board,match)))
  const proof=boards.map(firstMoves)
  for (const [i,level] of boards.entries()) {
    const block=el('section','move-proof')
    const chosen=level.rows[paths[i][0]].stops[0]
    block.append(el('h3','', (i+1)+'P는 '+chosen.name+'부터 '+paths[i].length+'번'))
    if (match.changed>=0) {
      const old=level.rows[match.changed]
      block.append(el('p','order',artist(board,old)+'의 줄  '+old.stops.map(t=>t.name).join(' → ')))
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
    box.append(panel)
  }
  if (counts.total) {
    box.append(el('p','study-result','이번 주 '+counts.total+'쌍 중 최선의 첫 수가 완전히 뒤집힌 건 '+counts.flip+'쌍.'),
      el('p','explain','전체 질문에서 판 크기와 맨 아래 이름별 개수가 같고, AI 하나만 다르며, 둘 이상을 고를 수 있는 기본판끼리 비교했어요. 최소 횟수를 만드는 첫 이름이 하나도 겹치지 않을 때만 뒤집힌 걸로 세요.'))
  }
  return box
}

function findTrack(track) {
  const picked=el('div','picked')
  picked.append(el('b','',track.player+'P  '+track.title))
  const links=el('div','search-links')
  for (const {label,href} of searches(track.title)) {
    const a=el('a','',label+'에서 찾기')
    a.href=href
    a.target='_blank'
    a.rel='noopener noreferrer'
    a.append(symbol('eject'))
    links.append(a)
  }
  picked.append(links)
  return picked
}

function trackList(duo,update) {
  const list=el('section','playlist')
  const fill=()=>{
    list.replaceChildren()
    if (!duo.tracks.length) list.append(el('h3','','아직 고른 곡이 없어요'),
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
    list.append(el('p','explain','이 탭에서 이전 대결의 최근 30곡과 이번 선곡을 보관해요. 검색은 직접 누른 사이트에서 열려요.'),
      button('돌아가기','dismiss','','primary'))
  }
  fill()
  return list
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
  const listen=button('우리 합주 듣기','listen','play','listen')
  listen.setAttribute('aria-pressed','false')
  const save=button('WAV 저장','wav','download','save-clip')
  strip.append(listen,beats,save)
  return strip
}

function outcome(board,duo) {
  const {winner,taps}=duo.result
  const box=el('section','duet-result')
  const intro=el('div','result-title')
  intro.append(mascot(winner||1),el('h2','',winner?winner+'P가 선곡할 차례!':'비겼어! 한 곡씩 골라요'))
  const line=el('div','score-line')
  for (const [i,n] of taps.entries()) {
    const b=el('b',winner===i+1?'won':'')
    b.append(label(i+1),el('span','',(i+1)+'P'),el('strong','',n+'번'))
    line.append(b)
  }
  const panel=el('div','pick-song')
  const who=duo.remaining[0]
  if (who) {
    const input=el('input')
    input.id='song'
    input.type='text'
    input.maxLength=80
    input.placeholder='가수나 곡 제목'
    input.autocomplete='off'
    input.enterKeyHint='done'
    const title=el('label','',who+'P, 어떤 곡을 들을까요?')
    title.htmlFor='song'
    const controls=el('div','pick-controls')
    const save=button('담기','record','note','primary')
    input.onkeydown=e=>{
      if (!e.isComposing && e.key==='Enter') { e.preventDefault(); save.click() }
    }
    controls.append(input,save)
    panel.append(title,controls,el('p','track-note','선곡표에 담아 멜론이나 YouTube에서 찾아요.'))
  } else panel.append(findTrack(duo.tracks.at(-1)))
  const proof=button(duo.match.kind==='flip'?'왜 최선의 첫 수가 반대일까?':'첫 수별 최소 횟수 비교','proof','next','open-proof')
  const compare=el('div','song-proof')
  const [p1,p2]=duo.match.boards.map(l=>firstMoves(l)[0])
  compare.append(el('p','',(duo.match.kind==='flip'?'최선의 첫 수  ':'')+lineSummary(board,duo.match)),
    el('strong','',duo.match.kind==='flip'?p1.item.name+' 먼저 → '+p2.item.name+' 먼저':
      '두 판 모두 최소 '+duo.match.boards[0].par+'번'),proof)
  const actions=el('div','duet-actions')
  actions.append(trackButton(duo.tracks.length),button('한 판 더','round','replay'))
  box.append(intro,line,recordingStrip(duo),panel,compare,actions)
  return box
}

function chooseMatch(board,book,duo,syncSource,onStart) {
  const body=el('div','match-picker')
  const topics=new Set(book.games.map(g=>g.a.topic))
  const active=duo.phase!=='done' && (duo.player===2||duo.state.path.length)
  body.append(el('p','',topics.size+'가지 주제, '+book.games.length+'쌍의 대결이 있어요. 월요일마다 새 측정을 확인해요.'))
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
  function check() {
    const q=board.questions.find(q=>q.topic===topic.value)
    const selected=matchup(book,Number(variant.value))
    const rows=selected.boards[0].rows
    const description=selected.kind==='repeat'?'똑같은 판의 좌우를 바꿔요.':
      selected.kind==='swap'?'AI 하나가 달라져 첫 추천도 달라요.':'첫 추천은 같고, 2위부터 순서가 달라요.'
    preview.replaceChildren(el('b','','두 판 모두 최소 '+selected.boards[0].par+'번'),el('p','',description),
      el('p','','첫 판의 맨 아래  '+rows.map(r=>r.stops[0].name).join(' / ')))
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
      const change=lineSummary(board,matchup(book,index))
      const size=a.rows.length+'×'+a.rows[0].stops.length
      variant.add(new Option(++count+'. '+change+' ('+size+')',String(index),false,index===duo.index))
    }
    check()
  }
  topic.onchange=refresh
  variant.onchange=check
  refresh()
  return body
}

export function duetGame({board,book,main,sheet,dialog,nudge,burst,footer,syncSource,article}) {
  const duo=session(book,board.reference)
  if (!duo) return null
  let view,lock=0,timer=0,clip,playing,frame=0
  function recording() {
    return clip??=synthesize(scoreNotes(duo.match,duo.paths))
  }
  function listen() {
    if (playing) return playing.stop()
    const player=main.querySelector('.listen')
    const strokes=[...main.querySelectorAll('.score-beats span')]
    const audio=recording()
    const update=(text,icon,active)=>{
      player.replaceChildren(symbol(icon),el('span','',text))
      player.setAttribute('aria-pressed',String(active))
    }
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
  const level=()=>duo.match.boards[duo.player-1]
  function show(focus=true) {
    playing?.stop()
    clearTimeout(timer)
    burst.clear()
    lock=0
    main.inert=false
    setStage(duo.player-1)
    footer()
    const phase=duo.phase
    if (phase==='play') {
      view=duelStage(board,duo.match,duo.player,duo.tracks.length)
      view.update(duo.state)
      main.replaceChildren(view.root)
    } else {
      view=null
      main.replaceChildren(phase==='pass'?passScreen(duo):outcome(board,duo))
    }
    article(duo.match,book.counts)
    if (focus) {
      main.focus({preventScroll:true})
      nudge((phase==='play'?duo.player+'P 차례. ':'')+main.querySelector('h2').textContent)
    }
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
    view.update(state,true)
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
    pickmatch(){
      playing?.stop()
      dialog('이번 주 대결 고르기',chooseMatch(board,book,duo,syncSource,index=>{
        if (!duo.next(index)) return
        sheet.close()
        clip=null
        show()
        ring('start')
      }))
    },
    listen,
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
    pass(){if (duo.pass()) { show(); ring('start') }},
    round(){duo.next();clip=null;show();ring('start')},
    tracks(){dialog('두 사람의 선곡표',trackList(duo,()=>show(false)))},
    proof(){dialog('첫 수를 바꿔 보면',proofView(board,duo,book.counts))},
    lines(){dialog('이 판의 AI 추천',answerLines(board,level(),duo.player===2?duo.match.changed:-1))},
    record(){
      const input=main.querySelector('#song')
      if (!input) return
      if (duo.record(input.value)) {
        const name=input.value.trim()
        show()
        nudge('선곡표에 '+name+' 담았어요.')
        ring('tap')
        main.querySelector('.picked a, #song')?.focus({preventScroll:true})
      } else {
        const error='가수나 곡 제목을 입력해 주세요.'
        main.querySelector('.track-note').textContent=error
        input.setAttribute('aria-invalid','true')
        input.focus()
        nudge(error)
      }
    }
  }
  return {show,tap,actions,level,stop(){clearTimeout(timer);playing?.stop()},
    idle:()=>duo.phase==='play' && duo.player===1 && !duo.state.path.length,
    guide:()=>[el('h3','','스피커 하나, 친구 둘. 다음 곡은 누가?'),
      el('p','',prompt),el('p','','한 줄이 AI 한 곳의 추천이에요. '+rule),
      el('p','','두 판의 최소 횟수는 같아요. 대결에선 힌트나 무르기 없이 누른 횟수만 비교해요. 숫자 키 1~4로도 눌러요.'),
      el('p','','끝나면 둘이 누른 순서가 합주가 돼요. 한 번에 한 박, 추천 1위부터 레, 미, 파샵, 라예요. 같이 터진 젤리는 동시에 울려요. 담은 노래는 녹음하지 않아요.'),
      el('p','','비기면 한 곡씩 담아요. 매주 월요일 새 측정이 준비되면 다음 대결이 열려요.'),
      button('혼자 7판 풀기','solo','star')]}
}
