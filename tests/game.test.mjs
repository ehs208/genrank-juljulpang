import test from 'node:test'
import assert from 'node:assert/strict'
import { heads, initial, linkedDomains, play, position, replay, size, solver, summarize, take } from '../public/lib/game.mjs'
import { buildRun, candidates, legible, pairedCourse, remix } from '../public/lib/levels.mjs'
import { catalog } from '../public/lib/catalog.mjs'
import { validBoard, weekAt, refreshNeeded } from '../public/lib/http.mjs'
import { bankStage, checkRun, recordChoice, records, revisit, startRun } from '../public/lib/storage.mjs'
import { answers, fixed } from '../public/lib/tape.mjs'
import { challengeUrl, courseHash, parseLink, readChallenge, pairMarker, markedPair } from '../public/lib/share.mjs'
import { candy, ears, jelly, jellyDefs } from '../public/lib/art.mjs'
import { breakdown, missed, scoringSteps, citedBy, liveBonuses, skins } from '../public/lib/view.mjs'

const now = Date.parse('2026-12-19T23:59:59+09:00')
function row(ids,lane,domains=['shared.test']) {
  return { lane, domains, stops:[...ids].map((name,i)=>({
    id:name.charCodeAt(0).toString(16).padStart(12,'0'), name, rank:i+1
  })) }
}
function fixture() {
  return { state:'cached', reference:'1'.repeat(20), version:'1.0', week:weekAt(now),
    services:['One','Two','Three','Four'],questions:Object.entries(catalog).map(([topic,slug])=>({
      topic,slug,question:'Test',lines:['ABCD','BCDA','BCDA','CDAB'].map((ids,i)=>row(ids,i))
    })) }
}
function solvePath(level) {
  let state = initial(level)
  const solve = solver(level.rows)
  while (state.removed < level.total) {
    state = play(level,state,solve(state.at).choices[0].lane).state
  }
  return state.path
}

test('one visible singleton can unlock a cascade that the largest group would miss', () => {
  const rows = [row('ABC',0),row('BCD',1),row('BCD',2)]
  const level = { rows, total:size(rows) }
  const at = position(rows)
  assert.deepEqual(heads(rows,at).map(x=>x.name),['A','B','B'])
  const both = take(rows,at,1)
  assert.deepEqual(both.at,[0,1,1])
  assert.deepEqual(both.lanes,[1,2])
  assert.equal(both.points,110)
  assert.deepEqual(take(rows,at,2).at,both.at)
  assert.equal(solver(rows)(both.at).moves + 1,5)
  assert.equal(solver(rows)().moves,4)
  assert.deepEqual(take(rows,[1,0,0],0).ranks,[2,1,1])
  assert.equal(replay(level,[0,1,2,1]).score,530)
  assert.equal(missed(level,[1,0,0,0,1]).i,0)
  assert.equal(missed(level,[0,1,2,1]),null)
  assert.deepEqual(at,[0,0,0])
})

test('one shared site on any two relevant whole answers is one bonus, even for four lanes', () => {
  const rows = [row('AB',0,[]),row('AB',1,['a.test','b.test']),row('AB',2,['b.test','a.test']),row('AB',3,['c.test'])]
  assert.deepEqual(linkedDomains(rows,[0,1]),[])
  assert.deepEqual(linkedDomains(rows,[1,2]),['a.test','b.test'])
  assert.deepEqual(linkedDomains([row('AB',0,['a.test','a.test'])],[0]),[])
  assert.equal(take(rows,[0,0,0,0],0).points,310)
  assert.equal(take(rows,[0,1,0,0],0).points,200)
  assert.equal(take(rows,[0,1,0,0],1).points,0)
  assert.equal(take(rows,[2,1,0,0],0),null)
})

test('a just-cleared name is never allowed to pull the next row down twice', () => {
  const rows=[row('AB',0),row('BA',1),row('AC',2)]
  const level={rows,total:6}
  assert.deepEqual(replay(level,[1,0]).at,[1,2,1])
  for (const path of [[9],[-1],['1'],[1,0,1],[null],{},null]) assert.equal(replay(level,path),null)
  assert.equal(summarize([level],[[1,0]]),null)
  assert.equal(summarize([level],[[1,0,0,2]]).moves,4)
})

// Independent exhaustive enumeration of name sequences. It does not call the move engine.
function bruteForce(lines) {
  if (lines.every(l=>!l.length)) return [0,0]
  const first = [...new Set(lines.map(l=>l[0]).filter(Boolean))]
  const results=first.map(name=>{
    const [cost, links] = bruteForce(lines.map(l=>l[0]===name?l.slice(1):l))
    const common=lines[0][0]===name && lines[2][0]===name
    return [cost+1,links+Number(common)]
  })
  return results.sort((a,b)=>a[0]-b[0] || b[1]-a[1])[0]
}
test('the solver agrees with independent exhaustive search on 216 boards, including bonus ties', () => {
  const pool=['ABC','ACB','BAC','BCA','CAB','CBA']
  let fork=0
  for(const a of pool)for(const b of pool)for(const c of pool) {
    const rows=[row(a,0),row(b,1,[]),row(c,2)]
    const result=solver(rows)()
    assert.deepEqual([result.moves,result.bonus],bruteForce([a,b,c]))
    if(result.choices.some(x=>x.moves===result.moves && x.bonus<result.bonus))fork++
  }
  assert.ok(fork>0)
})

test('a run needs real choices and multiple questions, no fallback for sparse data',()=>{
  const empty=fixture()
  empty.questions=[]
  assert.equal(buildRun(empty),null)
  const simple=fixture()
  simple.questions.forEach(q=>q.lines.forEach(l=>{l.stops=row('ABC',0).stops}))
  assert.equal(buildRun(simple),null)
  const short=fixture()
  short.questions.length=2
  assert.equal(buildRun(short),null)
})

test('seeds select complete original prefixes, preserve rank and never duplicate an exact board',()=>{
  const board=fixture()
  const pool=candidates(board)
  assert.ok(pool.length>=7)
  for (const seed of [0,1,12,99,99999]) {
    const run=buildRun(board,seed,pool)
    assert.equal(run.length,7)
    assert.deepEqual(run,buildRun(board,seed))
    assert.equal(new Set(run.map(l=>l.key)).size,7)
    for (const level of run) {
      const q=board.questions.find(q=>q.topic===level.topic)
      for(const r of level.rows)assert.deepEqual(q.lines.find(l=>l.lane===r.lane).stops.slice(0,r.stops.length),r.stops)
      const state=replay(level,solvePath(level))
      assert.equal(state.score,level.ceiling)
      assert.equal(state.removed,level.total)
      assert.equal(state.path.length,level.par)
    }
  }
})

test('the invitation carries moves, reproduces the score and rejects impossible moves',()=>{
  const board=fixture(), levels=buildRun(board)
  const run = { index:7,paths:levels.map(solvePath),help:levels.map((_,i)=>i===1) }
  const url=new URL(challengeUrl('https://example.test/play/?tracking=1',board,0,run))
  assert.equal(url.search,'')
  const {ref,seed,rival}=parseLink(url.hash)
  assert.equal(ref,board.reference)
  assert.equal(seed,0)
  assert.equal(readChallenge(rival,levels).done.score,levels.reduce((n,l)=>n+l.ceiling,0))
  assert.equal(readChallenge('3'+rival,levels),null)
  assert.equal(readChallenge(rival.replace('~','0~'),levels),null)
  for(const hash of ['#external',url.hash+'!',url.hash.replace('/0/','/100000/'),url.hash.replace('/0/','/-3/')]) {
    assert.equal(parseLink(hash),null)
  }
})

test('invalid, misordered, mixed-week and expired payloads do not open a puzzle',()=>{
  assert.equal(weekAt(now),'2026-12-13')
  assert.equal(weekAt(now+1000),'2026-12-20')
  const valid=fixture()
  assert.ok(validBoard(valid,'',now))
  assert.ok(validBoard(valid,'',now+1000))
  assert.ok(!validBoard(valid,'',now+1000+7*86400000))
  assert.ok(!validBoard(valid,'0'.repeat(20),now))
  for (const change of [
    b=>{b.state='sample'},b=>{b.state='archive'},b=>{b.week='2026-12-12'},
    b=>{b.questions.pop();b.questions.push(b.questions[0])},
    b=>{b.questions[0].lines[1].lane=0},b=>{b.services[0]='<script>'},
    b=>{b.questions[0].lines[0].stops[0].rank=2},
    b=>{b.questions[0].lines[1].stops[1].name='changed'},
    b=>{b.questions[0].lines[0].domains=['https://invalid.test']},
    b=>{b.questions[0].slug='wrong'},b=>{b.questions.length=1}
  ]) {
    const broken=fixture()
    change(broken)
    assert.equal(validBoard(broken,'',now),false)
  }
})

test('a first answer falls back once when storage locks are blocked and never retries a failed turn',async t=>{
  const previous=Object.getOwnPropertyDescriptor(globalThis,'navigator')
  const setup=locks=>Object.defineProperty(globalThis,'navigator',{configurable:true,value:{locks}})
  t.after(()=>{
    if (previous) Object.defineProperty(globalThis,'navigator',previous)
    else delete globalThis.navigator
  })
  let calls=0
  const button={isConnected:true,disabled:false}
  const play=()=>{calls++}
  for (const locks of [null,{request(){throw Error('unavailable')}},{request:()=>Promise.reject(Error('blocked'))}]) {
    setup(locks)
    await recordChoice(button,play)
  }
  assert.equal(calls,3)
  setup({request:async (name,options,done)=>done()})
  await assert.rejects(recordChoice(button,()=>{play();throw Error('failed turn')}),/failed turn/)
  assert.equal(calls,4)

  let enter
  setup({request:(name,options,done)=>new Promise(resolve=>{enter=()=>resolve(done())})})
  for (const waiting of [{isConnected:false},{disabled:true}]) {
    const tap={...button}
    const claim=recordChoice(tap,play)
    Object.assign(tap,waiting)
    enter()
    await claim
    assert.equal(calls,4)
  }
})

test('a delayed tab receives the first answer and original order without copying unrelated data',()=>{
  const sheet=()=>{
    const values=new Map()
    const book=answers(fixed,()=>({getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)}))
    return {values,book}
  }
  for (const pair of [[0,1],[1,0]]) {
    const one=sheet(),two=sheet()
    const first=one.book.choice(pair)
    const other=two.book.choice(pair.toReversed())
    assert.equal(first.key,other.key)
    one.book.mark(pair,'app0')
    assert.deepEqual(first.snapshot(),{value:'app0',order:pair.join('')})
    other.restore(first.snapshot())
    assert.equal(two.book.mark(pair.toReversed(),'app1'),'app0')
    assert.deepEqual(two.book.order(pair.toReversed()),pair)
    assert.equal(other.snapshot(),undefined)
    assert.equal(two.values.has(first.key),false)
  }
  const {book}=sheet()
  book.choice([0,1]).restore({value:'app5',order:'10'})
  book.choice([0,1]).restore({value:'app1',order:'15'})
  assert.equal(book.book.size,0)
  book.mark([0,1],false)
  book.choice([0,1]).restore({value:'1',order:'10'})
  assert.equal(book.mark([1,0],true),false)
  assert.deepEqual(book.order([1,0]),[0,1])
  const blocked=answers(fixed,()=>{throw Error('disabled')})
  assert.equal(blocked.choice([0,1]),undefined)
})

test('progress replay does not accept a score stored by the browser',()=>{
  const board=fixture(), levels=buildRun(board)
  const state=startRun(levels)
  state.current.score=999
  assert.equal(checkRun(levels,state).current.score,0)
  assert.equal(checkRun(levels,{...state,index:-1}),null)
  assert.equal(checkRun(levels,{...state,help:[]}),null)
  assert.equal(checkRun(levels,{...state,paths:[[3,3,3,3,3]]}),null)
  assert.equal(checkRun(levels,{...state,index:1,paths:[[],[]]}),null)
})
test('first play, independent best, guided best and storage denial stay distinct',()=>{
  const data={}
  const memory={
    setItem(key,value){ data[key]=value;this[key]=value },
    getItem(key){ return data[key]??null }
  }
  const board=fixture(),levels=buildRun(board)
  const store=records(levels,board.reference,0,'',()=>memory)
  const clean=checkRun(levels,{index:7,paths:levels.map(solvePath),help:levels.map(()=>false)})
  const guided=structuredClone(clean)
  guided.help[1]=true
  store.finish(guided)
  assert.equal(store.best('solo'),null)
  store.finish(clean)
  store.save(clean)
  assert.deepEqual(store.best('solo'),clean)
  assert.deepEqual(store.resume(),clean)
  assert.deepEqual(store.first(),guided)
  assert.deepEqual(store.best('guided'),guided)
  memory.setItem=()=>{ throw Error('blocked') }
  store.save(clean)
  assert.equal(store.available(),false)
})

test('rejects visually ambiguous pairs without merging the underlying entries',()=>{
  const pair = (a,b) => [{ stops:[{ id:1, name:a }, { id:2, name:b }] }]
  assert.ok(!legible(pair('도미노 (피자)', '도미노피자')))
  assert.ok(!legible(pair('브랜드 도너츠', '도너츠')))
  assert.ok(!legible(pair('스카이', '스 카 이')))
  assert.ok(legible(pair('피자스쿨', '피자헛')))
  assert.ok(legible([row('AB',0),row('BA',1)]))
})

test('remix starts a reproducible course on another topic when possible',()=>{
  const board=fixture(),pool=candidates(board)
  const start=buildRun(board,0,pool)
  for(const n of [0,0.08,0.79,0.99999]){
    const seed=remix(board,pool,start,0,()=>n)
    assert.ok(Number.isInteger(seed) && seed>0 && seed<100000)
    const next=buildRun(board,seed,pool)
    assert.notEqual(next[0].topic,start[0].topic)
    assert.deepEqual(buildRun(board,seed),next)
    assert.notEqual(remix(board,pool,next,seed,()=>n),seed)
  }
})

test('returning to a single stage keeps the better path, the other six and the original help flags',()=>{
  const rows = [row('ABC',0),row('BCD',1),row('BCD',2)]
  const level={rows,total:size(rows)}, levels=Array(7).fill(level)
  const slow=[1,0,0,0,1], quick=[0,1,2,1]
  const first=checkRun(levels,{index:7,paths:levels.map(()=>quick),help:levels.map(()=>false)})
  assert.equal(revisit(levels,first,7),null)
  const risk=revisit(levels,first,3)
  risk.help[3]=true
  risk.current=replay(level,slow)
  risk.paths[3]=slow
  const restored=checkRun(levels,JSON.parse(JSON.stringify(risk)))
  assert.deepEqual(bankStage(levels,restored),first)
  const initial=checkRun(levels,{index:7,paths:levels.map(()=>slow),help:levels.map(()=>false)})
  const improve=revisit(levels,initial,6)
  improve.current=replay(level,quick)
  improve.paths[6]=quick
  improve.help[6]=true
  const result=bankStage(levels,improve)
  assert.ok(result.done.score > initial.done.score)
  assert.deepEqual(result.paths.slice(0,6),initial.paths.slice(0,6))
  assert.deepEqual(result.help,[false,false,false,false,false,false,true])
  assert.deepEqual(improve.from,initial)
  assert.equal(checkRun(levels,{...risk,kept:{path:[1],help:false}}),null)
  assert.equal(checkRun(levels,{...risk,from:{index:8}}),null)
})

test('completing a last stage records its path before a rewind and never mutates the first finish',()=>{
  const rows = [row('ABC',0),row('BCD',1),row('BCD',2)]
  const level={rows,total:size(rows)}, levels=Array(7).fill(level)
  const slow=[1,0,0,0,1], quick=[0,1,2,1]
  const state=checkRun(levels,{index:6,paths:levels.map(()=>quick),help:levels.map(()=>false)})
  const first=bankStage(levels,state)
  assert.deepEqual(first.paths[6],quick)
  state.paths[6]=slow
  state.current=replay(level,slow)
  const kept=bankStage(levels,state)
  assert.deepEqual(kept,first)
  assert.equal(kept.done.moves,28)
})

test('score sheet traces each 10 point award only to the matching AI answers', () => {
  const rows = [
    row('ABC', 0, ['a.test', 'b.test']), row('BCD', 2, ['a.test','b.test']),
    row('BCD', 3, ['b.test']), row('CDE', 4, ['a.test','b.test'])
  ]
  const level = { rows, total:size(rows) }
  const board = { services:['One','Two','Three','Four','Five'] }
  const path = solvePath(level)
  const steps = scoringSteps(level,path)
  const result = replay(level,path)
  assert.equal(steps.reduce((sum,step)=>sum+step.points,0),result.score)
  assert.equal(steps.filter(step=>step.shared.length).length,result.links)
  const match = steps.find(step=>step.item.name==='B')
  assert.equal(match.points,210)
  assert.deepEqual(match.shared,['a.test','b.test'])
  assert.deepEqual(citedBy(board,level,match,'a.test'),['One','Three'])
  assert.deepEqual(citedBy(board,level,match,'b.test'),['One','Three','Four'])
})

// Keep the score sheet's element hierarchy and text without a browser dependency.
function sheet(board,level,path) {
  const previous = globalThis.document
  globalThis.document = {
    createElement: tag=>({ tag, children:[], append(...nodes){ this.children.push(...nodes) } })
  }
  try {
    return breakdown(board,level,replay(level,path)).children
  } finally {
    if (previous === undefined) delete globalThis.document
    else globalThis.document = previous
  }
}

test('extra domains expand by answer group without adding score rows or awards', () => {
  const board = { services:['One','Two','Three','Four','Five','Six'] }
  const rows = [
    row('AB',0,['a.test','c.test']), row('AC',2,['b.test','a.test']),
    row('AD',4,['b.test','c.test']), row('EA',5,['a.test','b.test','c.test'])
  ]
  const level = { rows, total:size(rows) }
  const path = [0,0,1,2,3,3]
  const result = sheet(board,level,path)
  const list = result.find(node=>node.tag==='ol')
  assert.equal(list.children.length,path.length)
  const [line,first,more] = list.children[0].children
  assert.equal(line.children[1].textContent,'+210점')
  assert.equal(first.tag,'p')
  assert.match(first.textContent,/One, Three 답변의 공통 인용처 a\.test/)
  assert.equal(more.tag,'details')
  assert.deepEqual(more.children.map(node=>node.tag),['summary','div','div','small'])
  assert.match(more.children[0].textContent,/2곳/)
  assert.match(more.children[1].textContent,/Three, Five 답변의 공통 인용처 b\.test/)
  assert.match(more.children[2].textContent,/One, Five 답변의 공통 인용처 c\.test/)
  assert.match(more.children[3].textContent,/한 수에 \+10점만/)
  assert.ok(list.children.slice(1).every(item=>item.children.length===1))
})

test('the bonus example follows the rewind and ignores a reward that only moved earlier', () => {
  const board = { services:['One','Two','Three','Four','Five','Six'] }
  const rows = [
    row('ABC',0,['a.test']), row('ABC',2,['b.test']),
    row('ACB',3,['a.test']), row('ADC',5,['b.test'])
  ]
  const level = { rows, total:size(rows), par:5, bonus:3 }
  const path = [0,3,2,0,0], better = [0,2,0,3,0]
  assert.equal(replay(level,path).score,720)
  assert.equal(replay(level,better).score,730)
  assert.deepEqual(missed(level,path),{ i:1, chosen:'D', suggested:'C' })
  const example = moves=>sheet(board,level,moves).find(node=>node.className?.includes('bonus-fork'))
  const hint = example(path).children.map(node=>node.textContent).join(' ')
  assert.match(hint,/5번에 730점.*\+10점/)
  assert.match(hint,/2번째엔 ‘D’ 대신 ‘C’/)
  assert.match(hint,/5번째 ‘C’에서 Three, Six 답변의 공통 인용처 b\.test/)
  assert.doesNotMatch(hint,/‘A’|‘B’|a\.test/)
  assert.equal(example(better),undefined)
  const longer = [0,2,0,0,3,3]
  assert.equal(example(longer.slice(0,level.par)),undefined)
  assert.equal(example(longer),undefined)
})

test('a different optimal opening is kept and one example is distinct from the total gain', () => {
  const board = { services:['North','East','West','South'] }
  const rows = [
    row('ABC',0,['a.test']), row('BCA',1,['b.test']),
    row('CAB',2,['a.test']), row('DAC',3,['b.test'])
  ]
  const level = { rows, total:size(rows), par:6, bonus:3 }
  const path = [3,0,0,0,1,2], better = [3,2,0,0,0,1]
  assert.notEqual(solvePath(level)[0],path[0])
  assert.equal(replay(level,better).score-replay(level,path).score,20)
  const fork = sheet(board,level,path).find(node=>node.className?.includes('bonus-fork'))
  const [total,change,example] = fork.children.map(node=>node.textContent)
  assert.match(total,/630점.*\+20점/)
  assert.match(change,/2번째엔 ‘A’ 대신 ‘C’/)
  assert.match(example,/3번째 ‘A’에서 North, West 답변의 공통 인용처 a\.test.*\+10점/)
})

test('a Saturday handoff keeps a sheet or played course, then refreshes an idle board or expires it', () => {
  const saturday=Date.parse('2026-12-19T23:59:00+09:00'), sunday=saturday+60000
  assert.equal(refreshNeeded('2026-12-13',saturday,true,saturday),false)
  assert.equal(refreshNeeded('2026-12-13',saturday,false,sunday),false)
  assert.equal(refreshNeeded('2026-12-13',saturday,true,sunday),true)
  assert.equal(refreshNeeded('2026-12-13',sunday,true,sunday+3599999),false)
  assert.equal(refreshNeeded('2026-12-13',sunday,true,sunday+3600000),true)
  assert.equal(refreshNeeded('2026-12-13',sunday,false,sunday+3600000),false)
  assert.equal(refreshNeeded('2026-12-13',sunday,false,sunday+7*86400000),true)
})

test('a chosen pair starts a shareable full course using an actual eligible board',()=>{
  const board = fixture(), pool = candidates(board)
  const topic = 'movie'
  const pair = row('AD',0).stops.map(item=>item.id)
  const code = pairedCourse(pool,topic,pair)
  assert.match(code,/^m[1-9]\d{0,2}$/)
  assert.equal(pairedCourse(pool,topic,[...pair].reverse()),code)
  const run = buildRun(board,code,pool)
  assert.equal(run.length,7)
  assert.equal(new Set(run.map(l=>l.key)).size,7)
  const opener = run[0]
  assert.equal(opener.topic,topic)
  assert.ok(pair.every(id=>opener.rows.some(r=>r.stops.some(s=>s.id===id))))
  assert.equal(opener,pool[Number(code.slice(1))-1])
  const game = { paths:run.map(solvePath),help:run.map(()=>false) }
  const url = new URL(challengeUrl('https://example.test/play/',board,code,game))
  const {seed,rival}=parseLink(url.hash)
  assert.equal(seed,code)
  const rebuilt = buildRun(board,seed)
  assert.deepEqual(rebuilt,run)
  assert.equal(readChallenge(rival,rebuilt).done.score,run.reduce((n,l)=>n+l.ceiling,0))
})

test('a missing pair or malformed custom course cannot be replaced with random ranks',()=>{
  const board=fixture(), pool=candidates(board)
  const [a,b]=row('AB',0).stops.map(item=>item.id)
  assert.equal(pairedCourse(pool,'movie',[a,a]),null)
  assert.equal(pairedCourse(pool,'movie',[a,'absent']),null)
  assert.equal(pairedCourse(pool,'other',[a,b]),null)
  for(const code of ['m0','m-1','m01','m1suffix','m1000','1m']){
    assert.equal(parseLink('#p3/'+board.reference+'/'+code),null)
    assert.equal(buildRun(board,code,pool),null)
  }
  assert.equal(buildRun(board,'m999',pool),null)
})

test('pairing a course keeps the two real answers with opposite orders when available',()=>{
  const rows = ids=>ids.map((s,i)=>row(s,i))
  const [a,b] = row('AB',0).stops.map(item=>item.id)
  const single = { topic:'cafe',rows:rows(['ABC','ABD','ABC']),bursts:1,par:4 }
  const both = { ...single,rows:rows(['BCD','ABC','BAC']) }
  assert.equal(pairedCourse([single,both],'cafe',[a,b]),'m2')
})

test('two pairs on one layout get distinct launch fragments and the same unmarked invitation',()=>{
  const board=fixture(), pool=candidates(board), seed='m1'
  const run=buildRun(board,seed,pool), first=run[0]
  const [a,b,c]=first.rows[0].stops.map(s=>s.id)
  const url=courseHash(board.reference,seed)
  const game={paths:run.map(solvePath),help:run.map(()=>false)}
  const shared=new Set()
  for(const pair of [[a,b],[a,c],[b,a]]){
    const marker=pairMarker(first,pair)
    const launch=url+'~'+marker
    const link=parseLink(launch)
    assert.deepEqual(markedPair(first,link.marker),pair)
    assert.equal(link.seed,seed)
    const target=challengeUrl('https://example.test/play/'+launch,board,link.seed,game)
    assert.equal(parseLink(new URL(target).hash).marker,undefined)
    shared.add(target)
  }
  assert.equal(shared.size,1)
  assert.equal(pairMarker(first,[a,a]),'')
  assert.equal(markedPair(first,'00'),null)
  assert.equal(markedPair(first,'af'),null)
  assert.equal(parseLink(url+'~xx'),null)
})

test('rewinding preserves a path to the highest score even when a later tap also costs a move',()=>{
  const seq=['ABC','ACB','BAC','BCA','CAB','CBA']
  let mixed=0
  for (const a of seq) for (const b of seq) for (const c of seq) {
    const rows=[row(a,0),row(b,1,[]),row(c,2)]
    const level={rows,total:size(rows)}, solve=solver(rows), best=solve()
    const optimal=(level.total-best.moves)*100+best.bonus*10
    const loss=best.choices.find(x=>x.moves===best.moves && x.bonus<best.bonus)
    if(!loss)continue
    let s=play(level,initial(level),loss.lane).state
    let slow=false
    while(s.removed<level.total) {
      const next=solve(s.at)
      const choice=next.choices.at(-1)
      if(choice.moves>next.moves)slow=true
      s=play(level,s,choice.lane).state
    }
    if(!slow)continue
    mixed++
    const rewind=missed(level,s.path)
    assert.equal(rewind.i,0)
    s=replay(level,s.path.slice(0,rewind.i))
    while(s.removed<level.total)s=play(level,s,solve(s.at).choices[0].lane).state
    assert.equal(s.score,optimal)
  }
  assert.ok(mixed>0)
})


test('every distinct name on a full board has its own drawable jelly, including the thirteenth',()=>{
  const rows=['ABCD','EFGH','IJKL','MNOP'].map((items,i)=>row(items,i))
  const palette=skins({rows})
  const variants=[...palette.values()]
  const defs=jellyDefs()
  assert.equal(palette.size,16)
  assert.equal(new Set(variants.map(jelly)).size,16)
  assert.equal(new Set(variants.map(i=>candy[i][1])).size,16)
  assert.equal(new Set(variants.map(i=>ears[i])).size,16)
  for (const i of variants) {
    assert.ok(defs.includes('id="j'+i+'"'))
    assert.ok(jelly(i).includes('href="#j'+i+'"'))
  }
  const repeated=skins({rows:[...rows.slice(0,3),row('ABCM',3)]})
  assert.equal(repeated.size,13)
  assert.equal(new Set([...repeated.values()].map(jelly)).size,13)
})


test('the magnifier previews each available citation bonus once and only for the current heads',()=>{
  const level={rows:[row('AB',0),row('AC',1),row('BA',2),row('BC',3)]}
  const moves=liveBonuses(level,[0,0,0,0])
  assert.deepEqual(moves.map(m=>[m.item.name,m.lanes,m.shared]),[
    ['A',[0,1],['shared.test']],['B',[2,3],['shared.test']]
  ])
  assert.deepEqual(liveBonuses(level,[2,2,2,2]),[])
  level.rows[2].domains=['other.test']
  assert.deepEqual(liveBonuses(level,[1,1,0,0]).map(m=>m.lanes),[[0,2,3]])
  assert.deepEqual(liveBonuses(level,[1,1,0,1]).map(m=>m.lanes),[[1,3]])
  assert.deepEqual(liveBonuses(level,[1,2,0,2]),[])
})

test('one answer containing both chosen names takes priority over easier separate matches',()=>{
  const rows = groups=>groups.map((s,i)=>row(s,i))
  const pair = row('AB',0).stops.map(s=>s.id)
  const separate={topic:'cafe',rows:rows(['AXY','BYZ','AXZ','BYZ']),par:5,bursts:3}
  const common={topic:'cafe',rows:rows(['CAB','CXZ','DZX']),par:8,bursts:1}
  assert.equal(pairedCourse([separate,common],'cafe',pair),'m2')
  assert.equal(pairedCourse([separate],'cafe',pair),'m1')
  assert.equal(pairedCourse([common,separate],'cafe',[...pair].reverse()),'m1')
})
