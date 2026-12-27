// A title stays in the editor until the player searches, copies or shares.
import {reached,action} from './usage.mjs'
import {icon} from './art.mjs'
import {esc} from './article.mjs'
import {omitted} from './recount.mjs'
import {apps,bestWitness} from './ranks.mjs'
import {wonRound,giftHash,labelPair,songText} from './tape.mjs'
import {hasTurn,giftEvidence,sourceLine,orderSlice,comparisonNote} from './tapeview.mjs'
import {cassette} from './tapeart.mjs'
import {findSong} from './players.mjs'
import {showPlan,editSong,forgetSong,startCopy} from './itinerary.mjs'

const button=(id,label,style='tp-text')=>`<button type="button" data-tp="${id}" class="${style}">${label}</button>`
// Search is always an explicit action. No previews are fetched as people type.
const keyFor=index=>index?'tp-second':'tp-song'
const playerLinks=(pair,title,position=0)=>pair.map(i=>{
  const app=apps[i]
  const link=title && findSong(app.name,title)
  const content=app.short+' 검색'+icon('eject')
  const label=esc((position?'두 번째 곡':'첫 곡')+' '+app.short+' 검색')
  return link?`<a class="tp-next" rel="noreferrer noopener" target="_blank" aria-label="${label}" href="${esc(link.href)}">${content}</a>`:
    `<button type="button" class="tp-next" disabled aria-label="${label}">${content}</button>`
}).join('')

export function passTurn(m) {
  return m.beatTurn ? !m.beatTurn.won : hasTurn(m) && !wonRound(m.firstAnswer,m.stats,m.pair)
}

function sharedRange(m) {
  return m.order && !m.side.weekly && (!m.compare || m.playedSide===m.side) ? m.range : ''
}

export function comparison(m) {
  // Accepting the original link always keeps the sender's selection. A new
  // reply can instead share a comparison made in the practice round.
  const range=m.receiving?m.gift.range:sharedRange(m)
  if (!range || range==='near') return ''
  const {order,pair}=m
  const names=pair.map(i=>apps[i].short)
  const {rows,counts,leader}=orderSlice({...m,range})
  const scope=range==='skip'?apps[order.skip.id].short+'만 낀 답까지':'간격 무관'
  const result=leader<0?'동점':names[leader]+(pair[leader]===order.leader?' 우세':' 역전')
  const cut=omitted(order,range,m.receiving?m.gift.omit:m.omit)
  const brief=comparisonNote(m,range,result)
  const line=(label,score)=>`<span>${label}</span><b>${score.join(' 대 ')}</b>`
  const before=order.close.join(' 대 '),after=counts.join(' 대 ')
  return `<div class="tp-compare-brief">
    ${brief || `<p class="tp-evidence-note">9주 합계, ${scope} <strong>${result}!</strong></p>`}
    <details class="tp-compare-math">
      <summary><span>${before} → ${after}</span> 계산 보기</summary>
      <div class="tp-comparison">
        <p>9주 합계, 먼저 나온 횟수<br><strong>${names.join(' 대 ')}</strong></p>
        <div>${line('나란히 '+order.together.length+'개',order.close)}
          ${line(scope+' '+rows.length+'개',counts)}</div>
        <p>${result}!</p>
        ${cut?`<div>${line(esc(cut.ai)+' 답 '+cut.removed.length+'개 빼면',cut.remaining)}</div>`:''}
      </div>
    </details>
    ${sourceLine(m.side)}</div>`
}

function trackHint(m) {
  if (m.missed) return '원래 주간판이 닫혀 9주 모음을 열었어요.'
  const n=m.stats.first
  if (n<0) return '아직 같이 들어 본 적 없는 곡은 어때요?'
  return `두 앱이 한 답에 처음 같이 나오는 건 ${n}위예요. 좋아하는 앨범의 ${n}번 곡은 어때요?`
}

function trackInput(m,index) {
  const key=keyFor(index)
  const raw=index?m.second:m.draft
  const locked=m.keepFirst && !index
  const label=index?'두 번째 곡':locked?(m.gift?'친구가 보낸 첫 곡':'먼저 정한 첫 곡'):m.gift?.pick && m.gift.title?'친구의 제안, 바꿔도 돼요':m.duo?'첫 곡':'가수와 곡 제목'
  return `<label for="${key}">${label}</label>
    <input id="${key}"${locked?' readonly':''} placeholder="예) ${index?'드뷔시 아라베스크':'드뷔시 달빛'}" autocapitalize="off" autocomplete="off" maxlength="80" value="${esc(raw)}" aria-describedby="${key}-error tp-privacy"/>
    <div id="${key}-error" class="tp-error" role="alert"></div>
    <div class="tp-listen tp-preview" data-preview="${index}">${playerLinks(m.pair,songText(raw),index)}</div>`
}

// A local rematch belongs to the pair and comparison that opened it.
export function matchingRematch(m) {
  const turn=m.rematchDraft
  if (!turn || m.gift || m.side.weekly || m.compare || !turn.local) return null
  return turn.pair===m.pair.join('') && turn.omit===m.omit && turn.range===m.range ? turn : null
}

function extendLabel(m,defaultLabel) {
  return !m.second && songText(matchingRematch(m)?.draft||'')?'내기에서 쓴 둘째 곡 잇기':defaultLabel
}

function editor(m,length) {
  const add=m.keepFirst?(m.gift?'':button('edit','첫 곡도 다시 고르기')):m.duo?button('single','첫 곡만 보내기'):button('extend',icon('note')+extendLabel(m,'두 번째 곡 잇기'))
  const copy=m.gift?(m.duo?'두 곡 담은 링크 복사':m.gift.pick?'내 첫 곡으로 답장 복사':'곡 담은 링크 복사'):
    (m.duo?'두 곡':'이 곡')+'으로 정하고 링크 복사'
  return `${trackInput(m,0)}${m.duo?trackInput(m,1):''}
    ${!m.gift?button('keep',icon('note')+(m.duo?'두 곡으로 정하기':'이 곡으로 정하기'),'tp-send'):''}
    ${add}
    <p id="tp-privacy">링크를 열면 두 앱과 곡명이 보여요.${m.side.weekly?' 주간판이 닫히면 9주 모음으로 열려요.':''}</p>
    ${button('make',icon('share')+copy,m.gift?'tp-send':'tp-text')}
    ${navigator.share?button('native','공유 앱 열기'):''}
    <div class="tp-copy" role="status"></div>
    <details class="tp-options"><summary>다른 방법으로 보내기</summary>
      ${passTurn(m)&&!m.duo?button('propose','곡을 추천하고 선택은 친구에게 맡기기'):''}
      ${button('share','곡명 없이 '+length+' 소리 링크 복사')}
    </details>`
}

function tracks(pair,songs) {
  return songs.map((song,index)=>`<div class="tp-song" data-track="${index}">
      <p class="tp-track" dir="auto">${songs.length>1?`<b>0${index+1}</b> `:''}${esc(song)}</p>
      <div class="tp-listen">${playerLinks(pair,song,index)}</div>
    </div>`).join('')
}

export function retryLetter(gift,reason) {
  const notice=reason==='network'?'인터넷 연결을 확인하고 다시 시도해 주세요.':
    reason==='rate-limit' || reason==='quota'?'지금은 요청이 많아요. 잠시 뒤 다시 시도해 주세요.':
    reason==='invalid-data' || reason==='no-game'?'원래 추천 순서를 확인할 수 없어요. 잠시 뒤 다시 시도해 주세요.':
    '서버가 응답하지 않아요. 잠시 뒤 다시 시도해 주세요.'
  return `<div class="tp-note">
    <div class="tp-paper">${cassette(gift.pair,false,'B')}<p>${labelPair(gift.pair)} / 주간판</p></div>
    <div class="tp-letter">
      <h2 tabindex="-1" id="tp-title">주간판을 불러오지 못했어요</h2>
      <p role="alert">${notice}</p>
      <button type="button" class="tp-send" data-action="load">같은 주간판 다시 시도</button>
      ${tracks(gift.pair,[gift.title,gift.second].filter(Boolean))}
    </div></div>`
}

export function message(m) {
  const length=m.side.weekly?'3초':'9초'
  const incoming=m.receiving
  const settled=m.confirmed && !incoming
  const canBet=settled && !m.duo && !!omitted(m.order,sharedRange(m),m.omit)
  const heading=settled?(m.duo?'두 곡을 정했어요!':'첫 곡을 정했어요!'):incoming?(m.gift.second?'우리 둘의 여행 테이프':'친구가 건넨 한 곡'):
    m.duo?'한 곡씩 이어 듣기':m.gift?.pick?'첫 곡은 네가 골라 줘!':
    hasTurn(m) || m.beatTurn?(passTurn(m)?'친구가 고른 첫 곡':'내가 고른 첫 곡'):'어떤 곡을 건넬까?'
  const pair=labelPair(m.pair)
  const songs=incoming?[m.gift.title,m.gift.second].filter(Boolean):
    settled?[m.draft,m.duo && m.second].filter(Boolean):[]
  const response=tracks(m.pair,songs)
  const finished=`<div class="tp-settled">
      ${response}
      ${m.duo?'':button('extend',icon('note')+extendLabel(m,'다음 사람에게 넘겨 한 곡 잇기'),'tp-send')}
      ${canBet?button('bet',icon('share')+'첫 곡과 둘째 곡 내기 복사'):''}
      ${button('edit','선곡 고치기')}
      <div class="tp-copy" role="status"></div>
    </div>`
  const reply=`${m.missed?'<p class="tp-caution">원래 주간판이 닫혀 9주 모음을 열었어요.</p>':''}
    ${response}
    <p>곡은 각 앱에서 찾아요. 재생 가능 여부는 앱마다 달라요.</p>
    ${songs.length===1?button('extend',icon('note')+'내 곡을 두 번째로 잇기','tp-send'):''}
    ${button('accept',songs.length===1?'받은 곡을 약속에 담기':icon('note')+'두 곡을 약속에 담기',songs.length===1?'tp-text':'tp-send')}
    ${songs.length===2?button('extend','두 번째 곡 바꾸기'):''}
    ${button('reply','다른 곡으로 답장 쓰기')}
    ${button('listen',icon('play')+'추천 순서로 만든 '+length+' 소리 듣기')}
    <div class="tp-copy" role="status"></div>`
  const detail=`<details class="tp-track-hint"><summary>곡이 안 떠오르면?</summary>
    <p>${trackHint(m)}</p>${sourceLine(m.side)}</details>`
  const compose=`${m.missed?'<p>원래 주간판이 닫혀 9주 모음을 열었어요.</p>':''}
    ${m.beatTurn?'<p class="tp-delivery">듣기 내기에서 고른 두 앱으로 곡을 찾아요.</p>':''}
    ${!m.duo && !m.missed?detail:''}${editor(m,length)}`
  return `<div class="tp-note">
    <div class="tp-paper">${cassette(m.pair,false,m.side.weekly?'B':'A')}
      <p>${pair} / ${m.side.weekly?'주간판':'9주 모음'}</p>
      ${incoming?giftEvidence(m,bestWitness(m.stats,m.depth)):
        `<p class="tp-delivery">추천 순서로 만든 ${length} 소리, ${m.depth}위까지</p>${sourceLine(m.side)}`}
    </div>
    <div class="tp-letter">
      <h2 tabindex="-1" id="tp-title">${heading}</h2>
      ${comparison(m)}
      ${settled?finished:incoming?reply:compose}
      ${button('back',icon('undo')+(m.returnLetter?'받은 곡으로 돌아가기':m.statsResult || m.beatTurn?'결과로 돌아가기':m.gift?.order?'같은 문제 풀어 보기':'문제로 돌아가기'))}
    </div></div>`
}

function manual(box,url,pair,title,invite,bet) {
  const label=document.createElement('label'), field=document.createElement('input')
  label.textContent=labelPair(pair)+' / '+(bet?(title?title+' / ':'')+'둘째 곡 내기':invite?'첫 곡 선곡권':title||(box.matches('.tp-share-note')?'문제와 비교 결과':'제목 없이 소리만 듣기'))+'\n아래 주소를 길게 눌러 복사해 주세요.'
  if (box.parentElement.querySelector('.tp-plan')) label.textContent+='\n함께 보낼 목록은 바뀌지 않았어요.'
  field.readOnly=true
  field.value=url
  action('copy_manual')
  field.addEventListener('click',()=>{field.select();reached('manual_select')})
  label.append(field)
  box.replaceChildren(label)
  field.focus()
  field.select()
}

export function letterEditor(root,m,finish) {
  const pick=s=>root.querySelector(s)
  function clearSongError(input) {
    input.removeAttribute('aria-invalid')
    pick('#'+input.id+'-error').textContent=''
  }
  async function share(what) {
    const match=what==='match'
    const bet=what==='bet' || (match && !!m.omit)
    const copy=pick(match?'.tp-share-note':'.tp-copy')
    const omit=match || what==='share' || what==='pass'
    const title=omit?'':songText(m.keepFirst || m.draft)
    const second=!omit && m.duo?songText(m.second):''
    if (!omit && what!=='bet') {
      const index=title && m.duo && !second?1:0
      const input=pick('#'+keyFor(index))
      clearSongError(input)
      if (!title || index) {
        action('song_invalid')
        const error=pick('#'+input.id+'-error')
        copy.replaceChildren()
        error.textContent=(index?'두 번째 ':'')+(input.value.trim()?'곡 제목을 다시 확인해 주세요.':'곡 제목을 입력해 주세요.')
        input.setAttribute('aria-invalid','true')
        input.focus({preventScroll:true})
        if (input.getBoundingClientRect().top<0 || error.getBoundingClientRect().bottom>innerHeight)
          input.scrollIntoView({block:'center'})
        return
      }
      input.value=m.draft=title
      if (second) pick('#tp-second').value=m.second=second
    }
    const url=new URL(m.base||location.pathname,location.origin)
    const label=m.side.weekly?'주간 퀴즈와 3초 소리':'9주 퀴즈와 9초 소리'
    const invite=passTurn(m) && (what==='pass' || what==='propose')
    const range=sharedRange(m)
    const minus=range && range!=='near'?m.omit:''
    url.hash=giftHash(m.pair,title,m.depth,m.side.weekly ? m.side.reference : '',invite,second,!!range,range || 'near',minus,bet?'bet':'')
    if (!url.hash) {
      copy.textContent='링크를 만들지 못했어요. 곡 제목을 확인해 주세요.'
      return
    }
    const current=startCopy(copy)
    if (what==='keep') {
      finish({topic:'music',title,second,url:url.href,local:true})
      action('song_confirm')
      reached('use')
      return
    }
    function rememberLink() {
      if (what==='share') {
        if (m.gift) return
        forgetSong()
        return showPlan(copy)
      }
      if (!invite && what!=='make' && what!=='native') return
      const name=invite?'첫 곡 골라 줘!'+(title?' 추천은 '+title:''):title
      return showPlan(copy,{topic:'music',title:name,second,url:url.href,invite})
    }
    if (what==='native' && navigator.share) {
      try {
        await navigator.share({title:'줄줄팡! '+labelPair(m.pair),url:url.href})
        action('native_done')
        if (!current()) return
        const panel=rememberLink()
        if (copy.isConnected) reached('use')
        copy.textContent='공유 창을 닫았어요.'
        panel?.scrollIntoView({block:'nearest'})
      } catch (e) {
        if (!current()) return
        if (e.name==='AbortError') action('native_cancel')
        else manual(copy,url.href,m.pair,second?title+' / '+second:title,invite,bet)
      }
    } else {
      try {
        await navigator.clipboard.writeText(url.href)
        action(match?'copy_comparison':what==='bet'?'copy_bet':invite?'copy_turn':title?'copy_song':'copy_quiz')
        if (second) action('copy_duo')
        if (!current()) return
        const panel=rememberLink()
        reached('use')
        copy.textContent=bet?'복사했어요. 친구가 맞히면 둘째 곡을 골라요.':match?'복사했어요. 친구가 풀면 두 결과가 보여요.':invite?'선곡권 링크를 복사했어요. 친구에게 보내세요.':title?'곡 링크를 복사했어요. 친구에게 붙여 넣어 주세요.':label+' 링크를 복사했어요.'
        if (copy.isConnected) (panel || copy).scrollIntoView({block:'nearest'})
      } catch {
        if (current()) manual(copy,url.href,m.pair,second?title+' / '+second:title,invite,bet)
      }
    }
  }

  root.oninput=e=>{
    if (e.target.id==='tp-song' || e.target.id==='tp-second') {
      const index=Number(e.target.id==='tp-second')
      if (m.keepFirst && !index) return
      if (!m.gift) {
        editSong()
        showPlan(pick('.tp-copy'))
      } else pick('.tp-plan')?.remove()
      m[index?'second':'draft']=e.target.value
      const title=songText(e.target.value)
      if (title) reached('song_ready')
      if (m.duo && songText(m.draft) && songText(m.second)) reached('duo_ready')
      clearSongError(e.target)
      startCopy(pick('.tp-copy'))
      pick('[data-preview="'+index+'"]').innerHTML=playerLinks(m.pair,title,index)
    }
  }
  return share
}
