import {el, skins, source, stageView, symbol} from './view.mjs'
import {jelly} from './art.mjs'
import {serviceName} from './insights.mjs'
import {destinations} from './players.mjs'
import {initial, play} from './game.mjs'
import {lostTurn, searches, trackName} from './duet.mjs'
import {majority, majorityNote, showdown} from './bluff.mjs'

function control(name,css,run) {
  const b=el('button',css,name)
  b.type='button'
  b.onclick=run
  return b
}
function external(name,href) {
  const link=el('a','',name)
  link.target='_blank'
  link.rel='noopener noreferrer'
  link.href=href
  link.append(symbol('eject'))
  return link
}

function findSong(q,item,winner,tracks) {
  const panel=el('div','bluff-song')
  const links=title=>{
    const possible=destinations(q,title)
    const place=possible.find(s=>s.item.id===item.id)
    const box=el('div','bluff-links')
    for (const dest of place?[place]:searches(title)) {
      const a=external(dest.label+'에서 찾기',dest.href)
      a.setAttribute('aria-label',title+', '+dest.label+'에서 찾기, 새 탭')
      box.append(a)
    }
    return box
  }
  if (tracks.length===2) {
    for (const track of tracks) if (track.player===winner) {
      panel.append(el('b','',track.player+'P 먼저  '+track.title),links(track.title))
    }
    for (const track of tracks) if (track.player!==winner) {
      panel.append(el('b','',track.player+'P 다음  '+track.title),links(track.title))
    }
  } else {
    const label=el('label','',winner+'P가 검색할 곡')
    const input=el('input')
    input.maxLength=80
    input.autocomplete='off'
    input.placeholder='가수나 곡 제목'
    label.append(input)
    const out=el('div','bluff-search')
    out.setAttribute('aria-live','polite')
    input.oninput=()=>{
      const title=trackName(input.value)
      if (title) out.replaceChildren(links(title))
      else out.textContent=input.value?'가수나 제목을 다시 적어 주세요.':'검색을 눌러야 곡명이 전달돼요.'
    }
    input.oninput()
    panel.append(label,out,el('p','bluff-search','여기서는 검색만 해요. 선곡표에는 두 판 대결에서 담은 곡이 남아요.'))
  }
  return panel
}

// Replay both actual boards. Only a complete shortest route opens the other
// board. The exercise has no write access to the score, playlist or secret.
function challenge(board,card,line,player,artist,colors,back) {
  const box=el('div','practice bluff-practice')
  const lead=el('div','practice-info')
  const title=el('h3')
  const hint=el('p')
  const tally=el('strong','practice-progress')
  tally.setAttribute('role','status')
  lead.append(title,hint,tally)
  const buttons=el('div','practice-buttons')
  const undo=control('처음부터','practice-reset',()=>start(side))
  const exit=control('승부로 돌아가기','practice-skip',back)
  buttons.append(undo,exit)
  let side=line, firstName
  function start(i) {
    side=i
    const level=card.boards[i]
    const view=stageView(level,board,0,null,'duet',{score:0},[],colors)
    const name=artist(level.rows[card.changed])
    const target=level.par
    const second=i!==line
    title.textContent=player+'P, '+name+' 판 도전!'
    hint.textContent=second?'한 줄만 바뀌었어요. 같은 첫 수로 될까요?':'맨 아래부터 터뜨려요. 선곡 순서는 그대로!'
    const played=[]
    let state=initial(level),next=0
    const draw=()=>{
      view.update(state,'',-1,!!state.path.length)
      tally.textContent=state.path.length+'번 누름 / 목표 '+target+'번'
    }
    const finish=()=>{
      const panel=el('div','practice-end')
      const miss=lostTurn(level,state.path)
      const first=level.rows[state.path[0]].stops[0].name
      const success=state.path.length===target
      const heading=success?(second?'두 판 모두 성공!':target+'번에 따라잡았어요!'):state.path.length+'번, 다시 해 볼까요?'
      hint.textContent=level.total+'개를 모두 비웠어요. 선곡 순서는 그대로!'
      const steps=el('ol','bluff-route')
      steps.setAttribute('aria-label','내가 누른 순서')
      for (const step of played) {
        const cell=el('li')
        cell.title=step.item.name+' '+step.lanes.length+'개'
        const figure=el('span','bluff-face')
        figure.setAttribute('aria-hidden','true')
        figure.innerHTML=jelly(colors.get(step.item.id))
        cell.append(figure,el('span','sr',step.item.name),el('b','',step.lanes.length+'개'))
        steps.append(cell)
      }
      panel.append(el('strong','',heading),steps)
      if (miss) {
        panel.append(el('p','',(miss.i+1)+'번째에 '+miss.chosen+' 대신 '+miss.alternate+'부터 눌러 보세요.'))
      } else if (!second) {
        firstName=first
        const swap=artist(card.boards[1-i].rows[card.changed])
        const change=control(swap+'로 바꿔 도전','bluff-flip',()=>start(1-i))
        change.disabled=true
        setTimeout(()=>{change.disabled=false},420)
        panel.append(el('p','',name+' 판은 '+first+'부터!'),change)
      } else {
        panel.append(el('p','',artist(card.boards[line].rows[card.changed])+' 판은 '+firstName+'부터, '+name+' 판은 '+first+'부터!'))
      }
      view.machine.replaceWith(panel)
      panel.tabIndex=-1
      panel.focus({preventScroll:true})
    }
    for (const [col,{target}] of view.nodes.entries()) {
      delete target.dataset.col
      target.dataset.practice=col
      target.onclick=e=>{
        if (performance.now()<next) return
        const move=play(level,state,col)
        if (!move) return
        next=performance.now()+135
        played.push(move.step)
        state=move.state
        draw()
        if (state.removed===level.total) return finish()
        hint.textContent=move.step.item.name+' '+move.step.lanes.length+'개 팡! '+(level.total-state.removed)+'개 남았어요.'
        if (!e.detail && target.disabled) view.machine.querySelector('button:enabled')?.focus({preventScroll:true})
      }
    }
    draw()
    box.replaceChildren(lead,view.machine,buttons)
    view.machine.inert=true
    setTimeout(()=>{view.machine.inert=false},420)
    title.tabIndex=-1
    title.focus({preventScroll:true})
  }
  start(line)
  return box
}

// Each handoff removes the previous player's controls and their focus. The
// secret stays in this dialog only and is never part of a URL or saved game.
export function bluffView(board,deck,group,before,tracks,onOrder) {
  const root=el('section','bluff')
  const artist=row=>serviceName(board.services[row.lane],board.services)
  const date=s=>s.replaceAll('-','.')
  let round=0
  function display(...nodes) {
    root.replaceChildren(...nodes)
    const title=root.querySelector('h3')
    title.tabIndex=-1
    title.focus({preventScroll:true})
    const content=root.closest('#content')
    if (content) content.scrollTop=0
  }
  function start() {
    const card=deck[round%deck.length]
    const {boards,changed,choices}=card
    const colors=skins({rows:boards.flatMap(b=>b.rows)})
    const rows=boards.map(b=>b.rows[changed])
    const shared=boards[0].rows.filter((r,i)=>i!==changed)
    // When a fixed row becomes a choice, offer it first. The button
    // position should not itself tell the players which opening wins.
    const prior=deck[round-1]
    const fromFixed=row=>prior?.boards[0].rows.some((r,i)=>i!==prior.changed && r.lane===row.lane)
    const order=fromFixed(rows[1]) && !fromFixed(rows[0])?[1,0]:[0,1]
    const options=order.map(i=>rows[i])
    const promoted=fromFixed(options[0])?artist(options[0]):''
    function face(item) {
      const span=el('span','bluff-face')
      span.setAttribute('aria-hidden','true')
      span.innerHTML=jelly(colors.get(item.id))
      return span
    }
    function rowList(lines) {
      const list=el('div','bluff-lines')
      for (const row of lines) {
        const li=el('p')
        li.append(el('b','',artist(row)),el('span','',row.stops.map(s=>s.name).join(' → ')))
        list.append(li)
      }
      return list
    }
    function reveal(secret,line) {
      const {winner,first,taps,paths}=showdown(card,secret,line)
      const unsaved=tracks.length===2 && !onOrder(winner)
      const title=el('h3','bluff-winner',winner+'P'+(tracks.length===2?' 곡 먼저!':'가 선곡!'))
      const summary=el('div','bluff-summary')
      const row=rows[line],other=rows[1-line]
      const scores=el('div','bluff-scores')
      for (const [i,n] of taps.entries()) {
        const option=paths[i?1-secret:secret]
        const part=el('div',winner===i+1?'winning':'')
        part.append(face(option.item),el('b','',(i+1)+'P  '+option.item.name),el('strong','','최소 '+n+'번'))
        scores.append(part)
      }
      const fast=paths[first]
      const trio=fast.sequence.findIndex(step=>step.lanes.length===3)
      const reason=trio>0 && trio<=2 ?
        fast.sequence.slice(0,trio).map(step=>step.item.name).join(' → ')+' 뒤에 '+fast.sequence[trio].item.name+' 세 개가 만나요!' :
        fast.sequence.slice(0,3).every(step=>step.lanes.length===2) ?
          fast.item.name+'부터 세 번 연속 두 개씩 팡!' : fast.item.name+' '+fast.count+'개부터 누르면 이겨요.'
      summary.append(title)
      if (unsaved) {
        const warning=el('p','duet-unsaved','저장 실패! 새로고침하면 이 순서가 사라져요.')
        warning.setAttribute('role','alert')
        summary.append(warning)
      }
      summary.append(el('p','',artist(row)+' 판은 '+reason),scores,
        el('p','bluff-other',artist(other)+' 판이었다면 '+(3-winner)+'P 승!  '+showdown(card,secret,1-line).taps.join(' 대 ')))
      const proof=el('details','bluff-proof')
      proof.ontoggle=()=>{if (proof.open) proof.scrollIntoView({block:'start'})}
      proof.append(el('summary','','왜 뒤집힐까? 두 판 펼치기'))
      const info=el('div','bluff-evidence')
      info.append(el('p','','같은 두 줄은 그대로예요. 각 줄은 왼쪽부터 1~3위예요.'),rowList(shared))
      for (const i of [line,1-line]) {
        const options=card.routes[i]
        info.append(rowList([rows[i]]))
        const best=options.find(o=>o.moves===boards[i].par)
        const triple=best.sequence.findIndex(s=>s.lanes.length===3)
        if (triple>0) {
          const lead=best.sequence.slice(0,triple).map(s=>s.item.name).join(' → ')
          info.append(el('p','bluff-cause',lead+' 순으로 누르면 '+best.sequence[triple].item.name+' 세 개가 한 번에 만나요.'))
        } else if (best.sequence.slice(0,3).every(s=>s.lanes.length===2)) {
          info.append(el('p','bluff-cause','처음 세 번은 연달아 두 개씩 터뜨릴 수 있어요.'))
        }
        for (const option of options) {
          const best=option.moves===boards[i].par
          const path=el('p',best?'bluff-best':'')
          path.append(el('b','',option.item.name+'부터 최소 '+option.moves+'번'),
            el('span','',option.sequence.map(s=>s.item.name+(s.lanes.length>1?'×'+s.lanes.length:'')).join(' → ')))
          info.append(path)
        }
      }
      info.append(el('p','','맨 아래 같은 이름을 한 번에 터뜨려요. ×는 같이 터지는 개수예요. 첫 수 뒤에는 가장 짧은 길을 골랐어요.'))
      const stats=majority(group.rows)
      if (stats?.split) summary.append(el('p','bluff-rare',
        '1위가 2 대 1인 '+stats.split+'조합 중 '+stats.single+'개는 1개부터가 빨라요.'))
      if (before) {
        const prior=majority(before)
        const old=date(new Date(Date.parse(board.week)-7*86400000).toISOString().slice(0,10))
        if (prior) info.append(el('p','',old+'  '+majorityNote(prior)))
      }
      info.append(el('p','',date(board.week)+'  '+majorityNote(stats)),
        external(group.q.question+' 원문',source(board,'music')))
      const back=control('결과로 돌아가기','bluff-next',()=>{
        proof.open=false
        root.closest('#content').scrollTop=0
        title.focus({preventScroll:true})
      })
      info.append(back)
      proof.append(info)
      const repeat=deck.length===1?'한 번 더':(round+1===deck.length?'처음':'다음')+' '+((round+1)%deck.length+1)+'/'+deck.length
      const next=control(repeat,'bluff-next',()=>{round=(round+1)%deck.length;start()})
      const after=el('div','bluff-after')
      const retry=control((3-winner)+'P, '+fast.moves+'번에 직접 풀기','bluff-try',()=>{
        display(challenge(board,card,line,3-winner,artist,colors,result))
      })
      const actions=el('div','bluff-actions')
      actions.append(retry,next)
      after.append(actions,findSong(group.q,fast.item,winner,tracks))
      function result() {
        // Keep either last tap from selecting another action or leaving the page.
        const links=after.querySelectorAll('a')
        retry.disabled=next.disabled=true
        for (const link of links) link.inert=true
        display(summary,after,proof)
        setTimeout(()=>{
          retry.disabled=next.disabled=false
          for (const link of links) link.inert=false
        },420)
      }
      result()
    }
    function counter(secret) {
      const title=el('h3','',promoted?'2P, 이번엔 어느 줄을 넣을까요?':'2P, 어느 줄을 넣을까요?')
      const pick=el('div','bluff-options bluff-ais')
      for (const i of order) {
        const r=rows[i]
        const b=control('','',()=>reveal(secret,i))
        b.dataset.line=i
        b.append(el('b','',artist(r)),el('span','',r.stops.map(s=>s.name).join(' → ')))
        pick.append(b)
      }
      const intro=el('div','bluff-intro')
      intro.append(title,el('p','','남은 첫 수가 내 몫! 첫 수 뒤는 자동 계산해요. 최소 횟수가 적으면 승리!'),
        el('p','bluff-fixed','고정 두 줄  /  왼쪽부터 1~3위'),rowList(shared))
      // A second tap while passing the phone must not choose the AI.
      for (const b of pick.children) b.disabled=true
      display(intro,pick)
      setTimeout(()=>{for (const b of pick.children) b.disabled=false},420)
    }
    const intro=el('div','bluff-intro')
    intro.append(el('h3','','1P, 첫 수를 몰래 골라요'),
      el('p','','2P는 눈을 감아요. 고르면 바로 폰을 넘겨요.'),
      el('p','bluff-rule','같은 이름은 함께 팡! 첫 수 뒤는 게임이 최단 횟수를 계산해요.'+
        (tracks.length===2?' 더 적게 누른 쪽의 곡부터 들어요.':' 더 적게 누른 쪽이 선곡해요.')))
    const buttons=el('div','bluff-options')
    for (const [i,{item,count}] of choices.entries()) {
      const b=control('','',()=>counter(i))
      b.dataset.secret=i
      b.append(face(item),el('b','',item.name),el('span','',count+'개 먼저 팡!'))
      buttons.append(b)
    }
    const note=el('p','bluff-foot','다른 첫 수는 2P 몫. '+(promoted?
      '아까 고정이던 '+promoted+'도 이번엔 2P의 선택지예요.':
      artist(rows[0])+'와 '+artist(rows[1])+' 중 한 줄만 바뀌어요.'))
    const peek=el('details','bluff-peek')
    peek.append(el('summary','','고정 두 줄과 2P의 선택지 보기'),
      el('p','','고정 두 줄  /  왼쪽부터 1~3위'),rowList(shared),
      el('p','','2P가 넣을 한 줄'),rowList(options))
    peek.ontoggle=()=>{if (peek.open) peek.scrollIntoView({block:'nearest'})}
    for (const b of buttons.children) b.disabled=true
    display(intro,buttons,note,peek)
    setTimeout(()=>{for (const b of buttons.children) b.disabled=false},420)
  }
  start()
  return root
}
