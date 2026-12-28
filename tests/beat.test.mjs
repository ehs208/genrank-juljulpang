import test from 'node:test'
import assert from 'node:assert/strict'
import {allPairs} from '../public/lib/ranks.mjs'
import {archive,fixed} from '../public/lib/tape.mjs'
import {alignWeeks,answerRecording,beatDeck,beatRecording,hiddenMoves,lastChange,listeningPairs,listeningTurn,reordered,priorTrack,restoreTrack,weekDelta} from '../public/lib/beat.mjs'

function asWeek(day) {
  const rows=archive.filter(row=>row.week===day)
  return {...fixed,first:day,last:day,weekly:true,rows,reference:day.replaceAll('-','').padStart(20,'a')}
}
const days=[...new Set(archive.map(r=>r.week))]
const now=asWeek(days.at(-1)), past=asWeek(days.at(-2))
const before=priorTrack(now,past), weeks=alignWeeks(now,past)

test('마지막 짝은 바뀐 실제 답 중 두 주 모두 들리는 한 쌍을 먼저 고른다',()=>{
  assert.equal(lastChange(weeks,null),null)
  assert.equal(lastChange(null,[0,1]),null)
  assert.equal(lastChange({...weeks,rows:weeks.rows.map(([r])=>[r,r])},[0,1]),null)
  for(const pair of allPairs) {
    for(const p of [pair,pair.toReversed()]) {
      const candidates=weekDelta(weeks,p,3).rows.filter(r=>r.changed)
      const chosen=lastChange(weeks,p)
      assert.ok(chosen)
      assert.ok(candidates.some(r=>r.ai===chosen.ai))
      assert.deepEqual(chosen.notes,candidates.find(r=>r.ai===chosen.ai).notes)
      if (candidates.some(r=>r.notes.every(ns=>ns.some(Boolean))))
        assert.ok(chosen.notes.every(ns=>ns.some(Boolean)))
    }
  }
})

test('두 주에 같은 질문에 답한 AI를 이름으로 맞춘다',()=>{
  assert.deepEqual(restoreTrack(now,before),weeks)
  assert.deepEqual(alignWeeks(now,{...past,rows:past.rows.toReversed()}),weeks)
  assert.equal(weeks.rows.length,6)
  const absent=allPairs.filter(pair=>weeks.rows.every(days=>days.every(row=>
    !pair.every(app=>row.ranks[app]>=1 && row.ranks[app]<=3)))).length
  assert.deepEqual(hiddenMoves(weeks),{total:15,stable:15,different:15,absent})
  for(const older of [null,asWeek(days.at(-3)),{...past,slug:'other'},{...past,question:'?'},
    {...past,rows:[past.rows[0],past.rows[0]]},{...past,rows:past.rows.map(r=>({...r,version:'8.0'}))}]){
    assert.equal(alignWeeks(now,older),null)
    assert.equal(priorTrack(now,older),'')
  }
  assert.equal(restoreTrack(past,before),null)
  for(const invalid of [undefined,'[','[]','x'.repeat(8200),JSON.stringify([now.reference,past.last,'7.1',[['X',3,1,1,2,3,0,0]]])]){
    assert.equal(restoreTrack(now,invalid),null)
  }
  assert.deepEqual(beatDeck(null,[0,1]),[])
})

test('지난주와 횟수가 같은 짝은 같은 사람들이 답하고 서로 다른 두 박이 있을 때만 듣기로 겨룬다',()=>{
  const deck=beatDeck(weeks,[0,1])
  const keys=listeningPairs(weeks,deck)
  assert.equal(keys.size,15)
  assert.equal(listeningPairs(weeks,[]).size,0)
  assert.equal(listeningPairs(null,[]).size,0)
  const partial=alignWeeks(now,{...past,rows:past.rows.slice(1)})
  assert.equal(listeningPairs(partial,beatDeck(partial,[0,1])).size,0)
  const changed=[{...deck[0],delta:{...deck[0].delta,hits:[1,2]}},...deck.slice(1)]
  assert.equal(listeningPairs(weeks,changed).size,14)
  const model={side:now,listening:keys,pair:[1,0],saved:new Map()}
  assert.ok(listeningTurn(model))
  assert.equal(listeningTurn({...model,gift:{}}),false)
  assert.equal(listeningTurn({...model,side:fixed}),false)
  model.saved.set('01',null)
  assert.ok(listeningTurn(model))
  for (const answer of [false,true,2]) {
    model.saved.set('01',answer)
    assert.equal(listeningTurn(model),false)
  }
})

test('두 주의 상위 세 앱이 모두 확인되고 같을 때만 순서 변경으로 해석한다',()=>{
  assert.equal(reordered(weeks),3)
  const same=weeks.rows.map(([a])=>[a,a])
  assert.equal(reordered({rows:same}),0)
  const row=weeks.rows[0][0]
  assert.equal(reordered({rows:[[row,{...row,ranks:[1,2,3,0,0,0]}]]}),null)
  const outside={...row,ranks:[1,2,0,0,0,0]}
  assert.equal(reordered({rows:[[outside,outside]]}),null)
  assert.equal(reordered(null),null)
})

test('같은 AI가 두 주 모두 해당 순위까지 답한 경우만 집계한다',()=>{
  for(const pair of allPairs)for(let depth=2;depth<=6;depth++) {
    const v=weekDelta(weeks,pair,depth)
    const selected=now.rows.filter(r=>r.length>=depth && past.rows.some(p=>p.ai===r.ai && p.length>=depth))
    const rank=(x,k)=>x.ranks[k]>depth?0:x.ranks[k]
    const list=[past,now].map(side=>selected.map(r=>pair.map(k=>rank(side.rows.find(s=>s.ai===r.ai),k))))
    assert.equal(v.rows.length,selected.length)
    assert.deepEqual(v.hits,list.map(t=>t.filter(s=>!s.includes(0)).length))
    assert.equal(v.changed,list[0].filter((a,i)=>a.join()!==list[1][i].join()).length)
  }
  const song=weekDelta(weeks,[0,1],4)
  assert.equal(song.rows.length,4)
  assert.deepEqual(song.hits,[2,2])
  assert.equal(song.changed,2)
  assert.equal(weekDelta(weeks,[0,1],6).rows.length,1)
})

test('짝과 범위를 바꿔도 AI 한 곳의 두 박은 순위표대로 나고 빈 박은 쉰다',()=>{
  let heard=0,rests=0
  for (const pair of allPairs) for (let depth=2;depth<=6;depth++) {
    for (const row of weekDelta(weeks,pair,depth).rows.filter(r=>r.changed)) {
      const track=answerRecording(weeks,row,depth)
      assert.equal(track.events.length,2)
      assert.equal(track.samples.length,2*track.rate)
      for (const [t,event] of track.events.entries()) {
        const side=t?now:past
        const source=side.rows.find(r=>r.ai===row.ai)
        assert.equal(event.week,side.last)
        assert.equal(event.ai,row.ai)
        assert.equal(event.start,t)
        assert.deepEqual(event.ranks,pair.map(id=>source.ranks[id]>depth?0:source.ranks[id]))
        const sound=track.samples.subarray(t*track.rate,(t+1)*track.rate)
        assert.equal(sound.some(x=>Math.abs(x)>.1),event.ranks.some(Boolean))
        assert.ok(sound.subarray(track.rate*.8).every(v=>v===0))
        if(event.ranks.some(Boolean))heard++
        else rests++
      }
    }
  }
  assert.ok(heard>0 && rests>0)
})

test('한 박만 바뀌고 실제로 두 번 모두 들리는 문제만 쓴다',()=>{
  const deck=beatDeck(weeks,[0,1])
  assert.equal(deck.length,15)
  assert.equal(deck.filter(c=>c.slots.length===2).length,3)
  for(const card of deck) {
    const reverse=beatDeck(weeks,card.pair.toReversed())[0]
    assert.deepEqual(reverse.slots.map(s=>s.ai),card.slots.map(s=>s.ai))
    assert.equal(reverse.at,card.at)
  }
  const example=deck[0]
  assert.equal(example.at,2)
  assert.equal(example.slots[example.at].ai,'Naver AI Briefing')
  assert.deepEqual(example.slots[example.at].notes,[[0,2],[0,3]])
  for(const day of days.slice(1)) {
    const weekly=alignWeeks(asWeek(day),asWeek(days[days.indexOf(day)-1]))
    if(!weekly)continue
    const cards=beatDeck(weekly,[1,0])
    for (const size of [2,3]) {
      const group=cards.filter(c=>c.slots.length===size)
      const uses=Array.from({length:size},(_,i)=>group.filter(c=>c.at===i).length)
      assert.ok(Math.max(...uses)-Math.min(...uses)<=1)
    }
    for(const card of cards) {
      const track=beatRecording(card)
      assert.equal(track.rate*5,track.samples.length)
      const n=card.slots.length
      assert.equal(track.events.length,2*n)
      assert.ok(n===2 || n===3)
      assert.equal(new Set(card.slots.map(r=>r.ai)).size,n)
      assert.equal(card.slots.filter(r=>r.changed).length,1)
      for (let i=0;i<n;i++) {
        const row=card.slots[i]
        const samples=[i,i+n].map((j,t)=>{
          const event=track.events[j]
          assert.equal(event.ai,row.ai)
          const source=weekly.rows.find(sides=>sides[0].ai===row.ai)[t]
          assert.equal(event.week,source.week)
          assert.deepEqual(event.ranks,card.pair.map(k=>source.ranks[k]>3?0:source.ranks[k]))
          const pos=Math.round(event.start*track.rate)
          const section=track.samples.subarray(pos,pos+Math.round(event.duration*track.rate))
          assert.ok(section.some(x=>Math.abs(x)>.1))
          return section
        })
        if(i===card.at)assert.notDeepEqual(...samples)
        else assert.deepEqual(...samples)
      }
    }
  }
})
