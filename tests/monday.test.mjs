import test from 'node:test'
import assert from 'node:assert/strict'
import { candidates } from '../public/lib/levels.mjs'
import { catalog } from '../public/lib/catalog.mjs'
import { chooseWeek, compareTopThree, weekHTML } from '../server/site/monday.mjs'

function sample(week, order, serviceOrder=[0,1,2]) {
  const services=serviceOrder.map(i=>['Alpha','Beta','Gamma'][i])
  const lines=serviceOrder.map((ai,lane)=>({lane,domains:[],stops:[...order[ai]].map((name,i)=>({
    name,id:String(name.charCodeAt(0)).padStart(12,'0'),rank:i+1
  }))}))
  return {services,week,version:week.endsWith('13')?'7.1':'7.2',reference:(week.endsWith('13')?'a':'c').repeat(20),
    questions:[{topic:'music',slug:catalog.music,question:'오늘 들을 노래는?',lines}]}
}
const past=()=>sample('2026-12-13',['ABCD','ABED','AFDE'],[2,1,0])
const current=()=>sample('2026-12-20',['ACBD','ABED','FADE'])
const choose=(b,a)=>chooseWeek(b,a,candidates(b))

test('같은 세 이름의 순서 변화와 실제 1위 수를 서비스명으로 묶는다',()=>{
  const b=current(),a=past()
  const story=compareTopThree(b,a,'music')
  assert.deepEqual([story.count,story.same,story.reordered,story.changedFirst],[3,3,2,1])
  assert.deepEqual(story.leader,{name:'A',before:3,after:2})
  assert.deepEqual(story.rows.map(r=>r.before.join('')),['ABC','ABE','AFD'])
  assert.deepEqual(story.rows.map(r=>r.after.join('')),['ACB','ABE','FAD'])
  a.questions[0].lines[0].stops[2].rank=4
  assert.equal(compareTopThree(b,a,'music').count,2)
})

test('전주와 앱이 같은 세 줄에서 첫 수만 바꿔 같은 최소 횟수로 끝낸다',()=>{
  const task=choose(current(),past())
  assert.equal(task.level.total,12)
  assert.equal(task.level.par,7)
  assert.equal(task.past.par,7)
  assert.equal(task.past.first,'A')
  assert.equal(task.past.rows[0].stops.map(s=>s.name).join(''),'ABCD')
  assert.equal(task.past.week,'2026-12-13')
  assert.equal(task.level.fastStarts.length,1)
  assert.ok(task.code.match(/^m[1-9]\d*$/))
  const html=weekHTML('/play/',current(),task)
  assert.match(html,/id="monday"/)
  assert.match(html,/2026.12.13/)
  assert.match(html,/2026.12.20/)
  assert.ok(html.includes('href="https://www.genrank.com/ko-kr/q/'+catalog.music+'"'))
  assert.ok(html.includes('음악 앱 원문'))
  assert.match(html,/공통으로 확인한 AI 3곳|AI 3곳/)
  assert.ok(html.includes('href="/play/#p3/'+current().reference+'/'+task.code+'"'))
  assert.equal((html.match(/data-predict=/g)||[]).length,2)
  assert.doesNotMatch(html,/hidden-debug|undefined/)
})

test('상위 세 이름을 확인할 수 없는 AI가 있으면 전체가 동의했다고 쓰지 않는다',()=>{
  const board=current()
  const before=past()
  assert.match(weekHTML('/',board,choose(board,before)),/만장일치에서 2곳으로/)
  for (const partial of [board,before]) {
    partial.services.push('Delta')
    const html=weekHTML('/',board,choose(board,before))
    assert.ok(html.includes('비교한 3곳 중 A 1위, 3곳에서 2곳으로'))
    assert.doesNotMatch(html,/만장일치/)
    partial.services.pop()
  }
})

test('다른 주나 버전, 질문 또는 식별자를 같다고 하지 않고 현재 자료로만 낸다',()=>{
  for (const mutate of [
    a=>{a.week='2026-12-06'},a=>{a.version='6.2'},a=>{a.questions[0].question+='?'},
    a=>{a.questions[0].slug='unrelated'},a=>{a.services[0]='New'},
    a=>{a.questions[0].lines[0].stops[0].id='different'},
    a=>{a.questions[0].lines[0].stops[3].rank=5}
  ]) {
    const a=past()
    mutate(a)
    const task=choose(current(),a)
    assert.ok(task)
    assert.equal(task.past,null)
    assert.doesNotMatch(weekHTML('/',current(),task),/2026.12.13/)
  }
  assert.equal(choose(current(),null).past,null)
  assert.equal(chooseWeek(current(),past(),[]),null)
  assert.equal(weekHTML('/',current(),null),'')
})

test('대결 중인 두 판의 답을 미리 보여 주지 않는다',()=>{
  const b=current(),p=candidates(b)
  const only=p.find(x=>x.total===12)
  assert.equal(chooseWeek(b,past(),[only],{boards:[only]}),null)
  assert.equal(chooseWeek(b,past(),[{...only,gap:0}]),null)
})
