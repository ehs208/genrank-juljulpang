import { decision, linkedDomains } from './game.mjs'
import { getBoard, validRef, weekAt } from './http.mjs'

const topics = {
  movie:'영화 OTT', ramen:'매운 라면', city:'여행 도시', cafe:'저가 커피',
  pizza:'피자', music:'음악 앱', island:'섬 여행', novel:'웹소설'
}

function simpleName(full) {
  const key = full.normalize('NFKC').toLowerCase().replace(/[\s_-]+/gu, '')
  if (/^(chatgpt|gpt)/u.test(key)) return 'GPT'
  if (/^(네이버ai브리핑|naveraibriefing)/u.test(key)) return 'N 브리핑'
  if (key.startsWith('claude')) return '클로드'
  if (key.startsWith('gemini')) return '제미나이'
  if (/^(구글ai개요|googleaioverview)/u.test(key)) return '구글 개요'
  if (/^(네이버ai탭|naveraitab)/u.test(key)) return '네이버 탭'
  return [...full.trim()].slice(0, 5).join('')
}

export function serviceName(full, services) {
  const label = simpleName(full)
  if (!Array.isArray(services)) return label
  const group = services.filter(service=>simpleName(service)===label)
  return group.length > 1 ? [...label].slice(0,3).join('')+' '+(group.indexOf(full)+1) : label
}

// Pick starting candidates by first-place appearances, then total appearances.
export function candidates(lines) {
  const options = new Map()
  for (const line of lines) for (const { id, name, rank } of line.stops) {
    if (!options.has(id)) options.set(id, { id, name, first: 0, count: 0 })
    const item = options.get(id)
    item.count++
    if (rank === 1) item.first++
  }
  return [...options.values()].sort((a, b) => b.first - a.first || b.count - a.count)
}

export function compareCandidates(lines, ids) {
  const earlier = [0, 0]
  const ranks = lines.map(({ stops }) => {
    const pair = ids.map(id => stops.find(stop => stop.id === id)?.rank ?? null)
    const [a, b] = pair
    if (a && b && a !== b) earlier[a < b ? 0 : 1]++
    return pair
  })
  return { ranks, earlier }
}

// Preserve the leading pair when it can be compared. Otherwise prefer a visible reversal.
export function openingPair(lines, options = candidates(lines)) {
  let chosen, best = -1
  for (let i=0; i<options.length; i++) for (let j=i+1; j<options.length; j++) {
    const { earlier:[a,b] } = compareCandidates(lines,[options[i].id,options[j].id])
    if (!i && j===1 && a+b) return [i,j]
    const weight = a+b + (a && b ? lines.length : 0)
    if (weight > best) {
      best = weight
      chosen = [i,j]
    }
  }
  return chosen
}

// Count an answer only if both names have a verified position in it.
export function comparisonText([a,b],overall) {
  return a+b ? '비교한 AI '+overall+'곳 중 '+(a+b)+'곳이 둘 다 6위 안에 넣었어요' :
    '확인한 순위(최대 6위)에 두 이름이 함께 나오지 않아요.'
}

// Only the puzzle requires an unbroken sequence. Keep original ranks in comparisons.
export function comparisonQuestion(question) {
  return question?.answers ? {...question,lines:question.answers} : question
}

export function missingServices(services, lines) {
  return services.filter((_,lane)=>!lines.some(line=>line.lane===lane))
}

export function exclusionNote(services, missing) {
  if (!missing.length) return ''
  const names = missing.map(name=>serviceName(name,services))
  return '비교할 답변 미확인으로 '+names.join(', ')+' 제외'
}

function tally(names,earlier) {
  return names.map((name,i)=>name+' 먼저 '+earlier[i]+'곳').join(', ')
}

// A returning topic can add a service or reveal more of the same service's list.
export function newRecommendation(board, level, previous) {
  if (!previous || previous.excerpt || level.excerpt || previous.topic !== level.topic) return
  const depth = new Map(previous.rows.map(row=>[row.lane,row.stops.length]))
  const fresh = level.rows.find(row=>!depth.has(row.lane))
  const row = fresh ?? level.rows.find(row=>row.stops.length > depth.get(row.lane))
  if (!row) return
  const name = serviceName(board.services[row.lane],board.services)
  const start = fresh ? 0 : depth.get(row.lane)-1
  const [a,b] = row.stops.slice(start,start+2)
  return {
    topic:level.topic, pair:[a.id,b.id],
    heading:fresh ? '이번 판에 새로 합류한 '+name : '이번엔 '+name+'의 '+b.rank+'위까지 보여요',
    text:a.name+' '+a.rank+'위 → '+b.name+' '+b.rank+'위',
    singleService:true
  }
}

// Prefer a counterexample to a unanimous first place, then a pair whose order flips.
export function discovery(board, level, item) {
  const q = comparisonQuestion(board.questions.find(q => q.topic === level.topic))
  const fromBoard = new Set(level.rows.map(row=>row.lane))
  const allFirst = level.rows.every(row=>row.stops[0].rank===1 && row.stops[0].id===item.id)
  const outside = allFirst && q.lines.find(row=>!fromBoard.has(row.lane) && row.stops[0].rank===1 && row.stops[0].id!==item.id)
  const form = (other,heading,text,priority) => ({
    topic:q.topic, pair:[item.id,other.id], heading, text, priority,
    summary:topics[q.topic]+' / '+(outside ? 'AI마다 다른 첫 추천' : '비교한 AI '+q.lines.length+'곳, 최대 6위')
  })
  if (outside) return form(outside.stops[0], '같은 질문, 다른 첫 추천',
    '이 판 '+level.rows.length+'곳은 '+item.name+', '+serviceName(board.services[outside.lane],board.services)+' 1위는 '+outside.stops[0].name, 30)
  const inPlay = new Set(level.rows.flatMap(row=>row.stops.map(stop=>stop.id)))
  let best, weight = 0
  for (const other of candidates(q.lines)) {
    if (item.id===other.id) continue
    const { earlier:[a,b] } = compareCandidates(q.lines,[item.id,other.id])
    if (!(a+b)) continue
    const score = a+b + (a && b ? 10 : 0) + (inPlay.has(other.id) ? 20 : 0)
    if (score <= weight) continue
    weight=score
    best = form(other,comparisonText([a,b],q.lines.length),tally([item.name,other.name],[a,b]),a+b + (a && b ? 10 : 0))
  }
  return best
}

// Prefer a witness the player saw. Keep its original ranks when one order is outside the board.
function oppositeExamples(q, rows, ids) {
  const examples = []
  for (const first of [0,1]) {
    for (const line of [...rows,...q.lines]) {
      const a = line.stops.find(s=>s.id===ids[first])
      const b = line.stops.find(s=>s.id===ids[1-first])
      if (!a || !b || a.rank >= b.rank) continue
      examples.push({lane:line.lane,first:a,second:b})
      break
    }
  }
  return examples
}

// A playable board uses only part of the answers. Compare both names across all eligible answers.
export function pairedFact(board,level,ids) {
  if (!ids || ids.length!==2 || ids[0]===ids[1]) return null
  const q=comparisonQuestion(board.questions.find(q=>q.topic===level.topic))
  if (!q) return null
  const names=ids.map(id=>level.rows.flatMap(r=>r.stops).find(s=>s.id===id)?.name)
  if (!names.every(Boolean)) return null
  const [a,b]=compareCandidates(q.lines,ids).earlier
  const [x,y]=compareCandidates(level.rows,ids).earlier
  const total = a+b
  const placement = !x&&!y ? '첫 판에서는 서로 다른 줄에만 나와요.' :
    x&&y ? '첫 판에서 두 이름의 순서가 갈려요.' :
    a&&b ? '첫 판에서는 한 가지 순서만 나와요.' :
    '첫 판에서 두 이름이 '+(x+y)+'줄에 함께 나와요.'
  return { topic:q.topic, pair:ids, placement, split:Boolean(x&&y),
    examples:a&&b ? oppositeExamples(q,level.rows,ids) : [],
    heading:comparisonText([a,b],q.lines.length),
    text:total ? tally(names,[a,b]) : names.join(' / ') }
}

// A card should identify an actual decision from the completed course. Shorter
// groups that beat a tempting larger one make the clearest challenge for a friend.
export function turningPoint(levels, paths) {
  let best
  for (const [stage,level] of levels.entries()) {
    const fork = decision(level,paths[stage])
    if (!fork) continue
    const [a,b] = fork.missed ? [...fork.options].reverse() : fork.options
    const turn = fork.i ? (fork.i+1)+'번째 선택' : '첫 수'
    const tied = a.moves===b.moves
    const line = o=>o.item.name+'부터 '+(tied ? o.score+'점' : o.moves+'번')
    const text = line(a)+', '+line(b)
    const length = [...text].reduce((n,c)=>n+(c.charCodeAt(0)<128 ? .56 : 1),0)
    const priority = Number(!fork.i)*8 + Number(!tied && a.lanes.length < b.lanes.length)*6 +
      Number(tied)*2 - Math.max(0,length-21)
    if (best && best.priority>=priority) continue
    const summary = (stage+1)+'판 '+topics[level.topic]+' / '+turn+(tied?'별 최고점':'별 최소 횟수')
    best = { topic:level.topic, pair:[a.item.id,b.item.id], text, summary, priority, stage }
  }
  return best
}

// Only feature a comparison that can be read at the size of a shared card.
export function spotlight(facts) {
  return facts.filter(fact=>fact && nameWidth(fact.text)<=26)
    .sort((a,b)=>b.priority-a.priority)[0]
}

function priorWeek(week) {
  return new Date(Date.parse(week+'T00:00:00Z') - 7*86400000).toISOString().slice(0,10)
}

// Courses can open in separate tabs. Keep one key per topic, and re-read it
// when a comparison opens. Never overwrite a different tab's unrelated choices.
export function selections(ref, storage = () => globalThis.localStorage, week = '') {
  const key = 'jjp:compare:'+ref
  const cache = new Map(), unsaved = new Set()
  function read(field,legacy) {
    if (!unsaved.has(field)) {
      try {
        const db = storage()
        const raw = db.getItem(key+':'+field)
        cache.set(field,raw == null ? legacy(JSON.parse(db.getItem(key) || 'null')) : JSON.parse(raw))
      } catch { /* Retain a readable selection when the browser suspends storage. */ }
    }
    return cache.get(field)
  }
  function write(field,value) {
    cache.set(field,value)
    try {
      storage().setItem(key+':'+field,JSON.stringify(value))
      unsaved.delete(field)
      return true
    } catch {
      unsaved.add(field)
      return false
    }
  }
  return {
    topic() {
      const last = read('last',old=>old?.last)
      return typeof last==='string' && Object.hasOwn(topics,last) ? last : ''
    },
    get(topic) {
      if (!Object.hasOwn(topics,topic)) return
      const pair = read('pair:'+topic,old=>old?.pairs?.[topic])
      if (Array.isArray(pair) && pair.length===2 && pair[0]!==pair[1] &&
          pair.every(id=>typeof id==='string' && id.length>0)) return [...pair]
    },
    previous(topic) {
      if (!week) return
      try {
        const ref = storage().getItem('jjp:selected-week:'+priorWeek(week))
        if (!validRef(ref)) return
        const ids = selections(ref,storage).get(topic)
        if (ids && ids.every(id=>/^[0-9a-f]{12}$/.test(id))) return { ref, ids }
      } catch { /* A missing storage permission simply hides the previous comparison. */ }
    },
    set(topic,pair) {
      if (!Object.hasOwn(topics,topic)) return false
      const stored = write('pair:'+topic,[...pair])
      if (!stored) {
        cache.set('last',topic)
        unsaved.add('last')
        return false
      }
      if (!write('last',topic)) return false
      try {
        if (week && validRef(ref)) storage().setItem('jjp:selected-week:'+week,ref)
        return true
      } catch { return false }
    }
  }
}

// Match by complete service name, not display abbreviation or the index of a lane.
export function comparedWeeks(board, archive, topic, ids) {
  if (archive.week !== priorWeek(board.week)) return { reason:'바로 지난주 자료를 확인할 수 없어요.' }
  // GenRank allows comparison across minor revisions of the same methodology.
  if (archive.version.split('.')[0] !== board.version.split('.')[0])
    return { reason:'두 주의 측정 기준이 달라 비교에서 제외했어요.' }
  const [current,past] = [board,archive].map(b=>comparisonQuestion(b.questions.find(q=>q.topic===topic)))
  if (!current || !past || current.question !== past.question || current.slug !== past.slug)
    return { reason:'지난주와 같은 질문을 찾을 수 없어요.' }
  const labels = q=>ids.map(id=>q.lines.flatMap(line=>line.stops).find(item=>item.id===id)?.name)
  const names = labels(current), old = labels(past)
  if (names.some((name,i)=>!name || name!==old[i]) || names[0]===names[1])
    return { reason:'지난주에 고른 두 이름을 이번 주 6위 안에서 모두 확인할 수 없어요.' }
  function visible(q,services) {
    const { ranks } = compareCandidates(q.lines,ids)
    return new Map(q.lines.map(({lane},i)=>[services[lane],ranks[i]]).filter(([,pair])=>pair.every(Boolean)))
  }
  const earlier = visible(past,archive.services)
  const rows = []
  for (const [service,now] of visible(current,board.services)) {
    const then = earlier.get(service)
    if (!then) continue
    const reversed = (then[0]<then[1]) !== (now[0]<now[1])
    rows.push({ service, then, now, reversed })
  }
  return { names,rows }
}

function previousComparison(board,topic,previous) {
  const details = element('details',null,'detail')
  const body = element('div',null,'history')
  body.setAttribute('aria-live','polite')
  details.append(element('summary','지난주에 고른 두 후보는 달라졌을까?'),body)
  let loaded = false
  details.addEventListener('toggle',async()=>{
    if (!details.open || loaded) return
    loaded = true
    body.textContent = '두 주의 추천 순서를 확인 중이에요.'
    try {
      const past = await getBoard(previous.ref)
      if (!details.isConnected) return
      if (past.state!=='archive') throw new Error('archive-unavailable')
      const {names,rows,reason} = comparedWeeks(board,past,topic,previous.ids)
      if (reason) {
        body.textContent = reason
        return
      }
      const changed = rows.filter(row=>row.reversed).length
      const stamp = data=>data.week+' (v'+data.version+')'
      const summary = changed ? '두 주 모두 두 이름이 확인된 AI '+rows.length+'곳 중 '+changed+'곳에서 순서가 바뀌었어요.'
        : rows.length ? '두 주 모두 두 이름이 확인된 AI '+rows.length+'곳은 앞선 이름이 같아요.'
        : '확인한 6위 안에서 두 주 모두 두 이름이 나온 AI를 찾지 못했어요.'
      body.replaceChildren(element('strong',names.join(' / ')),
        element('p',stamp(past)+' → '+stamp(board),'week'), element('p',summary))
      for (const {service,then,now,reversed} of rows.sort((a,b)=>Number(b.reversed)-Number(a.reversed))) {
        const line = element('p',null,'week')
        line.append(element('b',serviceName(service,board.services)+(reversed?' (순서 바뀜)':'')))
        for (let i=0; i<2; i++)
          line.append(element('span',names[i]+' '+then[i]+'위 → '+now[i]+'위'))
        body.append(line)
      }
    } catch {
      body.textContent = '지난 자료를 불러올 수 없어요. 이번 주 추천은 볼 수 있어요.'
      loaded = false
    }
  })
  return details
}

// The answer array can skip lanes. Keep indices into that array, not lane IDs.
export function answerPair(lines, rows = []) {
  const lanes = new Set(rows.map(row => row.lane))
  const all = lines.map((_, i) => i)
  const playing = all.filter(i => lanes.has(lines[i].lane))
  const pool = playing.length >= 2 ? playing : all
  for (const [index, i] of pool.entries()) for (const j of pool.slice(index + 1)) {
    if (linkedDomains(lines, [i, j]).length) return [i, j]
  }
  return pool.slice(0, 2)
}

function element(tag, text, className) {
  const node = document.createElement(tag)
  if (className) node.className = 'insights-' + className
  if (text != null) node.textContent = text
  return node
}

function picker(parent, label, names, index, className) {
  const field = element('label', label, className)
  const select = element('select')
  select.setAttribute('aria-label', label)
  for (const name of names) select.append(element('option', name))
  select.selectedIndex = index
  field.append(select)
  parent.append(field)
  return select
}

const nameWidth = name => [...name].reduce((n,ch)=>n+(ch.codePointAt(0)<128 ? .64 : 1),0)

function pairPicker(labels, names, current, update) {
  const box = element('div', null, 'pair')
  const selects = labels.map((label, i) => picker(box, label, names, current[i]))
  const arrange = () => box.classList.toggle('wide', current.some(i=>nameWidth(names[i]) > 5))
  arrange()
  selects.forEach((select, i) => select.addEventListener('change', () => {
    if (select.selectedIndex === current[1 - i]) selects[1 - i].selectedIndex = current[i]
    current = selects.map(input => input.selectedIndex)
    arrange()
    update(current,true,selects)
  }))
  update(current,false,selects)
  const choose = indices => {
    current = [...indices]
    selects.forEach((s,i)=>{ s.selectedIndex=current[i] })
    arrange()
    update(current,true,selects)
  }
  return { box, choose }
}

// Only pairs with an actual order in both directions appear in the shortcut.
export function reversals(lines, options, course) {
  const result = []
  for (let a=0; a<options.length; a++) for (let b=a+1; b<options.length; b++) {
    const ids = [options[a].id,options[b].id]
    const { earlier:[x,y] } = compareCandidates(lines,ids)
    if (!x || !y) continue
    const open = course(ids)
    result.push({ indices:[a,b], count:x+y, playable:!!open, split:!!open?.split })
  }
  return result.sort((a,b)=>Number(b.split)-Number(a.split) ||
    Number(b.playable)-Number(a.playable) || b.count-a.count)
}

function discoveryList(options, matches, choose) {
  const details = element('details',null,'reversals')
  const summary = element('summary','AI마다 순서가 다른 조합 '+matches.length+'개')
  details.append(summary)
  for (const {indices,count,playable,split} of matches) {
    const pick = element('button')
    pick.type='button'
    pick.append(element('strong',indices.map(i=>options[i].name).join(' / ')),
      element('small','6위 안에 둘 다 넣은 AI '+count+'곳 / '+(split ? '첫 판에서 순서가 갈려요' : playable ? '게임 가능' : '비교만 가능')))
    pick.onclick = () => {
      choose(indices)
      details.open = false
      const selection = details.parentElement.querySelector('.insights-pair select')
      selection.focus({preventScroll:true})
      selection.scrollIntoView({block:'nearest'})
    }
    details.append(pick)
  }
  return details
}

function comparison(body, lines, names, saved, onPick, courseFor, {omitted,note,canPlay}) {
  const links = new Map()
  const course = ids=>{
    const key=ids.join('/')
    if (!links.has(key)) links.set(key,courseFor?.(ids))
    return links.get(key)
  }
  const options = candidates(lines)
  const prior = saved?.map(id=>options.findIndex(item=>item.id===id))
  const matches = reversals(lines,options,course)
  const initial = openingPair(lines,options)
  const start = prior && prior.every(i=>i>=0) && prior[0]!==prior[1] ? prior :
    matches.find(m=>m.split)?.indices ?? (course(initial.map(i=>options[i].id)) ? initial : matches.find(m=>m.playable)?.indices || initial)
  const verdict = element('section',null,'verdict')
  verdict.setAttribute('aria-live','polite')
  const alternate = element('button','','alternate')
  alternate.type = 'button'
  const launch = element('a','','course')
  launch.target = '_blank'
  launch.rel = 'noopener noreferrer'
  const placement = element('small')
  const openTitle = element('strong')
  launch.append(openTitle,placement)
  let selected
  const updateProgress = () => {
    const run = selected?.resume?.()
    const action = !run ? '이 둘로 7판 시작' : run.current ? (run.index+1)+'판 이어하기' : '완주 기록 보기'
    openTitle.textContent = action+' ↗'
  }
  const whyNot = element('p',canPlay ? '이 둘이 같이 나오는 판이 없어요.' : '이번 주 이 주제는 비교만 가능해요. 퍼즐 조건에 맞는 조합이 없어요.','note')
  const savedNote = element('p','','saved')
  savedNote.setAttribute('role','status')
  savedNote.hidden = true
  const {box:pair,choose} = pairPicker(['첫 번째 이름','두 번째 이름'],options.map(item=>item.name),start,(indices,edited,selects)=>{
    const ids = indices.map(i=>options[i].id)
    const {ranks,earlier} = compareCandidates(lines,ids)
    if (edited) {
      const stored = onPick(ids)
      savedNote.hidden = false
      savedNote.textContent = stored ? '이 기기에 선택을 저장했어요.' : '이 탭에서만 선택을 기억해요.'
    }
    const link = course(ids)
    selected = link
    updateProgress()
    launch.hidden = !link
    whyNot.hidden = !!link
    if (link) {
      launch.href = link.href
      placement.textContent = link.placement+' 새 탭에서 열어요.'
    } else launch.removeAttribute('href')

    verdict.replaceChildren(element('h4',comparisonText(earlier,lines.length)))
    if (note) verdict.append(element('p',note,'exclusions'))
    for (const [j,index] of indices.entries()) {
      if (!earlier[j]) continue
      const who = names.filter((_,i)=>ranks[i].every(Boolean) && ranks[i][j] < ranks[i][1-j])
      const line = element('div',null,'winner')
      line.dataset.pick = String(j)
      line.append(element('strong',options[index].name+' 먼저'),element('span',who.join(', ')))
      verdict.append(line)
    }
    alternate.hidden = true
    const alternatives = []
    options.forEach(({name,id},i)=>{
      const option = selects[1].options[i]
      option.value = name
      option.textContent = name
      if (i===indices[1] || i===indices[0]) return
      const combo = [ids[0],id]
      const playable = !!course(combo)
      const [a,b] = compareCandidates(lines,combo).earlier
      const count = '6위 내 함께 추천 '+(a+b)+'곳'
      option.textContent += ' ('+count+(playable ? ', 게임 가능' : a+b ? ', 비교만' : '')+')'
      if (a+b) alternatives.push({i,playable,weight:a+b})
    })
    if (!link || !earlier.some(Boolean)) {
      const best = alternatives.sort((a,b)=>Number(b.playable)-Number(a.playable)||b.weight-a.weight)[0]
      if (best && (best.playable || !earlier.some(Boolean))) {
        alternate.hidden = false
        alternate.textContent = '다른 조합 보기  '+options[indices[0]].name+' + '+options[best.i].name
        alternate.onclick = ()=>choose([indices[0],best.i])
      }
    }
  })
  body.append(pair,verdict,launch,whyNot,alternate,savedNote)
  if (matches.length) body.append(discoveryList(options,matches,choose))
  const scope = element('details',null,'detail')
  scope.append(element('summary','어떤 답변을 세나요?'),
    element('p','AI마다 최대 6위까지 보고 두 이름이 함께 나온 답변만 세요. 중간에 빠진 순번이 있어도 뒤에 나온 이름은 원래 순위로 비교해요.','scope'),
    element('p','기본판은 1위부터 최대 4위까지 이어서 쌓아요. 맞춤판은 6위 안에서 일부를 골라 원래 순번을 표시하기도 해요. 비슷한 이름도 따로 등록되면 구분해요. 품질이나 판매 순위와는 달라요.','note'))
  if (omitted.length) scope.append(element('p',omitted.join(', ')+'의 비교 가능한 순위를 확인하지 못했어요. 원문에는 두 이름이 나올 수 있어요.','note'))
  body.append(scope)
  return updateProgress
}

function answerList(lines, services) {
  const details = element('details', null, 'detail')
  const list = element('div', null, 'lines')
  for (const { lane, stops } of lines) {
    const section = element('section')
    const order = element('ol')
    for (const { rank, name } of stops) {
      const item = element('li', name)
      item.value = rank
      order.append(item)
    }
    section.append(element('h4', services[lane]), order)
    list.append(section)
  }
  details.append(element('summary', 'AI별 추천 순서 보기 (최대 6위)'), list)
  return details
}

function citations(lines, names, rows) {
  const details = element('details', null, 'detail')
  const result = element('p', '', 'domains')
  result.setAttribute('aria-live', 'polite')
  const {box:pair} = pairPicker(['AI 1', 'AI 2'], names, answerPair(lines, rows), indices => {
    const shared = linkedDomains(lines, indices)
    result.textContent = shared.length ? shared.join(', ') : '일치하는 인용 도메인이 없어요.'
  })
  details.append(element('summary', '두 AI가 함께 인용한 도메인'), pair, result,
    element('p', '답변 전체에서 도메인을 최대 20개씩 비교해요. m.example.com과 example.com은 따로 세요. 특정 후보에 관한 인용인지는 알 수 없어요.', 'note'))
  return details
}

export function insights(board, level, memory = selections(board.reference), focus = null, onSource = ()=>{}, courseFor = null, playableTopics = new Set()) {
  const root = element('div')
  root.className = 'insights'
  const { questions, services, week } = board
  const selected = focus?.topic || level?.topic || memory.topic()
  const start = questions.findIndex(question => question.topic === selected)
  const topicsInMenu = questions.map(q => topics[q.topic]+(playableTopics.has(q.topic) ? '' : ' (비교만)'))
  const select = picker(root, '주제', topicsInMenu, Math.max(0, start), 'topic')
  const body = element('div', null, 'body')
  const back = element('button','','return')
  back.type = 'button'
  back.hidden = true
  root.append(back,body)
  let updateProgress
  function render() {
    const { topic, question, lines, slug } = comparisonQuestion(questions[select.selectedIndex])
    const names = lines.map(line => serviceName(services[line.lane],services))
    body.replaceChildren(element('h3',question,'question'))
    const older = week === weekAt(Date.now()) ? memory.previous?.(topic) : undefined
    const pair = focus?.topic === topic ? focus.pair : memory.get(topic) ?? older?.ids
    // Opening a suggestion is a preview. Only a deliberate choice changes the personal pair.
    const last = memory.topic()
    const previous = memory.get(last)
    const lastIndex = questions.findIndex(q=>q.topic===last)
    const preview = focus?.topic === topic && previous && focus.pair.some((id,i)=>id!==previous[i])
    back.hidden = lastIndex < 0 || (last===topic && !preview)
    if (!back.hidden) {
      back.textContent = '최근 선택 불러오기 ('+topics[last]+')'
      back.onclick = () => { select.selectedIndex=lastIndex; render() }
    }
    const omitted = missingServices(services,lines)
    updateProgress = comparison(body,lines,names,pair,ids=>{
      back.hidden = true
      return memory.set(topic,ids)
    },ids=>courseFor?.(topic,ids),{omitted,note:exclusionNote(services,omitted),canPlay:playableTopics.has(topic)})
    focus = null
    const link = element('a', 'GenRank에서 이 질문 보기', 'link')
    link.href = 'https://www.genrank.com/ko-kr/q/' + encodeURIComponent(slug)
    link.target = '_blank'
    link.rel = 'noopener noreferrer'
    onSource(link.href)
    if (older) body.append(previousComparison(board,topic,older))
    body.append(answerList(lines, services),
      citations(lines, names, topic === level?.topic ? level.rows : undefined),
      link, element('p','원문은 새 측정 주에 맞춰 바뀔 수 있어요.', 'note'))
  }
  select.addEventListener('change', render)
  render()
  return { root, refresh:()=>updateProgress() }
}
