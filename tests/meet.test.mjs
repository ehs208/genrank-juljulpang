import test from 'node:test'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {stations,stationName,stationIndex as id,timetable,directions,extraStops,ride,accessMinutes} from '../public/lib/rail.mjs'
import {exitNote,validPlan,oppositeWait,initial,meetHash,readMeeting,searchHash,readSearch,meetingText,shopTitle,stopLabel,mapUrl,coffeeWeek,
  decide,exclude,answerRoutes,meetingChoices,optionsForMeeting,changes,shortWalks,meetingPage,clockText,departureMinutes,replyStart,nextChange,changeHint} from '../public/lib/meet.mjs'
import {sample} from '../public/lib/coffeesample.mjs'
import {chains,cafes,walks,stopEdition} from '../public/lib/coffeestops.mjs'
import {meetView,meetData,matches,stopsByDelay} from '../public/lib/meetview.mjs'
import {steps} from '../public/lib/usage.mjs'
import {singleLoss,studyText,choiceProof} from '../public/lib/meetproof.mjs'
import {study} from '../public/lib/meetstudy.mjs'

test('only a blank clock means no time, and all minutes round trip',()=>{
  assert.equal(departureMinutes('  '),undefined)
  for (let minute=0;minute<1440;minute++) {
    const time=clockText(minute)
    assert.equal(departureMinutes(time),minute)
    assert.equal(departureMinutes(time.replace(':','')),minute)
  }
  for(const [text,minute] of [['9:03',543],['오전 12시',0],['오후 12시',720],['오후 6시 5분',1085],['06:00 pm',1080],['１８：３０',1110],['오전 01:11',71]])
    assert.equal(departureMinutes(text),minute,text)
  for(const text of ['1','18','183','18:','18:0','24:00','2400','12:60','2661','오전 0시','오후 1:00 AM','오후 13시','5시 60분','-1030','99','00000','친구가 15분 늦어'])
    assert.equal(departureMinutes(text),null,text)
  assert.ok(steps.includes('act_meet_clock_error'))
})

const data=coffeeWeek(sample)
const base=initial()
const suggest=(patch={},week=data)=>decide(week,{...base,...patch})
const brand=name=>data.brands.find(b=>b.name===name).id
const path=(a,b)=>directions(id(a),id(b)).map(s=>s.via.map(i=>stations[i]).join('/'))
const result=p=>[stationName(p.station),shopTitle(p),p.at,p.wait]

test('each index denotes exactly one station, every starting point reaches the network and walking times round up',()=>{
  assert.equal(stations.length,240)
  assert.equal(new Set(stations).size,240)
  for (const [i,s] of stations.entries()) {
    assert.equal(id(s),i)
    assert.equal(matches(stationName(i))[0],i)
    const table=timetable(i)
    assert.equal(table.journey[i].seconds,0)
    assert.ok(table.journey.every((row,j)=>Number.isInteger(row.seconds) && (j===i || row.seconds>=180)))
  }
  assert.equal(id('총신대입구'),id('이수역'))
  assert.equal(id('불암산'),id('당고개'))
  for (const [past,present] of [['동대문운동장','동대문역사문화공원'],['성내','잠실나루'],['신천','잠실새내']]) {
    assert.ok(id(present)>=0)
    assert.equal(id(past),id(present))
    assert.deepEqual(matches(past+'역'),[id(present)])
  }
  assert.equal(id('서울역'),id('서울'))
  assert.deepEqual(matches('없는역'),[])
  assert.equal(timetable(-1),null)
  assert.equal(accessMinutes(0,75),4)
  assert.equal(accessMinutes(0,76),5)
  assert.equal(accessMinutes(0,75,300),7)
})

test('loop, branch, change of direction and through services use the right platform',()=>{
  assert.deepEqual(path('시청','충정로'),['시청/충정로'])
  assert.equal(path('용답','뚝섬').length,2)
  assert.deepEqual(path('도림천','문래'),['도림천/신도림','신도림/문래'])
  assert.deepEqual(path('길동','둔촌동'),['길동/강동','강동/둔촌동'])
  assert.deepEqual(path('천호','둔촌동'),['천호/강동/둔촌동'])
  assert.equal(directions(id('천호'),id('마천'))[0].toward,'마천')
  assert.deepEqual(path('구산','역촌'),['구산/응암','응암/역촌'])
  assert.deepEqual(path('새절','역촌'),['새절/응암/역촌'])
  assert.deepEqual(path('역촌','새절'),['역촌/불광/독바위/연신내/구산/응암/새절'])
  assert.deepEqual(path('강남','강남'),[])
  assert.equal(extraStops(id('강남'),id('신림'),id('대림')),3)
  assert.equal(extraStops(id('강남'),id('역삼'),id('대림')),0)
})

test('each walk is tied to a public address and a bounded, unambiguous exit number',()=>{
  const pairs=new Map()
  assert.equal(new Set(cafes.map(r=>r[0]+'|'+r[2])).size,cafes.length)
  for (const [s,shop,e,w,o] of walks) {
    const [c,,address,y,x]=cafes[shop]
    assert.ok(stations[s] && chains[c] && address && y>3700000 && x>12600000)
    assert.match(e,/^\d{1,2}(-\d)?$/)
    assert.ok(w>0 && w<=420 && o>=0 && o<=315)
    const key=s+'|'+c
    pairs.set(key,(pairs.get(key)||0)+1)
    assert.ok(pairs.get(key)<=2)
  }
})

test('station, transfer and walking allowances round up once, even on exact minutes',()=>{
  assert.equal(accessMinutes(1840,100,70),35)
  assert.equal(accessMinutes(1840,101,70),36)
  let covered=0
  for (const origin of stations.keys()) {
    const routes=timetable(origin).journey
    for (const [s,,,walk,offset] of walks) {
      const sec=routes[s].seconds
      const fifths=sec*5+Math.max(900,600+offset*4)+walk*4
      assert.equal(accessMinutes(sec,walk,offset),Math.floor((fifths+299)/300))
      covered++
    }
  }
  assert.equal(covered,stations.length*walks.length)
})

test('a dated sample predicts an earlier meeting, not just a smaller difference',()=>{
  const {pick,kept,first,simultaneous}=suggest()
  assert.deepEqual(result(simultaneous),['신림역','메가커피 신림역사거리점',23,1])
  assert.deepEqual(result(kept),['신림역','메가커피 신림역사거리점',37,14])
  assert.deepEqual(result(pick),['대림역','더리터 대림역점',31,1])
  assert.deepEqual(pick.minutes,[30,16])
  assert.deepEqual(pick.arrival,[30,31])
  assert.equal(pick.exit,'6')
  assert.equal(pick.walk,43)
  assert.equal(pick.brand.ranks.length,1)
  assert.equal(pick.brand.ranks[0].rank,3)
  assert.equal(first.brand.name,'컴포즈커피')
  assert.equal(first.brand.first,4)
  assert.equal(first.at-pick.at,9)
  const wide=suggest({near:false})
  assert.equal(wide.first.at-wide.pick.at,5)
  assert.match(decodeURIComponent(mapUrl(pick)),/영등포구 대림로29길 41 더리터/)
  const groups=shortWalks(data)
  assert.deepEqual([groups.leaders,groups.matches.length,groups.extra.length],[43,116,73])
  assert.ok(groups.extra.some(x=>x.station===pick.station))
  assert.deepEqual(result(suggest({brand:brand('컴포즈커피')}).pick),result(first))
  assert.ok(suggest({brand:brand('어반더치')}).empty)
})

test('earliest meeting ties favour less waiting, even when that adds a transfer',()=>{
  const p=suggest({a:id('공덕'),b:id('당산'),gap:8}).pick
  assert.deepEqual([stationName(p.station),p.at,p.wait],['영등포구청역',18,1])
})

test('changing an answer changes eligible stores even without changing the walking catalogue',()=>{
  const other=structuredClone(sample)
  const q=other.questions[0]
  const row=q.lines.find(r=>r.stops.some(s=>s.name==='더리터'))
  row.stops=row.stops.filter(s=>s.name!=='더리터')
  const trimmed=coffeeWeek(other)
  assert.notEqual(suggest({},trimmed).pick.brand.id,brand('더리터'))
  assert.equal(suggest({},trimmed).pick.at,33)
  row.stops.push({name:'더리터',id:brand('더리터'),rank:5})
  const low=coffeeWeek(other)
  assert.equal(suggest({},low).pick.at,33)
  assert.equal(suggest({brand:brand('더리터')},low).pick.at,31)
  row.stops.push({name:'더리터',id:brand('더리터'),rank:3})
  const repeat=coffeeWeek(other).brands.find(b=>b.name==='더리터')
  assert.deepEqual([repeat.top,repeat.ranks.length,repeat.ranks[0].rank],[1,1,3])
  assert.equal(coffeeWeek({questions:[]}),null)
  assert.equal(coffeeWeek({...sample,services:sample.services.map(()=>'Same')}),null)
  assert.equal(meetingPage({...sample,questions:[]},{kind:'home'}),undefined)
})

test('every marked change is confirmed by a fresh search in both directions and with a shorter walk',()=>{
  for (const sign of [1,-1]) for (const near of [false,true]) {
    const ticks=changes(data,{...base,gap:sign,near})
    assert.equal(ticks[0].from,0)
    assert.equal(ticks.at(-1).until,45)
    assert.ok(ticks.every((v,i)=>!i || (v.station!==ticks[i-1].station && v.from===ticks[i-1].until+1)))
    for (let m=0;m<=45;m++) {
      const gap=m*sign
      const a=suggest({gap,near}).pick
      const b=suggest({a:base.b,b:base.a,gap:-gap,near}).pick
      assert.deepEqual(result(a),result(b))
      assert.deepEqual(a.arrival,[...b.arrival].reverse())
      assert.equal(a.station,ticks.find(t=>t.until>=m).station)
      if (near) assert.ok(a.walk<=100)
    }
  }
  assert.notEqual(suggest({gap:9,near:false}).pick.station,suggest({gap:9,near:true}).pick.station)
  assert.equal(suggest({a:base.b,gap:0}).pick.wait,0)
})

test('replay follows the actual travel legs and no simulated time is real-time schedule data',()=>{
  for (const [s,t] of [['강남','대림'],['공덕','구산'],['강남','강남'],['온수','지축'],['신내','뚝섬']]) {
    const a=id(s),b=id(t)
    const seconds=timetable(a).journey[b].seconds
    const events=ride(a,b,accessMinutes(seconds,100),12)
    assert.equal(events[0].stage,'출발 전')
    assert.equal(events.at(-1).stage,'도착')
    assert.equal(events.at(-2).at,seconds+720)
    assert.equal(events.filter(z=>z.stage==='환승').length,timetable(a).journey[b].changes)
    assert.ok(events.every((ev,i)=>!i || ev.at>events[i-1].at))
  }
})

test('an edited proposal compares against its actual previous place from either side',()=>{
  const {station,store}=suggest().pick
  const point={...initial(),before:{station,store},gap:25,start:1080}
  const r=suggest(point)
  assert.deepEqual(result(r.kept),['대림역','더리터 대림역점',41,11])
  assert.deepEqual(result(r.pick),['영등포구청역','빽다방 영등포구청역점',37,3])
  const hash=meetHash(data,point,r.pick)
  assert.deepEqual(readMeeting(hash,[data]).plan,point)
  assert.equal(readMeeting(hash+'!0',[data]),null)
  assert.equal(readMeeting(hash.split('!')[0]+'!zz',[data]),null)
  for (const bad of [46,-46,null,1.3]) assert.equal(meetHash(data,{...point,before:bad},r.pick),'')
  const text=meetingText(data,point,r,hash)
  assert.match(text,/18:41.*18:37/)
  assert.doesNotMatch(text,/빨리/)
  const altered=suggest({...point,skip:[store],brand:brand('컴포즈커피')})
  assert.equal(altered.kept.store,store)
  assert.equal(altered.kept.station,station)
  const other=suggest({...point,a:point.b,b:point.a,gap:-25})
  assert.deepEqual(result(other.kept),result(r.kept))
  assert.deepEqual(result(other.pick),result(r.pick))
})

test('a reply changes my departure while keeping my friend’s clock fixed',()=>{
  for (let start of [0,8,358,1400,1439]) for (let from=-45;from<=45;from++) for (let to=-45;to<=45;to++) {
    const previous=(start+Math.max(0,from))%1440
    const shifted=replyStart(start,from,to)
    assert.equal((shifted+Math.max(0,to))%1440,previous)
    assert.equal(replyStart(shifted,to,from),start)
  }
  assert.equal(replyStart(780,15,5),790)
})

test('invitations validate data week, store, time, optional rain filter and rejected branches',()=>{
  const p=exclude({...initial(),near:true,start:1430},suggest().pick.store)
  const r=decide(data,p)
  const link=meetHash(data,p,r.pick)
  assert.deepEqual(readMeeting(link,[data]).plan,p)
  assert.ok(optionsForMeeting(data,p).every(c=>c.store!==p.skip[0]))
  assert.notEqual(r.pick.store,suggest().pick.store)
  const letter=meetingText(data,p,r,link)
  assert.equal(letter.split('\n').at(-1),link)
  assert.ok(letter.includes('다음 날') && letter.includes(shopTitle(r.pick)))
  assert.equal(clockText(0),'00:00')
  assert.equal(clockText(1430,31),'다음 날 00:21')
  for (const invalid of ['',false,link+'-',link+'~',link+'/',link.replace(stopEdition,'no'),link+'1',
    link.replace(data.ref,'z'.repeat(20)),link.replace(/-[^-]+~/,'-zz~'),link+' '.repeat(220)]) {
    assert.equal(readMeeting(invalid,[data]),null)
  }
  assert.equal(readMeeting(link,[null]),null)
  for (const bad of [{a:999},{b:null},{start:1440},{start:-1},{near:'1'},{gap:4.5},{brand:'bad'},{skip:[1,1]},{skip:[1,2,3,4,5,6,7]}]) {
    assert.ok(!validPlan({...p,...bad}))
  }
})

test('the offline café-only issue has its own identity and cannot claim a published week',()=>{
  const {reference,...example}=sample
  assert.equal(reference,createHash('sha256').update(JSON.stringify(example)).digest('hex').slice(0,20))
  const data=coffeeWeek(sample)
  assert.ok(data.brands.every(b=>b.page?.startsWith('https://www.genrank.com/ko-kr/e/')))
})

test('the next station is a decision boundary, even if both cafés tie that minute',()=>{
  const plan={...base,start:1080}
  const next=nextChange(data,plan)
  assert.deepEqual(next,{time:'18:21',delay:6,gap:21,station:id('영등포구청')})
  assert.equal(changeHint(data,plan,true),'네가 18:21에 나오면 대림역도 영등포구청역도 18:37쯤 만나.')
  const other={...plan,gap:-15,a:plan.b,b:plan.a}
  assert.equal(changeHint(data,other),'내가 18:21에 나오면 대림역도 영등포구청역도 18:37쯤 만나요.')
  assert.equal(changeHint(data,base,true),'네가 6분 더 늦으면 대림역도 영등포구청역도 만날 때는 같아.')
  assert.equal(changeHint(data,{...plan,start:1435}),'친구가 다음 날 00:16에 나오면 대림역도 영등포구청역도 다음 날 00:32쯤 만나요.')
  assert.equal(changeHint(data,{...plan,gap:45}), '')
  assert.equal(changeHint(data,{...plan,pin:decide(data,plan).kept}), '')
  assert.equal(suggest({gap:20}).pick.station,id('대림'))
  assert.equal(suggest({gap:21}).pick.station,next.station)
  assert.equal(nextChange(data,{...plan,start:1435}).time,'다음 날 00:16')
  assert.equal(nextChange(data,{...plan,gap:45}),null)
  assert.equal(nextChange(data,{...plan,gap:0}),null)
  assert.equal(nextChange(data,{...plan,pin:decide(data,plan).kept}),null)
})

test('independent answers can agree on the station and disagree on the exit',()=>{
  const choices=meetingChoices(data,base,suggest().pick)
  assert.deepEqual(choices.answers.map(({item:p,rank})=>[stationName(p.station),p.exit,shopTitle(p),p.at,p.wait,rank]),[
    ['대림역','11','빽다방 대림역점',33,0,3],
    ['대림역','11','빽다방 대림역점',33,0,3],
    ['봉천역','4','더벤티 봉천역점',40,17,3],
    ['대림역','11','메가커피 대림역점',33,0,3],
    ['대림역','6','더리터 대림역점',31,1,3]
  ])
  assert.equal(choices.stationCount,2)
  assert.equal(choices.groups.length,4)
  assert.equal(choices.matched,5)
  assert.equal(choices.different.item.exit,'11')
  assert.equal(choices.noWait.item.store,choices.different.item.store)
  assert.equal(choices.noWait.mentions.length,2)
  assert.deepEqual(choices.missing,[])
})

test('an answer cannot borrow another service’s recommendations',()=>{
  const plan={...base,a:id('홍제'),b:id('지축')}
  const answers=answerRoutes(data,plan)
  assert.equal(answers.filter(r=>r.item.station===id('지축')).length,1)
  const google=answers.find(r=>r.name==='Google AI Overviews')
  assert.equal(google.rank,3)
  assert.equal(google.item.at,19)
  assert.equal(google.item.wait,0)
  assert.equal(google.item.minutes[1],4)
  const others=answerRoutes(data,{...plan,skip:[google.item.store]})
  assert.equal(Math.min(...others.map(x=>x.item.at)),28)
  const single=meetingChoices(data,{...plan,brand:brand('더리터')},google.item)
  assert.equal(single.matched,1)
  assert.equal(single.missing.length,4)
  assert.equal(single.different,undefined)
  assert.deepEqual(answerRoutes(null,plan),[])
  assert.deepEqual(answerRoutes(data,{...plan,a:-1}),[])
})

test('separate an exit in a shop name from the exit used for the walking estimate',()=>{
  const all=optionsForMeeting(data,{...base,near:false})
  const unlike=all.filter(p=>exitNote(p))
  assert.ok(unlike.some(p=>/서울대입구역7번출구점/.test(shopTitle(p)) && p.exit==='8'))
  const first=suggest().first
  assert.equal(exitNote(first),'7번은 지점 이름에 들어간 번호, 거리는 8번 출구 기준')
  assert.equal(exitNote({...first,exit:'7'}),'')
  assert.equal(exitNote(suggest().pick),'')
  const plan={...base,brand:first.brand.id}
  const msg=meetingText(data,plan,decide(data,plan),'https://example.com/')
  assert.ok(msg.includes(exitNote(first)))
})

test('the interval with a tied offer marks the chosen station and keeps both departures up front',()=>{
  const original={...base,brand:brand('컴포즈커피'),start:1080}
  const pick=decide(data,original).choice
  const chosen={...original,pin:{station:pick.station,store:pick.store}}
  const row=(p,gap)=>changes(data,p).find(t=>t.from<=gap && gap<=t.until)
  assert.equal(stationName(row(original,15).station),'서울대입구역')
  assert.equal(stationName(row(chosen,15).station),'당산역')
  for (let gap=0;gap<=45;gap++) {
    if (gap!==15) assert.equal(row(chosen,gap).station,row(original,gap).station)
  }
  const earlier={...chosen,gap:14}
  assert.ok(decide(data,earlier).pick.at>decide(data,earlier).fastest.at)
  assert.equal(stationName(row(earlier,14).station),'서울대입구역')
  assert.match(stopsByDelay(data,earlier),/고른 곳은 당산역/)
  const panel=stopsByDelay(data,chosen)
  assert.match(panel,/data-gap="15" aria-pressed="true"[^]*?당산역[^]*?현재 15분/)
  assert.match(panel,/14분 적용/)
  assert.doesNotMatch(panel,/16분 적용/)
  const letter=meetingText(data,chosen,decide(data,chosen),'주소').split('\n')
  assert.deepEqual(letter.slice(0,4),['컴포즈커피 당산중앙점에서 볼까?','18:40쯤 만나자.','나는 강남역에서 18:00에 출발','너는 당산역에서 18:15에 출발'])
  assert.ok(letter[4].includes('8번 출구') && letter.at(-1)==='주소')
})

test('equal arrival and waiting times can still change which traveller waits',()=>{
  const offer=suggest()
  const brand=offer.first.brand.id
  const plan={...base,brand,start:1080}
  const {pick,choice}=decide(data,plan)
  assert.deepEqual(pick.arrival,[20,40])
  assert.deepEqual(choice.arrival,[40,20])
  assert.deepEqual(result(choice),['당산역','컴포즈커피 당산중앙점',40,20])
  assert.equal(choice.station,plan.b)
  assert.equal(offer.firstOther.store,choice.store)
  assert.match(choiceProof(data,offer,base),/여기선 내가 20분 대기[^]*당산역에선 친구가 20분/)
  const chosen={...plan,pin:{station:choice.station,store:choice.store}}
  const hash=meetHash(data,chosen,choice)
  assert.deepEqual(readMeeting(hash,[data]).result.pick.arrival,[40,20])
  assert.match(meetingText(data,chosen,decide(data,chosen),hash),/^컴포즈커피 당산중앙점에서 볼까\?\n18:40쯤 만나자\.[^]*네가 20분쯤 먼저/)
  assert.notEqual(decide(data,exclude(plan,choice.store)).choice?.store,choice.store)
  const prior=suggest({brand,before:{station:offer.pick.station,store:offer.pick.store}})
  assert.equal(prior.agreed.store,offer.pick.store)
  assert.equal(prior.firstOther,null)
  assert.ok(steps.includes('act_meet_wait_swap'))
})

test('either traveller can take the wait without delaying a meeting, even with unequal waits',()=>{
  const trip={...base,a:id('가락시장'),b:id('신대방삼거리'),start:1080}
  const offer=decide(data,trip)
  const pin=offer.firstOther
  const plan={...trip,brand:offer.first.brand.id}
  const {pick,choice}=decide(data,plan)
  assert.deepEqual(result(pick),['사당역','컴포즈커피 방배우성점',41,3])
  assert.deepEqual(result(choice),['총신대입구역','컴포즈커피 총신대입구역1번출구점',41,6])
  assert.equal(pin.store,choice.store)
  assert.match(choiceProof(data,offer,trip),/여기선 내가 3분 대기[^]*총신대입구역에선 친구가 6분/)
  const chosen={...plan,pin:{station:choice.station,store:choice.store}}
  const hash=meetHash(data,chosen,choice)
  const received=readMeeting(hash,[data])
  assert.deepEqual(received.result.pick.arrival,[41,35])
  assert.match(meetingText(data,chosen,received.result,hash),/18:41[^]*네가 6분쯤 먼저 도착/)
  assert.equal(decide(data,{...plan,before:pin}).firstOther,null)
  assert.notEqual(decide(data,exclude(plan,choice.store)).choice?.store,choice.store)
  assert.ok(steps.includes('act_meet_wait_shift'))
})

test('same meeting time is not enough when the same person waits or both arrive together',()=>{
  const pair=(mine,theirs)=>({at:Math.max(mine,theirs),arrival:[mine,theirs]})
  const early=pair(38,41)
  for (const t of [pair(35,41),pair(41,41),pair(40,37),pair(42,35),null]){
    assert.equal(oppositeWait(t,early),false)
    assert.equal(oppositeWait(early,t),false)
  }
  assert.ok(oppositeWait(early,pair(41,35)))
  assert.ok(oppositeWait(pair(41,35),early))
})

test('a slightly later coffee can mean less waiting, and either place can be sent',()=>{
  const trip={...base,a:id('가락시장'),b:id('강남구청'),gap:5,start:1080}
  const deal=decide(data,trip)
  assert.deepEqual(result(deal.kept),['구의역','빽다방 구의역점',26,3])
  assert.deepEqual(result(deal.pick),['건대입구역','컴포즈커피 건대스타시티몰점',25,6])
  const {station,store}=deal.choice
  const stay={...trip,pin:{station,store}}
  const alt=decide(data,stay)
  assert.deepEqual(result(alt.pick),result(deal.kept))
  assert.deepEqual(result(alt.fastest),result(deal.pick))
  const first=meetHash(data,trip,deal.pick)
  const second=meetHash(data,stay,alt.pick)
  assert.equal(readMeeting(first,[data]).result.pick.store,deal.pick.store)
  const opened=readMeeting(second,[data])
  assert.deepEqual(opened.plan,stay)
  assert.match(meetingText(data,stay,alt,second),/구의역점[^]*18:26/)
  assert.equal(opened.result.pick.store,store)
  assert.equal(readMeeting(second.replace('/PN','/N'),[data]),null)
  assert.equal(readMeeting(first.replace('/N','/PN'),[data]),null)
  assert.equal(!!decide(data,exclude(stay,store)).pinned,false)
  for (const pin of [false,null,{store:-1,station:0},{store:1,station:0.75}]) assert.equal(validPlan({...trip,pin}),false)
  const meta=meetData(sample,null,'/')
  const view=meetView(meta,meta.current,trip,deal)
  assert.ok(view.includes('1분 일찍 만나면 대기는 3분 더 길어요'))
  for (const event of ['stay','move','renew','inspect']) assert.ok(steps.includes('act_meet_'+event))
})

test('a reply can keep the agreed place without resetting either clock',()=>{
  const {station,store}=suggest().pick
  const plan={...base,a:base.b,b:base.a,start:1080,gap:-25,before:{station,store},pin:{station,store}}
  const r=decide(data,plan)
  assert.equal(r.pick.at,41)
  assert.equal(r.fastest.at,37)
  assert.equal(r.fastest.station,id('영등포구청'))
  const ticket=meetHash(data,plan,r.pick)
  const answer=readMeeting(ticket,[data])
  assert.equal(answer.result.pick.store,store)
  assert.equal(answer.result.pick.wait,11)
  assert.match(meetingText(data,plan,r,ticket),/18:41[^]*18:25[^]*18:00/)
  assert.equal(!!decide(data,{...plan,brand:brand('컴포즈커피')}).pinned,false)
})

test('the sample and its explanations count only comparable answers',()=>{
  assert.equal(data.rows.length,5)
  assert.deepEqual(data.omitted,['Naver AI Tab'])
  const html=meetView(meetData(sample,null,'/'))
  assert.ok(html.includes('AI 6곳 중 5곳') && html.includes('네이버 AI탭은 1~6위'))
  const changed=meetData({...sample,week:'2027-01-03'},null,'/')
  assert.ok(!meetView(changed).includes('메가커피 하나라'))
})

test('removing one mention reveals a place where neither person waits',()=>{
  const first=suggest()
  const other=singleLoss(data,base,first.pick)
  assert.deepEqual(result(other),['대림역','메가커피 대림역점',33,0])
  assert.deepEqual([first.pick.exit,other.exit],['6','11'])
  assert.equal(singleLoss(data,{...base,brand:brand('더리터')},first.pick),null)
  const pin={station:other.station,store:other.store}
  const link=meetHash(data,{...base,pin},other)
  const opened=readMeeting(link,[data])
  assert.equal(opened.result.pick.exit,'11')
  assert.equal(opened.result.fastest.exit,'6')
  assert.ok(steps.includes('act_meet_instead'))
})

test('one third place mention can spare the late traveller a train ride',()=>{
  const plan={...base,a:id('홍제'),b:id('지축')}
  const {pick}=decide(data,plan)
  const other=singleLoss(data,plan,pick)
  assert.deepEqual(result(pick),['지축역','더리터 지축역점',19,0])
  assert.deepEqual(result(other),['연신내역','빽다방 연신내사거리점',28,14])
  assert.equal(directions(plan.b,pick.station).length,0)
})

test('the all-origin comparison keeps the actual gap, explains the tail and can stop early',async()=>{
  const report=await study(data)
  assert.deepEqual([report.pairs,report.earlier,report.equal],[57360,36487,20873])
  const [item]=report.singleMention
  assert.deepEqual([item.pairs,item.waitMore,item.waitSame,item.waitLess,item.five,item.max],[1300,478,420,402,10,9])
  assert.deepEqual(item.lateOrigins,{'지축역':10})
  assert.deepEqual(item.example,{a:id('홍제'),b:id('지축'),withMention:19,withoutMention:28,wait:0})
  const example=studyText(report,item.name,{data,root:'/',reverse:false})
  assert.match(example,/56,060쌍\(97\.73%\)[^]*홍제역과 지축역[^]*28분에서 19분/)
  const href=example.match(/href="\/([^"]+)"/)[1]
  assert.deepEqual(readSearch(href,[data]).plan,{...base,a:id('홍제'),b:id('지축')})
  assert.equal(readMeeting(href,[data]),null)
  assert.ok(steps.includes('act_meet_example'))
  assert.match(studyText(report,null),/36,487쌍/)
  assert.match(studyText(report,item.name),/1,300쌍[^]*478쌍[^]*10쌍[^]*지축역/)
  const changed=await study(data,{gap:-5,near:true})
  assert.equal(changed.gap,5)
  assert.equal(changed.singleMention[0].pairs,1244)
  assert.equal(changed.singleMention[0].waitMore,384)
  const reverse=studyText(changed,item.name,{data,root:'/',reverse:true})
  const plan=readSearch(reverse.match(/href="\/([^"]+)"/)[1],[data]).plan
  assert.equal(plan.gap,-5)
  const fastest=decide(data,plan).pick
  assert.equal(fastest.at,changed.singleMention[0].example.withMention)
  assert.equal(singleLoss(data,plan,fastest).at-fastest.at,changed.singleMention[0].max)
  const further=await study(data,{gap:5,near:false})
  assert.equal(further.singleMention[0].pairs,1130)
  assert.equal(further.singleMention[0].waitMore,549)
  assert.equal(await study(data,base,()=>false),undefined)
  assert.ok(steps.includes('act_meet_study'))
})

test('even two branches of the same chain at the same exit have distinct names or streets',()=>{
  const points=optionsForMeeting(data,{...base,near:false})
  let cases=0
  for (const a of points) for(const b of points){
    if(a.store>=b.store || a.station!==b.station || a.exit!==b.exit) continue
    assert.notEqual(stopLabel(a,b),stopLabel(b,a))
    if(a.brand.id===b.brand.id)cases++
    if(shopTitle(a)===shopTitle(b)) {
      assert.equal(stopLabel(a,b),a.branch[2])
      const text=meetingText(data,base,{agreed:true,kept:a,pick:b},'')
      assert.ok(text.includes(a.branch[2])&&text.includes(b.branch[2]))
    }
  }
  assert.equal(cases,16)
})

test('internal searches keep both origins without swapping sides or carrying the previous brand',()=>{
  const plan={...base,a:id('공덕'),b:id('영등포시장'),start:1064,brand:brand('우지')}
  const q=searchHash(data,plan)
  assert.ok(q.startsWith('#trip/meet/from/'))
  assert.deepEqual(readSearch(q,[data]).plan,{...plan,brand:''})
  assert.equal(readMeeting(q,[data]),null)
  assert.equal(readSearch(meetHash(data,plan,decide(data,plan).pick),[data]),null)
  for (const bad of [q+'.',q+'/',q.replace(data.ref,'abc'),q.replace('1064','1440'),q.replace('1064','01'),q+'?a',q.slice(0,-4),null])
    assert.equal(readSearch(bad,[data]),null)
  assert.equal(readSearch(q,[]),null)
  assert.equal(searchHash(data,{...plan,gap:46}),'')
  for (const gap of [-45,0,45]) for(const near of [true,false]) for(const start of [undefined,0,1439]) {
    const exact={...base,near,gap}
    if (start!==undefined) exact.start=start
    assert.deepEqual(readSearch(searchHash(data,exact),[data]).plan,exact)
  }
})

test('a lower-ranked faster option identifies the actual answer, walk and expected savings',()=>{
  const plan={...base,a:id('공덕'),b:id('영등포시장')}
  const meta=meetData(sample,null,'/')
  const text=meetView(meta,data,plan)
  assert.match(text,/우지커피에서 <b>약 3분 일찍[^]*네이버 AI 브리핑 5위[^]*친구는 걸어서 5분/)
  assert.match(text,/기본은 AI별 3위까지/)
  const reverse=meetView(meta,data,{...plan,a:plan.b,b:plan.a,gap:-15})
  assert.match(reverse,/나는 걸어서 5분/)
})

test('the expanded option needs to improve meeting time, respects exclusions and can be reversed',()=>{
  const plan={...base,a:id('공덕'),b:id('영등포시장')}
  const {pick,beyond}=decide(data,plan)
  assert.deepEqual(result(pick),['영등포구청역','빽다방 영등포구청역점',23,5])
  assert.deepEqual(result(beyond),['영등포시장역','우지커피 영등포시장역점',20,3])
  assert.equal(beyond.brand.ranks[0].rank,5)
  const manual=decide(data,{...plan,brand:beyond.brand.id})
  assert.equal(manual.pick.store,beyond.store)
  assert.equal(manual.unrestricted.store,pick.store)
  assert.equal(manual.beyond,null)
  assert.notEqual(decide(data,exclude(plan,beyond.store)).beyond?.store,beyond.store)
  assert.equal(suggest().beyond,null)
})

test('the rank disclosure includes mentions outside the default three',()=>{
  const plan={...base,a:id('홍대입구'),b:id('왕십리'),gap:12}
  const r=decide(data,plan),proof=choiceProof(data,r,plan)
  assert.equal(r.pick.brand.ranks.length,5)
  assert.equal(r.pick.brand.top,3)
  assert.match(proof,/메가커피 순위 보기 \(AI 5곳 중 3곳에서 3위 안\)/)
  for(const hit of r.pick.brand.ranks)assert.ok(proof.includes(hit.service+'</span><b>'+hit.rank+'위'))
  assert.ok(steps.includes('act_meet_ranks') && steps.includes('act_meet_beyond'))
  assert.ok(steps.includes('act_meet_choose_first'))
})

test('the first document contains a result, a dated source, a brand route and an accessible fall back',()=>{
  const html=meetView(meetData(sample,null,'/'))
  for (const s of ['대림역','더리터','2026-12-27','/brand/cafe/','/question/cafe/','/category/food/','/ko-kr/q/cafes-transactional-general','<noscript>']) assert.ok(html.includes(s),s)
  assert.ok(!html.includes(' style='))
  assert.equal(meetingPage(sample,{kind:'brand',question:sample.questions[0],item:{id:brand('더리터')}}).meeting.focus,brand('더리터'))
  assert.equal(meetingPage(sample,{kind:'category',path:'category/leisure/'}),undefined)
  assert.ok(steps.includes('act_meet_delay') && steps.includes('act_meet_preview'))
  assert.equal(steps.filter(v=>v.startsWith('act_meet_')).length,new Set(steps.filter(v=>v.startsWith('act_meet_'))).size)
})
