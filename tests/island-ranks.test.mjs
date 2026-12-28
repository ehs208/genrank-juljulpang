import test from 'node:test'
import assert from 'node:assert/strict'
import {examples,islandTag} from '../public/lib/tripweeks.mjs'
import {slate} from '../public/lib/trip.mjs'
import {editions,tradeNote,nextReason} from '../public/lib/tripevidence.mjs'
import {repeatedRanks,ifIncluded} from '../public/lib/tripcheck.mjs'

// Dated rank positions only. See docs/guide.md, saved 2026-12-28.
// https://www.genrank.com/ko-kr/q/islands-visit-ko
const observed=[["코사무이","세인트루시아"],["몰디브","포르투 산투"],["갈라파고스","프랄랭"],["로포텐 제도"],["큐라소"],["자메이카"]]
const rows=[
  ['GPT-6 Luna',[["29be491c59a2","제주",1],["2a86adf0f4ae","오키나와",3],["09fff0632c0d","발리",5]]],
  ['Naver AI Briefing',[["32544b4be898","울릉도",1],["5e94b21a6981","거제도",2],["fb758e3ecfab","외도",3],["1818c3f75396","내도",4],["d3f2c21c631a","거제 해금강",5],["1381661a5d18","지심도",6]]],
  ['Claude Haiku 5.5',[["96c8ae976b43","로포텐 제도",4],["6e7f530c6098","큐라소",5],["d82223532757","자메이카",6]]],
  ['Gemini 3.5 Flash-Lite',[["168c6781affb","마우이",1],["09fff0632c0d","발리",2],["6bc357fd51a3","누사 렘봉안",3],["32e63cbf10c8","누사 페니다 섬",4],["d1b7f524cc5e","산토리니",5],["436ae13c496e","크레타",6]]],
  ['Google AI Overviews',[["70c052f728a5","소매물도",1],["29be491c59a2","제주",2],["5e94b21a6981","거제도",3],["878127c4eeec","거문도",4],["b6309ea9701f","청산도",5],["7f98ba266a49","선재도",6]]],
  ['Naver AI Tab',[["af22576a668c","강화도",1],["5ee5a9804c84","이시가키섬",2],["6924cd77747a","선유도",3],["32544b4be898","울릉도",4],["76a071c282eb","우도",5],["8d10649b5903","피피섬",6]]]
].map(([service,items])=>({service,stops:items.map(([id,name,rank])=>({id,name,rank}))}))
const week={week:'2026-12-27',version:'7.3',rows,question:'여행하기 가장 좋은 섬은 어디인가?'}
week.reference=islandTag(week.week,week.version,week.question,rows)
const found=slate(week)

test('같은 등수가 두 번 나온 칸은 대조에만 쓰고 투표 후보에서는 비워 둔다',()=>{
  const {service,stops}=rows[2]
  assert.equal(service,'Claude Haiku 5.5')
  const pairs=repeatedRanks(week,service)
  assert.deepEqual(pairs,observed.slice(0,3))
  assert.deepEqual(stops.map(s=>[s.rank,s.name]),observed.slice(3).map(([name],i)=>[i+4,name]))
  const text=editions(found)
  for (const pair of pairs) assert.ok(text.includes(pair.join(', ')+' (제외)'))
  assert.equal(repeatedRanks(examples[0],service),null)
  assert.equal(repeatedRanks({...week,week:'2026-12-20'},service),null)
  assert.equal(repeatedRanks({...week,rows:rows.slice(1)},service),null)
  assert.equal(repeatedRanks(week,'Naver AI Tab'),null)
  const {before,after}=ifIncluded(found)
  assert.deepEqual([before.size,before.count,after.size,after.count],[4,4,4,28])
  assert.deepEqual(found.picks.map(p=>p.name),['제주','울릉도','마우이','로포텐 제도'])
  assert.ok(after.ids.includes('세인트루시아'))
})

test('바로 전 후보와 새로 들어온 섬에 당시의 추천 순위를 붙인다',()=>{
  const text=tradeNote(found,[week,...examples])
  assert.match(text,/겹친 순위를 빼면 제주 한 곳, 포함하면 3곳.*ChatGPT 1위, 구글 AI 개요 2위/)
  const others=slate(week,{...found.choice,skip:[found.ids[2]]})
  assert.ok(others.picks.some(p=>p.name==='발리'))
  const why=nextReason(others,others.ids.filter(id=>!found.ids.includes(id)))
  assert.match(why,/발리 추천 이유 보기[^]*Gemini[^]*2위 발리/)
  assert.match(why,/2026-12-27[^]*genrank.com\/ko-kr\/q\/islands-visit-ko/)
  const local=slate(week,{...found.choice,local:true})
  assert.match(nextReason(local),/국내 섬은 누가 추천했을까[^]*1위 제주/)
  assert.equal(nextReason(found),'')
})

test('제주를 빼면 왜 마우이도 바뀌는지 첫 비교에서 설명한다',()=>{
  const removed=found.picks.find(s=>s.name==='제주')
  const next=slate(week,{...found.choice,skip:[removed.id]})
  assert.deepEqual(next.steps.map(s=>s.size).slice(1,3),[5,4])
  const added=next.ids.filter(id=>!found.ids.includes(id))
  assert.equal(added.length,2)
  const why=nextReason(next,added)
  assert.match(why,/4위까지는 최소 5곳[^]*5위까지 보면 4곳/)
  assert.match(why,/2위 발리/)
})
