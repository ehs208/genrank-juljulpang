import test from 'node:test'
import assert from 'node:assert/strict'
import * as rules from '../public/lib/game.mjs'

function make(lines, domains = []) {
  const rows = lines.map((names, lane) => ({
    lane, domains: domains[lane] || [],
    stops: [...names].map((id, i) => ({id, name:id, rank:i+1}))
  }))
  return { rows, total:rules.size(rows) }
}

test('한 수 실험은 큰 묶음과 작은 묶음을 같은 위치에서 끝까지 검산한다', () => {
  const level = make(['ABC','BCA','BCD'])
  const path = [2,0,0,0,1,2]
  const fork = rules.decision(level, path)
  assert.equal(fork.i,0)
  assert.equal(fork.missed,true)
  assert.deepEqual(fork.prefix,[])
  assert.deepEqual(fork.options.map(o=>[o.item.name,o.lanes.length,o.moves,o.score]),[
    ['B',2,6,300], ['A',1,5,400]
  ])
  for(const option of fork.options) {
    const end = rules.replay(level,option.path)
    assert.equal(end.removed,level.total)
    assert.equal(end.score,option.score)
    assert.equal(end.path.length,option.moves)
  }
  assert.equal(fork.options[0].path[0],2)
  assert.deepEqual(fork.options[1].sequence[1].ranks,[2,1,1])
  const best = rules.decision(level,[0,0,0,1,2])
  assert.equal(best.missed,false)
  assert.deepEqual(best.options.map(o=>o.moves),[5,6])
})

test('선택 전의 입력을 지키고 같은 횟수에서 사라진 인용 보너스도 구별한다', () => {
  const level = make(['ABC','ABC','ACB','ADC'],[['a.test'],['b.test'],['a.test'],['b.test']])
  const path = [0,3,2,0,0]
  const fork = rules.decision(level,path)
  assert.equal(fork.i,1)
  assert.deepEqual(fork.prefix,[0])
  assert.deepEqual(fork.options.map(o=>[o.item.name,o.moves,o.score]),[['D',5,720],['C',5,730]])
  assert.deepEqual(fork.options.map(o=>o.path.slice(0,1)),[[0],[0]])
  assert.deepEqual(fork.options[1].sequence.at(-1).shared,['b.test'])
  assert.equal(rules.decision(make(['AA','AA']),[0,0]),null)
})

test('판을 열기 전에도 실제 규칙으로 최적 경로의 첫 갈림길을 찾는다', () => {
  const level = make(['ABC','BCA','BCD'])
  const fork = rules.decision(level)
  assert.deepEqual(fork.options.map(o=>o.moves),[5,6])
  assert.equal(fork.missed,false)
  assert.equal(rules.decision(make(['ABC','ABC','ABC'])),null)
})

test('집계는 고를 수 있는 크기가 다른 판에서만 각 크기 그룹의 최단 경로를 비교한다', () => {
  const trap = make(['ABC','BCA','BCD'])
  const tie = make(['ABC','ABC','DEF'])
  const win = make(['ABC','ADE','DEC'])
  const same = make(['ABC','ABC','ABC'])
  // A larger group can be faster, tied or slower. A single group says nothing.
  const result = rules.openingStudy([trap,tie,win,same])
  assert.equal(result.playable,4)
  assert.equal(result.comparable,3)
  assert.deepEqual([result.smaller,result.equal,result.larger],[1,1,1])
  assert.deepEqual(result.example,trap)
})

test('완주 기록과 공유 문구에는 두 시작점의 이름과 최소 횟수, 실제 판의 번호가 남는다', async () => {
  const {turningPoint} = await import('../public/lib/insights.mjs')
  const level = {...make(['ABC','BCA','BCD']),topic:'pizza'}
  const fact = turningPoint([level],[[0,0,0,1,2]])
  assert.equal(fact.topic,'pizza')
  assert.deepEqual(fact.pair,['A','B'])
  assert.match(fact.text,/A부터 5번.*B부터 6번/)
  assert.match(fact.summary,/1판.*피자.*최소/)
  assert.equal(fact.text,turningPoint([level],[[2,0,0,0,1,2]]).text)
})

test('풀이에 쓴 첫 선택을 남기고 지우는 순서와 답변별 번개를 그대로 재생한다', async()=>{
  const {candidates}=await import('../public/lib/levels.mjs')
  const rows=make(['ABC','BCA','BCD','CBDA']).rows
  rows.forEach((x,i)=>{x.lane=i;x.domains=i===0?['other.test']:['shared.test']})
  const pool=candidates({questions:[{topic:'pizza',lines:rows}]})
  assert.ok(pool.length)
  for (const level of pool) {
    const solve=rules.solver(level.rows)
    assert.deepEqual(level.opening,solve().choices.map(({count,moves})=>({count,moves})))
    const reached=new Set()
    function verify(at) {
      if (reached.has(at.join(','))) return
      reached.add(at.join(','))
      const here=solve(at)
      for (const c of here.choices) {
        const next=rules.take(level.rows,at,c.lane)
        const tail=solve(next.at)
        assert.equal(c.moves,1+tail.moves)
        assert.equal(c.bonus,Number(next.shared.length>0)+tail.bonus)
        assert.equal(c.count,next.lanes.length)
        verify(next.at)
      }
    }
    verify(rules.position(level.rows))
  }
})
