import test from 'node:test'
import assert from 'node:assert/strict'
import {batchReplies,counterBook,summary} from '../public/lib/tripcount.mjs'
import {slate} from '../public/lib/trip.mjs'
import {examples} from '../public/lib/tripweeks.mjs'

const found=slate(examples[0])

test('붙여 쓴 번호와 띄어 쓴 번호 모두 새로 더할 표만 미리 보여 준다',()=>{
  const counts=[0,1,0]
  for (const raw of ['121','1 2 1','  12 1  ','1\n2\n1','12\r\n1','1\n2번 몰디브에 한 표!\n1']) {
    const result=batchReplies(found,counts,raw)
    assert.deepEqual(result,{counts:[2,2,0],total:3,line:'제주 2표, 몰디브 1표'})
    assert.match(summary(found,result.counts).line,/공동 1위 제주, 몰디브 2표/)
    assert.deepEqual(counts,[0,1,0])
  }
})

test('채팅, 잘못된 번호와 빈 입력은 일부도 반영하거나 되풀이하지 않는다',()=>{
  const counts=[1,0,1]
  for (const raw of ['1 이름 2','1번','1,2','1.2','1\n\n2','1\t2','1+2','1-2','1０2','102','14','0','1e2','  ','']) {
    const result=batchReplies(found,counts,raw)
    assert.deepEqual(Object.keys(result),['error'])
    assert.doesNotMatch(result.error,/이름|1번|1０2/)
    assert.deepEqual(counts,[1,0,1])
  }
  assert.equal(batchReplies({size:1,picks:[found.picks[0]]},[1,0],'12').counts,undefined)
})

test('여러 줄 중 하나라도 잘못됐거나 한도를 넘으면 표와 제외 표시를 모두 보류한다',()=>{
  const reply='2번 몰디브에 한 표! 못 가는 곳은 1번 제주.'
  const counts=Object.freeze([0,0,0])
  assert.deepEqual(batchReplies(found,counts,'1\n2').counts,[1,1,0])
  const mixed=batchReplies(found,counts,'1\n'+reply+'\n1')
  assert.deepEqual(mixed.counts,[2,1,0])
  assert.deepEqual(mixed.blocked,[found.ids[0]])
  for (const bad of ['1번','4','1\r2','3번 몰디브에 한 표!','[누군가] 2','', '1'.repeat(1_000_000)]) {
    const result=batchReplies(found,counts,'1\n'+reply+'\n'+bad+'\n2')
    assert.deepEqual(Object.keys(result),['error'])
    assert.doesNotMatch(result.error,/누군가|못 가는 곳은|한 표!/)
  }
  assert.match(batchReplies(found,[998,0,0],'1\n'+reply+'\n1').error,/999/)
})

test('두 자리 후보가 있으면 공백으로만 번호를 구분한다',()=>{
  for (const size of [10,12,16]) {
    const many={size,picks:Array.from({length:size},(_,i)=>({name:'섬'+(i+1)}))}
    const counts=many.picks.map(()=>0)
    const valid=batchReplies(many,counts,' 1  10 '+size+' ')
    assert.equal(valid.total,3)
    assert.equal(valid.counts[0],1)
    assert.equal(valid.counts[9],size===10?2:1)
    assert.equal(batchReplies(many,counts,'10').total,1)
    for (const raw of ['121','01 10','1 0 2','1 '+(size+1),'10 11 333','1 00000000002']) {
      assert.match(batchReplies(many,counts,raw).error,/띄어/)
    }
  }
})

test('한 후보라도 999표를 넘으면 전체를 보류하고 나머지 후보는 계속 셀 수 있다',()=>{
  const counts=[998,3,999]
  assert.match(batchReplies(found,counts,'211').error,/999/)
  assert.match(batchReplies(found,counts,'23').error,/999/)
  assert.deepEqual(batchReplies(found,counts,'12').counts,[999,4,999])
  assert.deepEqual(counts,[998,3,999])
})

test('확인 전에는 쓰지 않고 대기 중인 모임 한 건에 숫자만 한 번 저장한다',()=>{
  let cache=null,writes=0
  const book=counterBook(()=>({getItem:()=>cache,setItem:(_,value)=>{cache=value;writes++}}))
  for (let group=1;group<=5;group++) book.put(found,[0,group,0],group)
  for (let group=6;group<=10;group++) book.reserve(found,group)
  const before=writes
  const preview=batchReplies(found,book.get(found,7),'12121')
  assert.equal(writes,before)
  book.put(found,preview.counts,7,true)
  assert.equal(writes,before+1)
  assert.deepEqual(book.get(found,7),[3,2,0])
  assert.equal(book.recent(examples).filter(item=>item.total).length,5)
  assert.equal(book.recent(examples).filter(item=>!item.total).length,4)
  assert.deepEqual(book.get(found,5),[0,5,0])
  assert.doesNotMatch(cache,/12121|제주|몰디브|답장/)
})

test('못 가는 곳을 빼도 원래 순위는 보존하고 남은 후보의 득표만 본다',()=>{
  const votes='1번 제주에 한 표!\n2번 몰디브에 한 표! 못 가는 곳은 1번 제주.\n1번 제주에 한 표!'
  const original=[0,0,0]
  const next=batchReplies(found,original,votes)
  assert.deepEqual(original,[0,0,0])
  assert.deepEqual(next.counts,[2,1,0])
  assert.deepEqual(next.blocked,[found.ids[0]])
  const result=summary(found,next.counts,next.blocked)
  assert.equal(result.raw,'1위 제주 2표')
  assert.equal(result.line,'남은 후보 중 1위 몰디브 1표')
  assert.equal(result.total,3)
  assert.match(result.message,/원래 1위 제주 2표[^]*몰디브 지도/)
  assert.doesNotMatch(result.message,/제주 지도/)
  for (const bad of [votes+'\n1번 몰디브에 한 표!',votes+'\n채팅',votes.replace('1번 제주.','2번 몰디브.')]) {
    assert.deepEqual(Object.keys(batchReplies(found,original,bad)),['error'])
  }
  assert.deepEqual(Object.keys(batchReplies(found,[998,0,0],votes)),['error'])
})

test('남은 후보의 동점과 무득표, 모두 못 가는 경우에 하나를 임의로 뽑지 않는다',()=>{
  const skip=found.ids.slice(0,1)
  const tie=summary(found,[2,1,1],skip)
  assert.equal(tie.leaders.length,2)
  assert.match(tie.line,/공동 1위/)
  const none=summary(found,[3,0,0],skip)
  assert.equal(none.line,'남은 후보는 아직 0표예요.')
  const all=summary(found,[1,2,1],found.ids)
  assert.equal(all.line,'다른 섬을 골라야 해요.')
  for (const item of [all,none,tie]) assert.doesNotMatch(item.message,/https:|지도/)
  for (const item of [all,none]) assert.deepEqual(item.leaders,[])
  assert.equal(summary(found,[0,0,0],skip).message,'')
})

test('같은 후보인 다른 모임에는 제외 표시가 섞이지 않고 답장 문장은 저장하지 않는다',()=>{
  let cache
  const fresh=()=>counterBook(()=>({getItem:()=>cache,setItem:(_,s)=>{cache=s}}))
  const book=fresh()
  book.put(found,[3,2,1],1,true,[found.ids[0],found.ids[2]])
  book.put(found,[3,2,1],2)
  assert.deepEqual(fresh().blocked(found,1),[found.ids[0],found.ids[2]])
  assert.deepEqual(fresh().blocked(found,2),[])
  assert.equal(fresh().recent(examples).find(row=>row.group===1).line,'남은 후보 중 1위 몰디브 2표')
  assert.equal(fresh().recent(examples).find(row=>row.group===2).line,'1위 제주 3표')
  assert.doesNotMatch(cache,/제주|몰디브|한 표|못 가는 곳/)
  book.reserve(found,1)
  assert.deepEqual(fresh().blocked(found,1),[found.ids[0],found.ids[2]])
  book.put(found,[3,2,1],1,true,[])
  assert.deepEqual(fresh().blocked(found,1),[])
  book.put(found,[0,0,0],1)
  assert.ok(!book.has(found,1))
  assert.deepEqual(fresh().get(found,2),[3,2,1])
})
