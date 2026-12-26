import {icon} from './art.mjs'
import {esc} from './article.mjs'
import {questionPages} from './catalog.mjs'
import {apps} from './ranks.mjs'
import {labelPair} from './tape.mjs'
import {beatDeck,beatRecording,hiddenMoves,lastChange,reordered,weekDelta} from './beat.mjs'
import {playRecording} from './sound.mjs'

const day=iso=>iso.slice(5).replace('-','.')
const ordinal=['첫 박','둘째 박','셋째 박']
const label=n=>n?n+'위':'밖'
const source=weeks=>`<div class="tp-source-line">측정 ${weeks.days.map((d,t)=>d+' v'+esc(weeks.versions[t])).join(' / ')}
  <a class="tp-source" href="${questionPages.music}" rel="noopener noreferrer" target="_blank">출처: GenRank.com ${icon('eject')}</a></div>`
const brief=weeks=>{
  const {total,stable,different}=hiddenMoves(weeks)
  if (different===total) {
    const n=reordered(weeks)
    const why=n==null?'':`AI ${weeks.rows.length}곳이 각각 고른 세 앱은 그대로예요. ${n}곳이 순서만 바꿨어요. `
    return why+`${total}쌍 모두 함께 나온 횟수는 같지만 소리는 달라졌어요.`
  }
  if (different)return `같이 나온 횟수가 같은 ${stable}쌍 중 ${different}쌍은 소리가 바뀌었어요.`
  return '두 주의 추천 순서를 소리로 비교해 보세요.'
}
const launch=()=>`<button type="button" data-tp="ear" class="tp-text">${icon('note')}다른 음 찾기 ${icon('next')}</button>`

export function recentBeat(m) {
  if (!m.suggested || m.gift || m.side.weekly || !m.recent) return ''
  const row=lastChange(m.weeks,m.recent)
  if (!row) return ''
  const notes=row.notes.map((r,i)=>`<span data-take="${i}"><b>${day(m.weeks.days[i])}</b> ${r.map(label).join(' / ')}</span>`)
  return `<div class="tp-again">
    <button type="button" data-tp="again" aria-pressed="false" aria-expanded="false" aria-controls="tp-changed">
      <span>지난번 ${labelPair(m.recent)}</span><strong>${icon('play')}달라진 두 박 듣기</strong>
    </button>
    <div id="tp-changed" hidden>
      <p>${esc(row.ai)} 추천 3위 안<br>${m.recent.map(i=>apps[i].short).join(' / ')} 순서예요.</p>
      <div class="tp-takes">${notes.join('')}</div>
      ${row.notes.flat().includes(0)?'<p>‘밖’은 3위 밖이에요. 둘 다 밖이면 한 박 쉬어요.</p>':''}
      <div class="tp-diff-alert" role="status"></div>
      ${source(m.weeks)}
    </div>
  </div>`
}

export function weekInvitation(m) {
  if (!m.beats || m.gift) return ''
  return `<div class="tp-week-game">
    <p>${m.weeks.days.map(day).join(' / ')} 추천 3위 안. ${brief(m.weeks)}</p>
    ${m.side.weekly && !m.statsResult ? '' : launch()}
  </div>`
}

export function weeklyProof(m) {
  if(!m.side.weekly || !m.weeks)return ''
  const {depth,weeks,pair}=m
  const {rows,hits,changed}=weekDelta(weeks,pair,depth)
  const [a,b]=weeks.days.map(day)
  const number=rows.length
  const sentence=number ? `${depth}위까지 두 주 모두 읽힌 AI ${number}곳에서 같이 나온 답은 ${a}에 ${hits[0]}개, ${b}에 ${hits[1]}개예요. ${changed?'소리가 달라진 곳은 '+changed+'곳이에요.':'소리도 같아요.'}` :
    `두 주 모두 ${depth}위까지 읽힌 AI가 없어요. 범위를 줄여 보세요.`
  const notes=ns=>ns.map(label).join(' / ')
  const name=(row,i)=>!row.changed ? esc(row.ai) :
    `<button type="button" data-tp="difference" data-row="${i}" aria-label="${esc(row.ai)} 두 주 이어 듣기" aria-pressed="false">${icon('play')}${esc(row.ai)}</button>`
  return `<section class="tp-prior">
    <p>${sentence}</p>
    ${number?`<details><summary>${a} / ${b} 순서 비교${changed?'와 듣기':''}</summary>
      <p>${apps[pair[0]].short} / ${apps[pair[1]].short} 순서예요. ‘밖’은 ${depth}위 밖이에요.</p>
      ${changed?' <p>밑줄 친 AI를 누르면 지난주와 이번 주가 차례로 들려요. 두 앱이 모두 밖이면 한 박 쉬어요.</p><div class="tp-diff-alert" role="status"></div>':''}
      <table><thead><tr><th scope="col">AI</th><th scope="col">${a}</th><th scope="col">${b}</th></tr></thead>
      <tbody>${rows.map((r,i)=>`<tr><th scope="row">${name(r,i)}</th><td>${notes(r.notes[0])}</td><td class="${r.changed?'tp-hit':''}">${notes(r.notes[1])}</td></tr>`).join('')}</tbody></table>
      <p>두 주의 측정 방식이 다를 수 있어요. 질문 원문은 최신판으로 열려요.</p>
      ${source(weeks)}
    </details>`:''}
  </section>`
}

function stave(card,visual) {
  return card.weeks.days.map((date,t)=>`<div class="bt-staff">
    <b>${day(date)}</b>
    ${card.slots.map(({notes},i)=>`<div data-bar="${t}${i}" class="bt-bar">
      ${visual?notes[t].map((n,v)=>`<span class="bt-note v${v} n${n}"><span class="sr">${apps[card.pair[v]].short} </span>${label(n)}</span>`).join(''):
        '<span aria-hidden="true" class="bt-pulse"></span><span class="sr">'+ordinal[i]+'</span>'}
    </div>`).join('')}
  </div>`).join('')
}
const outcome=(card,picked)=>{
  const {slots,pair,at,delta}=card
  const row=slots[at]
  const lines=pair.flatMap((app,i)=>{
    const [a,b]=row.notes.map(v=>v[i])
    const rank=n=>n?label(n):'3위 밖'
    return a===b?[]:[apps[app].short+' '+rank(a)+' → '+rank(b)]
  })
  return `<div class="bt-reveal" role="status">
    <h3 tabindex="-1">${picked===at?'정답!':'아쉽다!'} ${ordinal[at]}이 달라요</h3>
    <p>${esc(row.ai)}<br><strong>${lines.join(', ')}</strong></p>
    <p>두 주에 모두 답한 AI ${delta.rows.length}곳 중 ${delta.changed}곳의 소리가 달라졌어요. 그중 한 곳만 문제에 넣었어요.</p>
  </div>`
}

export function openBeat(root,m,close) {
  const deck=beatDeck(m.weeks,m.pair)
  if (!deck.length) return close()
  const pane=root.querySelector('.tp-pane')
  let pos=0,picked=-1,visual=false,recording,raf
  const find=selector=>pane.querySelector(selector)
  const stop=()=>recording?.stop()
  const draw=(focus=false)=>{
    const card=deck[pos], {pair,weeks}=card
    const done=picked>=0
    pane.innerHTML=`<section class="bt-round">
      <header>
        <p class="bt-kicker">다른 음 찾기　${pos+1} / ${deck.length}</p>
        <h2 tabindex="-1" id="tp-title">어느 박의 소리가<br><em>지난주와 달라졌을까?</em></h2>
        <p class="bt-names">${labelPair(pair)}</p>
        <p>AI 한 곳에 한 박, 3위 안을 연주해요. <br>두 주를 듣고 달라진 한 박을 눌러요.</p>
        <button type="button" data-beat="play" class="tp-send">${icon('play')}두 주 이어 듣기 5초</button>
        <button type="button" data-beat="see" class="tp-text" aria-pressed="${visual}"${done?' hidden':''}>${visual?'순위 가리기':'소리 없이 눈으로 풀기'}</button>
        <div class="bt-audio" role="status"></div>
      </header>
      <div class="bt-piece">
        <div class="bt-console">
          <p>높은 음은 ${apps[pair[0]].short}, 낮은 음은 ${apps[pair[1]].short}</p>
          <div class="bt-lines">${stave(card,visual||done)}</div>
          <div class="bt-picks">
            ${ordinal.map((name,i)=>`<button type="button" data-choice="${i}"${done?' disabled':''} class="${done && card.at===i?'bt-good':i===picked?'bt-wrong':''}">${name}${!done?'':card.at===i?' ○':i===picked?' ×':''}</button>`).join('')}
          </div>
          ${visual||done?'<p class="bt-tip">위는 '+apps[pair[0]].short+', 아래는 '+apps[pair[1]].short+' 순위예요. 3위 밖은 쉬어요.</p>':''}
        </div>
        ${done?outcome(card,picked):''}
        ${done && deck.length>1?`<button type="button" class="tp-send" data-beat="more">${pos+1===deck.length?'한 번 더':'다른 짝으로'} ${icon('next')}</button>`:''}
        <button type="button" class="tp-text" data-beat="leave">${icon('undo')}카세트로 돌아가기</button>
      </div>
      <footer><p>${brief(weeks)}<br>같은 두 박과 달라진 한 박이 모두 들리는 ${deck.length}쌍만 문제로 냈어요.<br>같은 질문에 두 번 다 답한 AI ${weeks.rows.length}곳의 3위 안을 비교했어요. 측정 버전이 다를 수 있어요. 원문은 최신판이에요.</p>${source(weeks)}</footer>
    </section>`
    if(focus) {
      window.scrollTo(0,0)
      find('#tp-title').focus({preventScroll:true})
    }
  }
  function listen() {
    if(recording)return stop()
    const track=beatRecording(deck[pos]), control=find('[data-beat=play]')
    const label=control.innerHTML
    const end=()=>{
      cancelAnimationFrame(raf)
      recording=null
      find('.bt-sounding')?.classList.remove('bt-sounding')
      control.innerHTML=label
      control.setAttribute('aria-pressed','false')
    }
    recording=playRecording(track,end)
    if(!recording) {
      visual=true
      draw()
      find('.bt-audio').textContent='소리를 켤 수 없어 순위를 펼쳤어요.'
      return
    }
    control.innerHTML=icon('stop')+'멈추기'
    control.setAttribute('aria-pressed','true')
    let active
    function step() {
      if(!recording)return
      const time=recording.elapsed()
      const next=track.events.find(e=>time>=e.start && time<e.start+e.duration)
      if (active!==next) {
        find('.bt-sounding')?.classList.remove('bt-sounding')
        if(next)find('[data-bar="'+next.t+next.slot+'"]').classList.add('bt-sounding')
        active=next
      }
      raf=requestAnimationFrame(step)
    }
    step()
  }
  pane.onclick=e=>{
    const button=e.target.closest('button')
    if(!button || !pane.contains(button)) return
    e.stopPropagation()
    const {beat,choice}=button.dataset
    if(beat==='play')return listen()
    stop()
    if(beat==='leave')return close()
    if(beat==='see'){
      visual=!visual
      draw()
      find('[data-beat=see]').focus({preventScroll:true})
    } else if(beat==='more'){
      pos=(pos+1)%deck.length
      picked=-1
      visual=false
      draw(true)
    } else if(choice!=null && picked<0){
      picked=Number(choice)
      draw()
      find('.bt-reveal h3').focus({preventScroll:true})
      find('.bt-reveal').scrollIntoView({block:'nearest'})
    }
  }
  draw(true)
  return stop
}
