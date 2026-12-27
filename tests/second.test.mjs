
import test from 'node:test'
import assert from 'node:assert/strict'
import {allPairs,crossings,sourceService} from '../public/lib/ranks.mjs'
import {fixed,orderGame,giftHash,readGift} from '../public/lib/tape.mjs'
import {recount,omitted,ahead} from '../public/lib/recount.mjs'

const make=pair=>orderGame(fixed,pair,crossings(fixed.rows,pair))

test('같은 AI와 같은 주를 따로 맞춰 본다. 새로 포함된 두 곳의 답 여섯 개는 모두 지니가 먼저다',()=>{
  const order=make([0,1])
  const review=recount(order,'skip')
  assert.deepEqual(review.counts,[10,11])
  assert.deepEqual(review.sameAI,[10,5])
  assert.deepEqual(review.sameWeek,[9,8])
  assert.deepEqual(review.both,[9,5])
  const extra=order.skip.rows.filter(row=>!review.baseline.ais.has(sourceService(row.ai)))
  assert.equal(new Set(extra.map(row=>sourceService(row.ai))).size,2)
  assert.equal(extra.length,6)
  assert.ok(extra.every(row=>row.x>row.y))
  const next=review.options[0]
  assert.equal(next.id,'copilot')
  assert.deepEqual(next.remaining,[10,10])
  assert.deepEqual(next.removed.map(({week,x,y})=>[week,x,y]),[['2026-11-08',4,2]])
  assert.deepEqual(omitted(order,'skip','claude').remaining,[10,6])
  assert.equal(ahead(next.remaining),2)
})

test('서로 다른 짝과 방향, 범위, 제외 조건마다 원래 답을 다시 세고 링크로 전달한다',()=>{
  let count=0
  for(const pair of allPairs.flatMap(p=>[p,p.toReversed()])) {
    const order=make(pair)
    for (const range of ['near','skip','all']){
      const data=recount(order,range)
      if(!data){
        assert.ok(!order || range==='near' || range==='skip' && !order.skip || order.shared.length===order.together.length)
        continue
      }
      const rows=range==='skip'?order.skip.rows:order.shared
      assert.equal(data.options.length,data.full.ais.size===1?0:data.full.ais.size)
      for(const cut of data.options){
        count++
        const remaining=rows.filter(row=>sourceService(row.ai)!==cut.ai)
        const a=remaining.filter(row=>row.x<row.y).length
        const b=remaining.filter(row=>row.x>row.y).length
        assert.deepEqual(cut.remaining,[a,b])
        assert.equal(ahead(cut.remaining),a===b?2:a>b?0:1)
        assert.equal(a+b+cut.removed.length,rows.length)
        for(const [round,title,second] of [['bet','',''],['bet','달빛 / 1',''],['turn','',''],['track','새해 #2',''],['','1','2']]){
          const hash=giftHash(pair,title,4,'',false,second,true,range,cut.id,round)
          assert.ok(hash)
          const link=readGift(hash)
          assert.deepEqual(link,{pair,title,depth:4,order:true,range,omit:cut.id,...round?{round}:{},...second?{second}:{}})
          assert.deepEqual(omitted(make(link.pair),link.range,link.omit).remaining,[a,b])
        }
      }
    }
  }
  assert.ok(count>=80)
})

test('없는 답을 제외하거나 첫 곡과 둘째 곡을 뒤섞은 링크는 거부한다',()=>{
  const key='#tape/1/01~4!near!skip!minus-copilot'
  assert.equal(readGift(key+'!bet').round,'bet')
  assert.equal(readGift(key+'!turn').round,'turn')
  for(const suffix of ['!bet!pick','!pass','!track','!track/%20','!bet!bet','!minus-claude','!turn!pick/x','!bet/$?/']){
    assert.equal(readGift(key+suffix),null)
  }
  for(const hash of [key.replace('!skip',''),key.replace('copilot','abc'),key.replace('~4','~7'),
    key.replace('!minus-copilot','!bet'),key.replace('/01','/14'),key.replace('/1/','/2/')+'!bet/one/two'])
    assert.equal(readGift(hash),null)
  assert.equal(giftHash([0,1],'',4,'',false,'',true,'skip','copilot','track'),'')
  assert.equal(giftHash([0,1],'첫 곡',4,'',true,'',true,'skip','copilot','turn'),'')
  assert.equal(giftHash([0,1],'첫 곡',4,'',false,'둘째',true,'skip','copilot','bet'),'')
})
