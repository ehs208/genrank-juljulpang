import test from 'node:test'
import assert from 'node:assert/strict'
import { trios, inspectTrio, fixedLength, phrase, priorRows, arrange, renderTrioSong } from '../public/lib/trio.mjs'
import { compareTopThree } from '../server/site/monday.mjs'
import { candidates } from '../public/lib/levels.mjs'

// Synthetic names. Reordering without adding or dropping any recommendation.
function data(old=false) {
  const order=old?['ABC','ADE','AEF','ABC','ABC','ABC']:['ABC','AED','AEF','BCA','BAC','ABC']
  const lines=order.map((list,lane)=>({lane,domains:[],stops:[...list].map((x,i)=>({id:x+'0',rank:i+1,name:x}))}))
  return {week:old?'2026-12-13':'2026-12-20',version:old?'7.1':'7.2',services:[...'abcdef'],
    questions:[{topic:'music',slug:'listen',question:'무엇을 들을까?',lines}]}
}

test('이름이 겹치는 넷보다 더 많은 선택지를 주는 세 곳을 모두 센다',()=>{
  const [group]=trios(data())
  assert.deepEqual([group.rows.length,group.choices.length,group.total,group.max,group.wins],[6,20,6,6,4])
  assert.deepEqual(group.common.map(r=>r.lane),[0,3,4,5])
  assert.deepEqual(group.choices.filter(c=>c.count===group.max).map(c=>c.key),['012','123','124','125'])
  assert.deepEqual(group.required.map(r=>r.lane),[1,2])
  const current=inspectTrio(group,[4,3,0])
  assert.deepEqual(current.names.map(x=>x.name).sort(),['A','B','C'])
  assert.equal(current.won,false)
  assert.equal(current.better.gain,2)
  const next=inspectTrio(group,current.better.lanes)
  assert.equal(next.names.length,5)
  assert.equal(next.better.gain,1)
  const finished=inspectTrio(group,next.better.lanes)
  assert.equal(finished.won,true)
  assert.equal(finished.better,null)
  assert.equal(fixedLength(inspectTrio(group,[0,1,5]).rows),5)
  assert.equal(fixedLength(inspectTrio(group,[0,1,3]).rows),null)
  const pool=candidates(data())
  assert.equal(inspectTrio(group,[0,1,2],pool).code,null)
  const code=inspectTrio(group,[1,2,3],pool).code
  assert.equal(pool[Number(code.slice(1))-1].key,'music:123:3')
  for(const invalid of [[3,3],[0,7],[1,2,3,4],[-1],['3']]) assert.equal(inspectTrio(group,invalid),null)
})

test('겹치는 이름은 같은 박에 들리고 각 AI의 세 음은 원래 순서다',()=>{
  const board=data(),[group]=trios(board)
  const before=priorRows(group,compareTopThree(board,data(true),'music'))
  for (const [rows,beats] of [[before,6],[group.rows,8]]) {
    const plan=phrase(rows)
    assert.equal(plan.length,beats)
    assert.equal(plan.reduce((sum,b)=>sum+b.voices.length,0),18)
    for (const r of rows) {
      const sequence=plan.flatMap(b=>b.voices.filter(v=>v.lane===r.lane).map(v=>[b.item.id,v.rank]))
      assert.deepEqual(sequence,r.stops.map(x=>[x.id,x.rank]))
    }
  }
  const notes=arrange(group.rows,before)
  assert.equal(notes.length,15)
  assert.equal(notes[6],null)
  const audio=renderTrioSong(notes)
  assert.equal(audio.rate,24000)
  assert.ok(audio.samples.length>=15*audio.stride)
  assert.ok(audio.samples.every(x=>Number.isFinite(x)&&Math.abs(x)<1))
  assert.ok(audio.samples.some(x=>Math.abs(x)>.5))
  assert.notDeepEqual(audio.samples,renderTrioSong(arrange(group.rows)).samples)
})

test('빠진 순위, 서로 다른 집합과 다른 주를 같은 배열이라고 하지 않는다',()=>{
  const board=data(),[group]=trios(board)
  const story=compareTopThree(board,data(true),'music')
  assert.equal(priorRows(group,null),null)
  assert.equal(priorRows(group,{...story,rows:story.rows.slice(0,5)}),null)
  story.rows[0].before[0]='D'
  assert.equal(priorRows(group,story),null)
  for (const r of board.questions[0].lines.slice(0,3)) r.stops[1].rank=4
  assert.equal(trios(board).length,0)
  const same=data()
  for (const r of same.questions[0].lines) r.stops=same.questions[0].lines[0].stops
  assert.equal(trios(same).length,0)
})
