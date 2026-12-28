import {answerOnce,updateLink} from './choice.mjs'
import {reached,action} from './usage.mjs'
import {apps,allPairs,crossings,pairId,contrast} from './ranks.mjs'
import {beatDeck,listeningPairs,listeningTurn,restoreTrack} from './beat.mjs'
import {openBeat} from './beatview.mjs'
import {answers,fixed,sameWeek,wonRound,orderGame,revealedBy,puzzleClips,labelPair,liveSide,mixFor,newGame,readGift,readSelection,songText} from './tape.mjs'
import {opener,proof,result,readOffer,orderPanel,orderSlice,hasTurn,discovery} from './tapeview.mjs'
import {editSong,showPlan,startCopy} from './itinerary.mjs'
import {letterEditor,message,passTurn,matchingRematch} from './tapeletter.mjs'
import {secondTurn} from './second.mjs'
import {omitted} from './recount.mjs'
import {tapePlayer} from './tapeplayer.mjs'

// Survives topic changes in the same document when localStorage is blocked.
const session=new Map()
// One active draft can cross topics in this document. A reply belongs only to
// its exact incoming link. Keep its edits out of the URL and browser storage.
let pausedSong
// At most one unfinished second-song reply. Only exact back navigation in
// this document can restore it. The draft never enters a URL or storage.
let heldReply
function returnToReply(event) {
  if (!pausedSong?.letter || !['#cafe','#pizza'].includes(location.hash) ||
      !event.target.closest('[data-topic="side-a"]') || event.defaultPrevented ||
      event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  location.hash=pausedSong.letter
}

export function noteMusicBoard(board,level) {
  if (level?.topic!=='music') return
  const week=liveSide(board)
  const visible=puzzleClips(week,board.services,level)
  if (!visible.size) return
  const progress=answers(week,undefined,session)
  for (const pair of allPairs) {
    if (revealedBy(week,pair,visible)) progress.reveal(pair)
  }
}

export function mountTape(board,base,hash,replay=board,keyless=false) {
  const gift=readGift(hash)
  const selected=readSelection(hash)
  const beatRoute=hash==='#beat'
  if (hash && !gift && !selected && !beatRoute) return false
  const weekly=liveSide(gift?.ref && gift.ref===replay?.reference ? replay : board)
  const live=weekly && mixFor(weekly).length ? weekly : null
  if (gift?.ref && replay && (!live || gift.ref!==replay.reference)) return false
  let root=document.getElementById('tape')
  if (!root) {
    root=document.createElement('section')
    root.id='tape'
    document.getElementById('shell').before(root)
  }
  const pick=s=>root.querySelector(s)
  root.removeEventListener('click',returnToReply)
  const books=[answers(fixed,undefined,session),live && answers(live,undefined,session)]
  const pinned=gift?.ref && live && gift.ref===replay?.reference
  const archived=pinned && (board.reference!==live.reference || replay.state==='archive')
  const m={board,base,live,gift,keyless,draft:'',statsResult:false,missed:!!gift?.ref && !pinned,archived}
  m.recent=books[0].recent()
  m.weeks=restoreTrack(live,root.dataset.prior)
  const deck=beatDeck(m.weeks,[0,1])
  m.beats=deck.length
  m.listening=listeningPairs(m.weeks,deck)
  if (m.beats) m.beatHistory=answers({...live,beat:true},undefined,session)
  document.documentElement.dataset.tape='play'
  root.setAttribute('role','main')
  root.setAttribute('aria-label','줄줄팡 여행 첫 곡 내기')
  root.removeAttribute('inert')

  const overlap=sameWeek(fixed,live)
  const clips=new Map()
  function exposed(pair,rows) {
    if (!live || !pair) return
    const key=pairId(pair)
    const seen=clips.get(key) || new Set()
    for (const row of rows) seen.add(row.ai)
    clips.set(key,seen)
    if (revealedBy(live,pair,seen)) books[1].reveal(pair)
  }
  const player=tapePlayer(root,m,exposed)
  let stopBeat
  const stop=()=>{player.stop();stopBeat?.()}
  root.ontaperecord=key=>{
    if (m.gift) return
    if (root.classList.contains('tp-ear')) return pick('.tp-pane')?.onbeatmark?.(key)
    const count=m.progress?.refresh(key,m.pair)
    const listening=m.beatHistory?.refresh(key,m.pair)
    const rule=pick('.tp-rule')
    const ear=listeningTurn(m)
    if (!rule || !(ear?listening:count)) return
    const first=(ear?m.beatHistory.book:m.saved).get(pairId(m.pair))
    const winner=(ear?first:wonRound(first,m.stats,m.pair))?'내':'친구'
    rule.setAttribute('role','status')
    rule.textContent=first===null?'다른 탭에서 답을 봤어요. 이번엔 연습!':
      '다른 탭에서 먼저 풀었어요. 첫 곡은 '+winner+' 차례예요.'
  }
  root.ontapestop=()=>{
    stop()
    const copy=pick('.tp-copy')
    if (copy) startCopy(copy)
    root.ontapeclear=()=>{
      heldReply=null
      pausedSong=null
      root.removeEventListener('click',returnToReply)
    }
    pausedSong=null
    if (!['#cafe','#pizza'].includes(location.hash) ||
        !(m.bonus || m.rematchDraft || m.draft || m.second || m.swapped?.draft || m.swapped?.second ||
          m.gift && (m.composing || (m.receiving && !m.accepted) || m.extension || m.replyDraft))) return
    const {draft,second,duo,depth,pair,answer,firstAnswer,composing,statsResult,compare,range,more}=m
    pausedSong={bonus:m.bonus,rematchDraft:m.rematchDraft,omit:m.omit,draft,second,duo,depth,pair,answer,firstAnswer,composing,statsResult,compare,range,more,
      letter:m.gift?hash:'',returnLetter:m.returnLetter,receiving:m.receiving,extension:m.extension,replyDraft:m.replyDraft,
      confirmed:m.confirmed,keepFirst:m.keepFirst,beatTurn:m.beatTurn,turnDraft:m.turnDraft && {...m.turnDraft,side:m.turnDraft.side.weekly},
      week:m.side.weekly?m.side.reference:'',played:m.playedSide?.weekly,
      swapped:m.swapped,edition:m.compare?live?.reference:null}
    if (m.gift) root.addEventListener('click',returnToReply)
  }
  function ear(pair=m.pair,resume) {
    if (!m.beats) return
    stop()
    const composing=m.composing
    const back=()=>{
      stop()
      if (location.hash==='#beat') history.replaceState(null,'',(base||location.pathname)+'?play')
      if (m.statsResult) output()
      else front(true)
      if (composing) paper(false)
    }
    root.classList.add('tp-ear')
    const write=turn=>{
      remember()
      leaveGift()
      setSide(live,turn.pair)
      front()
      clearDraft()
      m.beatTurn=turn
      restore()
      m.depth=3
      m.recent=turn.pair
      reached('beat_song')
      paper(false)
    }
    stopBeat=openBeat(root,m,back,exposed,write,pair,resume)
  }
  function draw() {
    stopBeat?.()
    stopBeat=null
    root.classList.remove('tp-ear')
    const status=pick('#refresh-note')
    root.innerHTML=opener(m)
    if (status) pick('.tp-pane').after(status)
  }
  // A changed pair starts blank. Going back to the exact same reels in this
  // page can recover unfinished songs. Never import them into another link.
  const drafts=new Map()
  const draftKey=()=>{
    const source=m.turnDraft?.side || m.side
    const game=m.beatTurn || m.turnDraft?.beatTurn?'listen':source.weekly?'weekly':'collection'
    return game+':'+m.pair.join('')
  }
  function remember() {
    if (m.gift || !m.side) return
    if (m.draft || m.second) drafts.set(draftKey(),{draft:m.draft,second:m.second,duo:m.duo,keepFirst:m.keepFirst})
    else drafts.delete(draftKey())
  }
  function restore() {
    if (!m.gift && drafts.has(draftKey())) Object.assign(m,drafts.get(draftKey()))
  }
  function clearDraft() {
    m.draft=''
    m.second=''
    m.duo=false
    m.returnLetter=false
    m.confirmed=false
    m.keepFirst=''
  }
  function setSide(side,pair) {
    stop()
    clearDraft()
    m.beatTurn=null
    m.turnDraft=null
    m.side=side
    m.progress=books[+side.weekly]
    m.saved=m.progress.book
    m.suggested=!pair
    m.pair=pair || newGame(side,m.saved)
    restore()
    m.statsResult=false
    m.expanded=false
    m.week=''
    m.compare=false
    m.swapped=null
    m.bonus=null
    m.rematchDraft=null
    m.before=null
  }
  // Old count links do not disclose the winner of an adjacent-order quiz.
  // They are still playable, without retiring that separate question.
  const otherQuestion=()=>m.gift && !m.gift.order && !!orderGame(m.side,m.pair,m.stats)
  function revealGift() {
    if (!m.missed && !otherQuestion()) m.progress.reveal(m.pair)
  }
  function front(focus=false) {
    m.stats=crossings(m.side.rows,m.pair)
    m.order=m.gift ? m.gift.order && orderGame(m.side,m.pair,m.stats) :
      orderGame(m.side,m.pair,m.stats,m.saved.get(pairId(m.pair)))
    m.range=m.gift?.range || 'near'
    m.omit=m.gift?.omit || ''
    m.more=false
    m.depth=m.gift?.depth || m.stats.jump
    m.statsResult=false
    m.turnDraft=null
    m.beatTurn=null
    m.composing=false
    m.receiving=false
    draw()
    if (!m.gift) showPlan(pick('.tp-front'))
    updateLink(root)
    reached('music_open')
    if (m.side.weekly) reached('music_weekly')
    if (m.progress.temporary) reached('storage_unavailable')
    if (focus) top()
  }
  function top() {
    window.scrollTo(0,0)
    pick('#tp-title')?.focus({preventScroll:true})
  }
  // A folded table has not given anything away. Retire a weekly bet only
  // when a visible example, the full list or a period comparison settles it.
  function noteOrder() {
    if (!overlap || m.side!==fixed) return
    const details=pick('.tp-samples')
    if (!details || m.more) return books[1].reveal(m.pair)
    const {range,sample,rows}=orderSlice(m)
    const observe=()=>{
      if (!details.isConnected) return
      if (details.open && range==='all') return books[1].reveal(m.pair)
      const shown=details.open?rows:[sample]
      exposed(m.pair,shown.filter(r=>r.week===live.last))
    }
    details.ontoggle=observe
    observe()
  }
  function output() {
    m.contrast=contrast(m.side.rows,m.pair,mixFor(m.side).filter(p=>!m.saved.has(pairId(p))))
    m.composing=false
    m.receiving=false
    draw()
    pick('.tp-pane').innerHTML=result(m)
    noteOrder()
    if (!m.gift) showPlan(pick('.tp-copy'))
    const more=pick('.tp-listen-more')
    if (more) more.ontoggle=()=>{
      if (!more.isConnected) return
      m.more=more.open
      if (m.more) {
        if (overlap && m.side===fixed) books[1].reveal(m.pair)
        reached('read_more')
      }
      else stop()
    }
    reached('redraw')
    top()
  }
  function paper(receiving,{focusNext=false,confirmed=false,choice}={}) {
    m.confirmed=confirmed
    m.composing=!receiving
    m.receiving=receiving
    if (receiving) m.returnLetter=false
    pick('.tp-pane').innerHTML=message(m)
    if (choice || !receiving && !m.gift) showPlan(pick('.tp-copy'),choice)
    top()
    if (!receiving && !confirmed && (focusNext || !m.gift?.pick)) {
      const input=pick(focusNext?'#tp-second':'#tp-song')
      input.focus({preventScroll:true})
      const rect=input.getBoundingClientRect()
      const height=window.visualViewport?.height || innerHeight
      if (rect.bottom>height-50 || rect.top<0) input.scrollIntoView({block:'center'})
    }
  }
  function leaveGift() {
    if (m.gift || readSelection(location.hash)) history.replaceState(null,'',(base||location.pathname)+'?play')
    m.gift=null
    m.extension=null
    m.replyDraft=null
    m.missed=false
  }
  function reset(side,pair) {
    remember()
    leaveGift()
    setSide(side,pair)
    front(true)
  }
  function changePeriod(side) {
    action('switch_period')
    const {pair,draft,second,duo,composing,beatTurn,keepFirst}=m
    // Only a continuous editing session may resume the original turn.
    // The other period never inherits a win or the chosen playback range.
    const turn=composing && (hasTurn(m) ? {
      side:m.side,depth:m.depth,range:m.range,omit:m.omit,answer:m.answer,firstAnswer:m.firstAnswer
    } : beatTurn?{side:m.side,beatTurn}:m.turnDraft)
    reset(side,pair)
    if (!composing) return
    Object.assign(m,{draft,second,duo,keepFirst})
    if (turn?.beatTurn && side===turn.side) {
      m.beatTurn=turn.beatTurn
      m.depth=3
    } else if (turn && side===turn.side) {
      m.playedSide=side
      m.answer=turn.answer
      m.firstAnswer=turn.firstAnswer
      m.depth=turn.depth
      m.range=turn.range
      m.omit=turn.omit
      m.statsResult=true
      reached('resume_turn')
    } else m.turnDraft=turn
    paper(false)
  }
  // Two drafts may exist for this pair during a comparison. Keep the one
  // under the other tab separate from the turn that actually won the bet.
  function compareSide(other) {
    const next=m.swapped
    m.swapped={draft:m.draft,second:m.second,duo:m.duo,keepFirst:m.keepFirst}
    clearDraft()
    if (next) Object.assign(m,next)
    m.side=other
    m.stats=crossings(other.rows,m.pair)
    m.week=''
    m.expanded=false
    m.progress=books[+other.weekly]
    m.progress.reveal(m.pair)
    m.saved=m.progress.book
  }
  function beginSecond(turn) {
    stop()
    m.bonus=turn
    secondTurn(root,m,turn,second=>{
      m.bonus=null
      if (turn.local) {
        if (second && !m.second) {
          m.rematchDraft=null
          m.duo=true
          m.second=second
          action('join_second')
          reached('song_extend')
          return paper(false,{focusNext:!!songText(m.draft)})
        }
        m.rematchDraft=turn.draft?{...turn,pair:m.pair.join('')}:null
        return output()
      }
      heldReply=turn.draft?{hash,turn}:null
      location.hash='#apps/'+m.pair.join('')
    })
  }
  function focusCut() {
    const target=pick('.tp-cut-score,.tp-tug')
    target?.focus({preventScroll:true})
    target?.scrollIntoView({block:'center'})
  }
  function filterByAI(id,fromSelect) {
    if (id && !omitted(m.order,m.range,id)) return
    const select=pick('select[data-omit]')
    const top=select?.getBoundingClientRect().top
    const unfolded=pick('.tp-order-method')?.open
    const samples=pick('.tp-samples').open
    startCopy(pick('.tp-copy'))
    m.omit=id
    pick('.tp-order-data').outerHTML=orderPanel(m)
    if (unfolded) pick('.tp-order-method').open=true
    pick('.tp-samples').open=samples
    noteOrder()
    action('omit_service')
    if (!fromSelect) return focusCut()
    const next=pick('select[data-omit]')
    next.focus({preventScroll:true})
    window.scrollBy(0,next.getBoundingClientRect().top-top)
  }
  function adjust(selector) {
    m.expanded=pick('.tp-values').open
    const old=pick(selector)?.getBoundingClientRect().top
    pick('.tp-read').outerHTML=proof(m)
    const summary=pick('.tp-discovery')
    if (summary) summary.innerHTML=discovery(m)
    pick('[data-tp=listen] b').textContent=m.depth+'위까지'
    pick('.tp-range').textContent=m.depth+'위까지 두 앱이 함께 나온 답 '+m.stats.counts[m.depth]+'개'
    const node=pick(selector)
    const focus=node?.disabled?pick('[data-week-pick][aria-pressed=true]'):node
    focus?.focus({preventScroll:true})
    if (node && old!=null) window.scrollBy(0,node.getBoundingClientRect().top-old)
    if (focus && focus!==node) focus.scrollIntoView({block:'nearest',inline:'nearest'})
    pick('[aria-live]').textContent=pick('.tp-readout').textContent+', '+pick('.tp-witness p').textContent
  }

  const share=letterEditor(root,m,choice=>{
    paper(false,{confirmed:true,choice})
  })
  root.onchange=e=>{
    if (e.target.matches('select[data-omit]')) {
      return filterByAI(e.target.value,true)
    }
    const {app}=e.target.dataset
    if (app==null) return
    const pair=m.pair.slice()
    pair[Number(app)]=Number(e.target.value)
    if (!apps[pair[Number(app)]]) return
    if (pair[0]===pair[1]) pair[1-Number(app)]=m.pair[Number(app)]
    remember()
    clearDraft()
    m.pair=pair
    restore()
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
    if (e.target.closest('.tp-choices a[aria-current]')) {
      e.preventDefault()
      return
    }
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
    if (tp==='range') {
      const scope=b.dataset.scope
      if (scope===m.range) return
      startCopy(pick('.tp-copy'))
      action(scope==='near'?'order_tight':scope==='skip'?'order_skip':'order_all')
      const visible=pick('.tp-samples').open
      const byMethod=pick('.tp-order-method')?.open
      const atTop=window.scrollY<1
      const offset=b.getBoundingClientRect().top
      m.range=scope
      m.omit=''
      pick('.tp-order-data').outerHTML=orderPanel(m)
      pick('.tp-samples').open=visible
      if (byMethod && pick('.tp-order-method')) pick('.tp-order-method').open=true
      noteOrder()
      const next=pick('[data-tp=range][aria-pressed=true]')
      next.focus({preventScroll:true})
      const rect=next.getBoundingClientRect()
      if (atTop && rect.bottom<=window.innerHeight) window.scrollTo(0,0)
      else window.scrollBy(0,rect.top-offset)
      reached('compare_order')
      return
    }
    if (pair) {
      const apps=Array.from(pair,Number)
      const book=listeningTurn(m,apps)?m.beatHistory:m.progress
      action(book.book.has(pairId(apps))?'music_restore':'retry_pair')
      return reset(m.side,book.order(apps))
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
      case 'remove-ai': return filterByAI(b.dataset.service,false)
      case 'check-cut': {
        const row=pick('.tp-removed')
        if (!row) return
        pick('.tp-samples').open=true
        row.tabIndex=-1
        row.focus({preventScroll:true})
        row.scrollIntoView({block:'center'})
        action('check_cut')
        return
      }
      case 'back-cut':
      case 'to-ticket': return focusCut()
      case 'hand': {
        const draft=matchingRematch(m)
        if (draft) m.rematchDraft=null
        return beginSecond(draft || {local:true,range:m.range,omit:m.omit,round:'bet'})
      }
      case 'book': {
        const book=pick('.tp-book')
        book.open=true
        book.querySelector('summary').focus({preventScroll:true})
        book.scrollIntoView({block:'start'})
        return
      }
      case 'ear': return ear(b.hasAttribute('data-last-pair')?m.recent:m.pair)
      case 'fixed': return changePeriod(fixed)
      case 'live': return changePeriod(live)
      case 'seat':
      case 'count':
      case 'yes':
      case 'no':
        return answerOnce(b,()=>{
          m.answer=tp==='seat'?'app'+b.dataset.appId:tp==='count'?Number(guess):tp==='yes'
          if (m.gift) revealGift()
          else if (listeningTurn(m)) m.progress.reveal(m.pair)
          action(m.saved.has(pairId(m.pair))?'music_retry':'music_first')
          action(tp==='seat'?'music_adjacent':tp==='count'?'music_count':'music_together')
          const first=m.progress.order(m.pair)
          if (!m.gift && m.saved.get(pairId(m.pair))!=null && first[0]!==m.pair[0]) {
            remember()
            clearDraft()
            m.pair=first
            restore()
            m.stats=crossings(m.side.rows,m.pair)
            m.order=orderGame(m.side,m.pair,m.stats,m.answer)
          }
          m.firstAnswer=m.gift?null:m.progress.mark(m.pair,m.answer)
          if (m.firstAnswer===null || m.gift) reached('music_practice')
          if (m.progress.temporary) reached('storage_unavailable')
          m.playedSide=m.side
          m.recent=m.pair
          m.depth=m.gift?.depth || m.stats.jump
          m.statsResult=true
          output()
          reached('music_result')
        },m.progress.choice(m.pair))
      case 'gift':
        revealGift()
        return paper(true)
      case 'pass':
        if (passTurn(m)) return share('pass')
        break
      case 'accept': {
        if (!m.receiving || !m.gift?.title || m.gift.pick) return
        const url=new URL(base || location.pathname,location.origin)
        url.hash=hash
        const {title,second}=m.gift
        const plan=showPlan(pick('.tp-copy'),{topic:'music',title,second,url:url.href,local:true})
        plan.open=true
        plan.querySelector('summary').focus({preventScroll:true})
        plan.scrollIntoView({block:'nearest'})
        m.accepted=true
        action('song_accept')
        reached('use')
        return
      }
      case 'extend':
        reached('song_extend')
        if (m.receiving) {
          m.keepFirst=m.gift.title
          m.returnLetter=true
          m.draft=m.gift.title
          m.second=m.extension?.second ?? m.gift.second ?? ''
        } else {
          if (m.confirmed) m.keepFirst=m.draft
          const next=songText(matchingRematch(m)?.draft||'')
          if (!m.second && next) {
            m.second=next
            m.rematchDraft=null
            action('resume_second')
          }
        }
        m.duo=true
        return paper(false,{focusNext:!!songText(m.draft)})
      case 'single':
        if (!m.gift) editSong()
        m.duo=false
        return paper(false)
      case 'propose':
        if (passTurn(m) && !m.duo) return share(tp)
        break
      case 'edit':
        if (!m.gift) m.keepFirst=''
        return paper(false)
      case 'write': return paper(false)
      case 'reply':
        clearDraft()
        if (m.replyDraft) Object.assign(m,m.replyDraft)
        m.returnLetter=true
        return paper(false)
      case 'keep':
      case 'bet':
      case 'match':
      case 'share':
      case 'native':
      case 'make': return share(tp)
      case 'back':
        if (m.beatTurn || m.turnDraft) {
          const beat=m.beatTurn
          remember()
          clearDraft()
          front()
          restore()
          if (beat) return ear(beat.pair,beat)
          return top()
        }
        if (m.returnLetter && m.gift?.title) {
          if (m.keepFirst) m.extension={second:m.second}
          else m.replyDraft={draft:m.draft,second:m.second,duo:m.duo,keepFirst:m.keepFirst}
          clearDraft()
          return paper(true)
        }
        return m.statsResult ? output() : front(true)
      case 'switch': {
        compareSide(m.side.weekly?fixed:live)
        reached('music_compare')
        m.compare=true
        m.before=null
        // Only the period changes. The dial still means the same rank.
        output()
        break
      }
      case 'verdict':
        if (!m.compare || !m.playedSide) return
        if (m.side!==m.playedSide) compareSide(m.playedSide)
        m.order=typeof m.answer==='string' && orderGame(m.side,m.pair,m.stats,m.answer)
        m.compare=false
        reached('return_result')
        return output()
      case 'next': {
        if (m.contrast) {
          const before={...m.contrast,pair:m.pair}
          remember()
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
  root.ontapeclear=note=>{
    heldReply=null
    m.rematchDraft=null
    pausedSong=null
    drafts.clear()
    m.extension=null
    m.replyDraft=null
    m.swapped=null
    if (!m.gift) m.keepFirst=''
    m.draft=m.keepFirst || ''
    m.second=''
    m.duo=!!m.keepFirst
    if (m.bonus) {
      m.bonus.draft=''
      beginSecond(m.bonus)
      pick('.tp-copy')?.after(note)
      return
    }
    if (m.composing) {
      m.confirmed=false
      pick('.tp-pane').innerHTML=message(m)
      pick('.tp-copy').after(note)
    }
    const offer=pick('.tp-out [data-tp=write]')
    if (offer) offer.innerHTML=readOffer(m)
  }
  const resume=gift && heldReply?.hash===hash?heldReply.turn:null
  if (gift) heldReply=null
  const pause=pausedSong
  pausedSong=null
  const sameDraft=pause && (pause.letter?pause.letter===hash && !!pause.week===!!pinned:
    !gift && !beatRoute && (!selected || selected.join('')===pause.pair.join('')))
  if (sameDraft &&
      (!pause.week || pause.week===live?.reference) && (!pause.edition || pause.edition===live?.reference)) {
    const {week,played,composing,statsResult,letter,receiving,...draft}=pause
    setSide(week?live:fixed,draft.pair)
    front()
    Object.assign(m,draft)
    if (statsResult) {
      m.statsResult=true
      m.playedSide=played?live:fixed
      output()
      if (hasTurn(m)) reached('resume_turn')
    }
    if (m.turnDraft) m.turnDraft.side=m.turnDraft.side?live:fixed
    if (draft.beatTurn && !m.beats) m.beatTurn=null
    if (composing) paper(false,{confirmed:!!m.confirmed,focusNext:!!m.keepFirst})
    if (receiving) paper(true)
    if (draft.bonus) beginSecond(draft.bonus)
    reached('resume_draft')
    return true
  }
  const readClue=!!pick('.tp-clue[open]') && !!pick('input[name="tp-opening"]')
  const pending=root.querySelector('input[name="tp-opening"]:checked')?.value
  const early=(!hash || hash==='#apps/01') && ['yes','no','app0','app1'].includes(pending) && pending
  setSide(pinned?live:fixed,gift?.pair || selected || (beatRoute || early || readClue ? [0,1] : null))
  front()
  if (readClue && !gift && (!hash || hash==='#apps/01')) pick('.tp-clue').open=true
  if (gift?.pick || gift?.title) reached('music_link')
  if (gift?.range) reached('comparison_received')
  if (gift?.second) reached('duo_received')
  if (gift?.round) {
    revealGift()
    beginSecond(resume || {...gift})
    return true
  }
  if (gift?.pick) {
    revealGift()
    m.draft=gift.title
    paper(false)
  }
  if (gift?.title && !gift.pick) {
    revealGift()
    paper(true)
  }
  // Honour only a pending control belonging to the same type of round. Old
  // saved rounds can use a different question from the public opening HTML.
  if (early) {
    const button=pick(early.startsWith('app')?'[data-app-id="'+early[3]+'"]':'[data-tp="'+early+'"]')
    if (button) {
      const status=document.getElementById('tp-loading')
      if (status) status.textContent='답을 골랐어요. 결과를 여는 중이에요.'
      document.documentElement.dataset.tape='answering'
      button.click()
    }
  }
  if (beatRoute) {
    if(m.beats) ear()
    else pick('.tp-monday').textContent='두 주를 함께 들을 수 있는 자료가 부족해요. 지금은 9주 모음으로 즐겨 주세요.'
  }
  return true
}
