import test from 'node:test'
import assert from 'node:assert/strict'
import {replyText,readReplies,replyDraft} from '../public/lib/tripreply.mjs'
import {slate,voteMessage} from '../public/lib/trip.mjs'
import {examples} from '../public/lib/tripweeks.mjs'
import {batchReplies} from '../public/lib/tripcount.mjs'

function ballot(...names) {
  const ids=names.map((_,i)=>'place'+(i+1))
  return {size:names.length,ids,picks:names.map((name,i)=>({id:ids[i],name}))}
}

const found=ballot('제주','울릉도','마우이')
const [a,b,c]=found.ids
const vote='1번 제주에 한 표!'
const both=vote+' 못 가는 곳은 2번 울릉도, 3번 마우이.'

test('제외가 없으면 원래 한 표 그대로 복사하고 한 곳 초대는 참석과 불참만 쓴다',()=>{
  const original=slate(examples[0])
  for (const id of original.ids) {
    const line=voteMessage(original,id)
    assert.equal(replyText(original,id),line)
    assert.deepEqual(readReplies(original,line),{numbers:String(original.ids.indexOf(id)+1),blocked:[]})
  }
  const one=ballot('선유도')
  for (const id of [a,'pass']) {
    assert.equal(replyText(one,id),voteMessage(one,id))
    assert.equal(replyText(one,id,[a]),'')
    assert.equal(readReplies(one,replyText(one,id)),null)
  }
  assert.equal(replyText(one,'other'),'')
  assert.equal(readReplies(one,vote),null)
})

test('못 가는 곳은 한 곳도 마침표로 닫고 여러 곳이면 투표 순서로 보낸다',()=>{
  const reversed=Object.freeze([c,b])
  assert.equal(replyText(found,a,[c]),vote+' 못 가는 곳은 3번 마우이.')
  assert.equal(replyText(found,a,reversed),both)
  assert.deepEqual(readReplies(found,both),{numbers:'1',blocked:[b,c]})
})

test('찬성한 섬, 중복, 알 수 없는 섬과 잘못된 자료형을 조용히 거절한다',()=>{
  for (const blocked of [[a],[b,a],[b,b],['unknown'],[b,undefined],Array(1),null,b,{},new Set([b])]) {
    assert.equal(replyText(found,a,blocked),'')
  }
  for (const id of ['unknown','pass',null,1]) assert.equal(replyText(found,id,[b]),'')
})

test('찬성표는 줄마다 세고 한 명이라도 못 가는 섬은 순서대로 한 번씩만 남긴다',()=>{
  const lines=[replyText(found,a,[c]),replyText(found,b,[a,c]),vote]
  for (const newline of ['\n','\r\n']) {
    const result=readReplies(found,lines.join(newline))
    assert.deepEqual(result,{numbers:'1 2 1',blocked:[a,c]})
    assert.deepEqual(batchReplies(found,[0,2,0],result.numbers).counts,[2,3,0])
  }
  assert.deepEqual(readReplies(found,both+'\n'+replyText(found,b,[a])),{numbers:'1 2',blocked:[a,b,c]})
})

test('답장 미리보기는 제한을 넘거나 틀린 한 줄이 있으면 제외 목록까지 모두 보류한다',()=>{
  const counts=Object.freeze([998,1,0])
  const preview=batchReplies(found,counts,both+'\r\n'+replyText(found,b))
  assert.deepEqual(preview.counts,[999,2,0])
  assert.deepEqual(preview.blocked,[b,c])
  for (const line of [vote,'[보낸 사람] '+vote,'1']) {
    const result=batchReplies(found,counts,both+'\n'+line)
    assert.deepEqual(Object.keys(result),['error'])
    assert.doesNotMatch(result.error,/보낸 사람|못 가는 곳은|한 표!/)
  }
})

test('한 줄짜리 숫자는 별도로 세고 이름이나 시각이 붙은 대화는 일부도 읽지 않는다',()=>{
  for (const plain of ['121','1 2 1']) {
    assert.equal(readReplies(found,plain),null)
    assert.deepEqual(readReplies(found,both+'\n'+plain),{numbers:'1 1 2 1',blocked:[b,c]})
  }
  for (const bad of [null,{},123,[],true,'','[이름] '+vote,'오후 1:20 '+vote,
    vote+' 👍',' '+vote,vote+' ',vote+'\r',vote+'\r'+vote,vote+'\u2028'+vote,vote+'\u200b','\n'+vote,vote+'\n']) {
    assert.equal(readReplies(found,bad),null)
    if (typeof bad==='string') assert.equal(readReplies(found,both+'\n'+bad),null)
  }
})

test('숫자 여러 줄과 못 가는 곳이 있는 답장을 줄마다 확인한다',()=>{
  const reply='2번 울릉도에 한 표! 못 가는 곳은 1번 제주.'
  for (const newline of ['\n','\r\n']) {
    assert.deepEqual(readReplies(found,'1'+newline+'2'),{numbers:'1 2',blocked:[]})
    const mixed=['1',reply,'1'].join(newline)
    assert.deepEqual(readReplies(found,mixed),{numbers:'1 2 1',blocked:[a]})
    assert.deepEqual(batchReplies(found,[0,0,0],mixed).counts,[2,1,0])
    for (const bad of ['',' ','1번','01','0','4','1\t2','1\r2','1번 울릉도에 한 표!']) {
      assert.equal(readReplies(found,['1',reply,bad,'1'].join(newline)),null)
    }
  }
})

test('작성 중인 반쪽 문구는 남기되 완성 전에는 표로 세지 않는다',()=>{
  for (let end=0;end<=both.length;end++) {
    const prefix='2\n'+both.slice(0,end)
    assert.equal(replyDraft(found,prefix),true)
    if (![1,vote.length,both.length].includes(end)) assert.equal(readReplies(found,prefix),null)
  }
  for (const bad of ['1\n보낸 사람','1번 울릉도','1\n[이름] '+vote,vote+' 못 가는 곳은 1번 제주.']) {
    assert.equal(replyDraft(found,bad),false)
  }
})

test('다른 투표, 틀린 번호나 이름, 틀린 순서와 불완전한 문구는 모두 거절한다',()=>{
  const changed=ballot('제주','마우이','울릉도')
  assert.equal(readReplies(changed,both),null)
  for (const bad of ['2번 제주에 한 표!','01번 제주에 한 표!','１번 제주에 한 표!','1번 제주에 한 표.',
    '1번 제주도에 한 표!',vote+vote,...['.','2번 울릉도','2번 울릉도..','2번 울릉도, .','2번 울릉도, ',
      '1번 제주.','4번 울릉도.','2번 마우이.','3번 마우이, 2번 울릉도.','2번 울릉도, 2번 울릉도.',
      '2번 울릉도,3번 마우이.','2번 울릉도. 3번 마우이.'].map(s=>vote+' 못 가는 곳은 '+s)]) {
    assert.equal(readReplies(found,vote+'\r\n'+bad),null)
  }
})

test('표시 이름을 통째로 대조해 군산 선유도와 쉼표, 괄호, 번호가 든 국외 지명을 구분한다',()=>{
  const tricky=ballot('선유도','프라슬린(Praslin)','St. John, U.S.','섬, 3번 St. John, U.S.')
  const text='1번 군산 선유도에 한 표! 못 가는 곳은 2번 프라슬린(Praslin), 3번 St. John, U.S..'
  assert.equal(replyText(tricky,a,[b,c]),text)
  assert.equal(readReplies(tricky,text.replace('군산 ','')),null)
  assert.equal(readReplies(tricky,text.replace('St.','Stx')),null)
  for (const id of tricky.ids) {
    for (let mask=0;mask<16;mask++) {
      const blocked=tricky.ids.filter((key,i)=>key!==id && (mask & (1<<i)))
      const line=replyText(tricky,id,blocked.toReversed())
      assert.deepEqual(readReplies(tricky,line),{numbers:String(tricky.ids.indexOf(id)+1),blocked})
    }
  }
})

test('후보 두 곳부터 열여섯 곳까지 한 자리와 두 자리 번호가 섞인 답장을 그대로 센다',()=>{
  for (let size=2;size<=16;size++) {
    const many=ballot(...Array.from({length:size},(_,i)=>'섬 '+(i+1)))
    const lines=many.ids.map(id=>replyText(many,id,many.ids.filter(key=>key!==id).reverse()))
    const result=readReplies(many,lines.join('\n'))
    assert.deepEqual(result,{numbers:many.ids.map((_,i)=>i+1).join(' '),blocked:many.ids})
    assert.deepEqual(batchReplies(many,Array(size).fill(0),result.numbers).counts,Array(size).fill(1))
    if (size>=10) {
      const text='1\n2\n'+lines[9]+'\n10 '+size
      assert.deepEqual(readReplies(many,text),{numbers:'1 2 10 10 '+size,blocked:many.ids.filter((_,i)=>i!==9)})
      for (const bad of ['01','121','10 0','1 '+(size+1)]) assert.equal(readReplies(many,text+'\n'+bad),null)
    }
  }
})

test('빈 투표, 후보 수 초과, 중복 식별자와 모호한 이름은 받지 않는다',()=>{
  for (const bad of [null,{},ballot(),ballot(...Array(17).fill('제주')),ballot('제주','울릉도\n'+vote),
    {...found,ids:[a,b,b]},{...found,picks:found.picks.toReversed()},{...found,size:2}]) {
    assert.equal(replyText(bad,a),'')
    assert.equal(readReplies(bad,vote),null)
  }
})

test('거대한 붙여넣기를 잘라서 반영하지 않고 집계 범위의 답장은 모두 읽는다',()=>{
  assert.equal(readReplies(found,'x'.repeat(2_000_000)),null)
  assert.equal(readReplies(found,'\n'.repeat(50_000)+vote),null)
  const full=found.ids.flatMap(id=>Array(999).fill(replyText(found,id))).join('\n')
  const result=readReplies(found,full)
  assert.deepEqual(batchReplies(found,[0,0,0],result.numbers).counts,[999,999,999])
  assert.equal(readReplies(found,full+'\n'+vote),null)
})
