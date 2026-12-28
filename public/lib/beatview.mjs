import {answerOnce} from './choice.mjs'
import {icon} from './art.mjs'
import {esc} from './article.mjs'
import {questionPages} from './catalog.mjs'
import {apps,pairId} from './ranks.mjs'
import {action,reached} from './usage.mjs'
import {labelPair} from './tape.mjs'
import {beatDeck,beatRecording,hiddenMoves,lastChange,reordered,weekDelta} from './beat.mjs'
import {playRecording} from './sound.mjs'

const day=iso=>iso.slice(5).replace('-','.')
const ordinal=['첫 박','둘째 박','셋째 박']
const label=n=>n?n+'위':'밖'
const source=weeks=>`<div class="tp-source-line"><span>측정 주 ${weeks.days.map((d,t)=>d+' v'+esc(weeks.versions[t])).join(' / ')}</span>
  <a class="tp-source" href="${questionPages.music}" rel="noopener noreferrer" target="_blank" aria-description="음악 앱 질문의 최신 원문을 새 탭에서 열기">출처: GenRank.com 최신 원문 ${icon('eject')}</a></div>`
const brief=weeks=>{
  const {total,stable,different,absent}=hiddenMoves(weeks)
  const missing=absent?' 이 중 '+absent+'쌍은 두 주 모두 한 답의 3위 안에 같이 나온 적이 없어요.':''
  if (different===total) {
    const n=reordered(weeks)
    const why=n==null?'':`AI ${weeks.rows.length}곳이 각각 고른 세 앱은 그대로예요. ${n}곳이 순서만 바꿨어요. `
    return why+`${total}쌍 모두 함께 나온 횟수는 같지만 소리는 달라졌어요.`+missing
  }
  if (different && different===stable)return `함께 나온 횟수는 그대로인 ${stable}쌍 모두 소리가 바뀌었어요.`+missing
  if (different)return `같이 나온 횟수가 같은 ${stable}쌍 중 ${different}쌍은 소리가 바뀌었어요.`+missing
  return '두 주의 추천 순서를 소리로 비교해 보세요.'
}
const launch=()=>`<button type="button" data-tp="ear" class="tp-text">${icon('note')}이번 주 내기　달라진 한 박 찾기 ${icon('next')}</button>`

export function rematch(m) {
  if (!m.suggested || !m.recent || m.side.weekly || !m.beats) return false
  const card=beatDeck(m.weeks,m.recent)[0]
  return !!card && pairId(card.pair)===pairId(m.recent)
}

export function recentBeat(m) {
  if (!m.suggested || m.gift || m.side.weekly || !m.recent) return ''
  const row=lastChange(m.weeks,m.recent)
  if (!row) return ''
  const same=rematch(m)
  const replay=same && m.beatHistory?.book.has(pairId(m.recent))
  const notes=row.notes.map((r,i)=>`<span data-take="${i}"><b>${day(m.weeks.days[i])}</b> ${r.map(label).join(' / ')}</span>`)
  return `<div class="tp-again" aria-label="지난번 ${labelPair(m.recent)}">
    ${same?`<button type="button" data-tp="ear" data-last-pair>
      <span>지난번 ${labelPair(m.recent)}</span><strong>${day(m.weeks.days[1])} ${replay?'다시 듣고 풀기':'듣기 내기'} ${icon('next')}</strong>
    </button>`:''}
    <button type="button" data-tp="again" aria-pressed="false" aria-expanded="false" aria-controls="tp-changed">
      ${same?'':`<span>지난번 ${labelPair(m.recent)}</span>`}<strong>${icon('play')}두 주 순위와 소리 비교</strong>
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
  return `<div class="tp-week-game tp-shortcuts">
    <div><p>두 주의 추천 3위 안을 비교했어요. ${brief(m.weeks)}</p>
      ${source(m.weeks)}</div>
    ${m.statsResult || m.side.weekly || rematch(m) ? '' : launch()}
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
      <p>두 주의 측정 방식이 다를 수 있어요.</p>
    </details>`:''}
    ${source(weeks)}
  </section>`
}

function stave(card,show) {
  return card.weeks.days.map((date,t)=>`<div class="bt-staff">
    <b>${day(date)}</b>
    ${card.slots.map(({notes},i)=>`<div data-bar="${t}${i}" class="bt-bar">
      ${show(t)?notes[t].map((n,v)=>`<span class="bt-note v${v} n${n}"><span class="sr">${apps[card.pair[v]].short} </span>${label(n)}</span>`).join(''):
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
    <p>같은 AI ${delta.rows.length}곳 중 ${delta.changed}곳의 소리가 바뀌었어요.${delta.changed>1?' 그중 한 곳만 문제에 넣었어요.':''}</p>
    ${source(card.weeks)}
  </div>`
}

export function openBeat(root,m,close,exposed,write,pair=m.pair,resume) {
  const deck=beatDeck(m.weeks,pair)
  if (!deck.length) return close()
  const pane=root.querySelector('.tp-pane')
  let pos=0,picked=resume?.picked ?? -1,visual=!!m.eyes,recording,raf
  let ready=false,shown=0
  const history=m.beatHistory
  const first=()=>history.book.get(pairId(deck[pos].pair))
  const records=()=>deck.map(card=>history.book.get(pairId(card.pair)))
  const next=()=>{
    const saved=records()
    for (let i=1;i<deck.length;i++) {
      const index=(pos+i)%deck.length
      if (saved[index]==null) return index
    }
    return (pos+1)%deck.length
  }
  const state=()=>({pair:history.order(deck[pos].pair),picked,won:first()})
  reached('beat_open')
  const find=selector=>pane.querySelector(selector)
  const stop=()=>recording?.stop()
  const draw=(focus=false)=>{
    const card=deck[pos], {pair,weeks}=card
    const done=picked>=0
    const flipping=visual && !done
    const reveal=t=>done || visual && shown===t
    const n=card.slots.length
    const played=records().filter(v=>v!=null)
    const complete=played.length===deck.length
    const who=first()?'내 곡':'친구 곡'
    const repeat=done && (picked===card.at)!==first()
    const stake=first()===undefined?'한 번에 맞히면 내 곡, 틀리면 친구 곡!':
      '다시 풀어도 첫 곡은 '+(first()?'내':'친구')+' 차례예요.'
    if (reveal(1)) exposed(pair,card.slots)
    const instruction=done?'':flipping?(ready?'달라진 한 박을 골라요. 다시 봐도 돼요.':'지난주 순위를 기억하고 다음 장을 보세요.'):
      ready?'달라진 박을 하나 골라요.':'듣거나 두 주의 순위를 보면 고를 수 있어요.'
    pane.innerHTML=`<section class="bt-round">
      <header>
        <p class="bt-kicker">${day(weeks.days[1])} 첫 곡 내기　완료 ${played.length} / ${deck.length}</p>
        <h2 tabindex="-1" id="tp-title">어느 박의 ${flipping?'순위가':'소리가'}<br><em>지난주와 달라졌을까?</em></h2>
        <p class="bt-names">${labelPair(pair)}</p>
        ${history.temporary?'<p class="bt-notice">이 화면을 닫으면 첫 답이 사라져요.</p>':''}
        <p class="bt-stake">${done?(repeat?'선곡권은 첫 답으로 정했어요.':'AI 한 곳이 고른 순위가 한 박이에요.'):stake}</p>
        ${flipping?`<button type="button" data-beat="turn" class="tp-send" aria-controls="bt-lines">${shown?'지난주 다시 보기':'이번 주 순위 보기'} ${icon(shown?'undo':'next')}</button>`:
          `<button type="button" data-beat="play" class="tp-send">${icon('play')}두 주 이어 듣기 5초</button>`}
        <button type="button" data-beat="see" class="tp-text" aria-pressed="${visual}"${done?' hidden':''}>${visual?'소리로 풀기':'소리 없이 눈으로 풀기'}</button>
        <div class="bt-audio" role="status">${instruction}</div>
      </header>
      <div class="bt-piece">
        <div class="bt-console${n===2?' bt-two':''}">
          <p>${flipping?`${day(weeks.days[shown])} 순위　${shown?'이번 주':'지난주'}`:`높은 음은 ${apps[pair[0]].short}, 낮은 음은 ${apps[pair[1]].short}`}</p>
          <div class="bt-lines" id="bt-lines" aria-live="polite">${stave(card,reveal)}</div>
          <div class="bt-picks${!done && !ready?' bt-waiting':''}">
            ${ordinal.slice(0,n).map((name,i)=>`<button type="button" data-choice="${i}"${done || !ready?' disabled':''} class="${done && card.at===i?'bt-good':i===picked?'bt-wrong':''}">${name}${!done?'':card.at===i?' ○':i===picked?' ×':''}</button>`).join('')}
          </div>
          ${visual||done?'<p class="bt-tip">위는 '+apps[pair[0]].short+', 아래는 '+apps[pair[1]].short+' 순위예요. 3위 밖은 쉬어요.</p>':''}
        </div>
        ${done?`<div class="bt-finish">
          <h3 tabindex="-1">${who} 먼저!</h3>
          <button type="button" class="tp-send" data-beat="write">${icon('note')}${first()?'내':'폰 넘기고'} 첫 곡 적기 ${icon('next')}</button>
          ${outcome(card,picked)}
        </div>`:''}
        ${done && complete?`<p class="bt-complete">이번 주 ${deck.length}쌍 끝! ${played.filter(Boolean).length}쌍 정답<br>월요일 오전 9시부터 새 주간판을 확인해요.</p>`:''}
        ${done && deck.length>1?`<button type="button" class="tp-text" data-beat="more">${complete?'다시 풀기':'안 푼 짝으로'} ${icon('next')}</button>`:''}
        <button type="button" class="tp-text" data-beat="leave">${icon('undo')}카세트로 돌아가기</button>
      </div>
      <footer><p>${brief(weeks)}<br>한 박은 AI 한 곳의 추천이에요. 같은 박과 달라진 박이 모두 들리는 ${deck.length}쌍만 문제로 냈어요.<br>같은 질문에 두 번 다 답한 AI ${weeks.rows.length}곳의 3위 안을 비교했어요. 측정 버전이 다를 수 있어요.</p>${source(weeks)}</footer>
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
    const end=completed=>{
      if (completed && picked<0 && control.isConnected) {
        ready=true
        pane.querySelectorAll('[data-choice]').forEach(button=>{button.disabled=false})
        find('.bt-picks').classList.remove('bt-waiting')
        find('.bt-audio').textContent='달라진 박을 하나 골라요.'
      } else if (!ready && picked<0 && control.isConnected) {
        find('.bt-audio').textContent='끝까지 듣거나 순위를 펼쳐 보세요.'
      }
      cancelAnimationFrame(raf)
      recording=null
      find('.bt-sounding')?.classList.remove('bt-sounding')
      control.innerHTML=label
      control.setAttribute('aria-pressed','false')
    }
    recording=playRecording(track,end)
    if(!recording) {
      if (!find('.bt-finish')) {
        visual=m.eyes=true
        shown=0
        draw()
        find('[data-beat=turn]').focus({preventScroll:true})
      }
      find('.bt-audio').textContent='소리를 켤 수 없어 순위를 펼쳤어요.'
      return
    }
    if (!ready && picked<0) find('.bt-audio').textContent='두 주를 차례로 연주하고 있어요.'
    exposed(deck[pos].pair,deck[pos].slots)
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
  pane.onbeatmark=key=>{
    for (const card of deck) {
      if (!history.refresh(key,card.pair)) continue
      find('.bt-kicker').textContent=day(card.weeks.days[1])+' 첫 곡 내기　완료 '+records().filter(v=>v!=null).length+' / '+deck.length
      if (card===deck[pos] && picked<0) {
        const notice=find('.bt-stake')
        notice.setAttribute('role','status')
        notice.textContent='다른 탭에서 먼저 풀었어요. 첫 곡은 '+(first()?'내':'친구')+' 차례예요.'
      }
      break
    }
  }
  pane.onclick=e=>{
    const button=e.target.closest('button')
    if(!button || !pane.contains(button)) return
    e.stopPropagation()
    const {beat,choice}=button.dataset
    if(beat==='play')return listen()
    stop()
    if(beat==='leave')return close()
    if(beat==='write' && picked>=0) return write(state())
    if(beat==='see'){
      visual=m.eyes=!visual
      shown=0
      draw()
      find(visual?'[data-beat=turn]':'[data-beat=play]').focus({preventScroll:true})
    } else if(beat==='turn' && visual && picked<0){
      shown=1-shown
      ready=true
      draw()
      find('[data-beat=turn]').focus({preventScroll:true})
    } else if(beat==='more'){
      pos=next()
      picked=-1
      ready=false
      shown=0
      draw(true)
    } else if(choice!=null && picked<0 && ready){
      return answerOnce(button,()=>{
        picked=Number(choice)
        const card=deck[pos]
        action(first()===undefined?'beat_first':'beat_retry')
        history.mark(card.pair,picked===card.at)
        reached('beat_result')
        if (history.temporary) reached('storage_unavailable')
        draw()
        find('.bt-finish h3').focus({preventScroll:true})
        find('.bt-finish').scrollIntoView({block:'nearest'})
      },history.choice(deck[pos].pair))
    }
  }
  draw(true)
  if (resume) {
    find('.bt-finish h3').focus({preventScroll:true})
    find('.bt-finish').scrollIntoView({block:'nearest'})
  }
  return stop
}
