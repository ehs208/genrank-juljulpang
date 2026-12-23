import test from 'node:test'
import assert from 'node:assert/strict'
import { sleeve, listenAt } from '../public/lib/needle.mjs'

const rows=names=>names.map((s,lane)=>({lane,stops:[...s].map((id,i)=>({id,name:id,rank:i+1}))}))
const old=rows(['ABC','AED','AEF','ABC','ABC','ABC'])
const now=rows(['ABC','ADE','AEF','BCA','BAC','ABC'])

test('a permutation alone can shorten a complete read while exposing more names in the first two slots',()=>{
  const a=sleeve(old),b=sleeve(now)
  assert.equal(a.total,b.total)
  assert.equal(b.total,6)
  assert.deepEqual(a.pair.map(x=>x.name),['A','B','E'])
  assert.deepEqual(b.pair.map(x=>x.name),['A','B','D','E','C'])
  assert.deepEqual([a.minimum,a.ways],[9,4])
  assert.deepEqual([b.minimum,b.ways],[7,1])
  assert.deepEqual(b.best,[0,2,3,2,0,0])
  assert.deepEqual([a.scanned,b.scanned],[4096,4096])
  assert.deepEqual(b.newNames(a).map(x=>x.name),['D','C'])
})

test('prefixes cost a tap even for duplicates, and an avoidable tap changes the shortest continuation',()=>{
  const record=sleeve(now)
  const opening=listenAt(record,[0])
  assert.equal(opening.finish,8)
  assert.equal(opening.last.item.id,'A')
  assert.equal(opening.last.again,false)
  assert.equal(opening.complete,false)
  const second=listenAt(record,[0,1])
  assert.equal(second.last.again,true)
  assert.deepEqual(second.known.map(x=>x.name),['A'])
  assert.deepEqual(second.depths,[1,1,0,0,0,0])
  const goal=listenAt(record,[3,3,2,2,2,1,1])
  assert.equal(goal.finish,7)
  assert.equal(goal.complete,true)
  assert.equal(goal.next,null)
  assert.deepEqual(goal.known.map(x=>x.id),['B','C','A','E','F','D'])
  assert.equal(listenAt(record,[0,0,0,0]),null)
  assert.equal(listenAt(record,[3,3,2,2,2,1,1,0]),null)
  assert.equal(listenAt(record,[6]),null)
})

test('the suggested next lane always finishes as cheaply as the current choices allow',()=>{
  for(const lines of [old,now,rows(['ABC','DEF','AGE','HBA']),rows(['ABC','ABC','ABC','ABC'])]){
    const record=sleeve(lines)
    const picked=[]
    let state=listenAt(record,picked)
    while(!state.complete){
      picked.push(state.next)
      state=listenAt(record,picked)
      assert.equal(state.finish,record.minimum)
    }
    assert.equal(state.known.length,record.total)
    assert.equal(picked.length,record.minimum)
    assert.equal(record.best.reduce((n,x)=>n+x,0),record.minimum)
  }
})

test('non-contiguous AI indices work and two different IDs are never merged by spelling',()=>{
  const part=rows(['ABC','BCA','DEF','AGH'])
  part[2].lane=5
  part[2].stops[0].name='A'
  const record=sleeve(part)
  assert.equal(record.total,8)
  assert.equal(listenAt(record,[0,5]).known.length,2)
  assert.equal(listenAt(record,[2]),null)
})

test('skip an incomplete, repeated, unranked or unbounded lineup',()=>{
  for(const broken of [[],rows(['ABA','ABC','DEF','GHI']),rows(['ABC','AB','GHI','EFG']),[...now,old[0]]]) assert.equal(sleeve(broken),null)
  const missing=structuredClone(now)
  missing[0].stops[2].rank=4
  assert.equal(sleeve(missing),null)
  const copy=structuredClone(now)
  copy[1].lane=0
  assert.equal(sleeve(copy),null)
})
