import {updateLink} from './choice.mjs'
import { startUsage, reached } from './usage.mjs'
import { playingArticle, weekPlay } from './article.mjs'
import { duetBook, mixRequest } from './duet.mjs'
import { duetGame } from './duetview.mjs'
import { mountTrio } from './trioview.mjs'
import { wordmark, icon, jellyDefs, jelly } from './art.mjs'
import { factory } from './draw.mjs'
import { getBoard, getEncore, getWeeklyTape, weekAt, refreshNeeded, openingTrack } from './http.mjs'
import { buildRun, candidates, topicsKO, remix, entryFor } from './levels.mjs'
import { decision, heads, initial, play, replay, take } from './game.mjs'
import { el, button, stageView, source, symbol, skins, bestMoment, missed, citedBy, liveBonuses, breakdown, forkButton } from './view.mjs'
import { effects } from './effects.mjs'
import { bankStage, records, revisit, startRun } from './storage.mjs'
import { soundOn, musicOn, effectsOn, ring, toggleSound, toggleMusic, toggleEffects, setStage, onSoundChange } from './sound.mjs'
import { discovery, newRecommendation, comparisonQuestion, insights, selections, serviceName, spotlight, turningPoint, pairedFact, missingServices, exclusionNote } from './insights.mjs'
import { challengeUrl, courseHash, fmt, offerShare, parseLink, readChallenge, resultCard, pairMarker, markedPair } from './share.mjs'

import { withOrigins } from './catalog.mjs'
import { topicTabs } from './tapeview.mjs'
import { outingLink } from './outing.mjs'
import { mountOuting } from './outingview.mjs'
import { mountTape, noteMusicBoard } from './tapegame.mjs'
import { retryLetter } from './tapeletter.mjs'
import { readGift, readSelection } from './tape.mjs'

export function startPlay(isTrip) {
  const $ = id => document.getElementById(id)
  const main = $('game'), sheet = $('sheet')
  const edition = document.documentElement.dataset
  const directory = {issue:edition.issue,origins:$('journal')?.dataset.origins ?? edition.origins}
  if (typeof __USAGE_ORIGIN__==='string') startUsage(__USAGE_ORIGIN__)
  const homePath = edition.site || location.pathname
  const entryCode = edition.course && edition.course!=='0' ? edition.course : 0
  document.addEventListener('click',event=>{
    if (event.target.closest('.tp-choices [aria-current="page"]')) {
      event.preventDefault()
      return
    }
    if (event.target.closest('[data-topic="side-a"]') && !event.defaultPrevented && !event.button &&
        !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) {
      event.preventDefault()
      history.pushState(null,'',homePath+'?play')
      window.scrollTo(0,0)
      load()
      return
    }
    const link=event.target.closest('[data-jump]')
    if (!link) return
    if (edition.tape && link.dataset.jump==='game') {
      location.hash='duel'
      return
    }
    const target=$(link.dataset.jump)
    target.focus({preventScroll:true})
    target.scrollIntoView({block:link.dataset.jump==='game'?'center':'start'})
  })
  if (!$('factory').firstElementChild) $('factory').innerHTML = jellyDefs() + factory()
  if (!$('mark').firstElementChild) $('mark').innerHTML = wordmark()
  const homeLogo=document.createElement('a')
  homeLogo.href=homePath
  homeLogo.setAttribute('aria-label','행선지 여행 투표로 돌아가기')
  const mark=$('mark')
  mark.replaceWith(homeLogo)
  homeLogo.append(mark)
  $('help').innerHTML = icon('help')
  $('close').innerHTML = icon('close')
  const burst = effects($('spark'))
  let board, pool, levels, game, store, view, rival, invite, seed = 0
  let earlier = [], picks, checkedAt = 0, openerFact, marker = ''
  let lockUntil = 0, finishTimer, loadId = 0, fresh = false
  let duo,trio
  const currentLevel = () => levels?.[game?.index]
  const sourceTopic = () => duo?.level().topic ?? currentLevel()?.topic ??
    (game && levels && game.index === levels.length ? courseFact()?.topic : undefined)
  const prior = () => board && board.week !== weekAt(Date.now())
  const currentMix=()=>location.pathname===homePath ? mixRequest(location.hash,document.body.dataset.encore) : null
  const concertDate=()=>edition.site && location.pathname===homePath &&
    /^#(?:trio|dig|pair|bluff)-(\d{4}-\d\d-\d\d)$/.exec(location.hash)?.[1]
  const encoreDate = () => edition.site && location.pathname===homePath &&
    (/^#encore-(\d{4}-\d\d-\d\d)$/.exec(location.hash)?.[1] || concertDate() || currentMix()?.encore)
  const weekly=$('monday')
  const weekJump=document.querySelector('[data-jump=monday]')
  function weeklyAction(finished) {
    if (!weekJump || !weekly) return
    const dig=$('dig')
    const offer=finished && dig && !dig.hidden && $('trio')?.dataset.topic==='music'
    weekJump.dataset.jump=offer?'dig':'monday'
    weekJump.textContent=offer?dig.dataset.cutoff:prior()?'지난 측정 한 수':'월요일마다 새 한 수'
    weekJump.hidden=!offer && weekly.hidden
  }
  function weeklyView(visible) {
    if (!weekly) return
    weekly.hidden=weekJump.hidden=!visible
  }
  function showEncore() {
    const {encore,recording}=document.body.dataset
    if (!encore || !recording || board.reference===recording || location.pathname!==homePath) return
    const jump=el('a','',encore.replaceAll('-','.')+' 앙코르 대결 열기')
    jump.id='encore-jump'
    jump.href='#encore-'+encore
    $('shell').after(jump)
  }
  const nudge = message => { $('announce').textContent = message }

  function audioButton() {
    const active = soundOn()
    const audio = $('sound')
    audio.innerHTML = icon(active ? 'sound' : 'silent')
    audio.append(el('span','',active ? '소리 끄기' : '음악 켜기'))
    audio.setAttribute('aria-label',active ? '소리 끄기' : '음악 켜기 (배경음악과 효과음)')
    audio.title = audio.getAttribute('aria-label')
    audio.setAttribute('aria-pressed',String(active))
    for (const control of $('content').querySelectorAll('[data-audio]')) {
      const enabled = control.dataset.audio==='music' ? musicOn() : effectsOn()
      control.setAttribute('aria-pressed',String(enabled))
      control.lastChild.textContent = enabled ? '켬' : '끔'
    }
  }
  function toggleAudio(toggle, check) {
    const wasOn = check()
    toggle()
    audioButton()
    if (!wasOn && !check()) nudge('이 브라우저에서 소리를 켤 수 없어요.')
  }
  $('sound').onclick = ()=>toggleAudio(toggleSound,soundOn)
  onSoundChange(audioButton)
  audioButton()

  function footerAction() {
    const foot = $('foot')
    const current = foot.querySelector('button')
    const home = !duo && board && (seed || invite || board.state === 'archive')
    const hidePicker=duo && (duo.album || main.querySelector('[data-action="pickmatch"]'))
    const teaser=document.querySelector('.quick-lead')
    const locked=duo?.quickLocked
    if (teaser) teaser.hidden=!!locked
    const action = hidePicker ? undefined : duo ? 'pickmatch' : home ? 'home' : currentLevel() ? 'choose' : undefined
    // The dialog returns focus to its opener even after switching tabs.
    if (current?.dataset.action === action) return
    current?.remove()
    if (hidePicker) return
    if (duo) {
      const pick=button('대결 고르기','pickmatch','','text-link')
      pick.setAttribute('aria-haspopup','dialog')
      foot.prepend(pick)
    } else if (home) foot.prepend(button('혼자 7판','home','','text-link'))
    else if (action === 'choose') {
      const choose = button('주제별 비교','choose','','text-link')
      choose.title = '주제와 두 이름을 골라 비교하고 맞춤판 만들기'
      choose.setAttribute('aria-haspopup','dialog')
      foot.prepend(choose)
    }
  }
  function footer() {
    const week = $('week')
    week.textContent = board ? (encoreDate() ? '앙코르 ' : prior() ? '지난 측정 ' : '측정 주 ') + board.week.replaceAll('-','.') : '한국어 전국'
    const link = document.querySelector('#foot a')
    link.href = source(board,sourceTopic())
    footerAction()
    $('sheetFoot').replaceChildren(week.cloneNode(true),link.cloneNode(true))
    $('sheetFoot').firstChild.removeAttribute('id')
    if (sheet.open) syncSource()
  }
  function syncSource(href) {
    const source = $('sheetFoot').querySelector('a')
    const selected = $('content').querySelector('.insights-link')
    if (source) source.href = href || selected?.href || document.querySelector('#foot a').href
  }

  function dialog(title,...nodes) {
    $('sheetTitle').textContent = title
    $('content').replaceChildren(...nodes)
    syncSource()
    if (!sheet.open) sheet.showModal()
    $('close').focus({preventScroll:true})
    // A closed dialog has no scroll box. Reset after opening and placing focus.
    $('content').scrollTop = 0
  }
  $('close').onclick = () => sheet.close()
  sheet.addEventListener('click',e=>{
    if (e.target !== sheet) return
    const box = sheet.getBoundingClientRect()
    if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) sheet.close()
  })
  function help() {
    const list = el('div','guide')
    list.append(el('h3','','맨 아래 젤리 하나를 눌러요.'),
      el('p','','맨 아랫줄에서 같은 이름이 한꺼번에 터지고 위 젤리가 내려와요. 적게 눌러 다 비울수록 고득점!'))
    const mixer = el('div','mixer')
    for (const [key,label,toggle,check] of [['music','배경음악',toggleMusic,musicOn],['effects','효과음',toggleEffects,effectsOn]]) {
      const control = el('button','mix')
      control.type = 'button'
      control.dataset.audio = key
      control.setAttribute('aria-label',label)
      control.append(el('strong','',label),el('span'))
      control.onclick = ()=>toggleAudio(toggle,check)
      mixer.append(control)
    }
    const more = el('details','how')
    more.append(el('summary','','점수와 조작법'),
      el('p','','젤리 2개를 함께 터뜨리면 100점, 3개는 200점, 4개는 300점이에요. 시간제한은 없어요.'),
      el('p','','번개는 10점 보너스예요. 함께 터진 AI 중 둘 이상이 같은 도메인을 인용하면 받아요. 답변 전체의 출처라서 특정 상품과 무관할 수 있어요.'),
      el('p','','한 수 전으로 돌아가면 점수도 돌아가요. 같은 판을 다시 풀어도 힌트 사용 표시는 남아요. 7판을 처음부터 시작하면 초기화돼요. 키보드는 왼쪽부터 1~4, 되돌리기는 Z예요.'),
      el('p','','기본판은 AI 한 곳의 첫 추천부터 최대 4개씩 쌓아요. 맞춤판은 일부만 골라 원래 순위를 표시하기도 해요. 한국어 전국 측정 결과이며 품질 순위는 아니에요.'))
    if (prior()) more.append(el('p','',edition.site ?
      '지난 측정으로 만든 판이에요. 날짜를 확인해 주세요. 새 판은 월요일 오전 9시부터 집계가 끝나면 열려요.' :
      '일요일부터 새 자료를 확인해요. 준비될 때까지 지난주 판으로 플레이할 수 있어요.'))
    if (duo) list.replaceChildren(...duo.guide(),mixer)
    else list.append(mixer,more)
    if (board && game) {
      if (currentLevel()) list.append(button('지금 판 처음부터','retry','replay'))
      else list.append(button('같은 코스 처음부터','again','replay'))
      list.append(button('주제 골라 맞춤판 만들기','builder','compare'))
      list.append(button('둘이서 선곡전','duet','note'))
    }
    dialog('게임 방법과 소리',list)
    audioButton()
  }
  $('help').onclick = help
  function enlarge() {
    const level = currentLevel()
    if (!level) return
    const body = el('div','enlarged')
    body.append(el('p','insights-note',level.excerpt ? '한 답변에서 최대 세 이름만 골랐어요. 숫자는 원래 순위이고 굵은 글씨는 지금 누를 수 있는 젤리예요.' : '첫 추천부터 순서대로 읽어 보세요. 지금 누를 수 있는 젤리는 굵게 표시했어요.'))
    const bonuses = liveBonuses(level,game.current.at)
    if (bonuses.length) {
      const preview = el('aside','available-bonus')
      for (const step of bonuses) {
        const names = citedBy(board,level,step,step.shared[0])
        preview.append(el('b','',step.item.name+' '+step.lanes.length+'개를 터뜨리면 번개 +10점'),
          el('p','',names.join(', ')+' 답변에 '+step.shared[0]+' 인용'))
      }
      preview.append(el('small','','답변 전체의 출처라 특정 상품과 무관할 수 있어요.'))
      body.append(preview)
    }
    level.rows.forEach(({lane,stops},column)=>{
      const section = el('section')
      section.append(el('h3','',(column+1)+'열 / '+board.services[lane]))
      for (const [i,stop] of stops.entries()) {
        const index = game.current.at[column]
        const row = el('p',i===index?'current':'')
        row.append(el('span','',stop.rank+'위'),el('span','',stop.name))
        if (i<=index) row.append(el('small','',i===index?'맨 아래':'완료'))
        section.append(row)
      }
      body.append(section)
    })
    body.append(button('주제 골라 맞춤판 만들기','builder','compare'))
    dialog(topicsKO[level.topic]+' 크게 보기',body)
  }
  function showFirsts() {
    const level = currentLevel()
    if (!level) return showData()
    const {question} = board.questions.find(q=>q.topic===level.topic)
    const body = el('div','first-picks')
    const list = el('ul','first-list')
    const colors = skins(level)
    for (const {lane,stops} of level.rows) {
      const {name,id} = stops[0]
      const row = el('li')
      const model = el('span','first-model',serviceName(board.services[lane],board.services))
      model.title = board.services[lane]
      const candy = el('span','first-candy')
      candy.setAttribute('aria-hidden','true')
      candy.innerHTML = jelly(colors.get(id))
      row.append(model,symbol('next'),candy,el('strong','',name+(level.excerpt?' '+stops[0].rank+'위':'')))
      list.append(row)
    }
    body.append(el('h3','',question), list,
      el('p','',level.excerpt ? '추천 중 일부만 골랐어요. 맨 아래에도 2위 이하가 올 수 있어요.' : '각 AI가 처음 꼽은 이름을 맨 아래에 놓았어요.'),
      button('게임으로 돌아가기','dismiss','','primary'),
      button('주제 골라 맞춤판 만들기','builder','compare','custom-link'))
    dialog(level.excerpt?'이 판 맨 아래의 추천':'이 판의 AI 첫 추천',body)
  }
  function showData(focus = null, title = '맞춤판 만들기') {
    if (!board || !levels) return
    const courseFor = (topic,ids) => {
      const entry = entryFor(board,pool,topic,ids)
      if (!entry) return
      const { code, level:first } = entry
      const fact = pairedFact(board,first,ids)
      const suffix = pairMarker(first,ids)
      if (!fact || !suffix) return
      let save
      const resume = () => {
        save ??= records(buildRun(board,code,pool),board.reference,code,'pair:'+suffix)
        return save.resume()
      }
      return { href:homePath + courseHash(board.reference,code)+'~'+suffix, placement:(first.excerpt ? '추천 일부로 만든 판이에요. ' : '')+fact.placement, split:fact.split, resume }
    }
    const playableTopics = new Set(board.questions.filter(q=>entryFor(board,pool,q.topic)).map(q=>q.topic))
    const picker = insights(board,currentLevel(),picks,focus,syncSource,courseFor,playableTopics)
    dialog(title,picker.root)
    const controller = new AbortController()
    const {signal} = controller
    sheet.addEventListener('close',()=>controller.abort(),{once:true})
    window.addEventListener('focus',picker.refresh,{signal})
    window.addEventListener('storage',e=>{
      if (!e.key || e.key.startsWith('jjp:3:'+board?.reference+':')) picker.refresh()
    },{signal})
  }
  let statusTimer
  const slowAfter=3600
  function refreshFailure(error) {
    const reasons={
      'rate-limit':'limited',quota:'limited','no-game':'incomplete','invalid-data':'invalid',
      pending:'waiting',timeout:'delayed',upstream:'delayed',network:'offline'
    }
    return {state:reasons[error.message]||'failed',retryAt:error.retryAt}
  }
  function updateNotice({state,retryAt}={},follow=true) {
    const words={
      slow:'주간판 확인이 늦어지고 있어요.',
      checking:'새 측정을 확인 중이에요.',
      waiting:'새 측정은 아직 집계 중이에요.',
      limited:'새 자료 요청 한도에 도달했어요.',
      failed:'새 측정을 불러오지 못했어요.',
      backup:'최신 판을 확인할 수 없어 저장해 둔 예비판을 열었어요.',
      offline:'인터넷 연결을 확인해 주세요.',
      incomplete:'다음 판을 만들 만큼 답이 모이지 않았어요.',
      delayed:'서버가 응답하지 않아요. 잠시 뒤 다시 확인해 주세요.',
      invalid:'새 자료의 측정 날짜와 추천 순서를 확인할 수 없어요.',
      ready:'새 판이 준비됐어요.'
    }
    const shell=$('shell')
    if (!Object.hasOwn(words,state) || !edition.site) return
    $('refresh-note')?.remove()
    const note=el('aside','')
    note.id='refresh-note'
    note.setAttribute('role','status')
    note.append(el('strong','',words[state]),board ? ' '+board.week+' 저장판으로 계속할 수 있어요.' :
      outingTopic()?' 저장한 예시로 계속할 수 있어요.':' 저장된 9주 모음으로 계속할 수 있어요.')
    if (state==='checking') {
      // Only refresh the message. A match in progress must keep its own board.
      const check=()=>{if (note.isConnected) checkTrack('',loadId)}
      if (follow) statusTimer=setTimeout(check,4000)
      else {
        note.querySelector('strong').textContent='새 측정 확인이 늦어지고 있어요.'
        const retry=el('button','','결과 확인')
        retry.type='button'
        retry.onclick=()=>{ retry.disabled=true; check() }
        note.append(' ',retry)
      }
    } else if (['waiting','failed','limited','delayed','incomplete'].includes(state) && Number.isSafeInteger(retryAt) && retryAt>Date.now() &&
        retryAt<=Date.now()+31*86400000) {
      const at=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'numeric',minute:'2-digit'})
      note.append(' 한국 시간 '+at.format(Math.ceil(retryAt/60000)*60000)+' 이후 접속하면 다시 확인해요.')
    } else if (state!=='slow') {
      const link=el('a','',state==='ready'?'새 판 열기':'최신 판 다시 확인')
      link.href=homePath+(outingTopic() || location.hash==='#beat'?location.hash:'?play')
      link.target='_blank'
      link.rel='noopener noreferrer'
      note.append(' ',link)
    }
    // A late response must not push the answer out from under a finger.
    const panel=edition.tape && $('tape')?.querySelector('.tp-pane,.tp-outing')
    if (panel) {
      const brief={slow:'주간판 지연',checking:'주간판 확인 중',waiting:'주간판 집계 중',
        limited:'주간판 한도 도달',failed:'주간판 연결 실패',backup:'예비판 사용 중',
        offline:'오프라인',incomplete:'주간판 답 부족',delayed:'주간판 응답 지연',
        invalid:'자료 확인 필요',ready:'새 주간판 도착'}
      note.dataset.short=brief[state]
      panel.after(note)
      updateLink($('tape'))
    } else shell.after(note)
  }
  function pauseChallenges() {
    trio?.dispose()
    trio=null
    weeklyView(false)
    for (const node of document.querySelectorAll('#trio,#dig,.trio-open')) node.hidden=true
  }
  function showError(reason,retryAt) {
    reached('fallback')
    delete edition.tape
    if ($('puzzle-notes')) $('puzzle-notes').open=true
    const guide=document.querySelector('.entry-guide')
    if (guide) guide.hidden=true
    pauseChallenges()
    const missing = ['invalid-key','missing-key','denied'].includes(reason)
    const limited = ['rate-limit','quota'].includes(reason)
    const badLink = reason === 'edition-changed'
    const sparse = reason === 'no-game'
    const note = el('section','notice')
    const face = el('div','mini')
    face.innerHTML = jelly(3)
    note.append(face,
      el('h2','',badLink ? '이 도전판은 닫혔어요' : sparse ? '이번 주에는 판이 부족해요' : '추천을 가져오지 못했어요'),
      el('p','',badLink ? '주소가 잘렸거나 측정 자료가 바뀌었어요. 최신판을 새로 열어 주세요.' :
        sparse ? '검증된 추천으로 일곱 판을 만들 수 없어요. '+(edition.site ?
          '매주 월요일 오전 9시부터 새 측정을 확인해요.' : '한국시간으로 다음 일요일부터 새 측정을 확인해요.') :
        missing ? '주간판과 젤리 퍼즐은 서버의 GenRank API 키 설정과 접근 권한을 확인한 뒤 다시 열어 주세요.' :
        limited ? '지금은 GenRank 요청 한도에 도달했어요. 잠시 뒤 다시 열어 주세요.' :
        reason==='pending' ? '이번 주 AI 추천을 집계하고 있어요.' :
        reason==='upstream' || reason==='timeout' ? '서버가 응답하지 않아요. 잠시 뒤 다시 시도해 주세요.' :
        reason==='network' ? '인터넷 연결이 끊겼어요. 연결한 뒤 다시 시도해 주세요.' :
        reason==='invalid-data' ? '측정 날짜와 추천 순서를 확인할 수 없어요. 잠시 뒤 다시 시도해 주세요.' :
        '확인된 AI 추천이 있어야 게임을 열 수 있어요. 연결을 확인하고 다시 시도해 주세요.'),
      button(badLink ? '최신 기본판 열기' : sparse ? '새 측정 확인' : '다시 시도',badLink ? 'home' : 'load','replay','primary'))
    if (Number.isSafeInteger(retryAt) && retryAt > Date.now()) {
      const next = new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'long',day:'numeric',
        hour:'numeric',minute:'2-digit',second:'2-digit'}).format(Math.ceil(retryAt/1000)*1000)
      note.lastElementChild.before(el('p','retry-time','한국시간 '+next+'부터 다시 확인할 수 있어요.'))
    }
    if (location.pathname===homePath && !location.hash) {
      const fixed=el('a','fixed-link','저장된 9주 모음으로 바로 놀기')
      fixed.href='#side-a'
      note.append(fixed)
    }
    main.inert=false
    main.replaceChildren(note)
    nudge(note.querySelector('h2').textContent+' '+note.querySelector('p').textContent)
    footer()
  }
  // The weekly request is only a status check on a complete, dated home page.
  // Never reset a choice, a recording in progress or a half-written gift on arrival.
  async function checkTrack(reference,id) {
    const delay=setTimeout(()=>{
      if (id===loadId) updateNotice({state:'slow'})
    },slowAfter)
    try {
      const remote=await getBoard(reference)
      if (id!==loadId || !board) return
      // A poll can finish with the same edition and no outstanding update.
      const newer=!reference && (remote.week>board.week ||
        (remote.week===board.week && remote.reference!==board.reference))
      if (newer && remote.update?.state!=='backup') updateNotice({state:'ready'})
      else if (remote.update) updateNotice(remote.update,!!reference)
      else {
        $('refresh-note')?.remove()
        if ($('tape')) updateLink($('tape'))
      }
    } catch(e) {
      if (id===loadId) updateNotice(refreshFailure(e))
    } finally {clearTimeout(delay)}
  }

  const outingTopic=()=>location.pathname===homePath ? outingLink(location.hash)?.topic || '' : ''

  function topicShell(topic,letter='') {
    let root=$('tape')
    if (!root) {
      root=el('section','')
      root.id='tape'
      $('shell').before(root)
    }
    root.ontapestop=root.onchange=root.oninput=root.onclick=null
    root.classList.remove('tp-ear')
    root.inert=false
    root.setAttribute('role','main')
    root.setAttribute('aria-label',letter?'줄줄팡 첫 곡 내기':'줄줄팡 '+(topic==='cafe'?'카페':'피자')+' 고르기')
    root.innerHTML=`<div class="tp-wrap">
      <header class="tp-head">
        <div class="tp-logo" role="heading" aria-level="1"><a href="./" aria-label="행선지 여행 투표로 돌아가기">${wordmark()}</a></div>
        ${topicTabs(topic)}
      </header>
      ${letter || '<div class="tp-outing"><p role="status">AI가 추천한 곳을 확인하고 있어요.</p></div>'}
    </div>`
    edition.tape='play'
    return root.querySelector('.tp-outing')
  }

  let shownAddress
  async function load() {
    shownAddress=location.href
    const priorTape=$('tape')
    priorTape?.ontapestop?.()
    if (priorTape) priorTape.ontaperecord=null
    const guide=document.querySelector('.entry-guide')
    if (guide) guide.hidden=!!location.hash
    const id = ++loadId
    const topic=outingTopic()
    const album=location.pathname===homePath && location.hash==='#side-a'
    const tapeRoute=location.pathname===homePath && (topic || album || !location.hash || location.hash==='#beat' || !!readGift(location.hash) || !!readSelection(location.hash))
    const classic=location.pathname===homePath && location.hash==='#duel'
    if (location.pathname===homePath || $('trip')) {
      const room=topic==='cafe'?'카페 정하기':topic==='pizza'?'피자 정하기':tapeRoute?'첫 곡 내기':'젤리 퍼즐'
      document.title=room+' | 줄줄팡!'
      const title=document.querySelector('meta[property="og:title"]')
      if (title) title.content=document.title
    }
    if ($('puzzle-notes')) $('puzzle-notes').open=!tapeRoute
    if (tapeRoute && $('tape')) {
      edition.tape='loading'
      $('tape').inert=true
      if ($('tp-loading')) $('tp-loading').textContent='이번 주 추천을 확인하고 있어요.'
    } else delete edition.tape
    clearTimeout(statusTimer)
    pauseChallenges()
    $('refresh-note')?.remove()
    $('encore-jump')?.remove()
    duo?.stop()
    duo=null
    nudge('')
    clearTimeout(finishTimer)
    if (sheet.open) sheet.close()
    board = pool = game = levels = view = store = rival = null
    lockUntil = 0
    earlier = []
    const retained = main.inert && !!edition.site && (tapeRoute || classic)
    if (!retained) footer()
    if (album) {
      mountTape(null,edition.site,'')
      return
    }
    const food=topic && topicShell(topic)
    const subject=topic || 'music'
    const track=tapeRoute && withOrigins(openingTrack($('tape')?.dataset[subject],edition,subject),directory)
    const gift=tapeRoute && readGift(location.hash)
    if (track && (!gift?.ref || gift.ref===track.reference) && (food || mountTape(track,edition.site,location.hash))) {
      board=track
      if (food) mountOuting(food,board,topic)
      checkedAt=Date.now()
      checkTrack(track.reference,id)
      return
    }
    const mix=currentMix()
    const encore=encoreDate()
    const monday=location.pathname===homePath && location.hash==='#monday'
    const performanceDate=concertDate()
    const bluff=location.pathname===homePath && (location.hash==='#bluff'||(!!performanceDate && location.hash.startsWith('#bluff-')))
    const pairing=location.pathname===homePath && (location.hash==='#pair'||(!!performanceDate && location.hash.startsWith('#pair-')))
    const digging=location.hash==='#dig'||(!!performanceDate && location.hash.startsWith('#dig-'))
    const band=location.pathname===homePath && (location.hash==='#trio'||pairing||bluff||digging||!!performanceDate)
    const home=tapeRoute || classic || !location.hash || monday || (band && !performanceDate)
    if (performanceDate && performanceDate!==document.body.dataset.encore) return showError('edition-changed')
    const link = mix || parseLink(tapeRoute || classic || monday || band || encore || location.hash==='#solo'?'':location.hash)
    if (!link) return showError('edition-changed')
    if (!location.hash && edition.record) {
      main.inert=false
      main.firstElementChild.append(button('기본판 열기','home','next','primary'))
      return
    }
    if (!location.hash && entryCode) link.seed=entryCode
    const loading = el('section','notice')
    const dots = el('div','loader')
    dots.append(el('i'),el('i'),el('i'))
    const desc = el('p','','AI의 추천 순서대로 줄을 세우고 있어요.')
    loading.append(dots,el('h2','','젤리 채우는 중'),desc)
    if (!retained) {
      main.inert=false
      main.replaceChildren(loading)
    }
    const delay = setTimeout(()=>{
      if (id !== loadId) return
      if (food) {
        food.querySelector('p').textContent='추천을 불러오는 중이에요. 다른 주제를 먼저 골라도 돼요.'
        return
      }
      if (retained) main.replaceChildren(loading)
      desc.textContent = '추천 순서를 확인 중이에요. 첫 접속은 조금 더 걸릴 수 있어요.'
      if (edition.tape && $('tp-loading')) $('tp-loading').textContent=desc.textContent
      nudge(desc.textContent)
    },slowAfter)
    try {
      if (gift?.ref) {
        const replay=await getWeeklyTape(gift.ref,$('tape')?.dataset.priorMusic,edition)
        if (id!==loadId) return
        board=track || replay
        if (!mountTape(board,edition.site,location.hash,replay)) throw Error('invalid-data')
        checkedAt=Date.now()
        return
      }
      const data = encore ? await getEncore(encore) :
        await getBoard(link.ref || (home && edition.issue) || '')
      if (id !== loadId) return
      if (mix?.ref && mix.ref!==data.reference) return showError('edition-changed')
      if (performanceDate && data.reference!==document.body.dataset.recording) return showError('edition-changed')
      if (edition.issue && home && edition.issue!==data.reference) return showError('edition-changed')
      board = withOrigins(data,directory)
      if (food) {
        mountOuting(food,board,topic)
        checkedAt=Date.now()
        updateNotice(board.update)
        return
      }
      if (tapeRoute && mountTape(board,edition.site,location.hash)) {
        checkedAt=Date.now()
        updateNotice(board.update)
        return
      }
      if (home) showEncore()
      if (home || (!encore && !mix && !link.ref)) updateNotice(board.update)
      checkedAt = Date.now()
      picks = selections(board.reference,undefined,board.week)
      pool = candidates(board)
      const archived=!!encore && board.reference!==edition.issue
      const matchingMix=mix && (!edition.issue || board.reference===edition.issue)
      const showMissions=(home || band || !!encore || matchingMix) && location.pathname===homePath
      trio=mountTrio(board,pool,homePath,showMissions,!prior(),archived)
      if ((mix || encore || home) && location.pathname===homePath && buildRun(board,0,pool)) {
        if (weekly && home) {
          weekly.querySelector('header strong').textContent=prior()?'지난 측정 한 수':'이번 주 한 수'
          weeklyView(weekPlay(weekly,pool,board))
          weeklyAction(false)
        }
        duo=duetGame({board,book:duetBook(pool),onBoard:noteMusicBoard,main,sheet,dialog,nudge,burst,footer,syncSource,article:duetArticle,encore,mix,pairs:trio?.pairs})
        if (duo) {
          duo.show(!monday && !band)
          if (bluff && duo.quick) {
            duo.actions.bluff()
          } else if (pairing && trio?.pairs) {
            duo.actions.pairs()
          } else if (band && trio && !pairing && !bluff) {
            const section=digging?$('dig')||trio.root:trio.root
            section.focus({preventScroll:true})
            section.scrollIntoView({block:'start'})
          } else if (band || (monday && (!weekly || weekly.hidden))) {
            const note=el('p','',bluff?'이번 측정에는 첫 수의 승패가 뒤집히는 음악 앱 조합이 없어요. 아래 선곡전으로 시작하세요.':pairing?'이번 측정은 짝을 비교할 음악 앱이 부족해요. 선곡전으로 시작하세요.':band?'이번에는 세 곳을 비교할 판이 없어요. 아래 선곡전으로 시작해 보세요.':'이번에는 첫 수를 겨룰 판이 없어요. 아래 선곡전으로 시작해 보세요.')
            note.id='week-missing'
            main.prepend(note)
            main.focus({preventScroll:true})
          } else if (monday) {
            weekly.focus({preventScroll:true})
            weekly.scrollIntoView({block:'start'})
          }
          return
        }
      }
      if (mix) {
        board=null
        return showError('edition-changed')
      }
      if (encore) return showError('no-game')
      if (edition.live && edition.live!=='home' && !location.hash) {
        const ids=edition.focus?[edition.focus]:[]
        const entry=edition.topics.split(',').map(topic=>entryFor(board,pool,topic,ids)).find(Boolean)
        if (!entry) {
          main.inert=false
          const note=el('section','notice')
          note.append(el('h2','','이 측정에서는 순서만 비교할 수 있어요'),
            el('p','','아래에서 확인한 순번을 보거나 기본판으로 시작해 보세요.'),
            button('기본판 열기','home','next','primary'))
          main.replaceChildren(note)
          return
        }
        link.seed=entry.code
      }
      init(link.seed,link.rival,false,link.marker)
    } catch(e) {
      if (id !== loadId) return
      if (gift?.ref) {
        board=null
        topicShell('side-a',retryLetter(gift,e.message))
        $('tp-title').focus({preventScroll:true})
        return
      }
      if (food) {
        board=null
        mountOuting(food,null,topic)
        if (e.message!=='missing-key') updateNotice(refreshFailure(e))
        return
      }
      // The dated recording remains playable when the live measurement is down.
      if (tapeRoute && !location.hash && e.message==='missing-key') {
        mountTape(null,edition.site,'',null,true)
        return
      }
      if (tapeRoute && (location.hash==='#beat' || readGift(location.hash) || readSelection(location.hash))) {
        mountTape(null,edition.site,location.hash)
        updateNotice(refreshFailure(e))
        return
      }
      showError(e.message,e.retryAt)
    } finally { clearTimeout(delay) }
  }
  function init(number,challenge = '',restart = false,focus = '') {
    clearTimeout(finishTimer)
    view = null
    seed = number
    invite = challenge
    levels = buildRun(board,seed,pool)
    if (!levels) return showError(typeof seed==='string' ? 'edition-changed' : 'no-game')
    marker = focus
    openerFact = marker ? pairedFact(board,levels[0],markedPair(levels[0],marker)) : null
    if (marker && !openerFact) return showError('edition-changed')
    rival = challenge ? readChallenge(challenge,levels) : null
    if (challenge && !rival) return showError('edition-changed')
    const focusId=(!location.hash && edition.focus) || ''
    store = records(levels,board.reference,seed,challenge || (marker ? 'pair:'+marker : focusId?'focus:'+focusId:''))
    game = (!restart && store.resume()) || startRun(levels)
    fresh = game.index === 0 && !game.current?.path.length
    if (restart) store.save(game)
    render()
  }
  function duetArticle(match,{counts,byTopic,flipShapes},finished) {
    trio?.result(finished)
    if (!$('journal') || !edition.site) return
    const template=document.createElement('template')
    template.innerHTML=playingArticle(homePath,board,pool,match.boards[0],
      {path:'',index:0,inCourse:false,duel:{match,counts,byTopic,flipShapes,finished}})
    $('journal').replaceWith(template.content)
    weeklyAction(finished)
    document.querySelector('.read-journal').firstChild.textContent=weekly && !weekly.hidden ?
      (finished?'풀이와 다른 질문':'추천 원문과 질문') : finished?'두 판의 풀이와 다른 질문':'AI 추천 원문과 다른 질문'
  }
  function syncArticle() {
    const article=$('journal')
    if (!article || !edition.site) return
    const index=Math.min(game.index,levels.length-1)
    const level=levels[index]
    const inCourse=index>0 || (!!location.hash && location.hash!=='#solo')
    const path=location.pathname.slice(homePath.length)
    const html=playingArticle(homePath,board,pool,level,{path,index,inCourse})
    const template=document.createElement('template')
    template.innerHTML=html
    article.replaceWith(template.content)
    const read=document.querySelector('.read-journal')
    read.firstChild.textContent=(!inCourse && edition.focus ?
      $('journal-title').textContent.replace(/ 추천 순서$/,'')+' 추천 근거' :
      (index+1)+'판 '+topicsKO[level.topic]+' 풀이와 다른 질문')
  }
  function render() {
    burst.clear()
    main.inert=false
    setStage(game.index)
    clearTimeout(finishTimer)
    lockUntil = 0
    footer()
    syncArticle()
    if (!currentLevel()) return showEnd()
    reached('puzzle_open')
    const quick = game.index + 1
    const past = game.from ? {kept:game.from.done.records[game.index].score} : game.done
    const guide=document.querySelector('.entry-guide')
    if (guide) guide.hidden=!!location.hash || game.index>0
    const focus = game.index === 0 ? openerFact?.pair ?? (!location.hash && edition.focus ? [edition.focus] : undefined) : undefined
    view = stageView(currentLevel(),board,game.index,rival,seed,past,focus)
    main.replaceChildren(view.root)
    main.focus({preventScroll:true})
    view.update(game.current)
    if (!game.current.removed) noteMusicBoard(board,currentLevel())
    if (game.current.removed === currentLevel().total) stageEnd()
    else nudge(quick+'단계 '+topicsKO[currentLevel().topic]+' 목표 '+currentLevel().par+'번')
  }

  function updatePath(state) {
    game.current = state
    game.paths[game.index] = state.path
    store.save(game)
  }

  function turn(col) {
    if (duo) { if (!sheet.open) duo.tap(col); return }
    const level = currentLevel()
    if (sheet.open || !level || !view || performance.now() < lockUntil) return
    const result = play(level,game.current,col)
    if (!result) return
    reached('puzzle_move')
    const { state, step } = result
    lockUntil = performance.now() + 118
    const count = step.lanes.length
    fresh = false
    view.pop(step,burst)
    step.ranks.forEach((rank,i)=>ring('hit',i+1,count,rank))
    if (count > 1) ring('clear',count,count)
    if (step.shared.length) ring('link',count,count)
    if (count === 4) ring('fever',count,count)
    updatePath(state)
    const names = heads(level.rows,state.at)
    let grouped = null
    for (const i of step.lanes) {
      const next = names[i] && take(level.rows,state.at,i)
      if (next && (!grouped || grouped.lanes.length < next.lanes.length)) grouped = next
    }
    let msg = step.item.name + ' ' + count + '개' + (step.points ? ' 터뜨려서 +' + step.points + '점!' : ' 팡!')
    if (step.shared.length) msg = step.item.name+' '+count+'개! 번개 10점 포함 +'+step.points+'점'
    else if (grouped?.shared.length) msg = '다음에 '+grouped.item.name+' '+grouped.lanes.length+'개를 터뜨리면 번개 10점!'
    else if (grouped && grouped.lanes.length >= 3) msg = grouped.item.name+' '+grouped.lanes.length+'개가 모였어!'
    else if (state.path.length === 1 && game.index===0 && count > 1 && view.solve(state.at).moves + 1 > level.par)
      msg = level.first === 1 ? '한 수 전으로 가서 하나만 먼저 빼 볼까요?' : '한 수 전으로 가서 다른 이름부터 눌러 봐요.'
    view.update(state,msg,-1,true)
    nudge(msg + ' 남은 젤리 ' + (level.total-state.removed) + '개')
    if (state.removed === level.total) {
      clearTimeout(finishTimer)
      finishTimer = setTimeout(stageEnd,420)
    } else if (view.nodes[col].target.disabled) {
      view.nodes.find(n=>!n.target.disabled)?.target.focus({preventScroll:true})
    }
  }

  function undo() {
    if (!view || !currentLevel() || !game.current.path.length) return
    clearTimeout(finishTimer)
    lockUntil = 0
    updatePath(replay(currentLevel(),game.current.path.slice(0,-1)))
    view.update(game.current,'한 수 전으로 돌아왔어요.',-1,true)
    view.root.querySelector('.floating')?.replaceChildren()
    nudge('한 수 전으로 돌아왔어요.')
    ring('tap')
  }
  function hint() {
    if (!currentLevel() || !view) return
    const now = game.current
    const best = view.solve(now.at)
    if (!best.moves) return
    game.help[game.index] = true
    store.save(game)
    const pointer = best.choices[0].lane
    const item = currentLevel().rows[pointer].stops[now.at[pointer]]
    const msg = '‘'+item.name+'’부터! 여기서 최소 '+best.moves+'번 남았어요.'
    view.update(now,msg,pointer)
    nudge(msg)
    ring('tap')
  }

  function comparisonButton(fact, recap = false) {
    const link = el('button','discovery')
    link.type = 'button'
    link.setAttribute('aria-haspopup','dialog')
    link.append(el('span','',recap ? fact.summary : fact.heading),el('strong','',fact.text),symbol('next'))
    if (!recap && !fact.singleService) {
      const {lines} = comparisonQuestion(board.questions.find(q=>q.topic===fact.topic))
      const excluded = exclusionNote(board.services,missingServices(board.services,lines))
      if (excluded) link.append(el('small','exclusions',excluded))
    }
    link.title = '두 이름의 추천 순서 비교와 맞춤판 열기'
    link.append(el('span','sr',link.title))
    link.onclick = ()=>showData(fact,'두 이름의 추천 순서')
    return link
  }

  function courseFact() {
    const lesson = turningPoint(levels,game.paths)
    if (lesson) return lesson
    const facts = levels.map((level,i)=>discovery(board,level,bestMoment(level,game.paths[i]).item))
    return spotlight(facts)
  }

  function showOppositeOrders(fact,evidence) {
    const examples = el('div','orders')
    examples.append(el('b','',fact.split ? '같은 두 이름, 다른 순서' : '판 밖 순위까지 보면 순서가 달라요'))
    for (const {lane,first,second} of fact.examples) {
      const row = el('p')
      const name = serviceName(board.services[lane],board.services)
      row.append(el('b','',name),el('span','',first.name+' '+first.rank+'위 → '+second.name+' '+second.rank+'위'))
      examples.append(row)
    }
    evidence.append(examples)
  }

  function stageEnd() {
    const level = currentLevel(), state = game.current
    if (!level || state.removed !== level.total || view.root.classList.contains('cleared')) return
    const banked = bankStage(levels,game)
    const keptScore = banked.done.records[game.index].score
    // A completed retry becomes the return point, including during another rewind.
    if (game.from) game.from = banked
    store.save(game)
    if (banked.index === levels.length) store.finish(banked)
    const perfect = state.path.length === level.par
    const fork = decision(level,state.path)
    const fault = fork?.missed
    const big = bestMoment(level,state.path)
    const box = el('div','win')
    const art = el('div','mini')
    art.innerHTML = jelly((game.index+1)%9)
    const pop = el('button','result-stat')
    pop.type = 'button'
    pop.dataset.action = 'breakdown'
    pop.setAttribute('aria-haspopup','dialog')
    pop.title = '어떻게 얻은 점수일까?'
    pop.append(el('b','',state.path.length+'번'),el('span','','목표 '+level.par+'번'),el('b','', '+'+fmt(state.score)+'점'),symbol('search'),el('span','sr','점수 내역 보기'))
    const compact = pop.cloneNode(true)
    compact.className = 'quick-stat'
    view.tip.after(compact)
    const best = el('p','hit-note',big.item.name+' '+big.lanes.length+'개를 한 번에 터뜨렸어요!')
    const previous = levels.slice(0,game.index).findLast(other=>other.topic===level.topic)
    const pair = fork && pairedFact(board,level,fork.options.map(o=>o.item.id))
    const contrast = game.index===0 && openerFact ? openerFact : pair?.split ? pair :
      newRecommendation(board,level,previous) ?? discovery(board,level,big.item)
    const evidence = el('div','evidence')
    box.append(art,el('h3','',perfect ? '최소 횟수 성공!' : '다 비웠어요!'),pop)
    if (contrast?.examples?.length === 2) {
      showOppositeOrders(contrast,evidence)
    } else {
      box.append(best)
      const ranks = big.lanes.map(i => {
        const row = level.rows[i]
        const name = serviceName(board.services[row.lane],board.services)
        return name + ' ' + row.stops.find(s=>s.id===big.item.id).rank + '위'
      })
      evidence.append(el('p','positions','이 판  '+ranks.join(' / ')))
      if (big.shared.length) {
        const names = citedBy(board,level,big,big.shared[0])
        evidence.append(el('p','detail-note',names.join(', ')+' 답변의 공통 인용처 '+big.shared[0]+' (+10점)'))
      }
    }
    box.append(evidence)
    if (contrast) evidence.append(comparisonButton(contrast))
    if (fork) {
      box.append(forkButton(board,level,fork,dialog,lane=>{
        sheet.close()
        updatePath(replay(level,fork.prefix))
        render()
        turn(lane)
      }))
    }
    if (keptScore > state.score) {
      box.append(el('p','detail-note','앞서 얻은 '+fmt(keptScore)+'점을 기록에 남겼어요.'))
    }
    const actions = el('div','win-options')
    if (fault) actions.append(button('갈림길로','rewind','undo'))
    else actions.append(button('이 판 다시','retry','replay'))
    actions.append(button(level.excerpt?'뽑은 순위':'AI 첫 추천','data','compare'))
    box.append(button(game.from || game.index===levels.length-1 ? '최종 기록 보기' : '다음 판으로','next','next','primary'),actions)
    view.machine.replaceChildren(box)
    view.root.classList.add('cleared')
    view.tip.textContent = game.help[game.index] ? '힌트 사용' : '힌트 없이 성공'
    view.title.textContent=topicsKO[level.topic]+' 완료!'
    ring(perfect ? 'fever' : 'clear')
    if (perfect) burst(box, 1, true)
    nudge(view.title.textContent + ' ' + state.path.length+'번 만에 성공')
    if (!sheet.open) box.querySelector('.primary').focus({preventScroll:true})
  }

  function retry(rewind = false) {
    const level = currentLevel()
    if (!level) return
    const missedAt = rewind ? missed(level,game.current.path)?.i : 0
    updatePath(missedAt ? replay(level,game.current.path.slice(0,missedAt)) : initial(level))
    render()
    ring('start')
  }
  function next() {
    if (!currentLevel() || game.current.removed !== currentLevel().total) return
    game = bankStage(levels,game)
    ring(currentLevel() ? 'start' : 'finish')
    store.save(game)
    render()
    window.scrollTo(0,0)
  }

  function showEnd() {
    view = null
    const { done } = game
    const end = el('section','end')
    const cap = levels.reduce((s,l)=>s+l.ceiling,0)
    const perfect = done.perfect === levels.length
    const caption = rival ? (done.score===rival.done.score ? '친구와 무승부!' : done.score>rival.done.score ? '친구 기록을 넘었어!' : '다시 한번 붙어 볼까?') :
      done.score===cap ? '한 치의 빈틈도 없이!' : perfect ? '일곱 판 모두 최소 횟수!' :
      done.perfect>=4 ? '젤리 공장의 해결사!' : '일곱 판 싹 비웠어!'
    const label = el('h2','',caption)
    const score = el('strong','total-score',fmt(done.score)+'점')
    score.prepend(symbol('star'))
    const summary = el('p','summary', '총 ' + done.moves + '번 / 목표 달성 ' + done.perfect +
      '판 / 번개 ' + done.links +'번')
    const chart = el('ol','stamps')
    levels.forEach((level,i) => {
      const record = done.records[i]
      const item = el('li',record.path.length === level.par ? 'perfect' : '')
      item.title = topicsKO[level.topic]+' '+record.path.length+'번 (목표 '+level.par+'번) '+record.score+'점'
      const gum = el('span','stamp')
      gum.innerHTML = jelly(i)
      const returnTo = button(record.path.length+'번','revisit','','stamp-action')
      returnTo.dataset.stage = i
      returnTo.setAttribute('aria-label',item.title+' 다시 도전')
      returnTo.prepend(gum)
      item.append(returnTo)
      chart.append(item)
    })
    const guided = game.help.includes(true)
    const first = store.first()
    const high = store.best(guided ? 'guided' : 'solo')
    const note = el('p','record',store.available()
      ? (guided ? '힌트 사용' : '힌트 없이') + ' 최고 '+fmt(high?.done.score ?? done.score) +
        '점 / 첫 도전 '+fmt(first?.done.score ?? done.score)+'점' : '이 브라우저에서는 기록이 저장되지 않아요.')
    const encourage = el('p','detail-note',rival ? '친구 ' + fmt(rival.done.score) + '점' + (rival.help.includes(true) ? ' (힌트 사용)' : ' (힌트 없이)') :
      done.score === cap ? '모든 보너스까지 모았어요. 다른 조합도 해 볼까요?' :
      '이 조합에서 '+fmt(cap-done.score)+'점을 더 모을 수 있어요.')
    const tools = el('div','win-options')
    const gaps = levels.map((level,i)=>level.ceiling-done.records[i].score)
    const gap = Math.max(...gaps)
    const index = gaps.indexOf(gap)
    const primary = gap
      ? button((index+1)+'판에서 '+fmt(gap)+'점 더 모으기','improve','next','primary')
      : button('새 조합으로 한 판 더','shuffle','replay','primary')
    primary.dataset.stage = index
    const alternate = gap ? button('새 조합','shuffle','replay') : button('처음부터','again','replay')
    const compare = openerFact ? button('고른 두 이름','original','compare') : button('맞춤판','builder','compare')
    tools.append(alternate,button('기록 카드','card','card'),compare)
    const replayTip = el('p','revisit-tip','젤리를 누르면 그 판만 다시 해요. 높은 점수는 남아요.')
    const headline = el('div','end-summary'), menu = el('div','end-menu')
    headline.append(label,score,summary)
    const fact = courseFact()
    if (rival) headline.append(encourage)
    menu.append(chart,replayTip,note)
    if (fact) menu.append(comparisonButton(fact,true))
    else if (!rival) menu.append(encourage)
    menu.append(primary,button('이 기록으로 친구에게 도전','share','share','soft share'),tools)
    end.append(headline,menu)
    main.replaceChildren(end)
    main.focus({preventScroll:true})
    burst(chart,1,true)
    nudge(caption+' '+done.score+'점')
  }

  function card() {
    if (!board || !game || currentLevel()) return
    const highlight = levels.map((l,i) => bestMoment(l,game.paths[i]))
      .sort((a,b)=>b.points-a.points)[0]
    const label = '가장 큰 한 방! '+highlight.item.name+' '+highlight.lanes.length+'개'
    const picture = resultCard(board,game,label,seed,courseFact())
    if (!picture) {
      dialog('기록 카드',el('p','','이 기기에서는 결과 화면을 캡처해 주세요.'))
      return
    }
    const save = el('a','primary download')
    save.textContent = '이미지 만드는 중'
    save.download = '줄줄팡-'+board.week+'-'+seed+'.png'
    dialog('내 기록 카드',picture,save)
    // A backgrounded browser can defer the asynchronous encoder indefinitely.
    let ready = false
    const fallback = setTimeout(()=>finish(null),1800)
    function finish(blob) {
      if (ready || !sheet.open || !picture.isConnected) return
      ready = true
      clearTimeout(fallback)
      try {
        if (blob) {
          const src = URL.createObjectURL(blob)
          save.href = src
          sheet.addEventListener('close',()=>setTimeout(()=>URL.revokeObjectURL(src),30000),{ once:true })
        } else {
          const src = picture.toDataURL('image/png')
          if (!src.startsWith('data:image/png;base64,')) throw Error('PNG unavailable')
          save.href = src
        }
        save.dataset.action = 'save-card'
        save.replaceChildren(symbol('down'),el('span','','이미지 저장'))
      } catch { save.textContent = '화면을 캡처해 주세요.' }
    }
    try { picture.toBlob(finish,'image/png') }
    catch { finish(null) }
  }

  async function share() {
    if (!board || !game || currentLevel()) return
    const url = challengeUrl(new URL(homePath,location.href),board,seed,game)
    const before = game
    const res = await offerShare(url,game,courseFact(),board.week)
    if (before !== game) return
    if (res === 'copied') {
      const msg = main.querySelector('.share span:last-child')
      if (msg) msg.textContent='기록과 링크를 복사했어요!'
      nudge('기록과 링크를 복사했어요!')
    } else if (res === 'manual') {
      const field = el('textarea','copy-field')
      field.value = url
      field.readOnly = true
      field.setAttribute('aria-label','같은 판 도전 링크')
      field.addEventListener('click',()=>field.select())
      dialog('도전 링크',el('p','', '링크를 길게 눌러 복사해 주세요. 같은 측정 자료가 남아 있을 때까지 같은 판을 열 수 있어요.'),field)
      field.select()
    }
  }
  function latest() {
    const path=homePath+(location.hash.startsWith('#tape/')?'?play':'#duel')
    if (location.pathname!==homePath) return location.assign(path)
    if (edition.site && !location.hash && !board) return location.reload()
    history.replaceState(null,'',path)
    window.scrollTo(0,0)
    load()
  }
  const actions = {
    solo:()=>location.assign(homePath+'#solo'),duet:latest,
    breakdown:()=>dialog('이 판의 점수',breakdown(board,currentLevel(),game.current)),
    data:showFirsts, choose:()=>showData(null,'주제별 비교'), builder:()=>showData(), original:()=>showData(openerFact),
    dismiss:()=>{}, enlarge, undo,hint,next,retry:()=>retry(),rewind:()=>retry(true),
    improve:target=>actions.revisit(target,true),
    revisit:(target,fork=false)=>{
      const i = Number(target.dataset.stage)
      const round = revisit(levels,game,i)
      if (!round) return
      if (fork) {
        const at = missed(levels[i],game.paths[i])?.i ?? 0
        round.paths[i] = game.paths[i].slice(0,at)
        round.current = replay(levels[i],round.paths[i])
      }
      game = round
      store.save(game)
      render()
      if (fork) view.update(game.current,'여기서 다른 순서를 찾아봐요. 앞선 기록은 남아요.')
      ring('start')
    },
    cancel:()=>{
      if (!game?.from) return
      if (game.current.removed === currentLevel().total) {
        game = bankStage(levels,game)
        store.finish(game)
      } else game = game.from
      store.save(game)
      render()
    },
    again:()=>{ init(seed,invite,true,marker); ring('start') },
    shuffle:()=>{
      const n = remix(board,pool,levels,seed,Math.random,earlier)
      earlier = levels
      if (location.pathname!==homePath) return location.assign(homePath+courseHash(board.reference,n))
      history.replaceState(null,'',homePath+courseHash(board.reference,n))
      init(n,'',true)
      ring('start')
    },
    load, share, card, home:()=>board ? actions.solo() : latest()
  }
  document.addEventListener('click',e=>{
    if (duo?.quick && e.target.closest('.quick-lead a[href="#bluff"]')) {
      e.preventDefault()
      duo.actions.bluff()
      return
    }
    const target = e.target.closest('button')
    if (!target || target.disabled) return
    if (target.dataset.col !== undefined) return turn(+target.dataset.col)
    const action = target.dataset.action
    if (duo && Object.hasOwn(duo.actions,action)) {
      duo.actions[action]()
      return
    }
    if (Object.hasOwn(actions,action)) {
      if (sheet.open && !['data','builder'].includes(action)) sheet.close()
      actions[action](target)
    }
  })
  document.addEventListener('keydown',e=>{
    if (edition.tape || e.altKey || e.ctrlKey || e.metaKey || e.repeat || sheet.open || e.target.closest('input, textarea, select, #monday, #trio, #dig, #journal, .more-plays, .trio-open')) return
    if (duo) {
      if (/^[1-4]$/.test(e.key)) turn(Number(e.key)-1)
      return
    }
    if (!view || view.root.classList.contains('cleared')) return
    if (/^[1-4]$/.test(e.key)) turn(Number(e.key)-1)
    if (e.key.toLowerCase()==='z') undo()
  })
  // Crossing between ?play and a saved game can deliver popstate alone.
  // An ordinary anchor often also delivers hashchange for the same address.
  function navigate() {
    if (location.pathname===homePath && isTrip(location.hash)) return location.reload()
    if (location.search==='?play' && location.hash) history.replaceState(history.state,'',location.pathname+location.hash)
    window.scrollTo(0,0)
    load()
  }
  window.addEventListener('popstate',navigate)
  window.addEventListener('hashchange',event=>{
    // After a quick Back, a late event can still name the previous topic.
    // Reopening the letter here would erase the reply restored by popstate.
    if (event.newURL===location.href && shownAddress!==location.href) navigate()
  })
  window.addEventListener('storage',e=>{
    if (e.key && e.newValue!=null) $('tape')?.ontaperecord?.(e.key)
  })
  window.addEventListener('pageshow',audioButton)
  document.addEventListener('visibilitychange',()=>{
    if (edition.tape || document.hidden || !board || encoreDate() || duo?.album) return
    const idle = !sheet.open && (duo ? duo.idle() : fresh && !invite && !seed)
    if (edition.site && prior()) {
      if (idle && (weekAt(checkedAt)!==weekAt(Date.now()) || Date.now()-checkedAt>=3600000)) location.reload()
      else footer()
    } else if (refreshNeeded(board.week,checkedAt,idle)) load()
    else footer()
  })
  document.dispatchEvent(new Event('game-ready'))
  load()
}
