import test from 'node:test'
import assert from 'node:assert/strict'
import * as levels from '../public/lib/levels.mjs'
import { catalog } from '../public/lib/catalog.mjs'
import { decision } from '../public/lib/game.mjs'
import { challengeUrl, parseLink, readChallenge, pairMarker, markedPair } from '../public/lib/share.mjs'

const item = name => name.charCodeAt(0).toString(16).padStart(12,'0')
function lines(sets) {
  return sets.map((names,lane)=>({
    lane, domains:[], stops:[...names].map((name,i)=>({name,rank:i+1,id:item(name)})).filter(s=>s.name!=='_')
  }))
}
function sample() {
  const questions=Object.entries(catalog).map(([topic,slug])=>({
    topic,slug,question:topic,lines:lines(['ABCD','BCDA','BCDA','CDAB'])
  }))
  const target=questions.find(q=>q.topic==='cafe')
  target.lines=lines(['AB','AB','AB','AB'])
  target.answers=lines(['AB_CDE','AB_DCF','AB_CFD','ABCDE'])
  return {reference:'a'.repeat(20),questions}
}

test('질문과 이름으로 시작한 코스는 같은 주의 확인된 순번만 고른다', () => {
  const b=sample(),pool=levels.candidates(b)
  const home=levels.buildRun(b,0,pool)
  assert.equal(pool.some(l=>l.topic==='cafe'),false)
  const pair=[item('C'),item('D')]
  const entry=levels.entryFor(b,pool,'cafe',pair)
  assert.ok(entry.level.excerpt)
  assert.equal(entry.split,true)
  const q=b.questions.find(q=>q.topic==='cafe')
  for (const row of entry.level.rows) {
    const line=q.answers.find(r=>r.lane===row.lane)
    assert.ok(row.stops.every(s=>line.stops.some(t=>s.id===t.id && s.rank===t.rank)))
  }
  assert.ok(entry.level.rows.some(r=>r.stops.some(s=>s.rank>=4)))
  assert.equal(levels.entryFor(b,pool,'cafe',[item('Z')]),null)
  assert.deepEqual(levels.buildRun(b,0,pool),home)
  assert.ok(levels.entryFor(b,pool,'movie',[item('A')]).code.startsWith('m'))
})

test('구간판을 받아도 같은 첫 판과 일곱 판을 복원하고 원래 순번이 바뀐 링크는 만료한다', () => {
  const b = sample(), pool = levels.candidates(b), pair=[item('C'),item('D')]
  const {code,level} = levels.entryFor(b,pool,'cafe',pair)
  const run=levels.buildRun(b,code,pool)
  assert.equal(run?.[0],level)
  const marker=pairMarker(level,pair)
  const link=parseLink('#p3/'+b.reference+'/'+code+'~'+marker)
  assert.equal(link.seed,code)
  assert.deepEqual(markedPair(level,link.marker),pair)
  const game={paths:run.map(l=>decision(l).options[0].path),help:run.map(()=>false)}
  const shared=parseLink(new URL(challengeUrl('https://example.test/',b,code,game)).hash)
  assert.equal(shared.seed,code)
  const fresh=levels.buildRun(sample(),shared.seed)
  assert.equal(readChallenge(shared.rival,fresh).done.score,run.reduce((n,l)=>n+l.ceiling,0))
  const changed=sample()
  changed.questions.find(q=>q.topic==='cafe').answers.forEach(r=>r.stops.forEach(s=>s.name+='2'))
  assert.equal(levels.buildRun(changed,code),null)
  for(const invalid of ['s','s8abcdef00','s0xyz','s0abcdef000','s0../abdef']) {
    assert.equal(parseLink('#p3/'+b.reference+'/'+invalid),null)
    assert.equal(levels.buildRun(b,invalid),null)
  }
})

test('다른 줄과 만나는 추천이 먼 경우에도 원래 순위가 보이는 구간판을 만든다', () => {
  const b=sample(), pool=levels.candidates(b)
  const q=b.questions.find(q=>q.topic==='cafe')
  q.answers=lines(['XYZKLA','ABG','ABH'])
  const entry=levels.entryFor(b,pool,'cafe',[item('X')])
  assert.ok(entry?.level.excerpt)
  const row=entry.level.rows.find(r=>r.lane===0)
  assert.deepEqual(row.stops.map(s=>s.rank),[1,2,6])
  assert.equal(row.stops.at(-1).id,item('A'))
})

test('서로 다른 두 순번만 확인된 답변도 순서가 바뀐 근거로 그대로 쓴다', () => {
  const b=sample(), pool=levels.candidates(b)
  const q=b.questions.find(q=>q.topic==='cafe')
  q.answers=lines(['CAB','ABC','B___A','ABF'])
  const entry=levels.entryFor(b,pool,'cafe',[item('A'),item('B')])
  assert.equal(entry?.split,true)
  const row=entry.level.rows.find(r=>r.lane===2)
  assert.deepEqual(row.stops.map(s=>s.rank),[1,5])
  assert.deepEqual(levels.buildRun(b,entry.code,pool)[0],entry.level)
})

test('구간에서 맨 아래인 추천을 실제 1위라고 해석하지 않는다',async()=>{
  const {discovery}=await import('../public/lib/insights.mjs')
  const all=lines(['QAB','RAB','CAB','BC'])
  const level={topic:'pizza',excerpt:true,rows:all.slice(0,3).map(r=>({...r,stops:r.stops.slice(1)}))}
  const b={services:['Q','R','C','B'],questions:[{topic:'pizza',lines:all}]}
  const fact=discovery(b,level,level.rows[0].stops[0])
  assert.doesNotMatch(fact.heading,/첫 추천/)
})
