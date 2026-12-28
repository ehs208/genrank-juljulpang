import test from 'node:test'
import assert from 'node:assert/strict'
import {alignWeeks} from '../public/lib/beat.mjs'
import {weekInvitation,weeklyProof} from '../public/lib/beatview.mjs'
import {questionPages} from '../public/lib/catalog.mjs'
import {crossings} from '../public/lib/ranks.mjs'
import {fixed,orderGame} from '../public/lib/tape.mjs'
import {opener,orderPanel} from '../public/lib/tapeview.mjs'

const side=last=>({...fixed,weekly:true,first:last,last,rows:fixed.rows.filter(row=>row.week===last)})
const past=side('2026-12-13'), live=side('2026-12-20')
// 한 답의 3위가 여섯 앱 밖이면 동반 횟수가 달라지는 짝이 둘 생긴다.
live.rows[0]={...live.rows[0],ranks:live.rows[0].ranks.map(rank=>rank===3?0:rank)}
const weeks=alignWeeks(live,past)
const model={side:live,weeks,beats:true,pair:[0,1],depth:3}

function checkWeeks(html) {
  const visible=html.replace(/<details[\s\S]*?<\/details>/g,'')
  assert.match(visible,/측정 주 2026-12-13 v7\.1 \/ 2026-12-20 v7\.2/)
  assert.ok(visible.includes(`href="${questionPages.music}"`))
  assert.match(visible,/출처: GenRank\.com 최신 원문/)
  assert.equal(html.match(/<a /g)?.length,1)
}

test('두 주 요약은 9주 모음에서도 비교한 두 날짜와 음악 질문을 함께 보여 준다',()=>{
  for(const current of [fixed,live]) {
    const html=weekInvitation({...model,side:current})
    assert.match(html,/13쌍/)
    checkWeeks(html)
  }
  assert.equal(weekInvitation({...model,beats:false}),'')
  assert.equal(weekInvitation({...model,gift:{}}),'')
})

test('두 주의 순위 표를 접거나 비교할 답이 없어도 날짜와 출처가 남는다',()=>{
  const proof=weeklyProof(model)
  assert.match(proof,/<details>/)
  checkWeeks(proof)
  const short={...weeks,rows:weeks.rows.filter(([a,b])=>Math.min(a.length,b.length)<6)}
  const empty=weeklyProof({...model,depth:6,weeks:short})
  assert.match(empty,/읽힌 AI가 없어요/)
  checkWeeks(empty)
  assert.equal(weeklyProof({...model,side:fixed}),'')
})

test('집계 방법의 답변 수에는 선택한 측정 기간과 음악 질문이 붙는다',()=>{
  for(const current of [fixed,live]) {
    const html=opener({side:current,saved:new Map(),pair:model.pair})
    const method=html.match(/<details class="tp-method">[\s\S]*?<\/details>/)[0]
    assert.ok(method.includes('측정 주 '+current.first))
    assert.ok(method.includes(`href="${questionPages.music}"`))
    assert.match(method,/최신 원문/)
  }
})

test('측정 방식별 비교와 AI 한 곳을 뺀 결과에서 9주 자료의 질문을 열 수 있다',()=>{
  const {pair}=model
  const stats=crossings(fixed.rows,pair), order=orderGame(fixed,pair,stats)
  for(const range of ['skip','all']) {
    const html=orderPanel({side:fixed,pair,stats,order,range})
    const details=html.match(/<details class="tp-order-method">[\s\S]*?<\/details>/)[0]
    assert.match(details,/tp-omission[\s\S]*측정 주 2026-10-25 ~ 12\.20/)
    assert.ok(details.includes(`href="${questionPages.music}"`))
  }
})
