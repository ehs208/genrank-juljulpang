import test from 'node:test'
import assert from 'node:assert/strict'
import {apps,allPairs,crossings,neighbors,compareMethods,countClue,leadPreview,countPreview,countChallenge} from '../public/lib/ranks.mjs'
import {answers,archive,fixed,orderGame,wonRound,giftHash,readGift,puzzleClips,revealedBy} from '../public/lib/tape.mjs'
import {orderPanel} from '../public/lib/tapeview.mjs'

test('원 순위의 빈칸을 지우지 않고 양쪽 순서와 답 개수를 센다',()=>{
  for (const [a,b] of allPairs) {
    const pair=[a,b]
    const ballots=archive.map(row=>Array.from({length:row.length},(_,n)=>row.ranks.indexOf(n+1)))
    const rows=ballots.filter(items=>pair.every(i=>items.includes(i)))
    const order=(x,y)=>rows.filter(items=>items.indexOf(x)<items.indexOf(y)).length
    const next=(x,y)=>rows.filter(items=>items[items.indexOf(x)+1]===y).length
    const all=[order(a,b),order(b,a)], close=[next(a,b),next(b,a)]
    const stats=crossings(archive,pair), round=neighbors(stats,pair)
    if (close[0]===close[1] || !Math.min(...close)) {
      assert.equal(round,null)
      continue
    }
    assert.deepEqual(round.close,close)
    assert.deepEqual(round.all,all)
    assert.equal(round.shared.length,rows.length)
    const opposite=neighbors(crossings(archive,[b,a]),[b,a])
    assert.equal(round.leader,opposite.leader)
    assert.equal(wonRound('app'+round.leader,stats,pair),true)
    assert.equal(wonRound('app'+opposite.leader,crossings(archive,[b,a]),[b,a]),true)
    assert.equal(orderGame({...fixed,weekly:true},pair,stats),null)
    const borders=rows.map(row=>{
      const i=row.indexOf(a),j=row.indexOf(b)
      return Math.abs(i-j)===2?row[(i+j)/2]:-1
    })
    const most=apps.map((_,id)=>borders.filter(n=>n===id).length)
    const top=Math.max(...most),middle=most.indexOf(top)
    const active=top>=2 && top+close[0]+close[1]<rows.length
    const extra=rows.filter((_,i)=>borders[i]===middle)
    const bonus=extra.filter(row=>row.indexOf(a)<row.indexOf(b)).length
    assert.equal(!!round.skip,active)
    assert.equal(round.skip?.id,opposite.skip?.id)
    if (active) {
      assert.equal(round.skip.id,middle)
      assert.deepEqual(round.skip.counts,[close[0]+bonus,close[1]+top-bonus])
      assert.deepEqual(round.skip.counts,opposite.skip.counts.toReversed())
    }
    for (const range of ['near','all',...(active?['skip']:[])]) {
      const html=orderPanel({pair,order:round,side:fixed,range,stats})
      const expected=range==='near'?close:range==='all'?all:round.skip.counts
      assert.ok(html.includes(expected[0]+'번') && html.includes(expected[1]+'번'))
      assert.equal(html.split('class="tp-samples"').at(-1).match(/<th scope="row">/g).length,expected[0]+expected[1])
      assert.ok(html.includes('출처: GenRank.com'))
      assert.ok(html.includes(fixed.first))
    }
  }
})

test('같은 서비스의 모델 교체와 두 시기의 구성을 분리해 역전을 다시 센다',()=>{
  const samples=crossings(archive,[0,1])
  const round=neighbors(samples,[0,1])
  const tally=compareMethods(round.skip.rows,samples.samples)
  assert.deepEqual(tally.total,{near:[7,4],chosen:[10,11]})
  assert.equal(tally.combinedOnly,true)
  assert.deepEqual(tally.periods,[
    {version:'4',first:'2026-10-25',last:'2026-11-29',near:[7,3],chosen:[8,7]},
    {version:'7',first:'2026-12-06',last:'2026-12-20',near:[0,1],chosen:[2,4]}
  ])
  assert.deepEqual(tally.services[0],{name:'Claude Haiku 5.5',count:5,extra:5,near:[7,4],chosen:[10,6]})
  assert.deepEqual(tally.services.find(s=>s.name==='Microsoft Copilot').chosen,[10,10])
  assert.equal(tally.services.find(s=>s.name==='Gemini').count,4)
  const full=compareMethods(round.shared,samples.samples)
  assert.equal(full.combinedOnly,false)
  assert.equal(full.services.length,7)
  for (const pair of allPairs) {
    const {samples}=crossings(archive,pair)
    const combine=neighbors({samples},pair)
    if (!combine) continue
    for (const rows of [combine.together,combine.skip?.rows,combine.shared].filter(Boolean)) {
      const {periods,total,services}=compareMethods(rows,samples)
      assert.equal(services.reduce((n,x)=>n+x.count,0),rows.length)
      for (const id of ['near','chosen']) for (const k of [0,1])
        assert.equal(periods.reduce((n,x)=>n+x[id][k],0),total[id][k])
      for (const {name,count,chosen} of services){
        const others=rows.filter(r=>name==='Gemini'?!r.ai.startsWith('Gemini '):r.ai!==name)
        const left=others.filter(r=>r.x<r.y).length
        assert.equal(rows.length-others.length,count)
        assert.deepEqual(chosen,[left,others.length-left])
      }
    }
  }
})

test('첫 짝은 중간에 다른 앱을 허용하면 선두가 바뀐다',()=>{
  const stats=crossings(archive,[0,1])
  const actual=neighbors(stats,[0,1])
  assert.deepEqual(actual.close,[7,4])
  assert.deepEqual(actual.all,[14,19])
  assert.equal(apps[actual.leader].short,'Spotify')
  assert.equal(wonRound('app1',stats,[0,1]),false)
  assert.equal(wonRound(false,stats,[0,1]),true)
  assert.equal(orderGame(fixed,[0,1],stats,false),null)
  assert.equal(orderGame(fixed,[0,1],stats,7),null)
  const memory=new Map(),storage=()=>({setItem:(k,v)=>memory.set(k,v),getItem:k=>memory.get(k)})
  const old=answers(fixed,storage)
  assert.equal(old.mark([1,0],'app1'),'app1')
  const again=answers(fixed,storage)
  assert.equal(again.mark([0,1],'app0'),'app1')
  assert.deepEqual(again.order([0,1]),[1,0])
  assert.equal(again.book.get('01'),'app1')
})

test('두 곡은 순서대로 읽고 잘린 링크나 선곡권이 섞인 주소를 거절한다',()=>{
  const pin='c'.repeat(20)
  for (const [title,second] of [['하나 / ? & #', '두 번째 / %1'],['첫'.repeat(80),'끝'.repeat(80)]]) {
    const hash=giftHash([0,3],title,4,pin,false,second)
    assert.deepEqual(readGift(hash),{pair:[0,3],title,depth:4,ref:pin,second})
    assert.equal(giftHash([0,3],title,4,pin,true,second),'')
    assert.equal(giftHash([0,3],'',4,pin,false,second),'')
    assert.equal(readGift(hash+'/third'),null)
    assert.equal(readGift(hash.slice(0,hash.lastIndexOf('/'))),null)
  }
  for (const tail of ['.','..','%','%0d','?title','0#bad','%E2%80%AE','x'.repeat(81),'']) {
    assert.equal(readGift('#tape/2/03/first/'+tail),null)
  }
  assert.equal(readGift('#tape/2/03!pick/first/next'),null)
})

test('횟수 문제를 푼 뒤에는 한쪽 총계에서 혼자 나온 수를 빼서 검산한다',()=>{
  assert.equal(countClue(['가','나'],[4,4],4),'')
  for (const pair of allPairs) {
    const stats=crossings(archive,pair)
    const clue=countClue(pair.map(i=>apps[i].short),stats.solo,stats.counts[3])
    if (!clue) continue
    const [appear,alone]=clue.match(/\d+(?=번)/g).map(Number)
    assert.ok(alone>0)
    assert.equal(appear-alone,stats.samples.filter(s=>s.meet>0 && s.meet<=3).length)
  }
})

test('친구의 새 링크는 같은 순서 문제를 열고 예전 링크의 질문과 주간판은 유지한다',()=>{
  for (const pair of allPairs) {
    const hasOrder=!!orderGame(fixed,pair,crossings(fixed.rows,pair))
    const near=giftHash(pair,'한 곡',4,'',false,'다음 곡',true)
    assert.equal(!!near,hasOrder)
    assert.equal(readGift(giftHash(pair,'한 곡',4))?.order,undefined)
    assert.equal(giftHash(pair,'',3,'c'.repeat(20),true,'',true),'')
    if (hasOrder) {
      assert.deepEqual(readGift(near),{pair,title:'한 곡',second:'다음 곡',depth:4,order:true})
      assert.deepEqual(readGift(giftHash(pair,'',4,'',true,'',true)),{pair,title:'',depth:4,pick:true,order:true})
    } else assert.equal(readGift('#tape/1/'+pair.join('')+'~4!near'),null)
  }
  for (const bad of ['01!near!near','01@'+'a'.repeat(20)+'!near','01!pick!near','01!near!pick!pick']) {
    assert.equal(readGift('#tape/1/'+bad),null)
  }
})

test('순서 문제에서 고른 비교만 보낸다. 없는 범위나 주간판의 비교는 열지 않는다',()=>{
  const title='첫 곡 / 100%!', second='둘째 #?', pin='a'.repeat(20)
  for (const pair of allPairs.flatMap(p=>[p,p.toReversed()])) {
    const round=orderGame(fixed,pair,crossings(fixed.rows,pair))
    for (const range of ['skip','all']) {
      const enabled=!!round && (range==='skip'?!!round.skip:round.shared.length>round.together.length)
      const flag=pair.join('')+'~4!near!'+range
      assert.equal(!!readGift('#tape/1/'+flag),enabled)
      assert.equal(giftHash(pair,title,4,pin,false,'',true,range),'')
      assert.equal(giftHash(pair,title,4,'',false,'',false,range),'')
      for (const [track,extra,pick] of [[title,second,false],[title,'',false],[title,'',true],['','',true],['','',false]]) {
        const hash=giftHash(pair,track,4,'',pick,extra,true,range)
        assert.equal(!!hash,enabled)
        if (!enabled) continue
        assert.deepEqual(readGift(hash),{pair,title:track,depth:4,order:true,range,
          ...(pick?{pick:true}:{}),...(extra?{second:extra}:{})})
      }
    }
  }
  for (const flag of ['!all','!skip','!near!other','!near!skip!all','!near!all!all','!near!pick!all','@'+pin+'!near!all']) {
    assert.equal(readGift('#tape/1/01~4'+flag+'/곡'),null)
    assert.equal(readGift('#tape/2/01~4'+flag+'/곡/둘째'),null)
  }
  assert.equal(giftHash([0,1],title,4,'',false,'',true,'invented'),'')
})

test('내기 전에는 일부만 보고 앞설 앱이나 함께 나온 정확한 횟수를 확정할 수 없다',()=>{
  for(const p of allPairs) {
    const stats=crossings(fixed.rows,p)
    const order=orderGame(fixed,p,stats)
    if (order) {
      const part=leadPreview(order.together)
      assert.ok(part.length>0 && part.length*2<order.together.length)
      assert.deepEqual(part,order.together.slice(-part.length))
    }
    const c=countChallenge(stats)
    if (!c) continue
    const clue=countPreview(stats.samples,c.options)
    const latest=stats.samples.filter(r=>r.week===fixed.last)
    const count=latest.filter(r=>r.meet && r.meet<=3).length
    assert.ok(clue.includes(latest.length+'개 중 '+count+'개'))
    assert.ok(c.options.filter(n=>n>=count && n<=count+stats.total-latest.length).length>1)
  }
  const r={ai:'첫째',x:1,y:2}
  assert.equal(countPreview([r,r,r],[0,1]),'')
  assert.equal(countPreview([r],[0,1]),'')
  assert.match(countPreview([r,r,r],[1,2,3]),/첫째의 답 하나만 보면/)
})

test('실제로 펼친 퍼즐이 알려 주는 같은 주의 문제만 연습으로 바꾼다',()=>{
  const week={weekly:true,rows:[
    {ai:'A',ranks:[2,0,3,1,0,0]},
    {ai:'B',ranks:[0,2,3,1,0,0]},
    {ai:'C',ranks:[0,2,1,3,0,0]}
  ]}
  const stops=['YouTube Music','Spotify','Melon'].map((name,i)=>({rank:i+1,name}))
  const visible=(s,topic='music',lane=0)=>puzzleClips(week,['A','B','C'],{topic,rows:[{lane,stops:s}]})
  assert.deepEqual([...visible(stops)],['A'])
  assert.equal(revealedBy(week,[0,2],visible(stops)),true)
  assert.equal(revealedBy(week,[1,2],visible(stops)),false)
  assert.equal(visible(stops,'pizza').size,0)
  assert.equal(visible(stops,'music',1).size,0)
  assert.equal(visible(stops.slice(0,2)).size,0)
  assert.equal(visible(stops.slice(1)).size,0)
  assert.equal(visible(stops.map(s=>({...s,rank:s.rank+1}))).size,0)
})
