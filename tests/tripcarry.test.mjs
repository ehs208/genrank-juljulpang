import test from 'node:test'
import {createHash} from 'node:crypto'
import {inviteQR} from '../public/lib/inviteqr.mjs'
import assert from 'node:assert/strict'
import {examples,islandTag} from '../public/lib/tripweeks.mjs'
import {
  catalogue,cleanSlate,draft,editBallot,followUp,filterChoice,inviteHash,limitBallot,nextChoice,
  readDraft,readInvite,singleSlot,slate,together,travelFork,weeklyLead,withPin
} from '../public/lib/trip.mjs'
import {ballotDates,roadNote,weekNote} from '../public/lib/tripplay.mjs'
import {copyReply,repeatedText} from '../public/lib/tripreply.mjs'
import {pollCode,sharedInvite} from '../public/lib/trip.mjs'
import {batchReplies,counterBook,retryPlan,roadExample,changedNumbers,summary,repeatCheck} from '../public/lib/tripcount.mjs'
import {offerRoads} from '../public/lib/crossing.mjs'
import {tripView} from '../public/lib/tripview.mjs'

const [week20,week13]=examples
const ids=new Map(examples.flatMap(w=>catalogue(w).map(p=>[p.name,p.id])))
ids.set('로포텐 제도','96c8ae976b43')
const id=name=>ids.get(name)
const geoje=id('거제도'),ganghwa=id('강화도'),seonjae=id('선재도')
// Keep the road ranks from December 27 and only a few other names.
// This smaller fixture has its own reference and cannot open a live link.
const rows=[
  ['제주',null,'오키나와',null,'발리'],['울릉도','거제도'],
  [null,null,null,'로포텐 제도'],['마우이','발리'],
  ['소매물도','제주','거제도',null,'청산도','선재도'],
  ['강화도',null,'선유도','울릉도','우도']
].map((items,i)=>({service:week20.rows[i].service,
  stops:items.flatMap((name,j)=>name?[{name,id:id(name),rank:j+1}]:[])}))
const week27={week:'2026-12-27',version:'7.3',question:week20.question,rows}
week27.reference=islandTag(week27.week,week27.version,week27.question,rows)
const weeks=[week27,...examples]
const car=(week,changes={})=>slate(week,{...cleanSlate(),local:true,drive:true,...changes})
const move=(from,week)=>slate(week,nextChoice(week,from.choice))
const reopen=found=>readDraft(draft(found),weeks)

test('거제도 고정과 제외는 12/20에는 이 기기에만 남고 12/27에는 같은 번호와 주소로 돌아온다',()=>{
  const common=car(week20)
  for (const pin of [true,false]) {
    const first=car(week27,pin?{pin:geoje}:{skip:[geoje]})
    const label=pin?'거제도 고정':'거제도 제외'
    assert.deepEqual(first.ids,pin?[geoje,ganghwa]:[ganghwa,seonjae])
    let current=first
    for (let pass=0;pass<3;pass++) {
      const old=move(current,week20)
      assert.equal(inviteHash(old),inviteHash(common))
      assert.deepEqual(old.choice.away,pin?{pin:geoje,skip:[]}:{pin:'',skip:[geoje]})
      assert.equal(old.choice.paused,undefined)
      assert.equal(Boolean(singleSlot(old)?.choices.length),!pin)
      const note=weekNote(current.choice,old,weeks)
      assert.ok(note.includes('12/20') && note.includes(label) && note.includes('보관'))
      assert.equal(readInvite(draft(old),weeks),null)
      assert.deepEqual(readInvite(inviteHash(old),weeks).choice,common.choice)
      assert.deepEqual(reopen(old).choice,old.choice)
      const next=move(reopen(old),week27)
      const back=weekNote(old.choice,next,weeks)
      assert.ok(back.includes('12/27') && back.includes(label) && back.includes('다시 적용'))
      assert.deepEqual(next.choice,first.choice)
      assert.equal(inviteHash(next),inviteHash(first))
      assert.deepEqual(next.ids,first.ids)
      current=reopen(next)
    }
  }
})

test('거제도 하나는 3위 안에서 두 답, 강화도까지 넣은 투표는 세 답을 담는다',()=>{
  const pinned=car(week27,{pin:geoje})
  assert.match(roadNote(pinned),/3위 안에 거제도가 나온 답은 2개.*후보 2곳.*AI 답 6개 중 3개/)
  const ordinary=car(week27)
  assert.match(roadNote(ordinary),/강화도 대신 군산 선유도.*3위 안에서 같은 AI 답 3개/)
  const slot=singleSlot(ordinary)
  const swap=editBallot(ordinary,withPin(ordinary.choice,slot.choices[0].id))
  assert.deepEqual(swap.ids,[geoje,id('선유도')])
  assert.equal(swap.depth,ordinary.depth)
  assert.deepEqual(swap.trace.map(r=>r.service),ordinary.trace.map(r=>r.service))
})

test('새 고정, 고정 해제와 처음부터는 보관 중인 고정을 되살리지 않는다',()=>{
  const old=move(car(week27,{pin:geoje}),week20)
  const updated=editBallot(old,withPin(old.choice,ganghwa))
  assert.equal(updated.choice.away,undefined)
  assert.equal(move(reopen(updated),week27).choice.pin,ganghwa)
  const unpinned=editBallot(updated,withPin(updated.choice,''))
  assert.equal(move(reopen(unpinned),week27).choice.pin,'')
  assert.deepEqual(withPin(old.choice,''),car(week20).choice)
  const reset=editBallot(old,cleanSlate())
  assert.deepEqual(move(reset,week27).choice,cleanSlate())
  const excluded=move(car(week27,{skip:[geoje]}),week20)
  const swapped=editBallot(excluded,withPin(excluded.choice,id('선유도')))
  assert.deepEqual(move(reopen(swapped),week27).choice.skip,[geoje])
  assert.deepEqual(move(editBallot(excluded,cleanSlate()),week27).choice,cleanSlate())
})

test('국내만으로 숨긴 섬과 날짜에 없는 섬을 분리해 보관하고 양쪽을 독립적으로 복구한다',()=>{
  const pin=id('프라슬린(Praslin)'),bali=id('발리'),jeju=id('제주')
  const start=slate(week20,{local:false,pin,skip:[bali,ganghwa,jeju]})
  const local=editBallot(start,filterChoice(start,true))
  assert.match(draft(local),/^local:/)
  const away=reopen(move(local,week13))
  assert.deepEqual(away.choice.away,{pin,skip:[ganghwa]})
  assert.deepEqual(away.choice.paused,{pin:'',skip:[bali]})
  assert.deepEqual(away.choice.skip,[jeju])
  const abroad=editBallot(away,filterChoice(away,false))
  assert.equal(abroad.choice.paused,undefined)
  assert.deepEqual(abroad.choice.away,away.choice.away)
  assert.equal(inviteHash(move(reopen(abroad),week20)),inviteHash(start))
  const returned=move(away,week20)
  assert.equal(draft(returned),draft(local))
  assert.match(weekNote(away.choice,returned,weeks),/국내만.*프라슬린.*고정.*계속 보관/)
  assert.equal(inviteHash(editBallot(returned,filterChoice(returned,false))),inviteHash(start))
  const changed=editBallot(away,withPin(away.choice,id('울릉도')))
  assert.deepEqual(changed.choice.away,{pin:'',skip:[ganghwa]})
  assert.deepEqual(changed.choice.paused,{pin:'',skip:[bali]})
  assert.equal(move(reopen(changed),week20).choice.pin,id('울릉도'))
})

test('국내만에서 차로 갈 섬으로 바꿔도 보류한 고정은 새 고정을 고를 때만 풀린다',()=>{
  const pin=id('발리'),skip=[id('오키나와')]
  const all=slate(week20,{...cleanSlate(),pin,skip})
  const local=filterChoice(all,true)
  const roads=slate(week20,{...local,drive:true})
  assert.deepEqual(reopen(roads).choice.paused,{pin,skip})
  assert.equal(inviteHash(roads),inviteHash(car(week20)))
  assert.equal(singleSlot(roads),null)
  const next=editBallot(roads,withPin(roads.choice,seonjae))
  assert.deepEqual(reopen(next).choice.paused,{pin:'',skip})
  assert.equal(move(reopen(next),week27).choice.pin,seonjae)
})

test('직접 고른 명단은 이전 저장 형식을 유지하고 아무것도 남지 않는 날짜에는 조건을 풀지 않는다',()=>{
  const selected=limitBallot(car(week27,{pin:geoje}),[geoje,ganghwa])
  const old=move(selected,week20)
  assert.match(draft(old),/^only:/)
  assert.deepEqual(old.choice.away,{pin:geoje,skip:[]})
  assert.deepEqual(old.ids,[ganghwa])
  assert.equal(inviteHash(move(reopen(old),week27)),inviteHash(selected))
  assert.equal(move(car(week27,{skip:[geoje]}),week13),null)
  const lone={...week27,rows:[{service:'A',stops:week27.rows[1].stops.filter(s=>s.id===geoje)}]}
  for (const local of [true,false]) {
    const old=slate(week27,{local,pin:'',skip:[geoje]})
    assert.equal(nextChoice(lone,old.choice),null)
    const away=move(old,week20)
    assert.equal(away.choice.away.skip[0],geoje)
    assert.match(tripView({current:week27,previous:week20,labels:[],root:'/'},away),/data-tr-reset/)
  }
})

test('보관 중인 조건이 있으면 우회해서 두 주의 기본 투표로 바꾸지 않는다',()=>{
  const start=slate(week27,{...cleanSlate(),pin:id('로포텐 제도')})
  const away=move(start,week20)
  assert.equal(weeklyLead(away,weeks),null)
  assert.equal(together(away,slate(week13)),null)
  assert.doesNotMatch(tripView({current:week27,previous:week20,labels:[],root:'/'},away),/data-tr-(?:join|both)/)
  assert.ok(together(editBallot(away,cleanSlate()),slate(week13)))
})

test('같은 주의 같은 번호라도 보관 조건과 집계는 모임마다 구별하고 두 주를 열 때 두 날짜를 알린다',()=>{
  let value
  const storage=()=>({getItem:()=>value,setItem:(_,v)=>{value=v}})
  const book=counterBook(storage)
  const a=move(car(week27,{pin:geoje}),week20),b=move(car(week27,{skip:[geoje]}),week20)
  assert.equal(inviteHash(a),inviteHash(b))
  assert.notEqual(draft(a),draft(b))
  book.put(a,[1,2],1)
  book.put(b,[2,1],2)
  const again=counterBook(storage)
  assert.equal(again.latestGroup(a),1)
  assert.equal(again.latestGroup(b),2)
  assert.deepEqual(again.recent(weeks).map(r=>[move(r.found,week27).ids,r.counts]),
    [[[ganghwa,seonjae],[2,1]],[[geoje,ganghwa],[1,2]]])
  assert.doesNotMatch(value,/거제도|강화도|선재도|답장/)
  assert.equal(ballotDates(a),'12/20')
  assert.equal(ballotDates(together(slate(week20),slate(week13))),'12/13, 12/20')
})

test('손상된 보관 기록으로 현재 투표를 덮어쓰지 않고 지난 날짜가 만료되면 확인할 수 있는 조건만 남긴다',()=>{
  const old=move(car(week27,{pin:geoje}),week20)
  const hash=inviteHash(old)
  for (const data of [null,{},[],[hash,'',[]],[hash,1,[]],[hash,geoje,{}],
    [hash,geoje,[geoje]],[hash,'',[geoje,geoje]],[hash,ganghwa,[]],[hash,'',[seonjae]],
    [inviteHash(car(week20,{pin:ganghwa})),geoje,[]],[hash,geoje,[],true]]) {
    assert.equal(readDraft('away:'+JSON.stringify(data),weeks),null)
  }
  assert.equal(readDraft('away:bad',weeks),null)
  assert.equal(readDraft('away:'+'x'.repeat(8192),weeks),null)
  assert.equal(readDraft(draft(old),[week27]),null)
  assert.deepEqual(readDraft(draft(old),[week20]).choice,car(week20).choice)
})

test('친구가 거절한 섬을 지난주 조건과 합치되 표와 고정은 원본에 둔다',()=>{
  const original=car(week20,{pin:ganghwa})
  const copy=draft(original)
  const next=followUp(original,[ganghwa],week27)
  assert.equal(draft(original),copy)
  assert.equal(original.choice.pin,ganghwa)
  assert.equal(next.choice.drive,true)
  assert.equal(next.choice.pin,'')
  assert.ok(next.choice.skip.includes(ganghwa))
  assert.ok(!next.ids.includes(ganghwa))
  assert.deepEqual(readInvite(inviteHash(next),weeks).ids,next.ids)
  assert.ok(!move(next,week20).active.some(s=>s.id===ganghwa))
  assert.equal(followUp(original,[geoje]),null)
  assert.equal(followUp(original,[]),null)
  assert.equal(followUp(original,[ganghwa],week20,ganghwa),null)
})

test('남은 1위는 새 투표에 고정하고 못 가는 섬을 빼도 직접 고른 지역을 벗어나지 않는다',()=>{
  const original=limitBallot(slate(week20),[ganghwa,seonjae,id('교동도')])
  const counts=[2,1]
  const plan=retryPlan(original,counts,[ganghwa])
  assert.deepEqual(original.ids,[ganghwa,seonjae])
  assert.deepEqual(counts,[2,1])
  assert.equal(plan.next.choice.pin,seonjae)
  assert.deepEqual(plan.next.ids,[seonjae,id('교동도')])
  assert.deepEqual(plan.extra.map(a=>a.name),['교동도'])
  assert.equal(plan.via.name,'교동도')
  assert.deepEqual(plan.bypass.ids,[seonjae])
  assert.deepEqual(plan.bypass.choice.only,[seonjae])
  assert.deepEqual(readInvite(inviteHash(plan.bypass),weeks).ids,[seonjae])
  assert.equal(sharedInvite(plan.bypass,1),inviteHash(plan.bypass))
  assert.equal(readInvite(inviteHash(plan.bypass)+'~0123456',weeks),null)
  const wider=retryPlan(car(week20),counts,[ganghwa])
  assert.deepEqual(wider.bypass.ids.sort(),[id('선유도'),seonjae].sort())
  assert.equal(wider.bypass.choice.pin,seonjae)
  assert.equal(retryPlan(original,[1,2],[seonjae]).bypass,null)
  assert.deepEqual(readInvite(inviteHash(plan.next),weeks).ids,plan.next.ids)
  const pair=limitBallot(original,[ganghwa,seonjae])
  assert.equal(followUp(pair,pair.ids),null)
  const only=followUp(pair,[ganghwa])
  assert.deepEqual(only.ids,[seonjae])
  assert.deepEqual(readDraft(draft(only),weeks).ids,[seonjae])
})

test('두 주에 걸친 답장이나 동점에서 1위를 임의로 고정하지 않는다',()=>{
  const original=together(slate(week20),slate(week13))
  const removed=original.ids.slice(-1)
  const plan=retryPlan(original,original.ids.map(()=>1),removed)
  assert.equal(plan.winner,null)
  assert.equal(plan.next.choice.pin,'')
  assert.ok(!plan.next.ids.includes(removed[0]))
  assert.deepEqual(readInvite(inviteHash(plan.next),weeks).ids,plan.next.ids)
  assert.equal(followUp(original,removed,week27),null)
  assert.equal(retryPlan(original,original.ids.map(()=>0),removed).winner,null)
})

test('고정한 섬이 없는 주에는 도로 조건을 켤 수 있고 돌아오면 그 섬을 다시 고정한다',()=>{
  const pin=slate(week27,{...cleanSlate(),pin:geoje})
  const prior=move(pin,week20)
  assert.equal(prior.choice.away.pin,geoje)
  assert.equal(offerRoads(prior),true)
  const driven=car(week20,{away:prior.choice.away})
  assert.equal(move(reopen(driven),week27).choice.pin,geoje)
  assert.equal(offerRoads(slate(week27,{...cleanSlate(),pin:id('제주')})),false)
})

test('답장 끝의 표시는 공개 초대와 이 기기 모임에 맞아야 하며 이전 링크와 숫자도 읽는다',()=>{
  const found=limitBallot(slate(week20),[ganghwa,seonjae,id('교동도')])
  const old=inviteHash(found)
  const link=sharedInvite(found,1)
  const code=pollCode(found,1)
  assert.match(code,/^[0-9A-Z]{7}$/)
  assert.equal(link,old+'~'+code)
  assert.notEqual(link,sharedInvite(found,2))
  const one=copyReply(readInvite(link,weeks),seonjae,[ganghwa])
  const plain=copyReply(readInvite(old,weeks),seonjae,[ganghwa])
  assert.equal(one,plain+' ['+code+']')
  assert.equal(plain,'2번 선재도에 한 표! 못 가는 곳은 1번 강화도.')
  const count=(value,group=1)=>batchReplies(found,[0,0],value,group)
  assert.deepEqual(count(one).counts,[0,1])
  assert.deepEqual(count(one).blocked,[ganghwa])
  assert.deepEqual(count('1\r\n'+one+'\r\n1').counts,[2,1])
  assert.deepEqual(count(plain,2).counts,[0,1])
  assert.match(count('1\n'+one,2).error,/다른 투표나 모임/)
  const other=limitBallot(slate(week20),[ganghwa,seonjae])
  assert.deepEqual(other.ids,found.ids)
  assert.match(batchReplies(other,[0,0],one).error,/다른 투표나 모임/)
  for (const bad of [one+'!',one.slice(0,-1),'2 ['+code+']',one+' ['+code+']']) assert.ok(!count(bad).counts)
  for (const bad of [link+'0',old+'~',old+'~000',old+'~abcd123',link+'~'+code]) assert.equal(readInvite(bad,weeks),null)
  assert.ok(repeatedText(one+'\r\n1\r\n'+one))
  assert.ok(!repeatedText('1\n1\n1'))
  assert.equal(pollCode(found,0),'')
})

test('찬성표가 없는 답장도 표시만 모아 보관하고 새 투표에는 다른 표시를 붙인다',()=>{
  const found=limitBallot(slate(week20),[ganghwa,seonjae,id('교동도')])
  const items=new Map()
  const store=()=>({getItem:k=>items.get(k),setItem:(k,v)=>items.set(k,v),removeItem:k=>items.delete(k)})
  const book=counterBook(store)
  const tag=book.labelNumber(found,1,547)
  assert.equal(tag,547)
  assert.equal(book.labelNumber(found,1,121),547)
  assert.equal(items.size,0)
  const group=book.reserve(found)
  assert.equal(group,1)
  const copy=counterBook(store)
  assert.equal(copy.labelNumber(found,1),tag)
  const code=pollCode(found,tag)
  const reply=copyReply(readInvite(sharedInvite(found,tag),weeks),'none')
  assert.equal(reply,'전부 어려워. 다른 섬은 어때? 1번 강화도, 2번 선재도. ['+code+']')
  const counted=batchReplies(found,[0,0],reply,tag)
  assert.equal(counted.total,0)
  assert.deepEqual(counted.counts,[0,0])
  assert.deepEqual(counted.blocked,[ganghwa,seonjae])
  assert.ok(repeatedText(reply+'\n'+reply))
  const decline=summary(found,counted.counts,counted.blocked)
  assert.deepEqual(decline.leaders,[])
  assert.match(decline.message,/찬성표는 아직 없어요/)
  for (const bad of [reply.replace('강화도','제주'),reply.replace(' 2번 선재도',''),reply.slice(0,-1)]) {
    assert.ok(!batchReplies(found,[0,0],bad,tag).counts)
  }
  const mixed=batchReplies(found,[0,0],'1\n'+reply,tag)
  assert.deepEqual(mixed.counts,[1,0])
  assert.deepEqual(summary(found,mixed.counts,mixed.blocked).leaders,[])
  copy.put(found,counted.counts,group,true,counted.blocked)
  assert.deepEqual(counterBook(store).blocked(found,group),found.ids)
  assert.ok(book.recent(weeks)[0].marked)
  assert.doesNotMatch(JSON.stringify([...items]),/전부 어려워|강화도|선재도/)
  book.put(found,[0,0],group)
  assert.equal(items.size,0)
  assert.equal(book.labelNumber(found,1,452),452)
  assert.match(batchReplies(found,[0,0],reply,452).error,/다른 투표나 모임/)
  const next=retryPlan(found,[2,1],[ganghwa]).next
  const prior=[{found,marked:true}]
  assert.ok(next.ids.includes(seonjae))
  assert.equal(changedNumbers(next,prior,'1 2\n1'),next.picks.flatMap((s,i)=>found.ids[i]===s.id?[]:[(i+1)+'번 '+s.name]).join(', '))
  assert.equal(changedNumbers(next,prior,copyReply(next,next.ids[0])),'')
  assert.equal(changedNumbers(next,[{found}], '1'),'')
})

test('받은 두 투표를 읽어 확인한 QR 행렬에 맞춘다. 너무 긴 주소는 자르지 않는다',()=>{
  // Version 8 M with these masks matched an independent encoder.
  // Both matrices also decoded to the same URL at three sizes.
  const root='https://juljulpang.pages.dev/#trip/'
  for (const [path,expected] of [
    ['2026122003d3c79c0449/i/-/67j/6j~07MEICH','4c6648daa1d92b38a991a722478eaa4e503218f7b0f9aa232ac973676ca15a9c'],
    ['both/2026122003d3c79c0449/2026121303d92c05a4c7/0cr3','a0224cfde9e907ee439e77ff35587dd0eaad999f82ed22fecb1fd78707158896']
  ]) {
    const matrix=inviteQR(root+path)
    assert.equal(matrix.length,49)
    assert.ok(matrix.every(row=>row.length===49))
    assert.equal(createHash('sha256').update(Buffer.from(matrix.flat())).digest('hex'),expected)
  }
  assert.ok(inviteQR(root.padEnd(152,'v')))
  for(const value of [null,false,root+'제주',root.padEnd(153,'v'),root+'a\n',root+'a?a=b',root+'a b']) {
    assert.equal(inviteQR(value),null)
  }
})

test('같은 후보를 두 탭에서 각각 미리 보고 보내도 처음 보인 링크로 답장을 센다',()=>{
  const found=slate(week20)
  const items=new Map()
  const store=()=>({getItem:k=>items.get(k),setItem:(k,v)=>items.set(k,v),removeItem:k=>items.delete(k)})
  const a=counterBook(store),b=counterBook(store)
  const first=a.labelNumber(found,1,411)
  const second=b.labelNumber(found,1,422)
  const link=sharedInvite(found,second)
  assert.notEqual(link,sharedInvite(found,first))
  assert.equal(items.size,0)
  assert.equal(a.reserve(found),1)
  assert.equal(b.labelNumber(found,1),first)
  assert.equal(b.labelNumber(found,b.nextGroup(found)),second)
  assert.equal(b.reserve(found),2)
  const saved=counterBook(store)
  assert.equal(sharedInvite(found,saved.labelNumber(found,2)),link)
  const reply=copyReply(readInvite(link,weeks),found.ids[1])
  const counts=saved.get(found,2)
  assert.ok(batchReplies(found,counts,reply,first).error)
  assert.equal(repeatCheck(reply,counts),'')
  const batch=batchReplies(found,counts,reply,second)
  assert.equal(batch.total,1)
  assert.match(repeatCheck(reply,batch.counts),/2번에 이미 표가/)
  assert.match(repeatCheck('1\n'+reply,batch.counts),/2번에 이미 표가/)
  assert.match(repeatCheck(reply+'\n'+reply,counts),/서로 다른 친구/)
  assert.equal(repeatCheck('2 2',batch.counts),'')
  assert.equal(repeatCheck(copyReply(found,found.ids[0]),batch.counts),'')
  assert.doesNotMatch(JSON.stringify([...items]),/한 표/)
})

test('두 답에 공통으로 나온 섬으로 줄이거나 친구 후보까지 남겨 링크로 보낸다',()=>{
  const initial=slate(week27)
  const {omitted,friend,shared,overlaps,keep,short}=travelFork(initial)
  assert.deepEqual([omitted.name,friend.name,shared.name],['제주','마우이','발리'])
  assert.deepEqual(overlaps.map(o=>o.rank),[5,2])
  assert.equal(short.size,4)
  assert.equal(keep.size,5)
  assert.ok(keep.ids.includes(friend.id) && !short.ids.includes(friend.id))
  assert.ok(short.ids.includes(shared.id) && !keep.ids.includes(shared.id))
  for (const chosen of [short,keep]) {
    assert.equal(chosen.rows.length,initial.rows.length)
    assert.ok(chosen.rows.every(row=>row.stops.some(s=>chosen.ids.includes(s.id) && s.rank<=chosen.depth)))
    assert.ok(!chosen.ids.includes(omitted.id))
    assert.deepEqual(readInvite(inviteHash(chosen),weeks).ids,chosen.ids)
    assert.equal(travelFork(chosen),null)
  }
  assert.notEqual(pollCode(short,1),pollCode(keep,1))
  assert.deepEqual(initial.choice,cleanSlate())
})

test('날짜나 여행 조건에 맞지 않는 선택지를 만들어 내지 않는다',()=>{
  for (const found of [slate(week20),slate(week13),car(week27),slate(week27,{...cleanSlate(),pin:geoje})])
    assert.equal(travelFork(found),null)
  const sparse={...week27,rows:rows.map(row=>({...row,stops:row.stops.slice(0,1)}))}
  assert.equal(travelFork(slate(sparse)),null)
})

test('연습용 2대 1에서 거제도를 빼면 실제 재투표와 같은 강화도와 선재도가 남는다',()=>{
  const home=slate(week27),roads=car(week27)
  const example=roadExample(home)
  assert.deepEqual([example.first.name,example.second.name,example.alt.name],['거제도','강화도','선재도'])
  assert.deepEqual([example.before,example.after,example.service],[3,6,'Google AI Overviews'])
  assert.deepEqual(example.lost.map(row=>row.service),['Naver AI Briefing'])
  assert.deepEqual(example.next.ids,[ganghwa,seonjae])
  assert.equal(example.next.choice.pin,ganghwa)
  assert.equal(example.next.rows.length,2)
  assert.deepEqual(example.next,retryPlan(roads,[2,1],[geoje]).next)
  assert.equal(roadExample(example.next),null)
  assert.equal(roadExample(slate(week20)),null)
  assert.deepEqual(roadExample(car(week27)),example)
  assert.deepEqual(home.choice,cleanSlate())
})

test('공동 1위를 빼기 전에 알려 주고 그 섬을 고정한 투표도 따로 만든다',()=>{
  const poll=slate(week27)
  const counts=[2,1,1,1]
  const [jeju,,maui]=poll.ids
  const plan=retryPlan(poll,counts,[jeju])
  assert.deepEqual(plan.tied.map(p=>p.id),[maui])
  assert.deepEqual(plan.dropped.map(p=>p.id),[maui])
  assert.equal(plan.next.size,4)
  assert.equal(plan.choices.length,1)
  const alternative=plan.choices[0]
  assert.equal(alternative.place.id,maui)
  assert.equal(alternative.poll.choice.pin,maui)
  assert.equal(alternative.poll.size,5)
  assert.deepEqual(alternative.lost,[])
  assert.deepEqual(readInvite(inviteHash(alternative.poll),weeks).ids,alternative.poll.ids)
  assert.ok(!alternative.poll.ids.includes(jeju))
  assert.deepEqual(counts,[2,1,1,1])
  assert.deepEqual(retryPlan(poll,[2,1,2,1],[jeju]).choices,[])
  assert.deepEqual(retryPlan(poll,counts,[jeju,maui]).tied,[])
})
