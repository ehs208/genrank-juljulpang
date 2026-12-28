import {answerOnce,updateLink} from './choice.mjs'
import {reached,action} from './usage.mjs'
import {showPlan,startCopy} from './itinerary.mjs'
import {countClue,countPreview} from './ranks.mjs'
import {makeOuting,outingRound,outingLink,brandPair} from './outing.mjs'
import {outingArt} from './outingart.mjs'
import {esc,rankName} from './article.mjs'
import {icon} from './art.mjs'

const pairKey=pair=>JSON.stringify([...pair].sort())
const temporary=new Map()
const recentPairs=new Map()

// One first guess per pair and week. Always recheck the original order and
// the available answers before trusting a record from another tab.
function scorebook(day) {
  const key='jjp:outing:1:'+day.topic+':'+day.week
  const saved=new Map()
  let blocked=false
  function read(prior) {
    let data
    try { data=localStorage.getItem(key) }
    catch { blocked=true }
    let items=[]
    try { items=JSON.parse(data || '[]') } catch { /* Ignore broken records. */ }
    if (!Array.isArray(items)) items=[]
    if (prior) items.unshift(prior)
    for (const row of [...items,...(temporary.get(key)||[])]) {
      if (!Array.isArray(row) || row.length!==3) continue
      const [a,b,guess]=row
      if (!day.names.includes(a) || !day.names.includes(b)) continue
      const round=outingRound(day,a,b)
      if (!round?.choices.includes(guess)) continue
      const id=pairKey(round.pair)
      if (!saved.has(id)) saved.set(id,{pair:[a,b],guess})
    }
  }
  read()
  return {
    saved, get blocked(){return blocked},
    choice(pair) {
      const id=pairKey(pair)
      if (blocked || saved.has(id)) return
      return {
        key,restore:read,
        snapshot() {
          const first=saved.get(id)
          if (!blocked && first) return [...first.pair,first.guess]
        }
      }
    },
    refresh(changed,pair){
      const id=pairKey(pair)
      if (changed!==key || saved.has(id)) return false
      read()
      return saved.has(id)
    },
    submit(pair,guess){
      read()
      const id=pairKey(pair)
      if (saved.has(id)) return saved.get(id)
      saved.set(id,{pair,guess})
      const rows=[...saved.values()].map(x=>[...x.pair,x.guess])
      try { localStorage.setItem(key,JSON.stringify(rows)) }
      catch { blocked=true; temporary.set(key,rows) }
      return saved.get(id)
    }
  }
}

function source(day,compact=false) {
  return `<div class="out-source">
    ${compact?'':`<p>“${esc(day.question)}”</p>`}
    <div class="tp-source-line"><span>${day.fixed?'고정판':'주간판'}　측정 주 ${esc(day.week)}</span>
    <a class="tp-source" href="${esc(day.source)}" target="_blank" rel="noopener noreferrer">출처: GenRank.com${icon('eject')}</a></div>
    ${compact?'':'<p>질문 원문은 최신 결과로 열려요.</p>'}
  </div>`
}

function contenders(day,pair) {
  return `<div class="out-pair">${pair.map((name,i)=>`
    <label class="out-person">
      <span>${i?'친구':'나'}</span>
      ${outingArt(day.topic,i)}
      <span class="out-select">
        <select aria-label="${i?'친구가':'내가'} 고른 곳" data-out-player="${i}">
          ${day.names.map(v=>`<option${v===name?' selected':''}${v===pair[1-i]?' disabled':''}>${esc(v)}</option>`).join('')}
        </select>
      </span>
    </label>`).join('')}</div>`
}

function quiz(day,round,played) {
  const cafe=day.topic==='cafe'
  const ranked=round.kind==='count'
  const clue=ranked?countPreview(round.rows,round.choices.map(v=>parseInt(v,10))):
    '3위 안에 든 횟수는 '+round.pair.map((label,i)=>label+' '+round.solo[i]+'번').join(', ')+'이에요.'
  return `<div class="out-play">
    <div class="out-intro">
      <h2 id="out-title" tabindex="-1">${cafe?'어느 <em>카페</em> 갈까?':'어느 <em>피자</em> 시킬까?'}</h2>
      <p class="out-rule">${played?'다시 풀어도 첫 승부는 그대로예요.':
        '내가 맞히면 <strong>내 선택</strong>, 틀리면 <strong>친구 선택</strong>!'}</p>
    </div>
    ${contenders(day,round.pair)}
    <div class="out-question">
      <p class="out-scope" id="out-scope">1~3위가 다 보이는 답 ${round.total}개만 봐요.</p>
      <h3 id="out-prompt">${esc(round.prompt)}</h3>
      <div class="tp-keys" role="group" aria-labelledby="out-prompt" aria-describedby="out-scope">
        ${round.choices.map(a=>`<button class="tp-key" type="button" data-out-answer="${esc(a)}">${ranked?'':a==='있다'?icon('check'):a==='없다'?icon('close'):''}${esc(a)}</button>`).join('')}
      </div>
    </div>
    <div class="out-help">
      <details class="tp-clue"><summary>힌트 보기</summary>
        <q>${esc(day.question)}</q>
        <p>${esc(clue || '답 한 개에 두 곳이 모두 3위 안에 들면 한 번이에요.')}</p>
      </details>
      ${source(day,true)}
    </div>
  </div>`
}

function discovery(r) {
  const shared=r.rows.filter(row=>row.x && row.y)
  const left=shared.filter(row=>row.x<row.y).length
  if (left && left<shared.length) {
    return `4위까지 두 곳이 같이 나온 답에서 ${esc(r.pair[0])} 먼저 ${left}번, ${esc(r.pair[1])} 먼저 ${shared.length-left}번이에요.`
  }
  const extra=shared.find(row=>row.x===4 || row.y===4)
  if (extra) {
    const last=r.pair[extra.x===4?0:1]
    return `${esc(extra.ai)}에서는 ${esc(last)}까지 읽어야 두 곳이 다 나와요.`
  }
  if (!shared.length) return '네 번째까지 읽어도 두 곳이 함께 나온 답은 확인되지 않았어요.'
  return `둘 다 나온 답에서는 매번 ${esc(r.pair[left?0:1])} 쪽이 먼저였어요.`
}

function facts(day,r) {
  const app=name=>{
    const q=day.board?.questions.find(q=>q.topic===day.topic)
    const item=q?.lines.flatMap(line=>line.stops).find(s=>s.name===name)
    return item?rankName(day.board,day.topic,item):esc(name)
  }
  const label=position=>position?position+'위':'미확인'
  const why=r.kind==='count' && countClue(r.pair,r.solo,r.count3)
  return `<section class="out-facts">
    <h3>두 곳이 함께 나온 횟수</h3>
    <p>${day.totalAnswers>r.total?`전체 ${day.totalAnswers}개 중 `:''}1~3위가 다 보이는 AI 답 ${r.total}개만 셌어요.</p>
    <div class="out-totals">
      <span>3위까지 <b data-out-rank="3">${r.count3}번</b></span>${icon('next')}
      <span>4위까지 <b data-out-rank="4">${r.count4}번</b></span>
    </div>
    ${r.full4<r.total?`<p>4위까지 확인된 답은 ${r.full4}개예요. 나머지는 3위까지만 셌어요.</p>`:''}
    <p>${discovery(r)}</p>
    ${source(day)}
    <details class="out-rows" open>
      <summary>AI마다 두 곳을 몇 번째로 골랐을까?</summary>
      <table>
        <thead><tr><th scope="col">AI</th>${r.pair.map(name=>`<th scope="col">${app(name)}</th>`).join('')}</tr></thead>
        <tbody>${r.rows.map(row=>`<tr><th scope="row">${esc(row.ai)}<small>${row.order.length}위까지 확인</small></th><td>${label(row.x)}</td><td>${label(row.y)}</td></tr>`).join('')}</tbody>
      </table>
      ${why?`<p>3위 안에서 ${esc(why)}</p>`:''}
      <p>${day.totalAnswers==null?`2위까지 이어진 답 ${day.prefix2}개 중`:
        `전체 답 ${day.totalAnswers}개 중 2위까지 이어진 답은 ${day.prefix2}개,`} 3위까지 이어진 답은 ${r.total}개예요.
        첫 네 자리까지만 봤어요. 중간에 순위가 비면 그 앞에서 멈춰요. 읽은 부분에 없는 이름은 ‘미확인’이에요.</p>
    </details>
  </section>`
}

function result(day,r,first,guess,next,storageNote) {
  const winner=first.guess===r.answer?0:1
  const name=esc(r.pair[winner])
  const repeat=first.guess!==guess
  return `<div class="out-result" data-out-winner="${winner}">
    <div class="out-win">
      <p class="out-call">${repeat?'첫 답 기준, ':winner?'아쉽다! ':'정답! '}${winner?'친구가':'내가'} 이겼어요.</p>
      <h2 id="out-title" tabindex="-1">${name} ${day.topic==='cafe'?'가자!':'먹자!'}</h2>
      ${outingArt(day.topic,winner,true)}
      <p class="out-recap">내 첫 답 <b>${esc(first.guess)}</b>　정답 <b>${esc(r.answer)}</b></p>
      ${repeat?`<p>이번 답은 ‘${esc(guess)}’. 승자는 첫 답으로 정해요.</p>`:''}
      <a data-out-map class="tp-send" href="${esc(r.links[winner])}" target="_blank" rel="noopener noreferrer" aria-description="새 탭에서 열기">네이버 지도에서 ${name} 찾기 ${icon('eject')}</a>
      ${storageNote}
      <div class="out-next">
        <button type="button" class="tp-text" data-out-invite aria-label="여기만 복사, ${name} 약속 문구와 지도 링크">여기만 복사</button>
        <button type="button" class="tp-text" data-out-again>후보 바꾸기</button>
        ${next?`<button type="button" class="tp-text" data-out-next>안 푼 두 곳 뽑기${icon('next')}</button>`:''}
      </div>
      <div class="out-note" role="status"></div>
    </div>
    ${facts(day,r)}
  </div>`
}

async function copyPlan(root,topic) {
  const note=root.querySelector('.out-note')
  const title=root.querySelector('#out-title').textContent
  const text=title+'\n'+root.querySelector('[data-out-map]').href
  const current=startCopy(note)
  try {
    await navigator.clipboard.writeText(text)
    action(topic+'_invite')
    if (!current()) return
    note.textContent='“'+title+'” 문구와 지도 링크를 복사했어요.'
    reached('use')
  } catch {
    if (!current()) return
    action(topic+'_manual')
    const field=document.createElement('textarea')
    field.setAttribute('aria-label','약속 문구와 지도 링크')
    field.readOnly=true
    field.value=text
    field.addEventListener('click',()=>{field.select();reached('manual_select')})
    note.replaceChildren('아래 문구를 길게 눌러 복사하세요.',field)
    field.focus()
    field.select()
  }
}

export function mountOuting(root,board,topic) {
  const day=makeOuting(board,topic)
  if (!day) {
    root.innerHTML='<p role="status">두 곳을 비교할 답이 부족해요. 다른 내기를 골라 주세요.</p>'
    return
  }
  if (!day.fixed) day.board=board
  const book=scorebook(day)
  const target=outingLink(location.hash)?.id
  const requested=target && brandPair(day,board,target)
  let unavailable=!!target && !requested
  const pairs=day.names.flatMap((a,i)=>day.names.slice(i+1).map(b=>[a,b])).filter(p=>outingRound(day,...p))
  let current,next
  const first=pair=>book.saved.get(pairKey(pair))
  // A history entry is a pointer to an existing first answer. Never trust
  // a restored guess, location or name that is missing from the scorebook.
  const last=recentPairs.get(topic)
  const prior=history.state?.outing
  const returned=prior?.topic===topic && prior.week===day.week && book.saved.get(prior.key)
  const recent=!target && last?.week===day.week && outingRound(day,...last.pair)
  const restore=returned || (recent && last.result && first(recent.pair))
  function show(pair,focus,guess) {
    const match=guess?book.submit(pair,guess):first(pair)
    const selected=match?.pair || pair
    current=outingRound(day,...selected)
    recentPairs.set(topic,{week:day.week,pair:current.pair,result:!!guess})
    try {
      if (guess || history.state?.outing) {
        const outing=guess?{topic,week:day.week,key:pairKey(selected)}:null
        history.replaceState({...history.state,outing},'')
      }
    } catch { /* A blocked history still permits returning within the page. */ }
    next=pairs.find(p=>!first(p) && pairKey(p)!==pairKey(selected))
    const swapped=selected[0]!==pair[0]
    const entries=[...book.saved.values()]
    const storageNote=book.blocked?'<p class="out-warning" role="status">기기에 저장할 수 없어요. 이 화면을 닫거나 새로고침하면 첫 답이 사라져요.</p>':''
    root.innerHTML=`
      ${unavailable?'<p class="out-warning" role="status">지금은 그곳을 고를 수 없어 기본 두 곳을 열었어요.</p>':''}
      ${day.fixed?'<p class="out-warning">주간 자료가 부족해 저장한 예시로 열었어요.</p>':''}
      ${guess?'':storageNote}
      ${swapped?'<p class="out-warning" role="status">이미 푼 두 곳이라 처음 고른 좌우 순서를 유지했어요.</p>':''}
      ${guess?result(day,current,match,guess,next,storageNote):quiz(day,current,match)}
      ${entries.length?`<details class="out-ledger tp-book">
        <summary>이번 주 내 기록 <span>${entries.length} / ${pairs.length} 도전</span></summary>
        <p>${book.blocked?'이 화면에만':'이 브라우저에'} 두 가게의 첫 답만 남아요. 측정 주가 바뀌면 새로 시작해요.</p>
        <div>${entries.map(({pair,guess},i)=>{
          const r=outingRound(day,...pair)
          return `<button type="button" data-out-record="${i}">${pair.map(esc).join(' / ')}<span>${guess===r.answer?'나':'친구'} 승</span></button>`
        }).join('')}</div>
      </details>`:''}`
    updateLink(root.closest('#tape') || root)
    showPlan(root.querySelector(guess?'.out-note':'.out-play'))
    if (focus) {
      if (focus==='start') window.scrollTo(0,0)
      root.querySelector(focus==='start'?'#out-title':focus)?.focus({preventScroll:true})
    }
  }
  const section=root.closest('#tape') || root
  section.ontaperecord=key=>{
    if (!current || !book.refresh(key,current.pair)) return
    const rule=root.querySelector('.out-rule')
    if (!rule) return
    const {pair,guess}=first(current.pair)
    rule.setAttribute('role','status')
    rule.textContent='다른 탭에서 이미 '+pair[Number(guess!==current.answer)]+' 승!'
  }
  root.onchange=e=>{
    const input=e.target.closest('select[data-out-player]')
    if (!input) return
    const pair=current.pair.slice()
    pair[Number(input.dataset.outPlayer)]=input.value
    if (outingRound(day,...pair)) {
      show(pair,`[data-out-player="${input.dataset.outPlayer}"]`)
      reached(topic+'_pick')
      action(topic+(input.dataset.outPlayer==='0'?'_left':'_right'))
    } else {
      // Keep a restored or otherwise stale selector in sync with the bet.
      input.value=current.pair[Number(input.dataset.outPlayer)]
    }
  }
  root.onclick=e=>{
    const button=e.target.closest('button')
    if (!button) return
    const data=button.dataset
    if ('outInvite' in data) return copyPlan(root,topic)
    if ('outAnswer' in data) {
      return answerOnce(button,()=>{
        action(topic+(first(current.pair)?'_retry':'_first'))
        show(current.pair,'start',data.outAnswer)
        const which=Number(root.querySelector('[data-out-winner]').dataset.outWinner)
        showPlan(root.querySelector('.out-note'),{topic,title:current.pair[which],url:current.links[which]})
        reached(topic+'_result')
        if (book.blocked) reached('storage_unavailable')
      },book.choice(current.pair))
    }
    if ('outAgain' in data || ('outNext' in data && next)) {
      if ('outNext' in data) reached('new_pair')
      else action('retry_pair')
      show('outNext' in data?next:current.pair,'start')
      reached(topic+'_open')
    }
    if ('outRecord' in data) {
      const saved=[...book.saved.values()][Number(data.outRecord)]
      if (saved) {
        show(saved.pair,'start',saved.guess)
        action(topic+'_restore')
        reached('redraw')
      }
    }
  }
  show(restore?.pair || requested || recent?.pair || day.pair,undefined,restore?.guess)
  unavailable=false
  if (target) reached(requested?'brand_ready':'brand_missing')
  reached(topic+'_open')
  if (restore) reached(topic+'_resume')
}
