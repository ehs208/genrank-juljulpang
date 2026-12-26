import {reached,action} from './usage.mjs'
import {icon} from './art.mjs'
import {esc} from './article.mjs'
import {apps,crossings,pairId,contrast,bestWitness,correctGuess} from './ranks.mjs'
import {beatDeck,restoreTrack} from './beat.mjs'
import {openBeat} from './beatview.mjs'
import {answers,fixed,giftHash,labelPair,liveSide,mixFor,newGame,readGift,readSelection,songText} from './tape.mjs'
import {opener,proof,result,hasTurn,giftEvidence,discovery,sourceLine} from './tapeview.mjs'
import {cassette} from './tapeart.mjs'
import {findSong} from './players.mjs'
import {tapePlayer} from './tapeplayer.mjs'

// Survives topic changes in the same document when localStorage is blocked.
const session=new Map()
const button=(id,label,style='tp-text')=>`<button type="button" data-tp="${id}" class="${style}">${label}</button>`
const playerLinks=(pair,title)=>pair.map(i=>{
  const link=findSong(apps[i].name,title)
  return link?`<a class="tp-next" rel="noreferrer noopener" target="_blank" href="${esc(link.href)}">${apps[i].short} 검색${icon('eject')}</a>`:''
}).join('')

function passTurn(m) {
  return hasTurn(m) &&
    !correctGuess(m.firstAnswer,m.stats.counts[3])
}

function invitation(m,length) {
  if (m.gift?.pick) {
    const rank=m.stats.first
    if (m.missed) return '원래 주간판이 닫혔어요. 원하는 곡을 골라 답장해요.'
    return rank<0?'원하는 곡을 골라 친구에게 답장해요.':
      `두 앱이 ${rank}위에서 처음 만났어요. 좋아하는 앨범 ${rank}번 곡은 어때요?`
  }
  if (passTurn(m)) return '친구에게 폰을 건네거나 선곡권 링크를 보내세요.'
  if (!m.statsResult && !m.gift?.title)
    return `친구는 자기 앱에서 곡을 찾고, 두 앱의 추천 순서를 ${length} 동안 소리로 들을 수 있어요.`
  const n=m.stats.first
  if (n<0) return '읽은 답에선 못 만난 두 앱. 둘이 아직 함께 못 들어 본 곡은 어때요?'
  return `두 앱이 처음 만난 건 ${n}위. 좋아하는 앨범의 ${n}번 트랙은 어때요?`
}

function previewLinks(m) {
  const title=songText(m.draft)
  return title ? `<p>바로 찾기</p><div class="tp-listen">${playerLinks(m.pair,title)}</div>` : ''
}

function message(m) {
  const length=m.side.weekly?'3초':'9초'
  const incoming=m.receiving
  const turn=hasTurn(m)
  const won=turn && correctGuess(m.firstAnswer,m.stats.counts[3])
  const heading=m.gift?.pick?'첫 곡은 네가 골라 줘!':turn ? (won?'내가 첫 곡을 고를 차례':'친구가 첫 곡을 고를 차례') : '어떤 곡을 건넬까?'
  const title=incoming ? m.gift.title : m.draft
  const editor=`${passTurn(m)?button('pass',icon('share')+'친구에게 선곡권 보내기','tp-send'):''}
    <label for="tp-song">${passTurn(m)?'추천할 곡이 있다면':m.gift?.pick && m.gift.title?'친구의 제안, 바꿔도 돼요':'가수와 곡 제목'}</label>
    <input id="tp-song" placeholder="예) 드뷔시 달빛" autocomplete="off" maxlength="80" value="${esc(title)}" aria-describedby="tp-song-error tp-privacy"/>
    <div id="tp-song-error" role="alert"></div>
    <div class="tp-preview">${previewLinks(m)}</div>
    <p id="tp-privacy">링크에 두 앱과 입력한 글이 들어가요. 링크를 가진 사람은 누구나 볼 수 있어요.${m.side.weekly?' 주간판이 닫히면 같은 순위의 9주 모음으로 열려요.':''}</p>
    ${button('make',icon('share')+(passTurn(m)?'곡과 선곡권 함께 보내기':m.gift?.pick?'내 첫 곡으로 답장 복사':'곡 담은 링크 복사'),'tp-send')}
    <div class="tp-share-options">${button('share','곡명 없이 '+length+' 소리 링크 복사')}
      ${navigator.share?button('native','공유 앱 열기'):''}</div>`
  const together=m.stats.counts[3], n=m.stats.counts[m.depth]
  const fact=m.depth===3?`3위 안에서 둘이 ${n}번 만났어요.`:
    `두 앱은 3위 안에선 ${together}번, ${m.depth}위까지는 ${n}번 만났어요.`
  const reply=`<p class="tp-track" dir="auto">${esc(title)}</p>
    <p class="tp-listening">${m.missed?'9주 모음으로 열었어요. ':''}${fact}</p>
    <p>곡은 각 앱에서 찾아요. 재생 가능 여부는 앱마다 달라요.</p>
    <div class="tp-listen">${playerLinks(m.pair,title)}</div>
    ${button('listen',icon('play')+m.depth+'위까지 '+length+' 소리 듣기')}
    ${button('reply','다른 곡으로 답장 쓰기','tp-send')}`
  return `<div class="tp-note">
    <div class="tp-paper">${cassette(m.pair,m.stats.solo,false,m.side.weekly?'B':'A')}
      <p>${labelPair(m.pair)} / ${m.side.weekly?'주간판':'9주 모음'}</p>
      ${incoming?giftEvidence(m,bestWitness(m.stats,m.depth)):sourceLine(m.side)}
    </div>
    <div class="tp-letter">
      <h2 tabindex="-1" id="tp-title">${incoming?'친구가 건넨 한 곡':heading}</h2>
      ${incoming ? reply : `<p>${invitation(m,length)}</p><p class="tp-delivery">추천 순서를 소리로 듣기　${m.depth}위까지 ${length}</p>${editor}`}
      <div class="tp-copy" role="status"></div>
      ${button('back',icon('undo')+(m.statsResult?'결과로 돌아가기':'문제로 돌아가기'))}
    </div></div>`
}

function manual(box,url,pair,title,invite) {
  const label=document.createElement('label'), field=document.createElement('input')
  label.textContent=labelPair(pair)+' / '+(invite?'첫 곡 선곡권':title||'제목 없이 소리만 듣기')+'\n아래 주소를 길게 눌러 복사해 주세요.'
  field.readOnly=true
  field.value=url
  action('copy_manual')
  field.addEventListener('click',()=>{field.select();reached('manual_select')})
  label.append(field)
  box.replaceChildren(label)
  field.focus()
  field.select()
}

export function mountTape(board,base,hash,replay=board,keyless=false) {
  const gift=readGift(hash)
  const selected=readSelection(hash)
  const beatRoute=hash==='#beat'
  if (hash && !gift && !selected && !beatRoute) return false
  const weekly=liveSide(gift?.ref && gift.ref===replay?.reference ? replay : board)
  const live=weekly && mixFor(weekly).length ? weekly : null
  let root=document.getElementById('tape')
  if (!root) {
    root=document.createElement('section')
    root.id='tape'
    document.getElementById('shell').before(root)
  }
  const pick=s=>root.querySelector(s)
  const books=[answers(fixed,undefined,session),live && answers(live,undefined,session)]
  const pinned=gift?.ref && live && gift.ref===replay?.reference
  const archived=pinned && board.reference!==live.reference
  const m={board,base,live,gift,keyless,draft:'',statsResult:false,missed:!!gift?.ref && !pinned,archived}
  m.recent=books[0].recent()
  m.weeks=restoreTrack(live,root.dataset.prior)
  m.beats=beatDeck(m.weeks,[0,1]).length
  document.documentElement.dataset.tape='play'
  root.setAttribute('role','main')
  root.setAttribute('aria-label','줄줄팡 음악 앱 짝 맞히기')
  root.removeAttribute('inert')

  const player=tapePlayer(root,m)
  let stopBeat
  const stop=()=>{player.stop();stopBeat?.()}
  root.ontapestop=stop
  function ear() {
    if (!m.beats) return
    stop()
    const composing=m.composing
    const back=()=>{
      stop()
      if (location.hash==='#beat') history.replaceState(null,'',base||location.pathname)
      if (m.statsResult) output()
      else front(true)
      if (composing) paper(false)
    }
    root.classList.add('tp-ear')
    stopBeat=openBeat(root,m,back)
  }
  function draw() {
    stopBeat?.()
    stopBeat=null
    root.classList.remove('tp-ear')
    const status=pick('#refresh-note')
    root.innerHTML=opener(m)
    if (status) pick('.tp-head').after(status)
  }
  function setSide(side,pair) {
    stop()
    m.draft=''
    m.side=side
    m.progress=books[+side.weekly]
    m.saved=m.progress.book
    m.suggested=!pair
    m.pair=pair || newGame(side,m.saved)
    m.statsResult=false
    m.expanded=false
    m.week=''
    m.compare=false
    m.before=null
  }
  function front(focus=false) {
    m.stats=crossings(m.side.rows,m.pair)
    m.depth=m.gift?.depth || m.stats.jump
    m.statsResult=false
    m.turnDraft=null
    m.composing=false
    m.receiving=false
    draw()
    reached('music_open')
    if (m.side.weekly) reached('music_weekly')
    if (m.progress.temporary) reached('storage_unavailable')
    if (focus) top()
  }
  function top() {
    window.scrollTo(0,0)
    pick('#tp-title')?.focus({preventScroll:true})
  }
  function output() {
    m.contrast=contrast(m.side.rows,m.pair,mixFor(m.side).filter(p=>!m.saved.has(pairId(p))))
    m.composing=false
    m.receiving=false
    draw()
    pick('.tp-pane').innerHTML=result(m)
    reached('redraw')
    top()
  }
  function paper(receiving) {
    m.composing=!receiving
    m.receiving=receiving
    pick('.tp-pane').innerHTML=message(m)
    top()
    if (!receiving && !m.gift?.pick) pick('#tp-song').focus({preventScroll:true})
  }
  function leaveGift() {
    if (m.gift || readSelection(location.hash)) history.replaceState(null,'',base||location.pathname)
    m.gift=null
    m.missed=false
  }
  function reset(side,pair) {
    leaveGift()
    setSide(side,pair)
    front(true)
  }
  function changePeriod(side) {
    action('switch_period')
    const {pair,draft,composing}=m
    // Only a continuous editing session may resume the original turn.
    // The other period never inherits a win or the chosen playback range.
    const turn=composing && (hasTurn(m) ? {
      side:m.side,depth:m.depth,answer:m.answer,firstAnswer:m.firstAnswer
    } : m.turnDraft)
    reset(side,pair)
    m.draft=draft
    if (!composing) return
    if (turn && side===turn.side) {
      m.playedSide=side
      m.answer=turn.answer
      m.firstAnswer=turn.firstAnswer
      m.depth=turn.depth
      m.statsResult=true
      reached('resume_turn')
    } else m.turnDraft=turn
    paper(false)
  }
  function clearSongError(input) {
    input.removeAttribute('aria-invalid')
    pick('#tp-song-error').textContent=''
  }
  async function share(what) {
    const copy=pick('.tp-copy')
    const omit=what==='share' || what==='pass'
    const title=omit?'':songText(m.draft)
    const input=pick('#tp-song')
    if (input) clearSongError(input)
    if (!omit) {
      if (!title) {
        action('song_invalid')
        const error=pick('#tp-song-error')
        copy.replaceChildren()
        error.textContent=m.draft.trim()?'곡 제목을 글자나 숫자로 다시 적어 주세요.':'곡 제목을 입력해 주세요.'
        input.setAttribute('aria-invalid','true')
        input.focus({preventScroll:true})
        if (input.getBoundingClientRect().top<0 || error.getBoundingClientRect().bottom>innerHeight)
          input.scrollIntoView({block:'center'})
        return
      }
      input.value=title
      pick('.tp-preview').innerHTML=previewLinks(m)
    }
    const url=new URL(base||location.pathname,location.origin)
    const label=m.side.weekly?'주간 퀴즈와 3초 소리':'9주 퀴즈와 9초 소리'
    const invite=passTurn(m) && what!=='share'
    url.hash=giftHash(m.pair,title,m.depth,m.side.weekly ? m.side.reference : '',invite)
    if (what==='native' && navigator.share) {
      try {
        await navigator.share({title:'줄줄팡! '+labelPair(m.pair),url:url.href})
        action('native_done')
        if (copy.isConnected) reached('use')
        copy.textContent='공유 창을 닫았어요.'
      } catch (e) {
        if (e.name==='AbortError') action('native_cancel')
        else manual(copy,url.href,m.pair,title,invite)
      }
    } else {
      try {
        await navigator.clipboard.writeText(url.href)
        action(invite?'copy_turn':title?'copy_song':'copy_quiz')
        if (copy.isConnected) reached('use')
        copy.textContent=invite?'선곡권 링크를 복사했어요. 친구에게 보내세요.':title?'곡 링크를 복사했어요. 친구에게 붙여 넣어 주세요.':label+' 링크를 복사했어요.'
        if (copy.isConnected) copy.scrollIntoView({block:'nearest'})
      } catch {manual(copy,url.href,m.pair,title,invite)}
    }
  }
  function adjust(selector) {
    m.expanded=pick('.tp-values').open
    const old=pick(selector)?.getBoundingClientRect().top
    pick('.tp-read').outerHTML=proof(m)
    pick('.tp-discovery').innerHTML=discovery(m)
    pick('[data-tp=listen] b').textContent=m.depth+'위까지'
    pick('.tp-range').textContent=m.depth+'위까지 두 앱이 함께 나온 답 '+m.stats.counts[m.depth]+'개'
    const node=pick(selector)
    node?.focus({preventScroll:true})
    if (node && old!=null) window.scrollBy(0,node.getBoundingClientRect().top-old)
    pick('[aria-live]').textContent=pick('.tp-readout').textContent+', '+pick('.tp-witness p').textContent
  }

  root.oninput=e=>{
    if (e.target.id==='tp-song') {
      m.draft=e.target.value
      if (songText(m.draft)) reached('song_ready')
      clearSongError(e.target)
      pick('.tp-copy').replaceChildren()
      pick('.tp-preview').innerHTML=previewLinks(m)
    }
  }
  root.onchange=e=>{
    const {app}=e.target.dataset
    if (app==null) return
    const pair=m.pair.slice()
    pair[Number(app)]=Number(e.target.value)
    if (!apps[pair[Number(app)]]) return
    if (pair[0]===pair[1]) pair[1-Number(app)]=m.pair[Number(app)]
    m.draft=''
    m.pair=pair
    m.suggested=false
    if (readSelection(location.hash)) history.replaceState(null,'','#apps/'+pair.join(''))
    m.before=null
    front()
    reached('music_pick')
    action(app==='0'?'music_left':'music_right')
    pick('[data-app="'+app+'"]').focus({preventScroll:true})
    pick('[aria-live]').textContent=labelPair(pair)+' 선택'
  }
  root.onclick=e=>{
    const b=e.target.closest('button')
    if (!b || !root.contains(b)) return
    const {tp,pair,depth,weekPick,step,guess}=b.dataset
    // Pressing the selected period again must not reset the pair or a draft.
    if ((tp==='fixed' && !m.side.weekly) || (tp==='live' && m.side.weekly)) return
    if (tp==='again' || tp==='difference') reached('replay_change')
    if (tp==='flip' || tp==='reverse') reached('compare_order')
    if (tp==='next') reached('new_pair')
    if (tp==='listen' || tp==='slow' || tp==='save' || tp==='difference' || tp==='again' || tp==='reverse') return player.play(b)
    if (tp==='flip') {
      const target=pick('[data-tp=reverse]')
      target.focus({preventScroll:true})
      pick('.tp-order').scrollIntoView({block:'center'})
      return player.play(target)
    }
    stop()
    if (pair) {
      action(m.saved.has(pairId(Array.from(pair,Number)))?'music_restore':'retry_pair')
      return reset(m.side,m.progress.order(Array.from(pair,Number)))
    }
    if (depth) {
      action('top_'+depth)
      m.depth=Number(depth)
      m.week=''
      return adjust('[data-depth="'+depth+'"]')
    }
    if (step) {
      const weeks=[...new Set(m.stats.samples.map(s=>s.week))]
      const active=pick('[data-week-pick][aria-pressed=true]').dataset.weekPick
      const to=weeks[weeks.indexOf(active)+Number(step)]
      if(!to)return
      action('week_select')
      m.week=to
      return adjust('[data-step="'+step+'"]')
    }
    if (weekPick) {
      action('week_select')
      m.week=weekPick
      return adjust('[data-week-pick="'+weekPick+'"]')
    }
    switch (tp) {
      case 'book': {
        const book=pick('.tp-book')
        book.open=true
        book.querySelector('summary').focus({preventScroll:true})
        book.scrollIntoView({block:'start'})
        return
      }
      case 'ear': return ear()
      case 'fixed': return changePeriod(fixed)
      case 'live': return changePeriod(live)
      case 'count':
      case 'yes':
      case 'no':
        m.answer=tp==='count'?Number(guess):tp==='yes'
        if (m.gift) m.progress.reveal(m.pair)
        action(m.saved.has(pairId(m.pair))?'music_retry':'music_first')
        m.firstAnswer=m.progress.mark(m.pair,m.answer)
        if (m.firstAnswer===null || m.gift) reached('music_practice')
        if (m.progress.temporary) reached('storage_unavailable')
        m.playedSide=m.side
        m.recent=m.pair
        m.depth=m.gift?.depth || m.stats.jump
        m.statsResult=true
        output()
        reached('music_result')
        break
      case 'gift':
        m.progress.reveal(m.pair)
        return paper(true)
      case 'pass':
        if (passTurn(m)) return share('pass')
        break
      case 'write':
      case 'reply': return paper(false)
      case 'share':
      case 'native':
      case 'make': return share(tp)
      case 'back': return m.statsResult ? output() : front(true)
      case 'switch': {
        const other=m.side.weekly?fixed:live
        const values=crossings(other.rows,m.pair)
        m.draft=''
        m.side=other
        m.stats=values
        reached('music_compare')
        m.compare=true
        m.before=null
        // Only the period changes. The dial still means the same rank.
        m.week=''
        m.expanded=false
        m.progress=books[+other.weekly]
        m.progress.reveal(m.pair)
        m.saved=m.progress.book
        output()
        break
      }
      case 'next': {
        if (m.contrast) {
          const before={...m.contrast,pair:m.pair}
          leaveGift()
          setSide(m.side,before.next)
          m.before=before
          return front(true)
        }
        const order=mixFor(m.side)
        const i=order.findIndex(p=>pairId(p)===pairId(m.pair))
        const after=order.slice(i+1).concat(order.slice(0,i+1))
        const next=after.find(p=>!m.saved.has(pairId(p)) && pairId(p)!==pairId(m.pair)) || after[0]
        return reset(m.side,next)
      }
    }
  }
  const pending=root.querySelector('input[name="tp-opening"]:checked')?.value
  const early=(!hash || hash==='#apps/01') && ['yes','no'].includes(pending) && pending
  setSide(pinned?live:fixed,gift?.pair || selected || (beatRoute || early ? [0,1] : null))
  front()
  if (gift?.pick) {
    if (!m.missed) m.progress.reveal(m.pair)
    m.draft=gift.title
    paper(false)
  }
  if (early) pick('[data-tp="'+early+'"]').click()
  if (beatRoute) {
    if(m.beats) ear()
    else pick('.tp-monday').textContent='두 주를 함께 들을 수 있는 자료가 부족해요. 지금은 9주 모음으로 즐겨 주세요.'
  }
  return true
}
