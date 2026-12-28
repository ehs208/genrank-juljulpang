import test from 'node:test'
import assert from 'node:assert/strict'
import {examples,islandTag} from '../public/lib/tripweeks.mjs'
import {slate,domestic,limitBallot,readInvite,inviteHash,shareFact,pollMessage,nextChoice,together} from '../public/lib/trip.mjs'
import {answersByPlace,crossing,driveSet,roadTrip,offerRoads} from '../public/lib/crossing.mjs'
import {tripView} from '../public/lib/tripview.mjs'
import {roadNote} from '../public/lib/tripplay.mjs'
import {editions,evidence,why} from '../public/lib/tripevidence.mjs'

const [current,previous]=examples
const base=slate(current)
const data={current,previous,root:'/',labels:[]}
const only=places=>limitBallot(base,places.map(p=>p.id))
const drive=only(driveSet(base))

function delayedClaude(week) {
  const rows=week.rows.map(r=>r.service.startsWith('Claude')?{...r,stops:r.stops.slice(3)}:r)
  return {...week,rows,reference:islandTag(week.week,week.version,week.question,rows)}
}

test('한 섬이 나온 답과 투표 전체가 담은 답을 구별하고 한 곳만 바꿀 때 유지되는 범위를 밝힌다',()=>{
  const car=slate(current,{local:true,drive:true,skip:[],pin:''})
  const pinned=slate(current,{...car.choice,pin:car.ids[1]})
  assert.match(roadNote(pinned),/5위 안에 선재도가 나온 답은 1개.*후보 2곳.*AI 답 6개 중 3개/)
  assert.match(roadNote(car),/선재도 대신 군산 선유도.*5위 안에서 같은 AI 답 3개/)
  assert.doesNotMatch(roadNote(car),/추천은 그대로/)
  assert.match(roadNote(slate(previous,car.choice)),/3위 안에서 AI 답 6개 중 2개/)
})

test('주차가 다른 두 답의 순위 다섯 칸만 대조하고 빈칸은 국내외 어디에도 더하지 않는다',()=>{
  const result=answersByPlace([previous,current],domestic)
  assert.deepEqual(result.map(g=>[g.known,g.local]),[[10,10],[8,0]])
  const [search,chat]=result
  assert.equal(chat.rows[0].items[1],null)
  assert.equal(chat.rows[1].items[4],null)
  assert.equal(search.rows[0].items[2].name,'거제도')
  assert.equal(search.rows[1].items[2].name,'선재도')
  assert.equal(new Set(search.rows.flatMap(r=>r.items.map(s=>s.name))).size,7)
  assert.equal(search.rows.flatMap(r=>r.items).some(s=>s.name==='발리'),false)
  const html=tripView(data,base)
  assert.match(html,/tr-papers[^]*?10<small> \/ 10칸[^]*?0<small> \/ 8칸/)
  assert.equal((html.match(/class="tr-unknown"/g)||[]).length,2)
  assert.match(html,/data-tr-by-car=/)
  assert.doesNotMatch(tripView({...data,current:{...current,version:'99.2'}},slate({...current,version:'99.2'})),/tr-papers/)
})
test('동일 순위가 둘이거나 답을 한 가지로 못 정하면 비교를 표시하지 않는다',()=>{
  const a=structuredClone(current)
  const chat=a.rows.find(r=>r.service.startsWith('Gemini'))
  chat.stops.push({...chat.stops[0],name:'다른 곳'})
  assert.equal(answersByPlace([previous,a],domestic),undefined)
  chat.stops.pop()
  a.rows.push(chat)
  assert.equal(answersByPlace([previous,a],domestic),undefined)
  a.rows=a.rows.filter(r=>!r.service.startsWith('Gemini'))
  assert.equal(answersByPlace([previous,a],domestic),undefined)
  assert.equal(answersByPlace([current],domestic),undefined)
})
test('육지에서 차로 이어지는 섬만 모아 답이 겹치는 두 곳을 고르고 친구도 두 길을 본다',()=>{
  assert.ok(offerRoads(base))
  assert.deepEqual(driveSet(base).map(s=>s.name).sort(),['강화도','교동도','선재도','선유도','남해도'].sort())
  assert.equal(driveSet(slate(previous)).map(s=>s.name).join(''),'거제도')
  assert.ok(roadTrip(drive))
  assert.ok(!roadTrip(base))
  assert.equal(offerRoads(drive),false)
  assert.deepEqual(drive.picks.map(s=>s.name),['강화도','선재도'])
  assert.equal(drive.rows.length,3)
  assert.equal(drive.missing.length,3)
  const again=readInvite(inviteHash(drive),examples)
  assert.deepEqual(again.ids,drive.ids)
  assert.ok(roadTrip(again))
  const html=tripView(data,again,{received:true})
  assert.match(html,/김포에서 강화대교/)
  assert.match(html,/대부도, 선재대교/)
  assert.equal((html.match(/data-tr-road /g)||[]).length,2)
  assert.match(shareFact(again),/배 없이[^]*강화대교[^]*선재대교/)
  assert.equal(shareFact(drive),shareFact(again))
  assert.doesNotMatch(shareFact(base),/배 없이/)
  assert.ok(!offerRoads(only(base.picks)))
})
test('선유도의 위치와 교동도 출입 조건을 명시하고 새 지명으로 차도를 추측하지 않는다',()=>{
  assert.equal(crossing('선유도').name,'군산 선유도')
  for (const name of ['서울 선유도공원','해외 선유도','우도','새 섬','constructor','__proto__']) assert.equal(crossing(name),undefined)
  const saved=only(driveSet(base).filter(s=>['교동도','선유도'].includes(s.name)))
  assert.match(pollMessage(saved,'LINK'),/군산 선유도/)
  const gate=only(driveSet(base).filter(s=>s.name==='교동도'))
  assert.match(shareFact(gate),/신분증 지참/)
  assert.match(tripView(data,gate),/검문소 안내 확인/)
  for (const name of ['교동도','선유도','남해도','거제도','강화도','선재도']) {
    assert.ok(domestic(name))
    const road=crossing(name)
    for(const url of [road.url,road.rule].filter(Boolean)) {
      if (name==='거제도') assert.equal(url,'https://encykorea.aks.ac.kr/Article/E0001877')
      else assert.match(url,/^https:\/\/[^/]+\.(?:go|ice|korea)\.kr\//)
    }
  }
})

test('차로 갈 섬은 주마다 다시 찾고 직접 고른 차도 명단은 그 안에서만 바꾼다',async()=>{
  const {draft,readDraft,nextChoice,optionsFor,editBallot}=await import('../public/lib/trip.mjs')
  const filter={local:true,drive:true,skip:[],pin:''}
  const car=slate(current,filter)
  const before=slate(previous,filter)
  assert.equal(before.size,1)
  assert.deepEqual(before.picks.map(p=>p.name),['거제도'])
  assert.deepEqual(car.ids,drive.ids)
  assert.equal(optionsFor(car).length,5)
  assert.notEqual(inviteHash(car),inviteHash(drive))
  assert.ok(!offerRoads(car))
  assert.ok(roadTrip(car))
  assert.equal(readInvite(inviteHash(car),examples).choice.drive,true)
  assert.deepEqual(slate(previous,nextChoice(previous,car.choice)).ids,before.ids)
  assert.deepEqual(slate(current,nextChoice(current,readDraft(draft(before),examples).choice)).ids,car.ids)
  assert.equal(nextChoice(previous,drive.choice),null)
  const picked=limitBallot(car,[car.ids[0]])
  assert.ok(!picked.choice.drive && picked.choice.only)
  assert.equal(nextChoice(previous,picked.choice),null)
  const saved=tripView(data,picked)
  assert.match(saved,/직접 고른 섬 1곳/)
  assert.doesNotMatch(saved,/차로 갈 수 있는 1곳/)
  assert.match(saved,/강화대교/)
  assert.match(pollMessage(picked,'link'),/직접 선택/)
  const nope=editBallot(car,{...filter,skip:[car.ids[0]]})
  const reread=readInvite(inviteHash(nope),examples)
  assert.ok(!reread.active.some(p=>p.id===car.ids[0]))
  assert.equal(reread.choice.drive,true)
  assert.equal(slate(current,{...filter,only:car.ids}),null)
  const alt={...current,rows:current.rows.map(r=>({...r,stops:r.stops.filter(s=>!crossing(s.name))}))}
  assert.equal(nextChoice(alt,car.choice),null)
})
test('한 순위에 여러 섬이 있으면 뺐다는 전제를 추천과 비교 및 공유문에 남긴다',()=>{
  const html=tripView(data,base)
  assert.match(html,/tr-why[^]*?같은 순위[^]*?12\/20에 본 추천 순서/)
  assert.match(html,/tr-flash[^]*?같은 순위/)
  assert.match(html,/파란 바탕/)
  assert.match(html,/이곳만 바꾸기/)
  assert.match(html,/tr-saved[^]*?12\/20 Claude Haiku[^]*?세인트루시아/)
  assert.match(pollMessage(base,'link',''),/중복 순위 제외/)
  assert.match(pollMessage(base,'link'),/중복 순위/)
  assert.match(shareFact(base,examples),/중복 순위/)
  const altered=delayedClaude(current)
  const screen=tripView({...data,current:altered},slate(altered))
  assert.match(screen,/Claude Haiku [^<>]*4위부터 셌어요/)
  assert.doesNotMatch(screen,/이 섬이 꼭 필요해요/)
})

test('조건에서 빠진 답과 이 섬을 추천하지 않은 답의 첫 순위를 안내하지 않는다',()=>{
  const week=delayedClaude(current)
  const all=slate(week)
  const detail=name=>why(all,all.picks.find(p=>p.name===name))
  assert.match(detail('프라슬린(Praslin)'),/Claude Haiku [^<>]*4위부터 셌어요/)
  assert.doesNotMatch(detail('제주'),/Claude/)
  const id=name=>all.places.find(p=>p.name===name).id
  const local={local:true,pin:'',skip:[]}
  const withoutJeju=slate(week,{...local,skip:[id('제주')]})
  assert.match(tripView({...data,current:week},withoutJeju),/class="tr-diff tr-freq"/)
  for (const found of [slate(week,local),withoutJeju,slate(week,{...local,drive:true}),limitBallot(all,[id('제주')])]) {
    assert.ok(found.missing.some(row=>row.service.startsWith('Claude')))
    const html=tripView({...data,current:week},found)
    assert.match(html,/남은 후보가 없는 [^<]*Claude/)
    assert.doesNotMatch(html,/위부터 (셌어요|확인돼요)/)
  }
  const later=limitBallot(all,[id('발리')])
  assert.match(why(later,later.picks[0]),/Claude Haiku [^<>]*4위부터 확인돼요. 이번 조건에 맞는 첫 추천은 6위예요/)
})

test('두 주에 같은 AI가 있어도 해당 후보와 날짜가 일치할 때만 순위의 빈칸을 설명한다',()=>{
  const week=delayedClaude(previous)
  const weeks=[current,week]
  const both=together(base,slate(week))
  const invite=readInvite(inviteHash(both),weeks)
  const gap=/12\/13 Claude Haiku [^<>]*4위부터 셌어요/
  assert.match(evidence(invite,weeks),gap)
  const detail=name=>why(invite,invite.picks.find(p=>p.name===name))
  assert.match(detail('몰디브'),gap)
  assert.doesNotMatch(detail('세인트루시아'),gap)
  const onlyCurrent=limitBallot(invite,[invite.picks.find(p=>p.name==='세인트루시아').id])
  assert.deepEqual(onlyCurrent.rows.map(r=>r.period.week),[current.week])
  assert.doesNotMatch(evidence(onlyCurrent,weeks),gap)
})

test('주차별 후보와 추천 근거에는 군산 선유도, 측정 당시 순위와 원문에는 선유도를 쓴다',()=>{
  const pin=base.places.find(p=>p.name==='선유도').id
  const car=slate(current,{local:true,drive:true,pin,skip:[]})
  const friend=readInvite(inviteHash(car),examples)
  const comparison=evidence(friend,examples).split('<div class="tr-compare">')[1]
  assert.match(comparison,/12\/20 추천[^]*?>강화도<\/a>, <a [^>]*>군산 선유도<\/a>/)
  const detail=why(friend,friend.picks.find(p=>p.id===pin))
  assert.match(detail,/군산 선유도 추천 근거/)
  const original=detail.split('<details class="tr-saved">')[1]
  assert.match(original,/aria-label="선유도 이름별 최신 원문[^>]*>선유도<\/a>/)
  assert.match(editions(friend),/5위<\/span>선유도<\/li>/)
  assert.doesNotMatch(original+editions(friend),/군산 선유도/)
})

test('갈 수 있는 섬을 고정한 채 차로 갈 섬만 남기면 고정과 제외를 지킨다',()=>{
  const id=name=>base.places.find(p=>p.name===name).id
  const pin=id('선재도')
  const skip=[id('강화도'),id('제주'),id('몰디브')]
  const choice={pin,skip,local:false}
  assert.ok(offerRoads(slate(current,choice)))
  const road=slate(current,nextChoice(current,{...choice,drive:true}))
  assert.equal(road.choice.pin,pin)
  assert.deepEqual(road.choice.skip,[skip[0]])
  assert.deepEqual(road.choice.paused.skip,skip.slice(1))
  assert.ok(road.ids.includes(pin))
  const received=readInvite(inviteHash(road),examples)
  assert.deepEqual(received.ids,road.ids)
  assert.equal(received.choice.pin,pin)
  assert.equal(received.choice.paused,undefined)
  assert.equal(offerRoads(slate(current,{pin:id('제주'),skip:[],local:false})),false)
  const excluded=driveSet(base).map(item=>item.id)
  assert.equal(offerRoads(slate(current,{pin:'',skip:excluded,local:false})),false)
})
