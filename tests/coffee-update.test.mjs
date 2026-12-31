import test from 'node:test'
import assert from 'node:assert/strict'
import {sample} from '../public/lib/coffeesample.mjs'
import {coffeeWeek} from '../public/lib/meet.mjs'
import {initialBreak,breakHash,coffeeLink} from '../public/lib/roundtrip.mjs'
import {readCoffeeUpdate} from '../public/lib/tripplay.mjs'

const meta={current:coffeeWeek(sample),reference:sample.reference,landing:{kind:'home'}}
const plan={...initialBreak(),minutes:13,speed:60,order:2,spare:3}
const at=Date.parse('2026-12-30T09:00:00+09:00')
function entry(extra={}) {
  return {state:{oneExit:plan.station+'/'+plan.exit,coffeeUpdate:{route:breakHash(plan),to:sample.reference,at,...extra}},
    replaceState(state){this.state=state}}
}

test('갱신은 이 탭의 출구, 분, 주문, 여유와 걸음만 한 번 이어 쓴다',()=>{
  const nav=entry()
  const result=readCoffeeUpdate(meta,false,nav,at+5000)
  assert.deepEqual(result.plan,plan)
  assert.match(result.message,/당산역 4번 출구, 13분/)
  assert.deepEqual(nav.state,{oneExit:plan.station+'/'+plan.exit})
  assert.equal(readCoffeeUpdate(meta,false,nav,at+6000),null)
})

test('초대, 타이머와 겹치거나 시간이 틀린 갱신, 지점이 든 주소는 이어 쓰지 않는다',()=>{
  for (const [extra,skip] of [[{},true],[{route:coffeeLink(plan,176)}],[{route:'#trip/coffee/wait/'}],
    [{route:breakHash(plan)+'x'}],[{to:'unknown'}],[{at:at+1}],[{at:at-120001}]]) {
    const nav=entry(extra)
    assert.equal(readCoffeeUpdate(meta,skip,nav,at),null)
    assert.equal(nav.state.coffeeUpdate,undefined)
  }
  assert.equal(readCoffeeUpdate(meta,false,{get state(){throw Error('disabled')}},at),null)
})

test('새 판을 열기 직전 자료가 달라지면 확인하지 못했다고 알린다',()=>{
  const result=readCoffeeUpdate(meta,false,entry({to:'a'.repeat(20)}),at)
  assert.deepEqual(result.plan,plan)
  assert.match(result.message,/확인하지 못해/)
  const lost=readCoffeeUpdate({...meta,current:{brands:[]}},false,entry(),at)
  assert.match(lost.message,/길을 찾지 못했어요/)
})
