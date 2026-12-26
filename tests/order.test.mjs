import assert from 'node:assert/strict'
import test from 'node:test'
import {allPairs,crossings,orderSplit} from '../public/lib/ranks.mjs'
import {archive} from '../public/lib/tape.mjs'

test('읽히지 않은 순위와 범위 밖의 앱은 어느 쪽에도 더하지 않는다',()=>{
  const stats=crossings([
    {week:'2026-12-20',length:3,ranks:[0,1]},
    {week:'2026-12-20',length:3,ranks:[3,0]},
    {week:'2026-12-20',length:4,ranks:[2,4]}
  ],[0,1])
  assert.deepEqual(orderSplit(stats,3),{left:0,right:0,sharedWeeks:0,splitWeeks:0,example:null})
  assert.deepEqual(orderSplit(stats,6),{left:1,right:0,sharedWeeks:1,splitWeeks:0,example:null})
})

test('서로 다른 주에 순서가 바뀌어도 같은 주 안에서 갈린 것으로 세지 않는다',()=>{
  const stats=crossings([
    {week:'2026-12-13',length:3,ranks:[1,3]},
    {week:'2026-12-13',length:3,ranks:[2,3]},
    {week:'2026-12-20',length:3,ranks:[3,2]}
  ],[0,1])
  assert.deepEqual(orderSplit(stats,3),{left:2,right:1,sharedWeeks:2,splitWeeks:0,example:null})
})

test('9주 녹음에서 4위까지 두 앱을 모두 추천한 답이 22개이고 순서가 갈린 주는 4개다',()=>{
  const stats=crossings(archive.toReversed(),[0,1])
  const {example,...totals}=orderSplit(stats,4)
  assert.deepEqual(totals,{left:10,right:12,sharedWeeks:8,splitWeeks:4})
  assert.equal(example.week,'2026-11-29')
  assert.deepEqual([example.left.ai,example.left.x,example.left.y],['Naver AI Tab',3,4])
  assert.deepEqual([example.right.ai,example.right.x,example.right.y],['Naver AI Briefing',4,2])
})

test('모든 짝과 범위에서 좌우를 바꾸면 먼저 나온 횟수와 예시가 맞바뀐다',()=>{
  for (const [a,b] of allPairs) {
    const stats=crossings(archive,[a,b])
    const swapped=crossings(archive,[b,a])
    for (let depth=2;depth<=6;depth++) {
      const {left,right,sharedWeeks,splitWeeks,example}=orderSplit(stats,depth)
      const reverse=orderSplit(swapped,depth)
      assert.equal(left+right,stats.counts[depth])
      assert.deepEqual([left,right,sharedWeeks,splitWeeks],
        [reverse.right,reverse.left,reverse.sharedWeeks,reverse.splitWeeks])
      const firstWeeks=(i,j)=>new Set(archive.filter(({ranks:r})=>r[i]>0 && r[i]<r[j] && r[j]<=depth).map(s=>s.week))
      const l=firstWeeks(a,b), r=firstWeeks(b,a)
      const split=[...l].filter(week=>r.has(week)).sort()
      assert.equal(sharedWeeks,new Set([...l,...r]).size)
      assert.equal(splitWeeks,split.length)
      if (!split.length) {
        assert.equal(example,null)
        assert.equal(reverse.example,null)
        continue
      }
      assert.equal(example.week,split.at(-1))
      const matches=stats.samples.filter(s=>s.week===example.week && s.meet && s.meet<=depth)
      assert.equal(example.left,matches.find(s=>s.x<s.y))
      assert.equal(example.right,matches.find(s=>s.x>s.y))
      assert.equal(example.left.ai,reverse.example.right.ai)
      assert.equal(example.right.ai,reverse.example.left.ai)
    }
  }
})
