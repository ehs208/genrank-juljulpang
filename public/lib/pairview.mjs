import {pairDeck, pairProgress} from './pairs.mjs'
import {el, source} from './view.mjs'
import {jelly} from './art.mjs'
import {serviceName} from './insights.mjs'
import {destinations} from './players.mjs'

const date=week=>week.replaceAll('-','.')
const choices=[[2,'2위 안에'],[3,'3위에서'],[0,'함께 없음']]
const art=[0,1,2,3,4,5,1,0,2]
function press(name,kind,fn) {
  const node=el('button',kind,name)
  node.type='button'
  node.onclick=fn
  return node
}
function link(name,href) {
  const a=el('a','',name)
  a.href=href
  a.target='_blank'
  a.rel='noopener noreferrer'
  return a
}
function face(i) {
  const span=el('span','pair-face')
  span.setAttribute('aria-hidden','true')
  span.innerHTML=jelly(art[i])
  return span
}

export function pairQuiz(board,group,before) {
  if (group.topic!=='music') return
  const deck=pairDeck(group.rows,before)
  if (!deck) return
  const progress=pairProgress(deck,board.reference,()=>localStorage)
  const origin=source(board,'music')
  const who=lane=>serviceName(board.services[lane],board.services)
  const oldWeek=deck.oldTwo===null?'':new Date(Date.parse(board.week)-7*86400000).toISOString().slice(0,10)
  function launch(track,tracks=[],onSong=()=>{}) {
    const root=el('div','pair-quiz')
    const head=el('div','pair-round')
    const title=el('h3','','각자 앱 하나씩 골라요')
    const tally=el('b')
    tally.setAttribute('role','status')
    const count=()=>{tally.textContent=progress.hits+'개 정답 / '+progress.tried+'쌍 도전'}
    head.append(title,tally)
    const sub=el('p','pair-hint','한 AI가 두 앱을 함께 추천했을까요?')
    sub.setAttribute('aria-live','polite')
    const rack=el('div','pair-rack')
    const stage=el('div','pair-answer')
    const note=el('p','pair-note')
    const stamp=el('p','pair-stamp')
    stamp.append('측정 주 '+date(board.week)+' ',link('출처: GenRank.com',origin))
    root.append(head,sub)
    const songs=el('div','pair-songs')
    function selectSong(value) {
      track=value
      onSong(value.player)
      for (const button of songs.children) {
        button.setAttribute('aria-pressed',String(+button.dataset.player===track.player))
      }
      const search=stage.querySelector('.pair-search')
      if (search) fillSearch(search)
    }
    if (tracks.length===2) {
      songs.setAttribute('role','group')
      songs.setAttribute('aria-label','어느 곡을 찾을까요?')
      for (const t of tracks) {
        const button=press(t.player+'P  '+t.title,'pair-song-choice',()=>selectSong(t))
        button.dataset.player=t.player
        songs.append(button)
      }
      selectSong(track||tracks[0])
      root.append(songs)
    }
    root.append(rack,stage,note,stamp)
    function fillSearch(search) {
      const ids=selected.map(item=>item.id)
      search.replaceChildren()
      for (const place of destinations(group.q,track.title)) {
        if (ids.includes(place.item.id)) search.append(link(place.label+'에서 찾기',place.href))
      }
      const label=stage.querySelector('.pair-song')
      if (label) label.textContent=track.title
      if (!search.childElementCount) search.textContent='고른 앱에서 이 곡을 바로 검색할 수 없어요.'
    }
    const prompt=()=>{
      note.textContent=!progress.saved?'저장이 꺼져 있어요. 이 화면에서 계속 풀 수 있어요.':
        progress.tried===deck.total?deck.total+'쌍을 모두 풀었어요! 새 측정이 열리면 다시 도전해요.':
        '첫 답만 기록해요. 이번 주 '+deck.total+'쌍을 맞혀 보세요.'
    }
    const selected=[]
    const buttons=deck.items.map((item,i)=>{
      const b=press('', 'pair-choice',()=>{
        const prev=selected.indexOf(item)
        if (prev>=0) selected.splice(prev,1)
        else {
          if (selected.length===2) selected.pop()
          selected.push(item)
        }
        pick()
      })
      b.append(face(i),el('span','pair-name',item.name))
      b.setAttribute('aria-label',item.name)
      rack.append(b)
      return b
    })
    function option(card) {
      const row=el('div','pair-options')
      row.setAttribute('role','group')
      row.setAttribute('aria-label','한 AI의 상위 세 개에서 두 앱이 함께 보이는 최소 범위')
      for (const [n,name] of choices) {
        const b=press(name,'pair-guess',()=>reveal(card,n))
        b.dataset.guess=n
        row.append(b)
      }
      return row
    }
    function next(card) {
      selected.length=0
      if (card) selected.push(card.a,card.b)
      pick()
      const first=stage.querySelector('button')||buttons[0]
      first.focus({preventScroll:true})
      root.closest('#content').scrollTop=0
    }
    function pick() {
      progress.refresh()
      rack.hidden=false
      stage.replaceChildren()
      count()
      prompt()
      buttons.forEach((b,i)=>{
        const pick=selected.indexOf(deck.items[i])
        b.setAttribute('aria-pressed',String(pick!==-1))
        b.dataset.slot=pick>=0?(pick+1)+'P':''
      })
      stamp.replaceChildren('측정 주 '+date(board.week)+' ',link('출처: GenRank.com',origin))
      const [a,b]=selected
      title.textContent=b?'둘 다 보려면?':a?'친구가 쓸 앱도 하나!':'각자 앱 하나씩 골라요'
      sub.textContent=b?'한 AI의 추천에서 두 앱이 처음 만나는 순위는? 3위까지만 봐요.':
        a?'이제 '+a.name+' 옆에 놓을 앱을 눌러요.':'두 앱을 함께 추천한 AI가 있을까요?'
      if (b) {
        const card=deck.get(a.id,b.id)
        stage.append(option(card))
        if (progress.seen(card)) stage.append(el('p','pair-repeat','이미 푼 쌍이에요. 다시 맞혀도 첫 기록은 남아요.'))
      } else if (!a && progress.next()) {
        stage.append(press('안 푼 쌍 골라 줘','pair-auto',()=>next(progress.next())))
      }
    }
    function reveal(card,guess) {
      const {a,b,now,past}=card
      const fresh=progress.mark(card,guess)
      const hit=guess===now.depth
      title.textContent=hit?'정답!':'아깝다!'
      count()
      prompt()
      rack.hidden=true
      const summary=now.best ? who(now.best.lane)+'의 '+now.depth+'위 안에 둘 다 있어요.':
        deck.lanes+'곳 모두 3위 안에 둘이 함께 없어요.'
      sub.textContent=summary
      const boardView=el('div','pair-report')
      const proof=el('table','pair-ranks')
      const line=el('tr')
      for (const [i,name] of ['AI 1~3위',a.name,b.name].entries()) {
        const cell=el('th')
        if(i) cell.append(face(deck.items.indexOf(i===1?a:b)))
        cell.append(name)
        cell.scope='col'
        line.append(cell)
      }
      proof.createTHead().append(line)
      const body=proof.createTBody()
      const tabs=el('div','pair-dates')
      function showRanks(period) {
        const result=period==='past'?past:now
        if (stamp.querySelector('a')) stamp.querySelector('a').textContent=period==='past'?
          '출처: GenRank.com (최신 원문)' : '출처: GenRank.com'
        sub.textContent=period==='past'?
          (result.best?'그 주에는 '+who(result.best.lane)+'의 '+result.depth+'위 안에 함께 있어요.':'그 주엔 3위 안에 함께 나온 답이 없어요.'):summary
        body.replaceChildren()
        for (const {lane,left,right,depth} of result.ranks) {
          const tr=el('tr',depth?'together':'')
          const label=el('th','',who(lane))
          label.scope='row'
          tr.append(label)
          for(const k of [left,right]) tr.append(el('td',k?'':'absent',k?k+'위':'3위 내 없음'))
          body.append(tr)
        }
        for(const btn of tabs.children) btn.setAttribute('aria-pressed',String(btn.dataset.period===period))
        proof.setAttribute('aria-label',date(period==='past'?oldWeek:board.week)+' AI별 첫 세 추천')
      }
      if (past) {
        for(const [period,week] of [['past',oldWeek],['now',board.week]]) {
          const value=card[period].depth
          const btn=press(date(week).slice(5)+'  '+(value?value+'위 안':'3위 내 없음'),'pair-date',()=>showRanks(period))
          btn.dataset.period=period
          tabs.append(btn)
        }
        boardView.append(tabs)
      }
      showRanks('now')
      boardView.append(proof)
      const story=el('p','pair-story')
      const pastLabel=past && deck.oldTwo!==deck.two ? deck.oldTwo+' → '+deck.two : deck.two
      story.append(el('strong','', '2위 안에 만나는 짝  '+pastLabel+'쌍 / 전체 '+deck.total+'쌍'))
      if (past) story.append('각 AI의 상위 세 앱은 같아요. ')
      story.append('3위까지 봐도 '+(deck.total-deck.three)+'쌍은 함께 안 떠요.')
      const actions=el('div','pair-again')
      const pending=progress.next()
      if (pending) actions.append(press('다음 쌍 맞히기','pair-forward',()=>next(progress.next())))
      actions.append(press('직접 고르기','pair-reset',()=>next()))
      stage.replaceChildren(boardView)
      if (track) {
        const search=el('div','pair-search')
        stage.append(el('p','pair-song',track.title),search)
        fillSearch(search)
      }
      stage.append(actions,story)
      note.textContent=(fresh?'':'다시 푼 쌍이에요. ')+(pending?'':'전부 풀었어요! 새 측정이 열리면 다시 도전해요.')+
        (progress.saved?'':' 이 화면에서만 기록돼요.')
      stamp.replaceChildren('측정 주 '+(oldWeek?date(oldWeek)+' / ':'')+date(board.week)+' ',link('출처: GenRank.com',origin))
      title.tabIndex=-1
      title.focus({preventScroll:true})
      root.closest('#content').scrollTop=0
    }
    pick()
    return root
  }
  return {launch,origin,deck,group,before:deck.oldTwo===null?null:before}
}
