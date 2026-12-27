// A second turn uses a question picked by the sender. It cannot move the
// original first pick. A song stays in this page or a deliberately copied URL.
import {apps, pairId} from './ranks.mjs'
import {fixed, songText, giftHash} from './tape.mjs'
import {ahead, omitted} from './recount.mjs'
import {answerOnce} from './choice.mjs'
import {comparisonNote,sourceLine} from './tapeview.mjs'
import {esc} from './article.mjs'
import {icon} from './art.mjs'
import {findSong} from './players.mjs'
import {startCopy, showPlan} from './itinerary.mjs'
import {action, reached} from './usage.mjs'

const answers=new Map()
const btn=(key,text,style='tp-text')=>`<button type="button" data-second="${key}" class="${style}">${text}</button>`
const short=name=>esc(name.replace('Microsoft ','').replace(' Haiku 5.5',''))

function firstGuess(m,turn) {
  const {pair}=m
  const key='juljulpang:second:'+pairId(pair)+':'+turn.range+':'+turn.omit
  const valid=x=>x==='tie'||pair.some(n=>'app'+n===x)
  const get=()=>{
    try {
      const v=localStorage.getItem(key)
      if (valid(v)) return v
    } catch { /* The document can still remember this round. */ }
    return answers.get(key)
  }
  return {
    key,get,
    restore(value){if(valid(value))answers.set(key,value)},
    snapshot:get,
    mark(value){
      const recorded=answers.get(key)||get()
      if (valid(recorded))return recorded
      if (!valid(value))return
      answers.set(key,value)
      try {localStorage.setItem(key,value)}catch { /* Memory only. */ }
      return value
    }
  }
}

export function secondTurn(root,m,turn,back) {
  const {order,pair}=m
  const {omit,range,round,title=''}=turn
  const cut=omitted(order,range,omit)
  if (!cut) return back()
  const {counts,remaining,removed,minus,ai}=cut
  const names=pair.map(id=>apps[id].short)
  const context=comparisonNote(m,range)
  const note=range==='skip'?apps[order.skip.id].short+'만 낀 답까지':'간격 무관'
  const values=[...pair.map(id=>'app'+id),'tie']
  const labels=[...names,'동점']
  const correct=ahead(remaining)
  const right=values[correct]
  const book=firstGuess(m,turn)
  const active=round==='bet'
  const card=root.querySelector('.tp-pane')
  card.innerHTML='<section class="sc-turn" aria-labelledby="tp-title"></section>'
  const host=card.firstElementChild
  const item=s=>host.querySelector(s)
  const url=(mode,first='',second='')=>{
    const link=new URL(m.base||location.pathname,location.origin)
    link.hash=giftHash(pair,first,m.depth,'',false,second,true,range,omit,mode)
    if (!link.hash) throw Error('Invalid second song')
    return link.href
  }
  const links=song=>!song?'':pair.map((id,k)=>{
    const target=findSong(apps[id].name,song)
    return target?`<a class="tp-text" rel="noreferrer noopener" target="_blank" href="${esc(target.href)}">${names[k]} 검색 ${icon('eject')}</a>`:''
  }).join('')
  const example=r=>{
    const left=Number(r.x>r.y)
    const gap=range==='skip' && Math.abs(r.x-r.y)===2?` → <b>${Math.min(r.x,r.y)+1}위 ${apps[order.skip.id].short}</b>`:''
    const rank=k=>`<b>${[r.x,r.y][k]}위 ${names[k]}</b>`
    return `<li><span>${r.week.slice(5).replace('-','.')}　${esc(r.ai)}</span>
      <div>${rank(left)}${gap} → ${rank(1-left)}</div></li>`
  }
  const clue=removed.length===1?`<ol>${example(removed[0])}</ol>`:
    `<p>${names[0]} 먼저 ${minus[0]}번, ${names[1]} 먼저 ${minus[1]}번</p>
    <details><summary>뺄 답 ${removed.length}개 펼치기</summary><ol>${removed.map(example).join('')}</ol></details>`
  function render(focus=true) {
    const answer=active && (turn.answer||book.get())
    const playing=active && !answer
    const won=answer===right
    const typed=turn.draft||''
    const track=round==='track'
    const showEditor=!playing && !track && (won || round==='turn' || turn.hand)
    const headline=playing?'둘째 곡, 누가 고를까?':track?'친구가 보낸 둘째 곡':
      round==='turn'||turn.hand?'둘째 곡은 네 차례!':won?'정답! 내 곡이 두 번째':'아쉽다! 친구 곡이 두 번째'
    const rule=playing?'맞히면 내 곡, 틀리면 친구 곡!':
      answer?`내 첫 답 <b>${labels[values.indexOf(answer)]}</b>　정답 <b>${labels[correct]}</b>`:'첫 곡은 그대로 두고 한 곡 더 들어요.'
    const first=title && !track?`<p class="sc-first">첫 곡　<b dir="auto">${esc(title)}</b></p>`:''
    const numbers=playing?counts:remaining
    const scores=names.map((name,i)=>`<span>${name}<b>${numbers[i]}번</b></span>`).join('')
    const reason=`<div class="sc-ledger">
      <p class="sc-label">${names.join(' 대 ')}　먼저 나온 횟수</p>
      <p>나란히　${order.close.join(' 대 ')}<br>${note}　${counts.join(' 대 ')}</p>
      ${!playing?`<strong>${short(ai)} 제외　${remaining.join(' 대 ')}${correct===2?' 동점':''}</strong>`:''}
      <div class="sc-strip">${clue}</div>
      ${context}${sourceLine(fixed)}
    </div>`
    const take=`<div class="sc-pick">
      ${first}
      <h2 id="tp-title" tabindex="-1">${headline}</h2>
      <p class="sc-rule">${rule}</p>
      ${playing?`<p class="sc-small">AI가 둘 중 먼저 추천한 횟수</p>`:`<p class="sc-small">${short(ai)}의 답 ${removed.length}개를 뺀 결과</p>`}
      <div class="sc-counts">${scores}</div>
    </div>`
    const ask=`<div class="sc-action">
      <h3>${short(ai)} 답 ${removed.length}개를 빼면<br>어느 앱이 앞설까?</h3>
      <div class="sc-strip">${clue}</div>
      <div class="sc-options">${[0,2,1].map(i=>btn(values[i],labels[i],'tp-key')).join('')}</div>
      <p class="sc-origin">나란히 ${order.close.join(' 대 ')}　→　${note} ${counts.join(' 대 ')}</p>
      ${context}${sourceLine(fixed)}
    </div>`
    const input=showEditor?`<div class="sc-editor">
      <label for="sc-song">둘째 곡</label>
      <input id="sc-song" value="${esc(typed)}" placeholder="가수와 곡 제목" maxlength="80" autocapitalize="off" autocomplete="off" aria-describedby="sc-tip sc-error">
      <p class="tp-error" role="alert" id="sc-error"></p>
      <div class="sc-links">${links(songText(typed))}</div>
      ${turn.local && !m.second?btn('join',icon('note')+'첫 곡과 함께 정하기','tp-send'):''}
      ${btn('copy',icon('share')+(title?'두 곡 답장 링크 복사':'둘째 곡 링크 복사'),turn.local && !m.second?'tp-text':'tp-send')}
      <p id="sc-tip">링크를 열면 ${title?'두 곡의 제목이':'둘째 곡 제목이'} 보여요.</p>
    </div>`:track?`<div class="sc-editor">
      <p class="sc-title" dir="auto">${esc(title)}</p><div class="sc-links">${links(title)}</div></div>`:
      `<div class="sc-editor">${btn('hand','친구에게 폰 넘기기','tp-send')}
        ${btn('pass',icon('share')+'친구에게 둘째 곡 차례 보내기')}</div>`
    host.innerHTML=`${take}${playing?ask:`<div class="sc-action">${input}<div class="tp-copy" role="status"></div></div>${reason}`}
      ${btn('back',icon('undo')+(turn.local?'첫 결과로 돌아가기':'첫 곡 내기 열기'))}`
    if (focus) {
      window.scrollTo(0,0)
      item('#tp-title').focus({preventScroll:true})
    }
  }
  async function copy(pass) {
    const field=item('#sc-song')
    const name=pass?'':songText(field.value)
    const box=item('.tp-copy')
    const current=startCopy(box)
    const old=host.querySelector('.tp-plan')
    if(!pass && !name){
      item('#sc-error').textContent='곡 제목을 확인해 주세요.'
      field.setAttribute('aria-invalid','true')
      field.focus()
      return
    }
    const address=pass?url('turn',title):title?url('',title,name):url('track',name)
    try{
      await navigator.clipboard.writeText(address)
      if(!current())return
      box.textContent=pass?'친구가 고를 차례를 복사했어요.':'복사했어요. 친구에게 보내세요.'
      action(pass?'pass_second':'copy_second')
      if (!pass && title) {
        old?.remove()
        showPlan(box,{topic:'music',title,second:name,url:address,local:true})
      }
    }catch{
      if (!current())return
      box.innerHTML=`<label>이 주소를 길게 눌러 복사해요.<input readonly value="${esc(address)}"></label>`
      box.querySelector('input').select()
      action('copy_manual')
    }
    if (current())box.scrollIntoView({block:'nearest'})
  }
  host.oninput=e=>{
    if (e.target.id!=='sc-song')return
    e.stopPropagation()
    turn.draft=e.target.value
    item('#sc-error').textContent=''
    e.target.removeAttribute('aria-invalid')
    item('.sc-links').innerHTML=links(songText(turn.draft))
    startCopy(item('.tp-copy'))
    item('.tp-plan')?.remove()
  }
  host.onclick=e=>{
    e.stopPropagation()
    const b=e.target.closest('[data-second]')
    if (!b || !host.contains(b))return
    const v=b.dataset.second
    if (v==='back')return back()
    if (v==='join' && turn.local && !m.second) {
      const field=item('#sc-song')
      const second=songText(field.value)
      if (!second) {
        item('#sc-error').textContent='둘째 곡 제목을 먼저 적어 주세요.'
        field.setAttribute('aria-invalid','true')
        field.focus()
        return
      }
      return back(second)
    }
    if (v==='copy'||v==='pass')return copy(v==='pass')
    if (v==='hand') {
      turn.hand=true
      action('hand_second')
      render()
      return
    }
    if (!active || !values.includes(v))return
    return answerOnce(b,()=>{
      turn.answer=book.mark(v)
      action('answer_second')
      render()
    },book)
  }
  reached(active?'second_open':round==='turn'?'second_turn':'second_received')
  render()
}
