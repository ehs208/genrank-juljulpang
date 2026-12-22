import test from 'node:test'
import assert from 'node:assert/strict'
import { candidates } from '../public/lib/levels.mjs'
import { duetBook, matchup, firstMoves } from '../public/lib/duet.mjs'
import { scoreNotes, synthesize, encodeWav } from '../public/lib/chorus.mjs'

const lines=['ABC','ADE','AEF','BCA'].map((s,lane)=>({
  lane,domains:[],stops:[...s].map((id,i)=>({id,name:id,rank:i+1}))
}))
const match=matchup(duetBook(candidates({questions:[{topic:'music',lines}]})))
const [a,b]=match.boards.map(firstMoves)

test('한 번에 터진 추천을 동시에 연주한다. 둘째의 3개 화음은 실제 각 줄의 순위다',()=>{
  const notes=scoreNotes(match,[a[1].path,b[0].path])
  assert.equal(notes.beats,8)
  assert.deepEqual(notes.parts.map(p=>p.length),[7,6])
  assert.deepEqual(notes.parts[1][2].map(n=>n.rank),[1,1,3])
  assert.deepEqual(notes.parts[1][2].map(n=>n.name),['A','A','A'])
  assert.deepEqual(notes.parts[1][2].map(n=>n.service),[2,1,3])
  assert.deepEqual(notes.parts[1][2].map(n=>n.midi),[50,50,54])
  assert.deepEqual(notes.parts[0][0].map(n=>n.midi),[62])
  assert.equal(scoreNotes(match,[[],b[0].path]),null)
})

test('두 독주와 합주로 만드는 소리는 수를 바꾸면 달라지고, 같은 경로에서는 그대로다',()=>{
  const a1=scoreNotes(match,[a[1].path,b[0].path])
  const a2=scoreNotes(match,[a[0].path,b[0].path])
  const x=synthesize(a1)
  assert.deepEqual(synthesize(a1),x)
  assert.notDeepEqual(synthesize(a2).samples,x.samples)
  assert.equal(x.rate,24000)
  assert.ok(x.samples.length>=x.rate*6&&x.samples.length<x.rate*9)
  assert.equal(x.samples[0],0)
  assert.equal(x.samples.at(-1),0)
  let peak=0
  for(const value of x.samples) peak=Math.max(peak,Math.abs(value))
  assert.ok(peak>.6&&peak<.98)
  const wav=encodeWav(x), bytes=new DataView(wav.buffer)
  assert.equal(Buffer.from(wav.subarray(0,4)).toString(),'RIFF')
  assert.equal(bytes.getUint32(4,true),wav.length-8)
  assert.equal(bytes.getUint32(24,true),x.rate)
  assert.equal(bytes.getUint16(34,true),16)
  assert.equal(bytes.getUint32(40,true),x.samples.length*2)
  assert.equal(wav.length,44+2*x.samples.length)
})

test('판을 맞바꾼 뒤에도 각자의 두 풀이를 같은 악기와 옥타브로 이어서 연주한다',()=>{
  const score=scoreNotes(match,[a[1].path,b[0].path,a[0].path,b[0].path])
  assert.ok(score)
  assert.deepEqual(score.parts.map(p=>p.length),[13,12])
  assert.equal(score.beats,16)
  assert.ok(score.parts[0].flat().every(note=>note.midi>=62))
  assert.ok(score.parts[1].flat().every(note=>note.midi<62))
  assert.equal(score.parts[0][7][0].name,'B')
  assert.equal(score.parts[1][6][0].name,'A')
  assert.equal(scoreNotes(match,[a[1].path,b[0].path,[],b[0].path]),null)
})
