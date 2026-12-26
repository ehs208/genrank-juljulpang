import { arrange, renderTrioSong, trios, inspectTrio, fixedLength } from './trio.mjs'
import { bandButton, bandName, color, trioPoster } from './trioart.mjs'
import { brand } from './article.mjs'
import { courseHash } from './share.mjs'
import { playRecording, recordingOn } from './sound.mjs'
import { pairQuiz } from './pairview.mjs'
import { mountNeedle } from './needleview.mjs'
import { icon } from './art.mjs'

function previous(group,value) {
  const orders=value?.split('.')
  if (orders?.length!==group.rows.length ||
    !orders.every(s=>s.length===3&&[...s].sort().join('')==='012')) return null
  return group.rows.map((row,i)=>({...row,stops:[...orders[i]].map((k,j)=>({...row.stops[+k],rank:j+1}))}))
}

export function mountTrio(board,pool,rootPath,home,currentWeek,archived=false) {
  let root=document.getElementById('trio')
  let jump=document.querySelector('.mast .trio-open')
  const group=home&&trios(board)[0]
  const savedRoot=archived && root
  const savedDeck=archived && document.getElementById('dig')
  if (savedRoot && group) {
    savedDeck?.remove()
    savedRoot.remove()
    root=null
  }
  const visible=group && (!root || root.dataset.topic===group.topic)
  if (root) root.hidden=!visible
  if (jump) jump.hidden=!visible
  const deck=document.getElementById('dig')
  if (deck) deck.hidden=!visible
  if (!visible) return
  if (!root) {
    const cast=archived?previous(group,document.body.dataset.prelude):null
    const past=cast?new Date(Date.parse(board.week)-7*86400000).toISOString().slice(0,10):''
    document.getElementById('shell').insertAdjacentHTML('afterend',trioPoster(board,group,cast,past))
    root=document.getElementById('trio')
    if (!jump) document.querySelector('.mast .tools').insertAdjacentHTML('afterbegin',bandButton())
    jump=document.querySelector('.mast .trio-open')
  }
  const events=new AbortController()
  const listen=(node,fn)=>node.addEventListener('click',fn,{signal:events.signal})
  const get=s=>root.querySelector(s)
  const rows=group.rows
  const singers=[...root.querySelectorAll('.musician')]
  const bars=[...root.querySelectorAll('.trio-meter i')]
  const keys=[...root.querySelectorAll('[data-voice]')]
  const cue=get('.trio-feedback'),roll=get('.trio-names')
  const picks=keys.map(k=>[...k.querySelectorAll('.pick-name')])
  const official=get('[data-concert]'),mine=get('[data-trio-clip]')
  const swap=get('[data-swap]'),reason=get('.trio-reason')
  const go=get('.trio-go'),clear=get('[data-clear]')
  const club=get('.club'),controls=get('.trio-controls')
  const line=get('.trio-line'),label=get('.concert-label')
  const before=previous(group,root.dataset.before)
  const period=archived?'앙코르':!currentWeek?'지난':before?'두 주':'이번 주'
  const title=period+' 미션'
  get('.trio-current').hidden=!archived
  get('header strong').textContent=title
  jump.querySelector('i').textContent=period+' '
  const hint=title+', AI 세 곳으로 합주하기'+(before?', '+get('[data-concert] span').textContent:'')
  jump.setAttribute('aria-label',hint)
  jump.title=hint
  const summary=get('.concert-bar').dataset.change
  const caption=summary?label.textContent:before?(currentWeek && !archived?'지난주와 이번 주':'두 주를 이어서'):rows.length+'곳의 첫 세 추천'
  const sticker=document.createElement('strong')
  if (summary) {
    sticker.className='two-count'
    for(const text of summary.split('|')) {
      const row=document.createElement('b')
      row.textContent=text
      sticker.append(row)
    }
    jump.append(sticker)
  }
  function result(finished) {
    const showChange=!!(summary && finished)
    jump.classList.toggle('two-weeks',showChange)
    jump.title=showChange?summary.replace('|',', ')+', 두 주 비교하기':hint
    if (showChange) {
      jump.removeAttribute('aria-label')
      jump.setAttribute('aria-description','두 주 비교하기')
    } else {
      jump.setAttribute('aria-label',hint)
      jump.removeAttribute('aria-description')
    }
  }
  const name=lane=>bandName(board,rows.find(r=>r.lane===lane))
  const choices=[]
  let playing,frame
  function stop() { playing?.stop() }
  function order(lines) {
    for (const [i,group] of picks.entries()) for(const [j,item] of group.entries()){
      item.textContent=lines[i].stops[j].name
      item.classList.remove('on-beat')
    }
  }
  function restoreControls() {
    if (controls.previousElementSibling===club) swap.after(controls,line)
  }
  function show() {
    restoreControls()
    const {names,rows:chosen,won,code,better}=inspectTrio(group,choices,archived?[]:pool)
    for (const [i,b] of keys.entries()) {
      b.disabled=false
      const seat=choices.indexOf(rows[i].lane)
      b.setAttribute('aria-pressed',String(seat>=0))
      b.querySelector('.voice-light').textContent=seat<0?'+':seat+1
    }
    singers.forEach((s,i)=>{
      const seat=choices[i]
      s.classList.toggle('vacant',choices.length>0 && seat===undefined)
      s.querySelector('use').setAttribute('href','#j'+(seat===undefined?i:color[seat]))
    })
    bars.forEach((b,i)=>b.classList.toggle('active',i<names.length))
    get('.trio-score').textContent=names.length+'개 / '+group.max+'개'
    root.classList.toggle('trio-won',won)
    const full=choices.length===3
    clear.disabled=!choices.length
    mine.disabled=!full
    go.hidden=!code
    if (code) go.href=rootPath+courseHash(board.reference,code)
    else go.removeAttribute('href')
    const forced=full && !code && fixedLength(chosen)
    get('.trio-route').textContent=!full || code?'':archived?
      '앙코르에서는 그때의 합주를 들어요. 7판은 이번 주 미션에서 시작하세요.':forced?
      '이 셋은 어떤 순서로 눌러도 '+forced+'번이에요. 합주를 듣거나 한 곳을 바꿔 보세요.':
      '이 조합은 합주만 할 수 있어요. 7판을 시작하려면 멤버를 바꿔 보세요.'
    swap.hidden=!better
    if (better) swap.textContent=name(better.out)+' → '+name(better.add)+' 교체하기'
    reason.hidden=!won || !reason.textContent
    roll.replaceChildren()
    const links=!archived && !!document.documentElement.dataset.site && full
    roll.classList.toggle('trio-links',links)
    for (const [i,item] of names.entries()) {
      if (i && !links) roll.append(', ')
      if (!links) roll.append(item.name)
      else {
        const link=document.createElement('a')
        link.href=rootPath+brand(group.q,item).path
        link.textContent=item.name
        link.setAttribute('aria-label',item.name+' 추천 순서 보기')
        roll.append(link)
      }
    }
    line.textContent=''
    if (won) cue.textContent='성공! '+(group.max===group.total?'모든 이름을 모았어요.':'세 줄로 모을 수 있는 최다 기록이에요.')
    else if (better) cue.textContent=names.length+'개 모았어요. 한 곳을 바꾸면 '+better.gain+'개 더 모아요.'
    else if (full) cue.textContent='고른 줄을 눌러 빼고 새 멤버를 넣어 보세요.'
    else cue.textContent=['첫 멤버를 골라요. '+group.choices.length+'가지 중 '+group.wins+'가지가 성공해요.','두 곳을 더 골라요.','마지막 한 곳을 골라요.'][choices.length]
  }
  function play(button) {
    if (playing) { stop(); return }
    const all=button===official
    if (recordingOn()) {
      const status=all?label:line
      status.textContent='먼저 위의 합주를 멈춰 주세요.'
      return
    }
    const section=all?rows:inspectTrio(group,choices).rows
    const plan=arrange(section,all?before:null)
    const clip=renderTrioSong(plan)
    const reset=()=>{
      cancelAnimationFrame(frame)
      playing=null
      order(rows)
      for(const item of [...singers,...keys]) item.classList.remove('sounding')
      button.querySelector('span').textContent=original
      button.querySelector('svg').outerHTML=icon('play')
      button.setAttribute('aria-pressed','false')
      label.textContent=caption
      line.textContent=''
      official.disabled=false
      mine.disabled=choices.length!==3
    }
    const original=button.querySelector('span').textContent
    // The score remains readable beat by beat on devices without Web Audio.
    line.textContent=''
    playing=playRecording(clip,reset)
    const silent=!playing
    if (silent) {
      const start=performance.now()
      playing={elapsed:()=>(performance.now()-start)/1000,stop:reset}
    }
    button.setAttribute('aria-pressed','true')
    button.querySelector('svg').outerHTML=icon('stop')
    button.querySelector('span').textContent=silent?'무음 멈추기':'멈추기'
    if (all) mine.disabled=true
    else official.disabled=true
    const split=plan.indexOf(null)
    let at=-1,atBefore=split>=0
    const tick=()=>{
      if (!playing) return
      const sample=playing.elapsed()*clip.rate
      if (silent && sample>=clip.samples.length) return reset()
      const n=Math.floor(sample/clip.stride)
      if (n!==at) {
        at=n
        const step=plan[n]
        if (split>=0 && n===0) order(before)
        if (split>=0 && n>=split && atBefore) { order(rows); atBefore=false }
        const active=lane=>!!step?.voices.some(v=>v.lane===lane)
        keys.forEach((k,i)=>{
          const voice=step?.voices.find(v=>v.lane===rows[i].lane)
          k.classList.toggle('sounding',!!voice)
          picks[i].forEach((item,j)=>item.classList.toggle('on-beat',voice?.rank===j+1))
        })
        singers.forEach((s,i)=>s.classList.toggle('sounding',all?
          !!step?.voices.some(v=>v.lane%3===i):active(choices[i])))
        const which=split<0?'':n<split?(currentWeek?'지난주 ':'먼저 '):(currentWeek?'이번 주 ':'다음 ')
        const text=step?which+(n>split?n-split:n+1)+'박  '+step.item.name:''
        if (all) label.textContent=text
        else line.textContent=text
      }
      frame=requestAnimationFrame(tick)
    }
    tick()
  }
  document.addEventListener('visibilitychange',()=>{if (document.hidden) stop()},{signal:events.signal})
  listen(official,()=>play(official))
  listen(mine,()=>play(mine))
  listen(clear,()=>{stop();choices.length=0;show()})
  listen(swap,()=>{
    const {better}=inspectTrio(group,choices)
    if (!better) return
    stop()
    choices.splice(0,3,...better.lanes)
    show()
    if (swap.hidden) mine.focus({preventScroll:true})
    get('.trio-controls').scrollIntoView({block:'nearest'})
  })
  for (const back of root.querySelectorAll('[data-jump="game"]')) listen(back,stop)
  document.getElementById('game').addEventListener('pointerdown',stop,{signal:events.signal})
  for (const [i,b] of keys.entries()) listen(b,()=>{
    stop()
    const lane=rows[i].lane
    const at=choices.indexOf(lane)
    if (at>=0) choices.splice(at,1)
    else if (choices.length<3) choices.push(lane)
    else {
      cue.textContent='세 곳을 다 골랐어요. 바꿀 멤버부터 눌러 빼세요.'
      get('.trio-response').scrollIntoView({block:'nearest'})
      return
    }
    show()
    if (choices.length===3) get('.trio-controls').scrollIntoView({block:'nearest'})
  })
  const dig=document.getElementById('dig')
  for (const go of root.querySelectorAll('[data-jump="dig"]')) listen(go,stop)
  const audition=dig?.querySelector('[data-audition]')
  if (audition) listen(audition,()=>{
    stop()
    official.focus({preventScroll:true})
    club.scrollIntoView({block:'start'})
    play(official)
  })
  mountNeedle({root:dig,group,board,before,listen,stop,signal:events.signal,linkTo:!archived && document.documentElement.dataset.site && rootPath,
    lineup(lanes) {
      stop()
      choices.splice(0,3,...lanes)
      show()
      // A performance started from the other puzzle needs the stage and stop button together.
      if (controls.getBoundingClientRect().bottom-club.getBoundingClientRect().top>innerHeight-36) {
        club.after(controls,line)
      }
      mine.focus({preventScroll:true})
      club.scrollIntoView({block:'start'})
      play(mine)
    }})
  official.disabled=false
  label.textContent=caption
  show()
  return {root,result,pairs:pairQuiz(board,group,before),dispose(){
    stop()
    result(false)
    restoreControls()
    sticker.remove()
    events.abort()
    if (savedDeck) {
      if (dig) dig.replaceWith(savedDeck)
      else root.after(savedDeck)
    } else if (archived) dig?.remove()
    if (savedRoot) root.replaceWith(savedRoot)
    else if (archived) {root.remove();jump.remove()}
  }}
}
