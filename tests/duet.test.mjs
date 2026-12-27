import test from 'node:test'
import assert from 'node:assert/strict'
import { candidates } from '../public/lib/levels.mjs'
import { replay, solver } from '../public/lib/game.mjs'
import { alternatives, mixHash, mixRequest, replayMix } from '../public/lib/duet.mjs'
import { duetBook, matchup, firstMoves, resultOf, session, trackName, searches } from '../public/lib/duet.mjs'

const lines = names => names.map((s,lane)=>({
  lane, domains:[], stops:[...s].map((id,i)=>({id,name:id,rank:i+1}))
}))
function puzzles(names,topic='music') {
  return candidates({questions:[{topic,lines:lines(names)}]})
}
const pool=puzzles(['ABC','ADE','AEF','BCA'])

test('같은 1위 다음의 두 후보가 전혀 겹치지 않는 실제 답변 쌍을 찾는다',()=>{
  const q={lines:lines(['ABC','ADE','AED','BDG','AH','AIG'])}
  q.lines[5].stops[2].rank=4
  const all=alternatives(q)
  assert.deepEqual([all.pairs,all.apart],[3,2])
  assert.deepEqual(all.example.map(r=>r.lane),[0,1])
  const specific=alternatives(q,{first:'A',lanes:[0,2]})
  assert.deepEqual(specific.example.map(r=>r.lane),[0,2])
  assert.deepEqual(alternatives(q,{first:'B'}),{pairs:0,apart:0,example:null})
  const overlap=alternatives({lines:lines(['ABC','ACB','ACD'])})
  assert.deepEqual(overlap,{pairs:3,apart:0,example:null})
})

test('AI 한 곳만 바꾸고 첫 이름과 개수를 똑같이 고정한 쌍만 한 번씩 센다',()=>{
  const book=duetBook(pool)
  assert.deepEqual(book.counts,{total:3,flip:2,partial:0,same:1})
  assert.deepEqual(duetBook([...pool,...puzzles(['ABC','ADE','AEF','BCA'],'city')]).counts,
    {total:6,flip:4,partial:0,same:2})
  for (const [i,expected] of [[0,'flip'],[1,'flip'],[2,'same']]) {
    const match=matchup(book,i)
    const [left,right]=match.boards
    assert.equal(match.kind,expected)
    assert.equal(left.par,right.par)
    assert.deepEqual(left.rows.map(r=>r.stops[0].id),right.rows.map(r=>r.stops[0].id))
    assert.equal(left.rows.filter((row,j)=>row.lane!==right.rows[j].lane).length,1)
    assert.equal(left.rows[match.changed].stops[0].id,right.rows[match.changed].stops[0].id)
  }
  assert.deepEqual(pool[3].rows.map(r=>r.lane),[1,2,3])
})

test('첫째와 둘째가 보는 위치를 고정하고 두 최선 경로를 원래 줄로 재생할 수 있다',()=>{
  const {boards,changed}=matchup(duetBook(pool))
  assert.equal(changed,0)
  assert.deepEqual(boards.map(l=>l.rows.map(r=>r.lane)),[[0,1,3],[2,1,3]])
  const proof=boards.map(firstMoves)
  assert.deepEqual(proof.map(options=>options.map(o=>[o.item.id,o.count,o.moves])),[
    [['A',2,6],['B',1,7]], [['B',1,6],['A',2,7]]])
  for (const [i,options] of proof.entries()) for (const o of options) {
    const end=replay(boards[i],o.path)
    assert.equal(end.removed,boards[i].total)
    assert.equal(end.path.length,o.moves)
    assert.equal(o.sequence.length,o.moves)
  }
  assert.deepEqual(proof[1][0].sequence.map(move=>move.lanes.length),[1,1,3,1,2,1])
})

test('선곡권은 실제로 끝낸 두 순서의 횟수만 비교한다. 공통 인용 보너스는 제외한다',()=>{
  const match=matchup(duetBook(pool))
  const [a,b]=match.boards.map(firstMoves)
  assert.deepEqual(resultOf(match,[a[0].path,b[1].path]),{winner:1,taps:[6,7]})
  assert.deepEqual(resultOf(match,[a[1].path,b[0].path]),{winner:2,taps:[7,6]})
  assert.deepEqual(resultOf(match,[a[0].path,b[0].path]),{winner:0,taps:[6,6]})
  for (const bad of [null,[],[a[0].path,[]],[a[1].path,[9]],[[...a[0].path,1],b[1].path]]) {
    assert.equal(resultOf(match,bad),null)
  }
})

test('같은 첫 묶음의 두 판이 없어도 실측 순서를 지켜 동등한 판을 낸다',()=>{
  assert.equal(matchup(duetBook([])),null)
  const single=duetBook([pool[1]])
  assert.equal(single.counts.total,0)
  const same=matchup(single)
  assert.equal(same.kind,'repeat')
  assert.equal(same.changed,-1)
  assert.equal(same.boards[0].par,same.boards[1].par)
  assert.deepEqual(same.boards[1].rows,[...same.boards[0].rows].reverse())
  assert.equal(solver(same.boards[1].rows)().moves,same.boards[1].par)
  const other=puzzles(['ABC','ADE','CDE','BCA'])
  const unequal=duetBook(other.filter(l=>['music:013:3','music:023:3'].includes(l.key)))
  assert.equal(unequal.counts.total,0)
  assert.equal(matchup(unequal).kind,'swap')
})

test('동률과 뒤집힘을 구분한다. 첫 추천이 같아도 선택지가 한 개면 표본에서 뺀다',()=>{
  const additional=puzzles(['ABC','BAC','BCA','BDA'])
  const expected={total:0,flip:0,partial:0,same:0}
  for (let i=0;i<additional.length;i++) for (const right of additional.slice(i+1)) {
    const left=additional[i]
    if (left.total!==right.total) continue
    const key=l=>l.rows.map(r=>r.stops[0].name).sort().join('')
    if (key(left)!==key(right)||new Set(key(left)).size<2) continue
    const best=l=>solver(l.rows)().choices.filter(c=>c.moves===l.par).map(c=>l.rows[c.lane].stops[0].id).sort().join('')
    const a=best(left), b=best(right)
    expected.total++
    expected[a===b?'same':[...a].some(c=>b.includes(c))?'partial':'flip']++
  }
  assert.deepEqual(duetBook(additional).counts,expected)
  assert.equal(duetBook(puzzles(['ABC','ACB','ABD','ADA'])).counts.total,0)
})

test('넘기기 전에는 둘째가 누르지 못한다. 복귀하면 횟수를 경로로 다시 센다',()=>{
  const book=duetBook(pool)
  let saved=''
  const storage=()=>({getItem:()=>saved,setItem:(k,v)=>{saved=v}})
  const load=()=>session(book,'ab',storage)
  let s=load()
  assert.equal(s.phase,'play')
  assert.equal(s.player,1)
  assert.equal(s.next(-1),false)
  assert.equal(s.next('2'),false)
  assert.equal(s.next(book.games.length),false)
  assert.equal(s.index,0)
  assert.equal(s.pass(),false)
  assert.equal(s.record('무단 입력'),false)
  const [a,b]=s.match.boards.map(firstMoves)
  for (const lane of a[1].path) assert.ok(s.tap(lane))
  assert.equal(s.phase,'pass')
  assert.equal(s.tap(0),null)
  s=load()
  assert.equal(s.state.path.length,7)
  assert.equal(s.pass(),true)
  assert.equal(s.player,2)
  for (const lane of b[0].path) assert.ok(s.tap(lane))
  s=load()
  assert.equal(s.phase,'pass')
  assert.equal(s.result,null)
  assert.equal(s.record('아직 못 고름'),false)
  assert.equal(s.pass(),true)
  assert.equal(s.player,2)
  assert.equal(s.level,s.match.boards[0])
  for (const lane of a[0].path) assert.ok(s.tap(lane))
  s=load()
  assert.equal(s.phase,'pass')
  assert.equal(s.pass(),true)
  assert.equal(s.player,1)
  assert.equal(s.level,s.match.boards[1])
  for (const lane of b[0].path) assert.ok(s.tap(lane))
  s=load()
  assert.equal(s.phase,'done')
  assert.deepEqual(s.result,{winner:2,taps:[13,12],rounds:[[7,6],[6,6]]})
  assert.equal(s.record('   '),false)
  assert.equal(s.record('  스무 살의   재즈  '),true)
  assert.equal(s.record('두 번째 차례'),false)
  s=load()
  assert.deepEqual(s.tracks,[{player:2,title:'스무 살의 재즈'}])
  assert.equal(s.remaining.length,0)
  s.next()
  assert.equal(s.player,1)
  assert.equal(s.state.path.length,0)
  assert.equal(load().tracks.length,1)
  assert.equal(s.erase(0),true)
  assert.equal(load().tracks.length,0)
  assert.equal(s.next(2),true)
  assert.equal(load().index,2)
  saved='{"index":0,"paths":[[],[0]],"stage":1}'
  assert.equal(load().player,1)
  saved='not json'
  assert.equal(load().phase,'play')
})

test('동률이면 한 곡씩 담는다. 저장이 막혀도 같은 탭에서 끝까지 겨룰 수 있다',()=>{
  const s=session(duetBook(pool),'xx',()=>{throw Error('blocked')})
  for(const board of [...s.match.boards,...s.match.boards]) {
    for (const col of firstMoves(board)[0].path) s.tap(col)
    s.pass()
  }
  assert.deepEqual(s.remaining,[1,2])
  assert.equal(s.record('첫 곡'),true)
  assert.equal(s.record('둘째 곡'),true)
  assert.deepEqual(s.tracks.map(x=>x.player),[1,2])
  assert.deepEqual(s.remaining,[])
  assert.equal(s.erase(0),true)
  assert.deepEqual(s.remaining,[1])
  assert.equal(s.record('다시 고른 곡'),true)
  assert.deepEqual(s.tracks.map(x=>x.player),[1,2])
})

test('직접 입력한 곡은 주소가 되지 않고 두 음악 검색창의 쿼리로만 전달된다',()=>{
  const title='#1 소풍 & 맑음 / ?next=hello +여름'
  assert.equal(trackName('  '+title+'  '),title)
  assert.equal(trackName('a'.repeat(81)),'')
  assert.equal(trackName('a\u202eb'),'')
  assert.deepEqual(searches(''),[])
  const links=searches(title).map(t=>new URL(t.href))
  assert.deepEqual(links.map(u=>u.origin),['https://www.melon.com','https://www.youtube.com'])
  assert.deepEqual(links.map(u=>[...u.searchParams]),[[['q',title]],[['search_query',title]]])
})

test('추천의 전체 순서가 똑같은 두 줄은 비교에는 세고 한 줄 바꾸기 대결에서는 제외한다',()=>{
  const p=puzzles(['ABC','ADE','ABC','BCA','AEF'])
  const book=duetBook(p)
  assert.ok(book.games.length)
  for (let i=0;i<book.games.length;i++) {
    const round=matchup(book,i)
    const order=round.boards.map(l=>l.rows[round.changed].stops.map(s=>s.id))
    assert.notDeepEqual(...order)
  }
  assert.ok(book.counts.same>0)
})

test('두 사람이 같은 방식으로 풀면 순서나 AI와 무관하게 두 판 합계는 같다',()=>{
  const s=session(duetBook(pool),'city',()=>null)
  const played=[]
  for (const player of [1,2,2,1]) {
    assert.equal(s.player,player)
    const l=s.level
    assert.ok(l)
    played.push(l.key)
    const best=solver(l.rows)
    while (s.phase==='play') {
      const greedy=best(s.state.at).choices.sort((a,b)=>b.count-a.count||a.lane-b.lane)
      assert.ok(s.tap(greedy[0].lane))
    }
    if (played.length<4) {
      assert.equal(s.result,null)
      assert.equal(s.pass(),true)
    }
  }
  assert.deepEqual(played.slice(0,2),played.slice(2))
  assert.equal(s.result.winner,0)
  assert.deepEqual(s.result.rounds[0],[...s.result.rounds[1]].reverse())
  assert.equal(s.pass(),false)
})

test('대결 순환은 실제로 다른 배열과 다른 주제를 우선하고 비교 수는 질문별로 합산된다',()=>{
  const more=['music','city','movie'].flatMap(topic=>puzzles(['ABC','ADE','AEF','BCA','ABC'],topic))
  const all=duetBook(more)
  for (const k of ['total','same','flip','partial']) {
    assert.equal(Object.values(all.byTopic).reduce((a,b)=>a+b[k],0),all.counts[k])
  }
  const s=session(all,'1',()=>null)
  const order=new Set(),arrangements=new Set()
  let last
  const signature=b=>b.rows.map(row=>row.stops.map(t=>t.id).join('')).sort().join(',')
  for (let n=0;n<all.games.length;n++) {
    const m=s.match
    const key=m.boards[0].topic
    assert.notEqual(key,last)
    assert.ok(!order.has(s.index))
    order.add(s.index)
    if(n<all.variety) {
      const id=key+m.boards.map(signature).sort().join('/')
      assert.ok(!arrangements.has(id))
      arrangements.add(id)
    }
    last=key
    s.next()
  }
  assert.equal(s.index,0)
  assert.ok(all.variety>2 && all.variety<all.games.length)
})

test('같은 최단 경로는 실수로 세지 않고 처음 한 수를 잃은 지점만 찾는다',async()=>{
  const {lostTurn}=await import('../public/lib/duet.mjs')
  const [left,right]=matchup(duetBook(pool)).boards
  for(const l of [left,right]) {
    const [best,other]=firstMoves(l)
    assert.equal(lostTurn(l,best.path),null)
    assert.deepEqual(lostTurn(l,other.path),{i:0,lost:1,chosen:other.item.name,alternate:best.item.name})
  }
  const report=lostTurn(right,[2,0])
  assert.equal(report.i,1)
  assert.ok(report.lost>0)
})

test('네 차례 어디서 한 수를 놓쳐도 원래 선곡권과 연주를 남기고 그 수부터 다시 둔다',async()=>{
  const {practiceTurn,finalScore}=await import('../public/lib/duet.mjs')
  const match=matchup(duetBook(pool))
  const moves=match.boards.map(firstMoves)
  const perfect=[0,1,0,1].map(i=>moves[i][0].path)
  assert.equal(practiceTurn(match,perfect),null)
  for (const [slot,player] of [1,2,2,1].entries()) {
    const paths=structuredClone(perfect)
    paths[slot]=moves[slot%2][1].path
    const saved=structuredClone(paths)
    const practice=practiceTurn(match,paths)
    assert.equal(practice.player,player)
    assert.equal(practice.slot,slot)
    assert.equal(practice.record,7)
    assert.equal(practice.start,0)
    assert.equal(practice.result,null)
    assert.equal(practice.tap(5),false)
    for (const col of perfect[slot]) assert.ok(practice.tap(col))
    assert.deepEqual(practice.result,finalScore(match,perfect))
    assert.equal(practice.tap(0),false)
    practice.reset()
    assert.deepEqual(practice.state.path,[])
    assert.equal(practice.result,null)
    for (const col of paths[slot]) assert.ok(practice.tap(col))
    assert.deepEqual(practice.result,finalScore(match,saved))
    assert.deepEqual(paths,saved)
    assert.equal(finalScore(match,paths).winner,3-player)
  }
})

test('중간에 놓친 수의 앞부분을 보존하고 두 사람 중 뒤진 쪽을 먼저 보여 준다',async()=>{
  const {practiceTurn}=await import('../public/lib/duet.mjs')
  const match=matchup(duetBook(pool))
  const [a,b]=match.boards.map(firstMoves)
  const level=match.boards[1]
  const late=[2,0]
  const solve=solver(level.rows)
  while (replay(level,late).removed<level.total) {
    late.push(solve(replay(level,late).at).choices[0].lane)
  }
  const paths=[a[1].path,late,a[1].path,b[0].path]
  const trial=practiceTurn(match,paths)
  assert.equal(trial.player,2)
  assert.equal(trial.start,1)
  assert.deepEqual(trial.state.path,[2])
  assert.equal(trial.pick,null)
  assert.equal(trial.tap(0),true)
  assert.equal(trial.pick,level.rows[0].stops[trial.state.at[0]-1].name)
  trial.reset()
  assert.deepEqual(trial.state.path,[2])
  assert.equal(trial.pick,null)
  for (const col of b[0].path.slice(1)) assert.ok(trial.tap(col))
  assert.equal(trial.result.winner,0)
  assert.equal(practiceTurn(match,paths.slice(0,3)),null)
  assert.equal(practiceTurn(match,[...paths.slice(0,3),[9]]),null)
})

test('한 주 반전이 한 질문에 모일 때와 하나도 없을 때를 구분한다',async()=>{
  const {finding}=await import('../public/lib/duet.mjs')
  const stats=duetBook(pool)
  assert.match(finding(stats),/2쌍 모두 음악 앱/)
  const multi=duetBook([...pool,...puzzles(['ABC','ADE','AEF','BCA'],'movie')])
  assert.match(finding(multi),/4쌍.*2가지 질문/)
  assert.match(finding({counts:{total:6,flip:0,partial:3,same:3},byTopic:{}}),/3쌍.*일부/)
  assert.equal(finding({counts:{total:0},byTopic:{}}),'')
})

test('교체한 두 줄에서 실제로 달라지는 첫 순위를 찾고 같을 때도 구별한다',async()=>{
  const {changedRank}=await import('../public/lib/duet.mjs')
  for(const [a,b,n] of [['ABC','BAC',1],['ABC','ACB',2],['ABC','ABD',3],['ABCD','ABCE',4],['ABC','ABC',0]]) {
    const boards=lines([a,b]).map(row=>({rows:[row]}))
    assert.equal(changedRank({boards,changed:0}),n)
    assert.equal(changedRank({boards,changed:-1}),0)
  }
})

test('반전 조합에 같은 배열이 여러 번 들어가도 배열 수는 한 번만 센다',()=>{
  const book=duetBook(puzzles(['ABC','ADE','AEF','BCA','ABC']))
  assert.ok(book.counts.flip>0)
  assert.ok(book.flipShapes>0 && book.flipShapes<book.counts.flip)
  assert.equal(duetBook([]).flipShapes,0)
  assert.equal(duetBook(pool).flipShapes,2)
})

test('새 판의 첫 수 전에는 직전 선곡권과 네 번의 연주를 그대로 되살린다',()=>{
  const book=duetBook(pool)
  let data
  const storage=()=>({getItem:()=>data,setItem:(_,s)=>{data=s}})
  const open=()=>session(book,'show',storage)
  let duo=open()
  assert.equal(duo.canReturn,false)
  const [a,b]=duo.match.boards.map(firstMoves)
  const paths=[a[1].path,b[0].path,a[0].path,b[0].path]
  for (const [i,path] of paths.entries()) {
    if (i) assert.ok(duo.pass())
    for(const k of path) assert.ok(duo.tap(k))
  }
  assert.equal(duo.result.winner,2)
  assert.ok(duo.next())
  duo=open()
  assert.equal(duo.canReturn,true)
  assert.ok(duo.back())
  assert.deepEqual(duo.paths,paths)
  assert.deepEqual(duo.remaining,[2])
  assert.ok(duo.record('한 곡'))
  assert.ok(duo.next())
  assert.ok(open().back())
  duo=open()
  assert.deepEqual(duo.tracks,[{player:2,title:'한 곡'}])
  assert.ok(duo.next())
  assert.ok(duo.erase(0))
  assert.equal(duo.back(),false)
  assert.equal(duo.tracks.length,0)
  assert.ok(duo.tap(0))
  assert.equal(open().back(),false)
})

test('첫 수의 최선이 일부만 겹쳐도 같은 이름으로 시작한 두 수를 직접 비교한다',async()=>{
  const {openingChange}=await import('../public/lib/duet.mjs')
  const flip=openingChange(matchup(duetBook(pool)))
  assert.equal(flip.name,'A')
  assert.deepEqual(flip.moves,[6,7])
  const book=duetBook(puzzles(['ABC','ACB','ADE','BCA','AEF','BDE']))
  const cases=book.games.map((g,k)=>matchup(book,k)).filter(x=>x.kind==='partial')
  assert.ok(cases.length>0)
  for (const match of cases) {
    const change=openingChange(match)
    assert.ok(change.moves[0]!==change.moves[1])
    assert.equal(Math.min(...change.moves),match.boards[0].par)
  }
})

test('합주 주소는 네 판 조작만 복원하고 선곡표나 입력한 곡은 포함하지 않는다',()=>{
  const book=duetBook(pool)
  const first=session(book,'local',()=>null)
  for (let i=0;i<4;i++) {
    const steps=firstMoves(first.level)[i===0?1:0].path
    for (const pos of steps) first.tap(pos)
    if(i!==3) first.pass()
  }
  first.record('친구가 고른 비밀 제목')
  const b={reference:'a'.repeat(20),week:'2026-12-20'}
  const hash=mixHash(b,first,b.reference)
  assert.ok(hash.startsWith('#mix/2026-12-20/0/'))
  assert.ok(!hash.includes(b.reference))
  assert.doesNotMatch(hash,/친구|%/)
  const linked=mixRequest(hash,b.week)
  const restored=replayMix(book,linked)
  assert.deepEqual(restored.result,first.result)
  assert.deepEqual(restored.paths,first.paths)
  assert.deepEqual(restored.tracks,[])
  assert.equal(restored.phase,'done')
  assert.equal(restored.album,true)
  assert.equal(mixRequest(hash,'2027-01-03'),null)
  const plain=mixHash(b,first,'b'.repeat(20))
  assert.equal(mixRequest(plain).ref,b.reference)
  assert.ok(!mixRequest(plain).encore)
  for (const invalid of [plain+'a',plain.replace('/0/','/-1/'),plain+'0'.repeat(17),plain+'.0',plain+'/title',plain.replace('/0/','/00/')]) {
    assert.equal(mixRequest(invalid),null)
  }
  for(const invalid of [plain.slice(0,-1),plain+'0',plain.replace('/0/','/9999/'),plain.replace(/\d+$/,'3333')]){
    assert.equal(replayMix(book,mixRequest(invalid)),null)
  }
  assert.equal(mixHash(b,session(book,'xx',()=>null)),null)
})

test('저장소가 막힌 대결과 용량이 다시 생겨 저장한 대결을 구분한다',()=>{
  const book=duetBook(pool)
  const locked=session(book,'blocked',()=>{throw Error('blocked')})
  assert.equal(locked.temporary,true)
  let blocked=true, data
  const open=()=>session(book,'quota',()=>({
    getItem(){return data??null},
    setItem(key,value){if (blocked) throw Error('quota');data=value}
  }))
  const s=open()
  assert.equal(s.temporary,false)
  s.tap(0)
  assert.equal(s.temporary,true)
  assert.equal(open().state.path.length,0)
  blocked=false
  s.tap(1)
  assert.equal(s.temporary,false)
  assert.deepEqual(open().state.path,s.state.path)
})

test('동점 뒤 정한 곡 순서만 선곡표와 직전 결과에 남고 곡을 빼면 다시 정한다',()=>{
  const book=duetBook(pool)
  let data=null
  const open=()=>session(book,'order',()=>({getItem:()=>data,setItem:(_,s)=>{data=s}}))
  let s=open()
  assert.equal(s.orderTracks(2),false)
  for(const board of [...s.match.boards,...s.match.boards]) {
    for(const col of firstMoves(board)[0].path) s.tap(col)
    s.pass()
  }
  const score=s.result
  assert.ok(s.record('달빛'))
  assert.equal(s.orderTracks(1),false)
  assert.ok(s.record('야상곡'))
  assert.equal(s.orderTracks('2'),false)
  assert.ok(s.orderTracks(2))
  s=open()
  assert.equal(s.firstTrack,2)
  assert.deepEqual(s.currentTracks.map(t=>t.title),['야상곡','달빛'])
  assert.deepEqual(s.result,score)
  assert.ok(s.next())
  s=open()
  assert.deepEqual(s.tracks.map(t=>t.player),[2,1])
  assert.ok(s.back())
  assert.equal(s.firstTrack,2)
  assert.deepEqual(s.tracks,s.currentTracks)
  assert.ok(s.erase(0))
  assert.deepEqual(s.remaining,[2])
  assert.ok(s.record('새 곡'))
  assert.equal(open().firstTrack,0)
  assert.deepEqual(open().tracks.map(t=>t.player),[1,2])
})

test('직접 풀던 첫 판은 지우기에 성공해야 한 수 승부의 풀이로 넘어간다',()=>{
  let data=null,blocked=false
  const book=duetBook(pool)
  const load=()=>session(book,'discard',()=>({
    getItem:()=>data,setItem:(_,s)=>{if(blocked) throw Error('full');data=s}
  }))
  const game=load()
  assert.equal(game.leave(),false)
  game.tap(1)
  blocked=true
  assert.equal(game.leave(),false)
  assert.deepEqual(load().state.path,[1])
  assert.deepEqual(game.state.path,[1])
  blocked=false
  assert.equal(game.leave(),true)
  assert.deepEqual(load().state.path,[])
  for(const level of [...game.match.boards,...game.match.boards]) {
    for(const col of firstMoves(level)[0].path)game.tap(col)
    assert.equal(game.leave(),false)
    game.pass()
  }
  assert.ok(game.record('달빛'))
  assert.ok(game.next())
  game.tap(2)
  assert.equal(game.leave(),true)
  assert.equal(load().tracks[0].title,'달빛')
  assert.deepEqual(load().state.path,[])
})

test('선곡표 저장이 막혔다가 풀리면 곡을 뺀 상태와 판정이 함께 유지된다',()=>{
  let data=null,locked=false
  const book=duetBook(pool)
  const open=()=>session(book,'retry',()=>({
    getItem:()=>data,
    setItem:(_,s)=>{if (locked) throw Error('storage full');data=s}
  }))
  const s=open()
  for(const board of [...s.match.boards,...s.match.boards]) {
    for (const col of firstMoves(board)[0].path) s.tap(col)
    s.pass()
  }
  assert.ok(s.record('첫 곡'))
  assert.ok(s.record('다음 곡'))
  const result=s.result
  locked=true
  assert.ok(s.erase(0))
  assert.equal(s.erasePending,true)
  assert.equal(s.retryErase(),false)
  assert.equal(open().tracks.length,2)
  assert.equal(s.tracks.length,1)
  locked=false
  assert.ok(s.retryErase())
  assert.equal(s.erasePending,false)
  assert.deepEqual(open().tracks.map(x=>x.title),['다음 곡'])
  assert.deepEqual(open().result,result)
  assert.equal(s.retryErase(),false)
})
