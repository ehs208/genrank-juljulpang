import test from 'node:test'
import assert from 'node:assert/strict'
import {bluffDeck, majority, majorityNote, showdown} from '../public/lib/bluff.mjs'
import {duetBook} from '../public/lib/duet.mjs'
import {candidates} from '../public/lib/levels.mjs'
import {replay} from '../public/lib/game.mjs'

const rows=words=>words.map((word,lane)=>({lane,domains:[],
  stops:[...word].map((id,i)=>({id,name:id,rank:i+1}))}))
const lines=rows(['ABC','ADE','AEF','BCA','BAC','ABC'])
const games=(lines,topic='music')=>bluffDeck(duetBook(candidates({questions:[{topic,lines}]})))

test('선곡권은 두 사람이 숨겨서 고른 수와 한 줄의 조합으로 정한다',()=>{
  const cards=games(lines)
  assert.equal(cards.length,2)
  assert.equal(games([...lines.slice(0,5)]).length,2)
  for(const card of cards) for(const pick of [0,1]) {
    assert.deepEqual(card.choices.map(c=>c.count),[2,1])
    const normal=showdown(card,pick,0)
    const switched=showdown(card,pick,1)
    assert.equal(switched.winner,3-normal.winner)
    assert.equal(showdown(card,1-pick,0).winner,switched.winner)
    for(const [i,result] of [normal,switched].entries()) {
      assert.equal(result.taps[result.winner-1],6)
      assert.equal(result.taps[2-result.winner],7)
      assert.equal(result.paths[result.first].moves,6)
      for(const route of result.paths) assert.equal(replay(card.boards[i],route.path).removed,9)
    }
  }
  assert.deepEqual(showdown(cards[0],0,0).taps,[6,7])
  assert.deepEqual(showdown(cards[0],0,1).taps,[7,6])
  for (const value of [-1,2,'1',null]) {
    assert.equal(showdown(cards[0],value,1),null)
    assert.equal(showdown(cards[0],0,value),null)
  }
})

test('중간 순위가 없거나 한 가지 첫 수만 있는 주는 승부에서 제외한다',()=>{
  assert.equal(games(lines,'city').length,0)
  const gap=structuredClone(lines)
  gap[3].stops[1].rank=4
  assert.equal(games(gap).length,0)
  assert.equal(majority(gap),null)
  assert.equal(majority([lines[0],lines[1],lines[0]]),null)
  assert.equal(games(rows(['ABC','AED','AEF','ABC','ABC','ABC'])).length,0)
})

test('세 줄 전수 비교는 플레이에 쓰지 않은 조합과 동률을 따로 센다',()=>{
  assert.deepEqual(majority(lines),{all:20,split:16,single:2,tie:7})
  assert.deepEqual(majority([...lines].reverse()),majority(lines))
  const same=majority(rows(['ABC','AED','AEF','ABC','ABC','ABC']))
  assert.deepEqual(same,{all:20,split:0,single:0,tie:0})
  assert.match(majorityNote(same),/갈린 조합은 없어요/)
  assert.deepEqual(majority(rows(['ADF','AEF','BCA'])),{all:1,split:1,single:1,tie:0})
})
