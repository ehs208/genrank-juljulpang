import { questionPages, catalog } from './catalog.mjs'
import { icon, jelly, glove } from './art.mjs'
import { serviceName } from './insights.mjs'
import { heads, take, position, solver } from './game.mjs'
import { topicsKO, STAGES } from './levels.mjs'
import { animate } from './effects.mjs'
import { fmt } from './share.mjs'

export function el(tag, css, value) {
  const node = document.createElement(tag)
  if (css) node.className = css
  if (value != null) node.textContent = value
  return node
}
export function symbol(name) {
  const n = el('span','pict')
  n.innerHTML = icon(name)
  n.setAttribute('aria-hidden','true')
  return n
}
export function button(text, action, image = '', css = 'soft') {
  const node = el('button',css)
  node.type = 'button'
  node.dataset.action = action
  if (image) node.append(symbol(image))
  node.append(el('span','',text))
  return node
}
export function source(board, topic) {
  const q = board?.questions.find(q => q.topic === topic)
  if (q && catalog[topic]===q.slug) return questionPages[topic]
  return 'https://www.genrank.com/ko-kr' + (q ? '/q/' + encodeURIComponent(q.slug) : '')
}

export function skins(level) {
  const groups = new Map()
  for (const row of level.rows) for (const s of row.stops) {
    if (!groups.has(s.id)) groups.set(s.id,{id:s.id,n:0,rank:s.rank})
    groups.get(s.id).n++
  }
  const sorted = [...groups.values()].sort((a,b) => b.n - a.n || a.rank - b.rank)
  return new Map(sorted.map((s,i) => [s.id,i]))
}

const nameLength = s => [...s].reduce((count,c)=>count+(/[\u0000-\u007f]/.test(c) ? .56 : 1),0)
function tileLabel(item, level) {
  const n = el('span','label',item.name)
  const unit = nameLength(item.name)
  if (unit > (level.rows.length === 4 ? 4.8 : 6.3)) n.classList.add('small')
  if (unit > (level.rows.length === 4 ? 7.2 : 9.5)) n.classList.add('long')
  if (unit > 11) n.classList.add('very-long')
  return n
}

// Keep the player's question on the first screen without a separate start step.
const moments = {
  pizza:'피자 주문 전', movie:'영화 구독 전', cafe:'커피 사러 가는 길',
  ramen:'매운 라면 고를 때', music:'음악 앱 고를 때', island:'섬 여행 계획할 때',
  city:'여행지 고를 때', novel:'웹소설 앱 고를 때'
}

export function stageView(level, board, index, rival, seed, past, focus = [], duelPaint = null) {
  const retrying = Number.isSafeInteger(past.kept)
  const root = el('section','play')
  const paint = duelPaint || skins(level)
  const solve = solver(level.rows)
  const top = el('div','strip')
  const tag = retrying ? button('기록 복귀','cancel','','step') :
    el('span','step', (typeof seed==='string' ? '맞춤 ' : seed ? '새판 ' : '') + (index+1) + '/' + STAGES)
  const topic = button(topicsKO[level.topic] + (retrying ? '' : ' / 크게 보기'),'enlarge','','subject')
  topic.setAttribute('aria-description','AI 추천 순서 크게 보기')
  topic.setAttribute('aria-haspopup','dialog')
  topic.title = '이번 판 크게 보기'
  topic.append(symbol('search'))
  const score = el('strong','score')
  const totals = el('span','money')
  if (retrying) {
    totals.classList.add('retry-score')
    totals.append(score,el('small','','기존 '+fmt(past.kept)+'점'))
  } else totals.append(symbol('star'), score)
  top.append(tag,topic,totals)
  const goal = el('div','goal')
  const title = el('h2')
  const tip = el('p','tip')
  const occasion = el('p','occasion',moments[level.topic]+', 친구랑 AI 추천 퍼즐 한 판!')
  goal.append(title,tip,occasion)
  occasion.hidden = index!==0 || !!rival || retrying
  const machine = el('div','machine ' + (level.rows.length === 3 ? 'trio' : 'quartet'))
  if (level.rows[0].stops.length === 4) machine.classList.add('four-deep')
  const lanes = el('div','lanes')
  const count = el('div','tally')
  const meter = el('div','meter'), turns = el('span','turns')
  const medal = el('span','medal')
  count.append(turns,meter,medal)
  const nodes = level.rows.map(({lane,stops},col) => {
    const rail = el('div','rail')
    const model = el('span','model',serviceName(board.services[lane],board.services))
    model.title = board.services[lane]
    const shaft = el('div','shaft')
    const cells = stops.map(item => {
      const cell = el('div','tile')
      cell.dataset.paint = paint.get(item.id)
      if (focus.includes(item.id)) cell.classList.add('chosen')
      cell.title = item.name + ' / ' + item.rank + '위'
      cell.innerHTML = jelly(paint.get(item.id))
      cell.append(tileLabel(item, level),el('span','rank',item.rank + '위'))
      return cell
    })
    shaft.append(...cells)
    const target = el('button','front')
    target.type = 'button'
    target.dataset.col = col
    const hand = el('div','pointer')
    hand.innerHTML = glove()
    const tag = el('span','together')
    target.append(tag,hand)
    rail.append(model,shaft,target)
    lanes.append(rail)
    return { rail,shaft,cells,target,tag }
  })
  function light(col) {
    const id = nodes[col]?.target.dataset.item
    nodes.forEach(({rail,target}) => rail.classList.toggle('twin',!!id && target.dataset.item === id))
  }
  nodes.forEach(({target},i) => {
    for (const type of ['pointerenter','pointerdown','focus']) target.addEventListener(type,()=>light(i))
    for (const type of ['pointerleave','pointercancel','blur']) target.addEventListener(type,()=>light(-1))
  })
  const floating = el('div','floating')
  let cueTimer,previousTip
  function clearCue() {
    clearTimeout(cueTimer)
    if (machine.classList.contains('show-bottom')) {
      machine.classList.remove('show-bottom')
      tip.textContent=previousTip
    }
  }
  lanes.addEventListener('click',event=>{
    if (!event.target.closest('.tile:not(.lead)')) return
    clearCue()
    previousTip=tip.textContent
    tip.textContent='맨 아래, 흰 테두리 안을 눌러 봐!'
    machine.classList.add('show-bottom')
    cueTimer=setTimeout(clearCue,1450)
  })
  machine.append(lanes, floating)
  const controls = el('div','controls')
  const undo = button('한 수 전','undo','undo')
  const hint = button('힌트','hint','hint')
  const data = button(level.excerpt?'뽑은 순위':'AI 첫 추천','data','compare')
  data.title = level.excerpt ? '각 줄에서 맨 아래에 놓인 추천의 실제 순위' : '이 판에서 AI마다 처음 추천한 이름 보기'
  data.setAttribute('aria-haspopup','dialog')
  controls.append(undo,hint,data)
  root.append(top,goal,machine,count,controls)
  function update(state, message = '', pointed = -1, motion = false) {
    clearCue()
    const moves = state.path.length, front = heads(level.rows,state.at)
    score.textContent = retrying ? '이번 '+fmt(state.score)+'점' : fmt(past.score + state.score)+'점'
    const remaining = level.total - state.removed
    const empty = !remaining
    const isStart = !moves && index===0
    const limit = level.par
    const left = solve(state.at).moves
    if (empty) title.textContent = moves === limit ? '딱 맞게 터졌다!' : '싹 비웠어!'
    else if (moves + left > limit) title.replaceChildren('여기서 최소 ',el('em','',left+'번'),' 더!')
    else title.replaceChildren(el('em','',left+'번'), moves ? ' 더 눌러 비워 봐!' : ' 눌러 다 터뜨려 봐!')
    tip.textContent = message || (!moves && retrying
      ? '이 판만 다시 도전! 더 높을 때만 기록을 바꿔요.'
      : isStart && rival
      ? '친구 ' + fmt(rival.done.score) + '점 (' + (rival.help.includes(true) ? '힌트 사용' : '힌트 없이') + ') 맨 아래 같은 이름끼리 팡!'
      : isStart && focus.length
      ? (focus.length===1 ? '찾은 이름에 밑줄을 그었어요. 맨 아래부터 팡!' : '밑줄은 고른 두 이름이에요. 맨 아래부터 팡!')
      : moves === 0 && index === STAGES - 1 && level.bonus
        ? limit + '번에 비우고 번개 ' + level.bonus + '개 모으면 최고 ' + fmt(level.ceiling) + '점!'
      : moves === 0 && index > 0 && level.bonus
        ? 'AI 답변의 인용처가 겹치면 번개 +10점!'
        : '맨 아랫줄만 터져요. 같은 이름은 한 번에!')
    if (isStart && level.excerpt && !message) {
      tip.textContent = '추천 일부만 골랐어요. 숫자는 원래 순위예요.'
      title.replaceChildren('맨 아래부터 ',el('em','',limit+'번'),'에 비워 봐!')
    }
    turns.textContent = moves + '번 누름'
    medal.textContent = rival ? '친구 ' + rival.paths[index].length + '번' :
      '목표 ' + limit + '번'
    medal.classList.toggle('over', moves > (rival?.paths[index].length ?? limit))
    meter.replaceChildren()
    for (let i=0;i<limit;i++) meter.append(el('i',i < moves ? 'on' : ''))
    hint.disabled = empty
    undo.disabled = !moves
    const suggested = pointed >= 0 ? front[pointed]?.id : null
    const tutorial = isStart && pointed < 0 && !seed && !rival && !retrying
    const first = solve().choices[0].lane
    if (tutorial && !message) {
      const opening = take(level.rows,state.at,first)
      const follow = take(level.rows,opening.at,first)
      title.replaceChildren(level.total+'개를 ',el('em','',limit+'번'),'에 터뜨려!')
      if (opening.lanes.length===1 && follow?.lanes.length>=3 &&
          nameLength(opening.item.name)+nameLength(follow.item.name)<=10) {
        const last = opening.item.name.at(-1)
        const suffix = /[가-힣]/.test(last) ? ((last.charCodeAt(0)-0xac00)%28 ? '을' : '를') : ''
        tip.textContent = opening.item.name+suffix+' 누르면 '+follow.item.name+' '+follow.lanes.length+'개가 모여요!'
      } else tip.textContent = '맨 아래 같은 이름을 눌러 한 번에 터뜨려요.'
    }
    if (moves===1 && motion && !index && !seed && !rival && !retrying && pointed<0 && state.path[0]===first) {
      const group = take(level.rows,state.at,first)
      if (group?.lanes.length>=3) {
        title.replaceChildren('이제 ',el('em','',group.lanes.length+'개'),'를 한 번에 팡!')
        tip.textContent = '맨 아래에서 하나만 눌러도 같이 터져요.'
      }
    }
    nodes.forEach(({rail, cells, target, tag},i) => {
      const item = front[i]
      const move = item && take(level.rows,state.at,i)
      const amount = move?.lanes.length || 0
      target.disabled = !item
      rail.classList.remove('twin')
      target.dataset.item = item?.id ?? ''
      tag.textContent = amount > 1 ? amount+'개' : ''
      tag.hidden = amount < 2
      const charged = !duelPaint && !!move?.shared.length
      if (charged) tag.prepend(symbol('bolt'))
      target.classList.toggle('charged',charged)
      target.classList.toggle('teach',tutorial && i === first)
      target.classList.toggle('marked',!!suggested && item?.id === suggested)
      target.setAttribute('aria-label',serviceName(board.services[level.rows[i].lane],board.services) + (item ?
        ' 맨 아래 ' + item.name + ', ' + item.rank + '위, 누르면 ' + amount + '개' +
        (charged ? ', 공통 인용 보너스' : '') : ' 모두 비움'))
      rail.classList.toggle('empty',!item)
      const old = Number(rail.dataset.at ?? 0)
      rail.dataset.at = state.at[i]
      cells.forEach((cell,j) => {
        const offset = j-state.at[i]
        cell.hidden = offset < 0
        if (cell.hidden) return
        cell.classList.toggle('lead',!offset)
        if (motion && old !== state.at[i]) {
          const sign = old < state.at[i] ? -1 : 1
          animate(cell,[
            { transform:'translateY(' + sign * 100 + '%)' },
            { transform:'translateY(3%) scale(1.04,.94)',offset:.64 },
            { transform:'translateY(-2%) scale(.98,1.03)',offset:.83 },
            { transform:'none' }
          ],295,offset*16)
        }
      })
    })
  }
  function pop(step, burst) {
    for (const col of step.lanes) {
      const tile = nodes[col].shaft.querySelector('.lead:not([hidden])')
      if (tile) burst(tile,paint.get(step.item.id))
    }
    if (step.lanes.length >= 2) {
      // Carry a tiny version of the matched jelly from the opening to the score.
      const token = el('span','fly')
      token.innerHTML = jelly(paint.get(step.item.id))
      machine.append(token)
      const to = totals.getBoundingClientRect(), from = token.getBoundingClientRect()
      const x = to.left + to.width/2 - from.left - from.width/2
      const y = to.top + to.height/2 - from.top - from.height/2
      const flight = animate(token,[
        {transform:'translate(0,0) scale(.5)',opacity:.9},
        {transform:'translate('+(.82*x)+'px,'+(.40*y)+'px) rotate(25deg) scale(1)',opacity:1,offset:.45},
        {transform:'translate('+x+'px,'+y+'px) scale(.25)',opacity:0}
      ],515)
      if (flight) flight.onfinish = ()=>token.remove()
      else token.remove()
      const msg = el('span', 'reward' + (step.lanes.length===4 ? ' all' : ''),
        step.lanes.length+'개 팡!' + (duelPaint?'':' +'+step.points))
      if (step.shared.length && !duelPaint) msg.prepend(symbol('bolt'))
      floating.replaceChildren(msg)
      if (step.lanes.length >= 3) {
        const hero = el('div','fusion')
        hero.innerHTML = jelly(paint.get(step.item.id))
        floating.prepend(hero)
        const expansion = animate(hero,[
          {transform:'translateY(115%) scale(.25)',opacity:0},
          {transform:'translateY(-22%) scale(1.16,.9) rotate(6deg)',opacity:1,offset:.27},
          {transform:'translateY(-30%) scale(.98,1.1) rotate(-4deg)',opacity:1,offset:.52},
          {transform:'translateY(-42%) scale(1.24)',opacity:0}
        ],660)
        if (expansion) expansion.onfinish=()=>hero.remove()
        else hero.remove()
        animate(machine,[{transform:'translateY(0)'},{transform:'translateY(3px)',offset:.25},
          {transform:'translateY(-2px)',offset:.56},{transform:'translateY(0)'}],210)
      }
      const action = animate(msg,[{transform:'translateY(35px) scale(.42)',opacity:0},
        {transform:'translateY(0) scale(1.09) rotate(-5deg)',opacity:1,offset:.22},
        {transform:'translateY(-6px) scale(1) rotate(-4deg)',opacity:1,offset:.7},
        {transform:'translateY(-32px) scale(.92)',opacity:0}],710)
      if (action) action.onfinish = () => msg.remove()
      else setTimeout(()=>msg.remove(),550)
      animate(totals,[{transform:'scale(1)'},{transform:'scale(1.16)'},{transform:'scale(1)'}],270,260)
    }
  }
  return { root, update, pop, nodes, solve, machine, title, tip, undo, hint }
}

// Find the first move that put the target out of reach, using the same solver as the hint.
export function missed(level,path) {
  return firstMiss(level,scoringSteps(level,path),solver(level.rows))
}

function firstMiss(level,steps,solve) {
  let at = position(level.rows)
  for (const [i, result] of steps.entries()) {
    const best = solve(at)
    const left = solve(result.at)
    const extra = left.moves + 1 > best.moves
    // Losing a bonus can close the best route before a later move costs an extra tap.
    if (extra || left.bonus + Number(!!result.shared.length) < best.bonus) {
      const next = take(level.rows,at,best.choices[0].lane)
      return { i, chosen:result.item.name, suggested:next.item.name }
    }
    at = result.at
  }
  return null
}

export function scoringSteps(level,path) {
  let at = position(level.rows)
  return path.map(i=>{
    const step = take(level.rows,at,i)
    at = step.at
    return step
  })
}

export function bestMoment(level,path) {
  return scoringSteps(level,path).reduce((best,step)=>step.points > best.points ? step : best)
}

export function liveBonuses(level,at) {
  const result = []
  for (let lane=0;lane<level.rows.length;lane++) {
    const step = take(level.rows,at,lane)
    if (step?.shared.length && step.lanes[0] === lane) result.push(step)
  }
  return result
}

export function citedBy(board,level,step,domain) {
  return step.lanes.map(i=>level.rows[i]).filter(row=>row.domains.includes(domain))
    .map(row=>serviceName(board.services[row.lane],board.services))
}

function bonusFork(board,level,steps) {
  const earned = steps.filter(step=>step.shared.length)
  if (steps.length !== level.par || earned.length >= level.bonus ||
      !steps.at(-1)?.at.every((n,i)=>n === level.rows[i].stops.length)) return
  const solve = solver(level.rows)
  const fork = firstMiss(level,steps,solve)
  if (!fork) return

  // Keep the actual prefix so the example also works after rewinding to the fork.
  const better = steps.slice(0,fork.i)
  let at = better.at(-1)?.at ?? position(level.rows)
  while (solve(at).moves) {
    const next = take(level.rows,at,solve(at).choices[0].lane)
    better.push(next)
    at = next.at
  }
  // A bonus may simply have moved to another turn. Match each award once by
  // name, preferring the same group of answers when a name earns two bonuses.
  const gains = better.filter(step=>step.shared.length)
  for (const actual of earned) {
    const same = gains.filter(step=>step.item.id === actual.item.id)
    const match = same.find(step=>step.lanes.every(i=>actual.lanes.includes(i))) ?? same[0]
    if (match) gains.splice(gains.indexOf(match),1)
  }
  const example = gains[0]
  const score = path=>path.reduce((sum,step)=>sum+step.points,0)
  const possible = score(better), extra = possible - score(steps)
  if (!example || better.length !== steps.length || extra <= 0) return
  const source = example.shared[0]
  const names = citedBy(board,level,example,source).join(', ')
  const turn = better.indexOf(example)
  const when = turn === fork.i ? '바로 이 수' : '예를 들어 '+(turn+1)+'번째 ‘'+example.item.name+'’'
  const box = el('section','insights-tip bonus-fork')
  box.append(el('strong','','같은 '+steps.length+'번에 '+fmt(possible)+'점까지! (+'+extra+'점)'),
    el('p','',(fork.i+1)+'번째엔 ‘'+fork.chosen+'’ 대신 ‘'+fork.suggested+'’부터 눌러 봐요.'),
    el('p','',when+'에서 '+names+' 답변의 공통 인용처 '+source+' 덕분에 번개 +10점!'))
  return box
}

export function breakdown(board,level,state) {
  const body = el('div','breakdown')
  const base = (level.total - state.path.length)*100
  const total = el('p','insights-lede','기본 '+fmt(base)+'점 + 번개 '+state.links+'개 '+(state.links*10)+'점 = '+fmt(state.score)+'점')
  const tip = el('p','insights-note','젤리 '+level.total+'개를 '+state.path.length+'번에 비웠어요. 한 번에 더 터뜨린 젤리마다 100점이에요.')
  const steps = scoringSteps(level,state.path)
  body.append(total,tip)
  const fork = bonusFork(board,level,steps)
  if (fork) body.append(fork)
  const list = el('ol')
  for (const step of steps) {
    const item = el('li')
    const row = el('div')
    row.append(el('strong','',step.item.name+' ×'+step.lanes.length),el('b','','+'+step.points+'점'))
    item.append(row)
    const source = step.shared[0]
    if (source) {
      const names = citedBy(board,level,step,source)
      item.append(el('p','',names.join(', ')+' 답변의 공통 인용처 '+source+' 확인, 번개 10점 포함'))
      if (step.shared.length > 1) {
        const more = el('details','insights-detail')
        more.append(el('summary','','공통 인용처 '+(step.shared.length-1)+'곳 더 보기'))
        for (const domain of step.shared.slice(1)) {
          const models = citedBy(board,level,step,domain)
          more.append(el('div','',models.join(', ')+' 답변의 공통 인용처 '+domain))
        }
        more.append(el('small','','여러 곳이 겹쳐도 한 수에 +10점만 받아요.'))
        item.append(more)
      }
    }
    list.append(item)
  }
  body.append(list,el('p','insights-note','함께 터진 AI의 답변 전체에서 도메인이 정확히 같은 인용처를 찾아요. 특정 제품의 근거를 뜻하지 않아요.'))
  return body
}

// Two possible starts, measured from the same position on the player's actual run.
export function forkButton(board, level, fork, open, tryMove) {
  const colors = skins(level)
  const [mine, other] = fork.options
  const delta = other.moves - mine.moves
  const change = delta ? Math.abs(delta)+'번 '+(delta<0?'단축':'더') :
    (other.score>mine.score?'+':'')+(other.score-mine.score)+'점'
  const lead = fork.i ? (fork.i+1)+'번째 수' : '첫 수'
  const candy = item => {
    const node = el('span','fork-candy')
    node.setAttribute('aria-hidden','true')
    node.innerHTML = jelly(colors.get(item.id))
    return node
  }
  const link = el('button','fork-open')
  link.type = 'button'
  link.setAttribute('aria-haspopup','dialog')
  link.append(candy(other.item),
    el('span','',lead+'를 '+other.item.name+particle(other.item.name)+' 바꾸면?'),
    el('strong','',change),symbol('next'))

  function experiment() {
    const body = el('div','experiment')
    const choices = el('div','fork-options')
    const proof = el('div','fork-proof')
    proof.setAttribute('aria-live','polite')
    const play = button('이 수로 다시 시작','','replay','primary')
    const controls = fork.options.map((option, index)=>{
      const control = el('button','fork-choice')
      control.type = 'button'
      control.append(el('small','',index?'다른 선택':'내 선택'),candy(option.item),
        el('b','',option.item.name),el('strong','',option.moves+'번 / '+fmt(option.score)+'점'))
      control.onclick = ()=>select(index)
      choices.append(control)
      return control
    })
    function select(index) {
      const option = fork.options[index]
      controls.forEach((n,i)=>n.setAttribute('aria-pressed',String(i===index)))
      proof.replaceChildren()
      for (const [j,step] of option.sequence.slice(0,2).entries()) {
        const row = el('div','fork-hit')
        const labels = step.lanes.map((col,k)=>{
          const name = serviceName(board.services[level.rows[col].lane],board.services)
          return name+' '+step.ranks[k]+'위'
        })
        const group = el('div','fork-group')
        group.setAttribute('aria-hidden','true')
        for (const col of step.lanes) group.append(candy(step.item))
        const caption = el('div')
        caption.append(el('b','',(fork.i+j ? (fork.i+j+1)+'번째' : '첫 수')+'  '+step.item.name+' '+step.lanes.length+'개'),
          el('p','',labels.join(', ')))
        row.append(group,caption)
        proof.append(row)
      }
      if (mine.moves === other.moves) {
        const charged = option.sequence.filter(step=>step.shared.length)
        const note = el('p','fork-cause','이후 공통 인용 보너스 '+charged.length+'번')
        for (const step of charged) {
          const site = step.shared[0]
          note.append(el('small','',step.item.name+' / '+citedBy(board,level,step,site).join(', ')+' 답변에 '+site))
        }
        proof.append(note)
      }
      play.lastChild.textContent = option.item.name+'부터 해 보기'
      play.onclick = ()=>tryMove(option.path[fork.i])
    }
    const clue = fork.i ? fork.i+'번까지는 그대로 두고 다음 한 수를 골라요.' : '맨 아래에서 먼저 누를 이름을 골라요.'
    body.append(el('p','',clue),choices,
      el('p','fork-scope','그다음부터 최선으로 풀었을 때의 전체 횟수와 점수예요.'),
      proof,play,el('small','fork-scope','다시 도전해도 높은 기록을 남겨요.'))
    select(0)
    open(lead+'를 바꿔 보면?',body)
  }
  link.onclick = experiment
  return link
}

function particle(word) {
  const last = word.at(-1)
  if (!/[가-힣]/.test(last)) return '으로'
  const tail = (last.charCodeAt(0)-0xac00)%28
  return tail && tail!==8 ? '으로' : '로'
}
