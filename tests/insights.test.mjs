import test from 'node:test'
import assert from 'node:assert/strict'
import { answerPair, candidates, compareCandidates, comparisonText, missingServices, exclusionNote, comparedWeeks, discovery, newRecommendation, pairedFact, openingPair, reversals, selections, serviceName, spotlight } from '../public/lib/insights.mjs'
import { linkedDomains } from '../public/lib/game.mjs'

const line = (lane, ids, domains = []) => ({
  lane, domains, stops: ids.map((id, i) => ({ id, name: '후보 ' + id, rank: i + 1 }))
})

test('short labels distinguish services on the same platform', () => {
  assert.deepEqual(['ChatGPT Example', 'Naver AI Briefing', 'Claude Test', 'Gemini Test',
    'Google AI Overviews', 'Naver AI Tab'].map(serviceName),
  ['GPT', 'N 브리핑', '클로드', '제미나이', '구글 개요', '네이버 탭'])
  assert.equal(serviceName('네이버 AI 브리핑'), serviceName('naver_ai-briefing'))
  assert.equal(serviceName('네이버 AI 탭'), serviceName('Naver AI Tab'))
  assert.equal(serviceName('구글 AI 개요'), serviceName('Google AI Overview'))
})

test('initial choices use first-place counts with coverage as a tiebreaker', () => {
  const lines = [line(0, ['a', 'c']), line(1, ['b', 'c']), line(2, ['b', 'c']), line(4, ['c', 'b'])]
  assert.deepEqual(candidates(lines), [
    { id: 'b', name: '후보 b', first: 2, count: 3 },
    { id: 'c', name: '후보 c', first: 1, count: 4 },
    { id: 'a', name: '후보 a', first: 1, count: 1 }
  ])
})

test('only answers containing both IDs contribute, preserving actual ranks through sixth', () => {
  const lines = [line(0, ['a', 'b']), line(2, ['x', 'b', 'c', 'd', 'e', 'a']),
    line(3, ['a', 'c']), line(4, ['d', 'b']), line(5, ['x', 'y'])]
  assert.deepEqual(compareCandidates(lines, ['a', 'b']), {
    ranks: [[1, 2], [6, 2], [1, null], [null, 2], [null, null]],
    earlier: [1, 1]
  })
  assert.deepEqual(compareCandidates(lines, ['e', 'y']).earlier, [0, 0])
})

test('citation pair stays within the playing lanes and uses full answers', () => {
  const shared = Array.from({ length: 20 }, (_, i) => `site-${i}.example`)
  const lines = [
    line(0, ['a', 'b'], ['extra.example']), line(2, ['b', 'c'], ['extra.example']),
    line(4, ['a', 'c'], shared), line(5, ['a', 'd'], [...shared].reverse())
  ]
  const rows = [{ lane: 2 }, { lane: 4 }, { lane: 5 }]
  const indices = answerPair(lines, rows)
  assert.deepEqual(indices, [2, 3])
  assert.deepEqual(linkedDomains(lines, indices), [...shared].sort())
  assert.deepEqual(answerPair(lines, rows.slice(0, 2)), [1, 2])
  assert.deepEqual(answerPair(lines), [0, 1])
  assert.deepEqual(linkedDomains(lines, [1, 2]), [])
})

test('no overlap in the visible prefix never implies absence from the full answer', () => {
  assert.match(comparisonText([0, 0],6), /최대 6위.*두 이름이 함께 나오지 않아요/)
  assert.match(comparisonText([4, 1],6), /비교한 AI 6곳 중 5곳이 둘 다 6위 안에 넣었어요/)
})

test('the discovery follows the matched name and the most informative order reversal', () => {
  const lines = [line(0, ['a', 'b', 'c']), line(1, ['a', 'b', 'c']), line(3, ['b', 'a', 'c']),
    line(4, ['a', 'c']), line(5, ['a', 'c'])]
  const board = { questions: [{ topic:'cafe', lines }] }
  const insight = discovery(board, { topic:'cafe', rows:lines.slice(0, 3) }, lines[0].stops[0])
  assert.deepEqual(insight.pair, ['a', 'b'])
  assert.match(insight.heading, /3곳/)
  assert.match(insight.text, /후보 a 먼저 2곳, 후보 b 먼저 1곳/)
})

test('unanimous lanes can be contrasted with a different service outside the board', () => {
  const lines = [line(0, ['a', 'b']), line(1, ['a', 'c']), line(3, ['a', 'b']), line(4, ['c', 'a'])]
  const board = { services:['One','Two','Three','Four','ChatGPT'], questions:[{ topic:'city', lines }] }
  const insight = discovery(board, { topic:'city', rows:lines.slice(0, 3) }, lines[0].stops[0])
  assert.deepEqual(insight.pair, ['a', 'c'])
  assert.equal(insight.text, '이 판 3곳은 후보 a, GPT 1위는 후보 c')
  assert.equal(discovery(board, { topic:'city', rows:lines }, { id:'x' }), undefined)
})

test('manual pairs persist per topic and edition, including when no durable store is available', () => {
  const data = new Map()
  const storage = () => ({ getItem:key=>data.get(key), setItem:(key, value)=>data.set(key, value) })
  const first = selections('w1', storage)
  const ids = ['a', 'b']
  first.set('city', ids)
  ids[0] = 'x'
  first.set('movie', ['d', 'e'])
  const restored = selections('w1', storage)
  assert.equal(restored.topic(), 'movie')
  assert.deepEqual(restored.get('city'), ['a', 'b'])
  assert.deepEqual(restored.get('movie'), ['d', 'e'])
  assert.equal(selections('w2', storage).get('city'), undefined)
  const local = selections('w1', () => { throw Error('Storage blocked') })
  local.set('movie', ['a', 'c'])
  assert.deepEqual(local.get('movie'), ['a', 'c'])
  data.set('jjp:compare:w1:pair:city', '[1,"b"]')
  assert.equal(selections('w1', storage).get('city'), undefined)
})

test('an empty comparison of the most frequent leaders gives way to an order reversal', () => {
  const lines = [line(0,['a','d','c']),line(1,['a','d']),line(2,['b','c','d']),
    line(3,['b','e']),line(4,['a','f'])]
  const ranked = candidates(lines)
  assert.deepEqual(ranked.slice(0,2).map(item=>item.id), ['a','b'])
  const ids = openingPair(lines,ranked).map(i=>ranked[i].id)
  assert.deepEqual(ids, ['d','c'])
  assert.deepEqual(compareCandidates(lines,ids).earlier, [1,1])
  assert.deepEqual(openingPair([line(0,['x','y']),line(1,['x','z'])]),[0,1])
})

test('different services with identical short labels remain distinguishable', () => {
  const services = ['Model A','Model B','Claude']
  assert.deepEqual(services.map(name=>serviceName(name,services)),['Mod 1','Mod 2','클로드'])
})

test('the recap prefers a real dissenting first choice and avoids unreadable card text', () => {
  const dissent = { text:'한 판에서만 일치', priority:30 }
  const flip = { text:'가 1 대 2 나', priority:13 }
  const long = { text:'가'.repeat(80), priority:30 }
  assert.equal(spotlight([long,undefined,flip,dissent]),dissent)
  assert.equal(spotlight([long,flip]),flip)
  assert.equal(spotlight([undefined,long]),undefined)
})

test('weekly comparison uses the same registered pair, question, measurement and complete service name', () => {
  const snapshot = (week,services,lines)=>({
    week, version:'7.1', services, questions:[{topic:'city',slug:'same',question:'Same?',lines}]
  })
  const old = snapshot('2026-12-13',['North','West','East','South'],[
    line(0,['a','b']),line(1,['b','a']),line(2,['a','d']),line(3,['b','x','a'])
  ])
  const now = snapshot('2026-12-20',['West','East','North','New'],[
    line(0,['b','x','a']),line(1,['a','b']),line(2,['b','a']),line(3,['b','a'])
  ])
  const compare = ()=>comparedWeeks(now,old,'city',['a','b'])
  assert.deepEqual(compare(),{
    names:['후보 a','후보 b'],
    rows:[{service:'West',then:[2,1],now:[3,1],reversed:false},
      {service:'North',then:[1,2],now:[2,1],reversed:true}]
  })
  assert.match(comparedWeeks(now,old,'city',['a','d']).reason,/두 이름/)
  assert.deepEqual(comparedWeeks(now,{...old,version:'7.0'},'city',['a','b']),compare())
  assert.match(comparedWeeks(now,{...old,version:'6.0'},'city',['a','b']).reason,/측정 기준/)
  assert.match(comparedWeeks(now,{...old,week:'2026-12-06'},'city',['a','b']).reason,/바로 지난주/)
  old.questions[0].question='Other?'
  assert.match(compare().reason,/같은 질문/)
  old.questions[0].question='Same?'
  old.questions[0].lines[0].stops[0].name='Renamed'
  assert.match(compare().reason,/두 이름/)
})

test('a past choice offers only the preceding reference and pair, with no local ranks to trust', () => {
  const map = new Map()
  const storage = ()=>({getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)})
  const old='1'.repeat(20), ids=['a'.repeat(12),'b'.repeat(12)]
  selections(old,storage,'2026-12-13').set('city',ids)
  const current=selections('2'.repeat(20),storage,'2026-12-20')
  assert.deepEqual(current.previous('city'),{ref:old,ids})
  assert.equal(current.previous('cafe'),undefined)
  assert.equal(selections('3'.repeat(20),storage,'2026-12-27').previous('city'),undefined)
  map.set('jjp:selected-week:2026-12-13','invalid')
  assert.equal(current.previous('city'),undefined)
})

test('two open tabs can alternate changes without losing a different question or its history',()=>{
  const map = new Map()
  const storage = ()=>({getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)})
  const ref='1'.repeat(20)
  const a=selections(ref,storage,'2026-12-13'),b=selections(ref,storage,'2026-12-13')
  const ids=[1,2,3,4].map(n=>String(n).repeat(12))
  a.set('cafe',ids.slice(0,2))
  b.set('movie',ids.slice(-2))
  assert.equal(a.topic(),'movie')
  a.set('cafe',ids.slice(1,3))
  assert.deepEqual(b.get('cafe'),ids.slice(1,3))
  assert.deepEqual(a.get('movie'),ids.slice(-2))
  assert.equal(b.topic(),'cafe')
  const future=selections('2'.repeat(20),storage,'2026-12-20')
  assert.deepEqual(future.previous('cafe'),{ref,ids:ids.slice(1,3)})
  assert.deepEqual(future.previous('movie'),{ref,ids:ids.slice(-2)})
})

test('a read-only tab keeps its own change while older saved choices remain unchanged',()=>{
  const saved=new Map([['jjp:compare:alpha',JSON.stringify({last:'cafe',pairs:{cafe:['a','b']}})]])
  const storage = ()=>({getItem:k=>saved.get(k),setItem:()=>{throw Error('Quota exceeded')}})
  const a=selections('alpha',storage)
  assert.equal(a.topic(),'cafe')
  assert.deepEqual(a.get('cafe'),['a','b'])
  assert.equal(a.set('cafe',['a','c']),false)
  assert.deepEqual(a.get('cafe'),['a','c'])
  assert.deepEqual(selections('alpha',storage).get('cafe'),['a','b'])
})


test('custom first results count the original pair separately on the board and across all answers',()=>{
  const lines=[line(0,['a','b']),line(1,['b','a']),line(2,['c','b']),line(3,['d','a'])]
  const board={questions:[{topic:'cafe',lines}]}
  const fact=rows=>pairedFact(board,{topic:'cafe',rows},['b','a'])
  assert.match(fact(lines.slice(0,3)).placement,/순서가 갈려/)
  assert.match(fact(lines.slice(1)).placement,/한 가지 순서만/)
  assert.match(fact(lines.slice(2)).placement,/서로 다른 줄/)
  assert.equal(fact(lines.slice(2)).text,'후보 b 먼저 1곳, 후보 a 먼저 1곳')
  assert.equal(fact(lines.slice(2)).heading,'비교한 AI 4곳 중 2곳이 둘 다 6위 안에 넣었어요')
  assert.equal(fact([lines[3]]),null)
  const zero=pairedFact(board,{topic:'cafe',rows:lines.slice(2)},['c','d'])
  assert.match(zero.heading,/최대 6위.*두 이름이 함께 나오지 않아요/)
  assert.equal(zero.text,'후보 c / 후보 d')
})

test('the shortcut shows only real reversals, with playable reversals on the first board first',()=>{
  const lines=[line(0,['a','b','c','d']),line(1,['c','b','a','d']),line(2,['a','b','d'])]
  const options = candidates(lines)
  const result = reversals(lines,options,ids=>{
    if (!ids.includes('c')) return null
    return {split:ids.includes('a')}
  })
  assert.equal(result.length,3)
  assert.deepEqual(result.map(r=>r.indices.map(i=>options[i].id).sort().join('')),['ac','bc','ab'])
  assert.deepEqual(result.map(r=>[r.count,r.playable,r.split]),[[2,true,true],[2,true,false],[3,false,false]])
  assert.deepEqual(reversals(lines.slice(0,1), options,()=>null),[])
})


test('a custom result shows the two real opposite orders even when one rank is outside the board',()=>{
  const lines=[line(0,['a','b','c']),line(1,['b','c','d','e','a']),line(2,['b','c','d'])]
  const board={questions:[{topic:'cafe',lines}]}
  const rows=lines.map(row=>({...row,stops:row.stops.slice(0,3)}))
  const result=pairedFact(board,{topic:'cafe',rows},['a','b'])
  assert.equal(result.split,false)
  assert.deepEqual(result.examples.map(({lane,first,second})=>[lane,first.name,first.rank,second.name,second.rank]),
    [[0,'후보 a',1,'후보 b',2],[1,'후보 b',1,'후보 a',5]])
  assert.deepEqual(pairedFact(board,{topic:'cafe',rows},['b','c']).examples,[])
  assert.deepEqual(pairedFact(board,{topic:'cafe',rows:lines},['b','a']).examples,result.examples.slice().reverse())
})


test('the comparison labels count eligible answers and identify missing services',()=>{
  const services=['ChatGPT','Claude','Gemini','Google AI Overviews','Naver AI Tab','Naver AI Briefing']
  const lines=[0,1,4,5].map(lane=>line(lane,['a','b']))
  const omitted=missingServices(services,lines)
  assert.deepEqual(omitted,services.slice(2,4))
  assert.equal(exclusionNote(services,omitted),'비교할 답변 미확인으로 제미나이, 구글 개요 제외')
  assert.equal(exclusionNote(services,[]),'')
  assert.match(comparisonText(compareCandidates(lines,['a','b']).earlier,lines.length),/^비교한 AI 4곳 중 4곳/)
})

test('a new lane or a deeper row gives a returning topic a fresh, verifiable pair',()=>{
  const rows=[line(0,['a','b','c']),line(1,['b','c','d']),line(2,['c','b','d'])]
  const previous={topic:'city',rows}
  const board={services:['Gemini','West','East','ChatGPT']}
  const extra={topic:'city',rows:[line(3,['z','b','c']),...rows]}
  assert.equal(newRecommendation(board,extra,null),undefined)
  assert.equal(newRecommendation(board,extra,{...previous,topic:'movie'}),undefined)
  const joined=newRecommendation(board,extra,previous)
  assert.equal(joined.heading,'이번 판에 새로 합류한 GPT')
  assert.deepEqual(joined.pair,['z','b'])
  assert.equal(joined.text,'후보 z 1위 → 후보 b 2위')
  const depth={topic:'city',rows:[line(0,['a','b','c','d']),...rows.slice(1)]}
  assert.deepEqual(newRecommendation(board,depth,previous).pair,['c','d'])
  assert.equal(newRecommendation(board,previous,previous),undefined)
})

test('the ordinary stage discovery prefers names that were on the board',()=>{
  const lines=[line(0,['a','b','c']),line(1,['a','b','d']),line(2,['b','a','d']),
    line(3,['x','a','b']),line(4,['a','x','b']),line(5,['a','x','b'])]
  const rows=[lines[0],lines[1]]
  const level={topic:'city',rows:[...rows,line(2,['c','a','d'])]}
  const q={topic:'city',lines:level.rows.concat(lines.slice(3))}
  const fact=discovery({questions:[q]},level,lines[0].stops[0])
  assert.ok(['b','c','d'].includes(fact.pair[1]))
})

test('a minor update preserves pairs while a major change or replacement AI cannot be counted',()=>{
  const snap=(week,version,model)=>({week,version,services:[model],
    questions:[{topic:'movie',question:'Q',slug:'q',lines:[line(0,['a','b'])]}]})
  const before=snap('2026-12-13','7.1','GPT-5')
  const now=snap('2026-12-20','7.2','GPT-5')
  const result=()=>comparedWeeks(now,before,'movie',['a','b'])
  assert.equal(result().rows.length,1)
  now.services[0]='GPT-6'
  assert.deepEqual(result().rows,[])
  now.version='8.0'
  assert.match(result().reason,/측정 기준/)
  now.version='7.2'
  now.questions[0].slug='new-q'
  assert.match(result().reason,/같은 질문/)
})

test('the weekly order uses the real fifth rank even when the playable line stops at two',()=>{
  const before = line(0,['w','x','b','y','a'])
  const short = line(0,['a','z'])
  const now = line(0,['a','z','b'])
  now.stops[2].rank=5
  const q={topic:'city',slug:'same',question:'Q'}
  const snapshot={services:['One'],version:'7.1'}
  const past={...snapshot,week:'2026-12-13',questions:[{...q,lines:[before]}]}
  const current={...snapshot,week:'2026-12-20',version:'7.2',questions:[{...q,lines:[short],answers:[now]}]}
  const result=comparedWeeks(current,past,q.topic,['a','b'])
  assert.deepEqual(result.rows,[{service:'One',then:[5,3],now:[1,5],reversed:true}])
  assert.equal(short.stops.length,2)
})

test('a comparison without a verified first place never provides the first recommendation',()=>{
  const lines=[line(0,['a','b']),line(1,['a','b']),line(2,['a','b'])]
  const extra=line(3,['b','a'])
  extra.stops.forEach(s=>s.rank+=2)
  const board={services:['One','Two','Three','Four'],questions:[{topic:'cafe',lines,answers:[...lines,extra]}]}
  const fact=discovery(board,{topic:'cafe',rows:lines},lines[0].stops[0])
  assert.doesNotMatch(fact.heading,/첫 추천/)
  assert.match(fact.text,/후보 b 먼저 1곳/)
})
