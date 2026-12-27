import test from 'node:test'
import assert from 'node:assert/strict'
import {catalog,questionPages} from '../public/lib/catalog.mjs'
import {makeOuting,outingRound,outingLink,brandPair} from '../public/lib/outing.mjs'
import {picnic} from '../public/lib/outingdata.mjs'
import {openingTrack} from '../public/lib/http.mjs'
import {outingData} from '../server/source/outing.mjs'

function example(orders=['ABCD','BCDA','CDAB','ADCB']) {
  return {
    state:'cached',reference:'a'.repeat(20),week:'2026-12-13',version:'7.1',
    services:orders.map((_,i)=>'AI '+(i+1)),
    questions:['cafe','pizza','music'].map(topic=>({
      topic,question:'어디 갈까?',slug:catalog[topic],
      lines:orders.map((order,lane)=>({
        lane,domains:['test.example'],stops:Array.from(order,(name,index)=>({
          rank:index+1,name,id:name.charCodeAt(0).toString(16).padStart(12,'0')
        }))
      }))
    }))
  }
}

test('카페는 네 답에서 함께 3위 0번, 4위 4번이고 각 가게가 앞선 답은 두 개씩이다',()=>{
  const deck=makeOuting(null,'cafe')
  assert.equal(deck.fixed,true)
  assert.equal(deck.week,'2026-12-20')
  assert.deepEqual([deck.totalAnswers,deck.prefix2,deck.rows.length,deck.excluded],[6,5,4,2])
  assert.equal(deck.source,questionPages.cafe)
  assert.deepEqual(deck.pair,['빽다방','더벤티'])
  const r=outingRound(deck,...deck.pair)
  assert.deepEqual([r.total,r.count3,r.count4,r.full4],[4,0,4,4])
  assert.deepEqual(r.solo,[2,2])
  assert.deepEqual(r.rows.map(s=>[s.x,s.y]),[[3,4],[4,3],[3,4],[4,3]])
  assert.equal(r.answer,'없다')
  assert.equal(r.rows[0].ai,'Naver AI Briefing')
})

test('피자에서 4위 미확인을 같은 순위로 채우지 않고 표본을 나눠 센다',()=>{
  const deck=makeOuting(null,'pizza')
  assert.deepEqual([deck.totalAnswers,deck.prefix2,deck.rows.length,deck.excluded],[6,4,3,3])
  assert.deepEqual(deck.pair,['도미노피자','피자헛'])
  const first=outingRound(deck,...deck.pair)
  assert.deepEqual(first.choices,['1번','2번','3번'])
  assert.equal(first.answer,'2번')
  assert.deepEqual(first.rows.map(s=>[s.x,s.y]),[[2,1],[1,3],[1,0]])
  assert.deepEqual([first.count3,first.count4,first.onlyFull3,first.onlyFull4],[2,2,2,2])
  const r=outingRound(deck,'피자헛','노모어피자')
  assert.deepEqual([r.total,r.count3,r.count4,r.full4,r.onlyFull4],[3,0,1,2,1])
  assert.deepEqual(r.rows.map(s=>[s.x,s.y]),[[1,4],[3,0],[0,3]])
  const both=outingRound(deck,'파파존스','도미노피자')
  assert.deepEqual([both.count3,both.count4,both.onlyFull3,both.onlyFull4],[3,3,2,2])
  assert.equal(both.kind,'count')
  assert.equal(both.answer,'3번')
})

test('두 고정판의 모든 짝에서 답은 하나이고 순서를 바꿔도 같은 질문과 답이 나온다',()=>{
  for (const topic of ['cafe','pizza']) {
    const deck=makeOuting(null,topic)
    assert.equal(deck.names.length,4)
    for (const left of deck.names) for (const right of deck.names) {
      const r=outingRound(deck,left,right)
      if (left===right) {assert.equal(r,null);continue}
      const expected=picnic[topic].rows.filter(([,a,b,c])=>
        [a,b,c].includes(left) && [a,b,c].includes(right)).length
      assert.equal(r.count3,expected)
      assert.equal(r.choices.filter(c=>c===r.answer).length,1)
      assert.equal(r.kind,r.solo[0]+r.solo[1]>r.total?'count':'together')
      assert.equal(r.answer,r.kind==='count'?expected+'번':expected?'있다':'없다')
      const swap=outingRound(deck,right,left)
      assert.deepEqual([swap.prompt,swap.choices,swap.answer],[r.prompt,r.choices,r.answer])
      assert.deepEqual(swap.links,r.links.toReversed())
      assert.equal(r.links[0],'https://map.naver.com/p/search/'+encodeURIComponent(left))
    }
    assert.equal(outingRound(deck,deck.names[0],'알 수 없는 곳'),null)
  }
})

test('주간판의 실제 가게와 질문만 사용하며 다음 주에는 다른 답을 낼 수 있다',()=>{
  const week=example(['ABCD','BCDE','CDEA','DEAB'])
  week.questions[0].lines[0].stops[0].name='가게 #1 / 2?'
  const deck=makeOuting(week,'cafe')
  assert.equal(deck.fixed,false)
  assert.equal(deck.week,week.week)
  assert.equal(deck.question,'어디 갈까?')
  const round=outingRound(deck,'가게 #1 / 2?','B')
  assert.equal(round.answer,'있다')
  assert.equal(round.count3,1)
  const url=new URL(round.links[0])
  assert.equal(url.origin,'https://map.naver.com')
  assert.equal(url.search+url.hash,'')
  assert.equal(decodeURIComponent(url.pathname.split('/').at(-1)),'가게 #1 / 2?')
})

test('결번과 중복 이름은 그 자리에서 끊고 유효한 답만 센다',()=>{
  const board=example()
  const rows=board.questions[0].lines
  rows[0].stops[2].rank=4
  rows[1].stops[3].name='C'
  const deck=makeOuting(board,'cafe')
  assert.equal(deck.fixed,false)
  assert.equal(deck.excluded,1)
  assert.deepEqual(deck.rows[0].order,['B','C','D'])
  assert.equal(deck.rows.length,3)
})

test('근거가 부족하거나 잘못된 판이면 날짜가 있는 고정 예시로 바꾼다',()=>{
  for (const board of [null,{},example(['AB','AB','DE','DE']),example(['ABC','ABC','ABC'])]) {
    assert.equal(makeOuting(board,'cafe').fixed,true)
  }
  for (const damage of [
    b=>{b.week='2026-12-14'},b=>{b.week='2026-99-99'},b=>{b.version=null},
    b=>{b.questions[0].slug=catalog.pizza},b=>{b.questions.push(b.questions[0])},
    b=>{b.questions[0].lines[2].lane=0},b=>{b.services[2]=b.services[1]}
  ]) {
    const board=example()
    damage(board)
    assert.equal(makeOuting(board,'cafe').fixed,true)
  }
  assert.equal(makeOuting(null,'music'),null)
})

test('고정 예시 추출은 공개판 검사를 통과한 두 질문의 순서와 출처 정보만 남긴다',()=>{
  const board=example(['AB','ABCDE','ACBD','EDCB'])
  const out=outingData(board)
  assert.deepEqual(Object.keys(out),['week','version','cafe','pizza'])
  assert.equal(out.pizza.totalAnswers,null)
  assert.equal(out.pizza.prefix2,4)
  assert.equal(out.pizza.excluded,1)
  assert.deepEqual(out.cafe.rows[0],['AI 2','A','B','C','D'])
  assert.doesNotMatch(JSON.stringify(out),/test\.example|reference|domains|lane|stops|aaaaaa/)
  board.questions[1].lines[1].stops[3].rank=5
  assert.throws(()=>outingData(board),/Invalid/)
})

test('두 자리와 세 자리에서 각각 빠진 답을 합쳐 세고 전체가 없으면 추정하지 않는다',()=>{
  const board=example(['AB','ABCDE','ACBD','EDCB'])
  board.services.push('AI 5','AI 6')
  for (const q of board.questions) {
    const first=q.lines[1].stops
    q.answers=[...q.lines,4,5].map(line=>typeof line==='number'
      ? {lane:line,domains:[],stops:[first[0],first[line-2]]}
      : line)
  }
  const data=outingData(board)
  for (const topic of ['pizza','cafe']) {
    const day=makeOuting(board,topic)
    assert.equal(day.fixed,false)
    for (const sample of [day,data[topic]]) {
      assert.deepEqual([sample.totalAnswers,sample.prefix2,sample.rows.length,sample.excluded],[6,4,3,3])
    }
    delete board.questions.find(q=>q.topic===topic).answers
    const partial=makeOuting(board,topic)
    assert.deepEqual([partial.totalAnswers,partial.prefix2,partial.rows.length,partial.excluded],[null,4,3,1])
  }
})

test('새 측정에서도 피자는 모든 답에서 겹치는 짝보다 일부에서만 겹치는 횟수 문제를 먼저 낸다',()=>{
  for (const lines of [['ABCD','ABCE','ABDE','ABEC'],['ABCD','AEC','ACB','ACD','BCD']]) {
    const day=makeOuting(example(lines),'pizza')
    assert.equal(day.fixed,false)
    const trial=outingRound(day,...day.pair)
    assert.equal(trial.kind,'count')
    assert.ok(trial.count3>0 && trial.count3<trial.total)
  }
})

test('가게 주소는 현재 3위 안에 들어간 이름만 후보로 연다',()=>{
  const board=example(['ABCD','BCAD','ABED'])
  for (const topic of ['cafe','pizza']) {
    const play=makeOuting(board,topic)
    const item=board.questions.find(q=>q.topic===topic).lines[0].stops
    const [a,b,c,d]=item
    assert.equal(brandPair(play,board,d.id),null)
    assert.equal(brandPair(makeOuting(null,topic),board,a.id),null)
    assert.equal(brandPair(play,board,'bad-id'),null)
    for (const {id,name} of [a,b,c]) {
      assert.deepEqual(outingLink('#'+topic+'/'+id),{topic,id})
      const [first,second]=brandPair(play,board,id)
      assert.equal(first,name)
      assert.notEqual(first,second)
      assert.ok(outingRound(play,first,second))
    }
  }
  for (const hash of ['#cafe/','cafe','#pizza/../../','#home/000000000041','#cafe/000000000041/곡'])
    assert.equal(outingLink(hash),null)
})

test('첫 HTML의 내기 자료는 같은 측정 주와 판본, 같은 주제일 때만 쓴다',()=>{
  const {reference,week,version,services,questions}=example()
  const page={site:'/',week,issue:reference}
  for (const q of questions) {
    const text=JSON.stringify([reference,week,version,services,q])
    assert.deepEqual(openingTrack(text,page,q.topic),{reference,week,version,services,questions:[q]})
    assert.equal(openingTrack(text,page,q.topic==='cafe'?'pizza':'cafe'),null)
    assert.equal(openingTrack(text,{...page,week:'2026-12-20'},q.topic),null)
    assert.equal(openingTrack(text,{...page,issue:'b'.repeat(20)},q.topic),null)
    const gap=structuredClone(q)
    gap.lines[0].stops[0].rank=2
    assert.equal(openingTrack(JSON.stringify([reference,week,version,services,gap]),page,q.topic),null)
  }
})
