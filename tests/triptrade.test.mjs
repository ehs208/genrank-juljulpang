import test from 'node:test'
import assert from 'node:assert/strict'
import {examples} from '../public/lib/tripweeks.mjs'
import {tradeExample} from '../public/lib/contrast.mjs'
import {cleanSlate,slate,together,limitBallot,voteMessage,pollMessage,inviteHash,readInvite} from '../public/lib/trip.mjs'
import {batchReplies,summary} from '../public/lib/tripcount.mjs'
import {tradeNote,editions,evidence} from '../public/lib/tripevidence.mjs'
import {tripView} from '../public/lib/tripview.mjs'
import {questionPages} from '../public/lib/catalog.mjs'

const [current,prior]=examples.map(w=>slate(w))
test('많이 나온 섬과 한 자리만 바꿔 얻은 추천을 같은 순위에서 직접 센다',()=>{
  for (const f of [current,prior]) {
    const trade=tradeExample(f)
    const ids=f.ids.filter(id=>id!==trade.added.id)
    const covered=id=>f.rows.filter(r=>r.stops.some(s=>s.rank<=f.depth && (s.id===id || ids.includes(s.id))))
    const count=id=>f.rows.filter(r=>r.stops.some(s=>s.rank<=f.depth && s.id===id)).length
    assert.ok(count(trade.old.id)>count(trade.added.id))
    assert.equal(covered(trade.old.id).length,f.rows.length-trade.gained.length)
    assert.equal(covered(trade.added.id).length,f.rows.length)
    assert.deepEqual(trade.gained.map(a=>a.service),f.rows.filter(row=>!covered(trade.old.id).includes(row)).map(r=>r.service))
    for (const {service,other} of trade.shown) {
      const row=f.rows.find(r=>r.service===service)
      assert.ok(row.stops.some(s=>s.name===other && ids.includes(s.id) && s.rank<=f.depth))
    }
    const changed=slate(f.week,{...cleanSlate(),pin:trade.old.id})
    assert.ok(changed.ids.includes(trade.old.id))
    assert.equal(tradeNote(changed),'')
    assert.equal(tradeNote(slate(f.week,{...cleanSlate(),local:true})),'')
    assert.equal(tradeNote(slate(f.week,{...cleanSlate(),skip:[trade.old.id]})),'')
    assert.match(pollMessage(f,'link'),/대신/)
  }
  assert.match(tradeNote(current),/강화도 추천 2번[^]*세인트루시아 추천 1번[^]*Claude 1위/)
  assert.equal(tradeNote(together(current,prior)),'')
})
test('접힌 표에는 공통 출처 하나, 펼친 표에는 AI별로 측정 주와 최신 답변을 둔다',()=>{
  const html=editions(together(current,prior))
  const [credit,tables]=html.split('<div class="tr-editions">')
  assert.equal((credit.match(/data-tr-source/g)||[]).length,1)
  const days=[...tables.matchAll(/<details>(.*?)<\/details>/gs)]
  assert.equal(days.length,2)
  for (const [i,week] of [prior.week,current.week].entries()) {
    const sections=[...days[i][1].matchAll(/<section>(.*?)<\/section>/gs)]
    assert.equal(sections.length,week.rows.length)
    for (const [j,section] of sections.entries()) {
      const [head,order]=section[1].split('<ol>')
      assert.ok(head.includes('datetime="'+week.week+'"'))
      assert.ok(head.includes(week.rows[j].service))
      assert.ok(head.includes('href="'+questionPages.island+'"'))
      assert.match(head,/data-tr-source[^>]*target="_blank"[^>]*rel="noopener noreferrer">최신 답변/)
      assert.equal((order.match(/<li[ >]/g)||[]).length,6)
    }
  }
  assert.equal((html.match(/<li[ >]/g)||[]).length,72)
  assert.match(html,/12\/13 AI별 추천 순서[^]*Claude[^]*1위<\/span>발리[^]*12\/20 AI별 추천 순서[^]*Claude[^]*6위<\/span>발리/)
  const f=structuredClone(current)
  f.week.rows[0].stops[0].name='<script>bad()'
  f.week.rows[1].service='<script>bad()'
  assert.doesNotMatch(editions(f),/<script>/)
})
test('고정한 뒤에만 필수인 발리의 조건은 한 표를 고른 친구도 그 자리에서 읽는다',()=>{
  const pin=current.places.find(s=>s.name==='강화도').id
  const found=slate(current.week,{...cleanSlate(),pin})
  assert.deepEqual(found.fixed.map(s=>s.name),['발리'])
  assert.equal(found.count,5)
  const friend=readInvite(inviteHash(found),examples)
  const data={current:current.week,previous:prior.week,labels:[],root:'/'}
  for (const html of [tripView(data,found),tripView(data,friend,{received:true,vote:pin,feedback:'한 표를 골랐어요.'})]) {
    assert.match(html,/발리<br>5가지 조합에 전부 등장!<\/h3>\s*<p>강화도 고정\. 6위 안에서 섬 3곳으로 AI 답 6개/)
    assert.match(html,/발리 추천 근거[^]*?<p>강화도 고정\. 6위 안에서 섬 3곳으로 AI 답 6개를 담는 5가지 조합/)
  }
  assert.doesNotMatch(evidence(current,examples),/강화도 고정/)
})
test('이 주에 적용한 도로와 제외, 직접 선택만 조합 수에 붙인다',()=>{
  const id=name=>current.places.find(s=>s.name===name).id
  const scope=found=>evidence(found,examples).match(/<div class="tr-finding">.*?<p>(.*?)<\/p>/s)[1]
  const road=slate(current.week,{local:true,drive:true,pin:'',skip:[id('선유도')],away:{pin:'absent',skip:[]}})
  assert.match(scope(road),/^차로 갈 섬만, 군산 선유도 제외\./)
  const shortlist=limitBallot(current,[id('제주'),id('강화도')])
  assert.match(scope(shortlist),/^직접 고른 섬 2곳만\./)
  assert.doesNotMatch(scope(shortlist),/제외/)
})
test('군산 선유도라는 지명이 초대부터 수신, 개표, 결과 지도까지 바뀌지 않는다',()=>{
  const get=n=>current.places.find(p=>p.name===n).id
  const id=get('선유도')
  const found=limitBallot(current,[id,get('제주')])
  const either=found.ids.indexOf(id)
  assert.ok(either>=0)
  assert.match(pollMessage(found,'URL'),/군산 선유도/)
  assert.match(voteMessage(found,id),/군산 선유도/)
  const count=batchReplies(found,[0,0],String(either+1))
  assert.equal(count.line,'군산 선유도 1표')
  const message=summary(found,count.counts).message
  assert.match(message,/1위 군산 선유도 1표/)
  assert.ok(decodeURIComponent(message).endsWith('/search/군산 선유도'))
  const single=limitBallot(current,[id])
  assert.match(voteMessage(single,id),/군산 선유도, 나도 갈게!/)
  assert.match(summary(single,[1,0]).message,/군산 선유도 여행 답장/)
})

test('지난주 추천을 그대로 쓸 때 반영되는 답을 같은 깊이에서만 대조한다',()=>{
  const hits=current.rows.filter(r=>r.stops.some(s=>prior.ids.includes(s.id) && s.rank<=current.depth))
  assert.equal(hits.length,3)
  const note=tradeNote(current,examples)
  assert.match(note.replace(/<[^>]+>/g,''),/12\/13에 뽑은 제주, 우도, 발리. 12\/20 5위 안에 이 중 한 곳이라도 추천한 AI는 3곳이에요/)
  assert.equal((note.split('class="tr-was">')[1].split('</p>')[0].match(/<time datetime="2026-12-(13|20)">/g)||[]).length,2)
  assert.doesNotMatch(tradeNote(current,[]),/tr-was/)
  assert.doesNotMatch(tradeNote(current,[{...examples[1],version:'8.0'}]),/tr-was/)
})
