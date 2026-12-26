import {reached,action} from './usage.mjs'
import {makeOuting,outingRound} from './outing.mjs'
import {outingArt} from './outingart.mjs'
import {esc} from './article.mjs'
import {icon} from './art.mjs'

const pairKey=pair=>JSON.stringify([...pair].sort())
const temporary=new Map()

// One first guess per pair and week. Always recheck the original order and
// the available answers before trusting a record from another tab.
function scorebook(day) {
  const key='jjp:outing:1:'+day.topic+':'+day.week
  const saved=new Map()
  let blocked=false
  function read() {
    let data
    try { data=localStorage.getItem(key) }
    catch { blocked=true }
    let items=[]
    try { items=JSON.parse(data || '[]') } catch { /* Ignore broken records. */ }
    for (const row of [...(Array.isArray(items)?items:[]),...(temporary.get(key)||[])]) {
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
  return `<div class="out-play">
    <div class="out-intro">
      <h2 id="out-title" tabindex="-1">${cafe?'어느 <em>카페</em> 갈까?':'어느 <em>피자</em> 시킬까?'}</h2>
      <p class="out-rule">${played?'다시 풀어도 첫 승부는 그대로예요.':
        '퀴즈를 맞히면 <strong>내 선택</strong>, 틀리면 <strong>친구 선택</strong>!'}</p>
    </div>
    ${contenders(day,round.pair)}
    <div class="out-question">
      <h3 id="out-prompt">${esc(round.prompt)}</h3>
      <div class="tp-keys" role="group" aria-labelledby="out-prompt">
        ${round.choices.map(a=>`<button class="tp-key" type="button" data-out-answer="${esc(a)}">${ranked?'':a==='있다'?icon('check'):a==='없다'?icon('close'):''}${esc(a)}</button>`).join('')}
      </div>
    </div>
    ${source(day,true)}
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
  const label=position=>position?position+'위':'미확인'
  return `<section class="out-facts">
    <h3>두 곳이 함께 나온 횟수</h3>
    <p>3위까지 확인한 AI 답 ${r.total}개를 봤어요.</p>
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
        <thead><tr><th scope="col">AI</th>${r.pair.map(name=>`<th scope="col">${esc(name)}</th>`).join('')}</tr></thead>
        <tbody>${r.rows.map(row=>`<tr><th scope="row">${esc(row.ai)}</th><td>${label(row.x)}</td><td>${label(row.y)}</td></tr>`).join('')}</tbody>
      </table>
      <p>${day.totalAnswers==null?`2위까지 이어진 답 ${day.prefix2}개 중`:
        `전체 답 ${day.totalAnswers}개 중 2위까지 이어진 답은 ${day.prefix2}개,`} 3위까지 이어진 답은 ${r.total}개예요.
        첫 네 자리까지만 봤어요. 중간에 순위가 비면 그 앞에서 멈춰요. 읽은 부분에 없는 이름은 ‘미확인’이에요.</p>
    </details>
  </section>`
}

function result(day,r,first,guess,next) {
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
      <a data-out-map class="tp-send" href="${esc(r.links[winner])}" target="_blank" rel="noopener noreferrer">네이버 지도에서 ${name} 찾기 ${icon('eject')}</a>
      <div class="out-next">
        <button type="button" class="tp-text" data-out-invite aria-label="약속 문구와 지도 링크 복사">약속 복사</button>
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
  try {
    await navigator.clipboard.writeText(text)
    note.textContent='“'+title+'”와 지도 링크를 복사했어요.'
    action(topic+'_invite')
    if (note.isConnected) reached('use')
  } catch {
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
  const book=scorebook(day)
  const pairs=day.names.flatMap((a,i)=>day.names.slice(i+1).map(b=>[a,b])).filter(p=>outingRound(day,...p))
  let current,next
  const first=pair=>book.saved.get(pairKey(pair))
  function show(pair,focus,guess) {
    const match=guess?book.submit(pair,guess):first(pair)
    const selected=match?.pair || pair
    current=outingRound(day,...selected)
    next=pairs.find(p=>!first(p) && pairKey(p)!==pairKey(selected))
    const swapped=selected[0]!==pair[0]
    const entries=[...book.saved.values()]
    root.innerHTML=`
      ${day.fixed?'<p class="out-warning">주간 자료가 부족해 저장한 예시로 열었어요.</p>':''}
      ${book.blocked?'<p class="out-warning" role="status">이 브라우저에서는 기록을 저장할 수 없어요. 이 화면에서만 이어져요.</p>':''}
      ${swapped?'<p class="out-warning" role="status">이미 푼 두 곳이라 처음 고른 좌우 순서를 유지했어요.</p>':''}
      ${guess?result(day,current,match,guess,next):quiz(day,current,match)}
      ${entries.length?`<details class="out-ledger tp-book">
        <summary>이번 주 내 기록 <span>${entries.length} / ${pairs.length} 도전</span></summary>
        <p>이 브라우저에 두 가게의 첫 답만 남아요. 측정 주가 바뀌면 새로 시작해요.</p>
        <div>${entries.map(({pair,guess},i)=>{
          const r=outingRound(day,...pair)
          return `<button type="button" data-out-record="${i}">${pair.map(esc).join(' / ')}<span>${guess===r.answer?'나':'친구'} 승</span></button>`
        }).join('')}</div>
      </details>`:''}`
    if (focus) {
      if (focus==='start') window.scrollTo(0,0)
      root.querySelector(focus==='start'?'#out-title':focus)?.focus({preventScroll:true})
    }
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
    }
  }
  root.onclick=e=>{
    const button=e.target.closest('button')
    if (!button) return
    const data=button.dataset
    if ('outInvite' in data) return copyPlan(root,topic)
    if ('outAnswer' in data) {
      action(topic+(first(current.pair)?'_retry':'_first'))
      show(current.pair,'start',data.outAnswer)
      reached(topic+'_result')
      if (book.blocked) reached('storage_unavailable')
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
  show(day.pair)
  reached(topic+'_open')
}
