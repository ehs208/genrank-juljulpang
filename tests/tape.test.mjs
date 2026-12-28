import assert from 'node:assert/strict'
import test from 'node:test'
import {allPairs,apps,pairId,crossings,ranksFor,bestWitness,contrast,countChallenge,correctGuess} from '../public/lib/ranks.mjs'
import {archive,answers,sameWeek,revealedBy,fixed,giftHash,liveSide,mixFor,newGame,readGift,songText} from '../public/lib/tape.mjs'
import {pressing} from '../public/lib/pressing.mjs'
import {recordTape,scoreTape,slotAt} from '../public/lib/tapesound.mjs'
import {openingTrack} from '../public/lib/http.mjs'
import {firstView,opener,proof,discovery,result} from '../public/lib/tapeview.mjs'
import {encodeWav} from '../public/lib/chorus.mjs'
import {findSong} from '../public/lib/players.mjs'
import {catalog} from '../public/lib/catalog.mjs'
import {dates,project} from '../server/source/press.mjs'

const stops=(...ids)=>ids.map((id,i)=>({name:apps[id]?.name||'other',rank:i+1}))
const current={
  week:'2026-12-20',version:'7.2',services:['One','Two','Three','Four'],
  questions:[{topic:'music',slug:catalog.music,question:fixed.question,lines:[
    {lane:0,stops:stops(0,2,3,1)}, {lane:1,stops:stops(2,1,4,0)},
    {lane:2,stops:stops(0,3)}, {lane:3,stops:stops(3,4,2)}
  ]}]
}

test('같은 날짜여도 원 질문과 각 AI의 상위 세 자리가 다르면 새 주간판이다',()=>{
  const live={...fixed,weekly:true,first:fixed.last,rows:fixed.rows.filter(r=>r.week===fixed.last).toReversed()}
  assert.equal(sameWeek(fixed,live),true)
  assert.equal(sameWeek(fixed,null),false)
  assert.equal(sameWeek(fixed,{...live,question:'다른 질문'}),false)
  assert.equal(sameWeek(fixed,{...live,last:'2026-12-27'}),false)
  assert.equal(sameWeek(fixed,{...live,rows:live.rows.slice(1)}),false)
  for (const change of [{ai:'추가'},{version:'7.3'},{ranks:[0,0,0,0,0,0]}])
    assert.equal(sameWeek(fixed,{...live,rows:[{...live.rows[0],...change},...live.rows.slice(1)]}),false)
})

test('공개된 박만으로 정답을 확정할 수 있는 짝만 연습이다',()=>{
  const rows=fixed.rows.filter(r=>r.week===fixed.last)
  const week={rows}, all=new Set(rows.map(r=>r.ai))
  for (const pair of allPairs) {
    assert.equal(revealedBy(week,pair,new Set()),false)
    assert.equal(revealedBy(week,pair,all),true)
  }
  const both=rows.filter(r=>r.ranks[0] && r.ranks[0]<=3 && r.ranks[2] && r.ranks[2]<=3)
  assert.equal(revealedBy(week,[0,2],new Set([both[0].ai])),true)
  assert.equal(revealedBy(week,[0,1],new Set([both[0].ai])),false)
  assert.equal(revealedBy(week,[0,3],new Set([both[0].ai])),false)
})

test('9주 녹음은 질문과 순위가 연속한 구간만 쓴다',()=>{
  assert.deepEqual(pressing.cuts.map(c=>c.week),dates)
  assert.equal(archive.length,62)
  assert.equal(fixed.excluded,4)
  assert.equal(new Set(archive.map(r=>r.week+'/'+r.ai)).size,archive.length)
  for (const {length,ranks} of archive) {
    assert.ok(3<=length && length<=6)
    assert.equal(ranks.length,6)
    assert.ok(ranks.every(n=>Number.isInteger(n) && n>=0 && n<=length))
    assert.equal(new Set(ranks.filter(Boolean)).size,ranks.filter(Boolean).length)
  }
  const lines=[{name:'A',stops:stops(0,1,4)},{name:'B',stops:stops(0,1)}]
  const q={text:fixed.question,slug:catalog.music,lines}
  const parts=dates.map(week=>({week,question:q,version:'1.0'}))
  assert.deepEqual(project(parts).cuts[0],{week:dates[0],version:'1.0',excluded:1,rows:[['A',3,1,2,0,0,3,0]]})
  assert.throws(()=>project(parts.slice(1)))
  assert.throws(()=>project(parts.toReversed()))
  assert.throws(()=>project([{...parts[0],question:{...q,text:'Different'}},...parts.slice(1)]))
  assert.equal(ranksFor(stops(0,1,0)),null)
  assert.equal(ranksFor([{name:'X',rank:2},...stops(0,1,2)]),null)
  assert.deepEqual(ranksFor([...stops(0,1,2),{name:'Z',rank:5}]),{length:3,ranks:[1,2,3,0,0,0]})
})

test('두 앱의 순위가 한 답 안에 있어야 한 번만 센다',()=>{
  const stats=crossings(archive,[0,1])
  assert.equal(allPairs.length,15)
  assert.equal(mixFor(fixed).length,15)
  assert.deepEqual(stats.counts,[0,0,0,0,22,31,33])
  assert.deepEqual(stats.solo,[39,19])
  assert.deepEqual(stats.full.slice(3),[62,46,37,14])
  const compare=contrast(archive,[0,1],allPairs)
  assert.deepEqual(compare.next,[2,1])
  assert.equal(compare.total,19)
  assert.equal(compare.previous,0)
  assert.equal(compare.count,19)
  assert.equal(stats.first,4)
  assert.equal(stats.jump,4)
  assert.equal(stats.samples.filter(r=>r.meet===4 && r.x===4).length,12)
  assert.equal(stats.samples.filter(r=>r.meet===4 && r.y===4).length,10)
  assert.equal(crossings(archive,[2,3]).counts[3],45)
  assert.equal(allPairs.filter(pair=>crossings(archive,pair).counts[3]===0).length,5)
  assert.throws(()=>crossings(archive,[1,1]))
  for (const pair of allPairs) {
    const stat=crossings(archive,pair)
    assert.deepEqual(stat.counts,crossings(archive,pair.toReversed()).counts)
    for (let d=2;d<=6;d++){
      const brute=archive.filter(({ranks})=>pair.every(k=>Array.from({length:d},(_,i)=>i+1).includes(ranks[k])))
      assert.equal(stat.counts[d],brute.length)
      const witness=bestWitness(stat,d)
      if (brute.length) assert.ok(witness.meet>0 && witness.meet<=d)
      for (const w of dates) assert.equal(bestWitness(stat,d,w).week,w)
    }
  }
})

test('같은 길이의 답만 비교한 문장과 전체 답의 숫자를 따로 검산한다',()=>{
  const weeks=dates.map(week=>({weekly:true,rows:archive.filter(r=>r.week===week)}))
  const cases=[fixed,...weeks,liveSide(current)]
  for (const side of cases) for (const pair of allPairs) {
    const stats=crossings(side.rows,pair)
    const shared=(rows,k)=>rows.filter(row=>pair.every(n=>row.ranks[n]>0 && row.ranks[n]<=k)).length
    for(let depth=2;depth<=6;depth++) {
      const html=proof({side,stats,pair,depth})
      const tag=[side.rows[0].week,side.rows.length,pair.join('+'),depth].join(' ')
      const entire=shared(side.rows,depth)
      assert.ok(html.includes(`<strong>${entire}<small> / ${side.rows.length}</small>`),tag)
      const complete=side.rows.filter(row=>row.length>=depth)
      const values=html.match(/(\d+)위까지 읽힌 (\d+)개[^<]*?3위 안 (\d+)개, (\d+)위 안 (\d+)개/)
      if (depth>3 && complete.length) {
        assert.deepEqual(values?.slice(1).map(Number),
          [depth,complete.length,shared(complete,3),depth,shared(complete,depth)],tag)
      } else assert.equal(values,null,tag)
    }
  }
})

test('자동 출제에 없는 다섯 짝도 직접 고르면 첫 답을 순서대로 한 번만 센다',()=>{
  const live=liveSide(current)
  const automatic=new Set(mixFor(live).map(pairId))
  const manual=allPairs.filter(pair=>!automatic.has(pairId(pair)))
  assert.equal(manual.length,5)
  const data=new Map()
  const storage=()=>({getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)})
  const first=answers(live,storage)
  for (const [i,p] of manual.entries()) {
    assert.equal(first.mark(p.toReversed(),i===1),i===1)
    assert.equal(first.mark(p,i!==1),i===1)
  }
  const progress=answers(live,storage)
  const view={side:live,live,progress,saved:progress.book,pair:manual[0].toReversed()}
  const text=opener(view)
  assert.match(text,/맞힌 짝 4개 <span>5 \/ 15 도전/)
  assert.equal((text.match(/data-pair=/g)||[]).length,15)
  for(const [i,p] of manual.entries()) {
    assert.deepEqual(progress.order(p),p.toReversed())
    const row=text.split('data-pair="'+pairId(p)+'"')[1].split('</button>')[0]
    assert.ok(row.includes(i===1?'오답, 친구 곡':'정답, 내 곡'))
  }
  const beatHistory=answers({...live,beat:true},storage)
  const listen=manual[0]
  const separate=answers(live,()=>null)
  beatHistory.mark(listen,true)
  const words=opener({...view,progress:separate,saved:separate.book,beatHistory,listening:new Set([pairId(listen)])})
  assert.match(words,/맞힌 짝 1개 <span>1 \/ 15 도전/)
})

test('주간판은 이번 응답만 쓰고 자료가 빈 경우 기록을 꾸미지 않는다',()=>{
  const live=liveSide(current)
  assert.equal(live.excluded,1)
  assert.equal(live.rows.length,3)
  assert.equal(liveSide({questions:[]}),null)
  assert.deepEqual(crossings(live.rows,[0,1]).counts.slice(3),[0,2,2,2])
  assert.equal(mixFor(live).length,10)
  assert.equal(mixFor({...live,rows:live.rows.slice(0,1)}).length,0)
  assert.equal(crossings(live.rows,[0,5]).first,-1)
  const html=firstView(current,'/',live)
  assert.match(html,/9주간 AI 답변 62개/)
  assert.match(html,/Spotify/)
  assert.match(html,/나란히 나온 답 11개 중/)
  assert.match(html,/aria-label="앞선 앱 순서. Spotify, Spotify, 지니뮤직"/)
  assert.match(html,/value="app0"/)
  assert.match(html,/value="app1"/)
  assert.ok(html.includes('href="https://www.genrank.com/ko-kr/q/'+catalog.music+'"'))
  assert.ok(html.includes('href="/question/music/"') && html.includes('href="/category/leisure/"'))
})

test('악보는 한 답 한 박이고, 동시 발음 수는 다이얼의 집계와 같다',()=>{
  for (const pair of allPairs) {
    const stats=crossings(archive,pair)
    for (let depth=2;depth<=6;depth++) {
      const {events,duration}=scoreTape(stats.samples,depth)
      assert.equal(duration,9)
      assert.equal(events.length,62)
      assert.equal(events.filter(e=>e.ranks.every(Boolean)).length,stats.counts[depth])
      assert.ok(events.every((e,i)=>e.start+e.duration<=(events[i+1]?.start ?? duration)))
    }
  }
  const rows=crossings(archive,[0,1]).samples
  const first=recordTape(rows,3)
  const second=recordTape(rows,4)
  assert.notDeepEqual(first.samples,second.samples)
  assert.equal(first.samples.length,216000)
  assert.ok(first.samples.every(x=>Math.abs(x)<1))
  assert.ok(first.samples.some(x=>Math.abs(x)>.2))
  assert.equal(encodeWav(first).length,432044)
  assert.deepEqual(recordTape(rows,3).samples,first.samples)
  assert.equal(recordTape(crossings(liveSide(current).rows,[0,1]).samples,4).duration,3)
  assert.throws(()=>scoreTape(rows,7))
})

test('노래 링크는 정해진 앱만 고르고, 제목은 주소 조각에서만 복원한다',()=>{
  const title='달빛 / piano?알파 & #2'
  const hash=giftHash([5,1],title,4)
  assert.deepEqual(readGift(hash),{pair:[5,1],title,depth:4})
  assert.deepEqual(readGift(giftHash([0,4])),{pair:[0,4],title:'',depth:0})
  assert.ok(!hash.includes('달빛'))
  const pin='a'.repeat(20)
  assert.deepEqual(readGift(giftHash([1,5],title,5,pin)),{pair:[1,5],title,depth:5,ref:pin})
  assert.equal(giftHash([0,1],title,2,'bad'),'')
  assert.equal(giftHash([0,0],title),'')
  for (const bad of ['0','00','06','11','24~1','01//X','12/%E0','12/%09','12/%E2%80%AE','13/..','13/%00','15/long'+'a'.repeat(81)]) {
    assert.equal(readGift('#tape/1/'+bad),null)
  }
  assert.equal(findSong('https://example.net',title),null)
  assert.equal(songText('  '),'')
  const hosts=['open.spotify.com','www.genie.co.kr','www.melon.com','music.youtube.com','www.music-flo.com','vibe.naver.com']
  for (const [i,app] of apps.entries()) {
    const link=new URL(findSong(app.name,title).href)
    assert.equal(link.hostname,hosts[i])
    assert.equal(link.protocol,'https:')
    assert.equal(link.hash,'')
    const value=i ? [...link.searchParams.values()][0] : decodeURIComponent(link.pathname.slice(8))
    assert.equal(value,title)
  }
})

test('두 앱이 반드시 만나지만 횟수는 모를 때만 다음 문제에서 횟수를 묻는다',()=>{
  const fixedChoices=allPairs.filter(pair=>countChallenge(crossings(archive,pair)))
  assert.equal(fixedChoices.length,7)
  assert.equal(countChallenge(crossings(archive,[0,1])),null)
  assert.deepEqual(countChallenge(crossings(archive,[2,1])),{least:17,options:[17,18,19]})
  for(let total=1;total<=12;total++)for(let a=0;a<=total;a++)for(let b=0;b<=total;b++){
    const min=Math.max(a+b-total,0), max=Math.min(a,b)
    for(let actual=min;actual<=max;actual++) {
      const stats={solo:[a,b],total,counts:[0,0,0,actual]}
      const quiz=countChallenge(stats)
      assert.deepEqual(countChallenge({...stats,solo:[b,a]}),quiz)
      if(min===0||min===max){assert.equal(quiz,null);continue}
      assert.equal(quiz.least,min)
      assert.ok(quiz.options.includes(actual))
      assert.equal(new Set(quiz.options).size,Math.min(3,max-min+1))
      assert.ok(quiz.options.every(n=>Number.isInteger(n) && n>=min && n<=max))
    }
  }
})

test('횟수 문제와 기존 양자택일의 첫 기록을 구별하고 순서를 바꿔도 보존한다',()=>{
  const memory=new Map(), storage=()=>({setItem:(k,v)=>memory.set(k,v),getItem:k=>memory.get(k)})
  const game=answers(fixed,storage)
  game.mark([0,1],false)
  game.mark([2,1],17)
  assert.equal(game.mark([1,2],19),17)
  const replay=answers(fixed,storage)
  assert.equal(replay.book.get('12'),17)
  assert.equal(correctGuess(replay.book.get('12'),19),false)
  assert.equal(correctGuess(replay.book.get('01'),0),true)
  assert.equal(correctGuess(19,19),true)
  assert.equal(correctGuess(true,19),true)
})

test('처음 고른 답만 이 기기에 남고 양쪽 순서와 측정 주를 구별한다',()=>{
  const memory=new Map(), storage=()=>({setItem:(k,v)=>memory.set(k,v),getItem:k=>memory.get(k)})
  const one=answers(fixed,storage), two=answers(fixed,storage)
  const pair=newGame(fixed,one.book)
  assert.deepEqual(pair,[0,1])
  assert.equal(one.recent(),null)
  assert.equal(one.mark(pair,false),false)
  assert.equal(two.mark([1,0],true),false)
  assert.equal(answers(fixed,storage).book.get(pairId(pair)),false)
  assert.notDeepEqual(newGame(fixed,one.book),pair)
  assert.equal(answers(liveSide(current),storage).book.size,0)
  assert.equal(memory.size,2)
  const weekly=answers(liveSide(current),storage)
  assert.deepEqual(weekly.recent(),[1,0])
  assert.deepEqual(one.recent(),[1,0])
  memory.set('juljulpang:tape:last','66')
  assert.equal(weekly.recent(),null)
  const blocked=answers(fixed,()=>{throw Error('disabled')})
  assert.equal(blocked.recent(),null)
  assert.equal(blocked.mark(pair,true),true)
  assert.equal(blocked.mark(pair,false),true)
  assert.equal(blocked.temporary,true)
  assert.equal(one.temporary,false)
  const quota=answers(fixed,()=>({getItem:()=>null,setItem:()=>{throw Error('full')}}))
  assert.equal(quota.temporary,false)
  quota.mark([1,2],true)
  assert.equal(quota.temporary,true)
})

test('퍼즐에서 AI 순서를 섞어도 같은 주를 따로 들으면 같은 박자에 울린다',()=>{
  for (const {week,version,rows} of pressing.cuts) {
    const models=rows.toReversed()
    const source={week,version,services:models.map(([ai])=>ai),
      questions:[{topic:'music',lines:models.map(([,length,...ranks],lane)=>({
        lane,stops:Array.from({length},(_,i)=>({rank:i+1,name:apps[ranks.indexOf(i+1)]?.name || 'other'+i}))
      }))}]}
    const live=liveSide(source)
    const slice=archive.filter(r=>r.week===week)
    assert.deepEqual(live.rows,slice)
    const group=ss=>recordTape(crossings(ss,[0,1]).samples,4).samples
    assert.deepEqual(group(live.rows),group(slice))
  }
})

test('고정한 첫 화면에서는 날짜, 출판본, 질문과 순위가 맞는 음악 자료만 바로 연다',()=>{
  const page={site:'/',issue:'a'.repeat(20),week:current.week}
  const question=structuredClone(current.questions[0])
  for (const line of question.lines) {
    line.domains=[]
    for (const stop of line.stops) stop.id=String(apps.findIndex(a=>a.name===stop.name)).repeat(12)
  }
  const ready=[page.issue,page.week,current.version,current.services,question]
  const text=JSON.stringify(ready)
  assert.deepEqual(liveSide(openingTrack(text,page)),liveSide({...current,reference:page.issue}))
  assert.equal(openingTrack(text,{...page,week:'2026-12-13'}),null)
  assert.equal(openingTrack(text,{...page,issue:'3'.repeat(20)}),null)
  for (const bad of ['[',null,'[]',' '.repeat(65536),text.replace('music','pizza'),
    text.replace('"rank":2','"rank":4'),text.replace('One','Two'),text.replace('One','<>')])
    assert.equal(openingTrack(bad,page),null)
})

test('답을 다시 고르거나 범위를 돌려도 보이는 제목은 현재 연주와 같은 표본에서 나온다',()=>{
  for (const pair of allPairs) {
    const stats=crossings(archive,pair)
    for (const depth of [2,3,4,5,6]) {
      const high=archive.filter(s=>s.length>=depth)
      const hits=(rows,n)=>rows.filter(s=>pair.every(i=>s.ranks[i]>0 && s.ranks[i]<=n)).length
      const yes=!!hits(archive,3)
      const out=discovery({stats,side:fixed,depth,pair,answer:yes,firstAnswer:!yes})
      const screen=result({stats,side:fixed,depth,pair,answer:yes,firstAnswer:!yes,statsResult:true,playedSide:fixed})
      assert.match(screen,/첫 답은 오답/)
      assert.match(screen,/친구 곡 먼저/)
      assert.ok(out.includes('<em>'+hits(archive,depth)+'번</em>'))
      const short=hits(archive,depth)-hits(high,depth)
      if(depth>3 && short)assert.ok(out.includes('짧은 답에서도 '+short+'번'))
      if(!short)assert.ok(!out.includes('짧은 답에서도'))
      if(depth>3)assert.ok(out.includes(high.length+'개만 보면 '+hits(high,3)+'번 → '+hits(high,depth)+'번'))
    }
  }
})

test('짧은 주의 남는 박에는 마지막 AI의 불이 더 켜지지 않는다',()=>{
  const all=crossings(archive,[0,1]).samples
  const one=all.filter(r=>r.week==='2026-12-20')
  const track=recordTape(one,4)
  assert.equal(slotAt(track.events,0),0)
  assert.equal(slotAt(track.events,2.249),5)
  assert.equal(slotAt(track.events,2.25),-1)
  assert.equal(slotAt(track.events,2.48),-1)
  assert.equal(slotAt(track.events,3),-1)
  assert.equal(track.samples.subarray(2.25*track.rate).some(Boolean),false)
  const {events}=scoreTape(all,3)
  for (const [i,e] of events.entries()) {
    assert.equal(slotAt(events,e.start),i)
    assert.equal(slotAt(events,e.start+.1),i)
    if (events[i+1]?.week!==e.week && e.slot<7)
      assert.equal(slotAt(events,e.start+e.duration),-1)
  }
})

test('비교에서 공개한 답은 연습으로 남고 먼저 겨룬 짝의 승패는 지켜진다',()=>{
  const memory=new Map(), storage=()=>({setItem:(k,v)=>memory.set(k,v),getItem:k=>memory.get(k)})
  const weekly=liveSide(current)
  const one=answers(weekly,storage),other=answers(weekly,storage)
  one.reveal([0,1])
  assert.equal(one.recent(),null)
  assert.equal(other.mark([1,0],false),null)
  assert.equal(answers(weekly,storage).book.get('01'),null)
  assert.equal(answers(fixed,storage).book.has('01'),false)
  assert.equal(other.mark([2,1],true),true)
  one.reveal([1,2])
  assert.equal(one.book.get('12'),true)
  assert.equal(other.mark([1,2],false),true)
  const blocked=answers(weekly,()=>{throw Error('blocked')})
  blocked.reveal([1,2])
  assert.equal(blocked.mark([2,1],true),null)
  assert.equal(blocked.temporary,true)
})

test('기록을 다시 열면 첫 승부의 좌우 순서도 복원한다',()=>{
  const memory=new Map(), storage=()=>({setItem:(k,v)=>memory.set(k,v),getItem:k=>memory.get(k)})
  const game=answers(fixed,storage)
  game.mark([2,1],18)
  game.mark([1,2],19)
  assert.deepEqual(answers(fixed,storage).order([1,2]),[2,1])
  assert.deepEqual(answers(fixed,storage).order([0,1]),[0,1])
  const session=new Map(),off=()=>{throw Error('blocked')}
  answers(fixed,off,session).mark([2,1],18)
  const reopened=answers(fixed,off,session)
  assert.deepEqual(reopened.order([1,2]),[2,1])
  assert.equal(reopened.mark([1,2],19),18)
  assert.equal(answers(fixed,off).book.size,0)
})

test('첫 곡을 부탁한 링크만 선택 화면을 연다',()=>{
  const ref='8'.repeat(20)
  for (const title of ['','!pick','여행 / 첫 곡']) {
    const ask=giftHash([1,0],title,4,ref,true)
    assert.deepEqual(readGift(ask),{pair:[1,0],title,depth:4,ref,pick:true})
    const gift=giftHash([1,0],title,4,ref)
    assert.equal(readGift(gift).pick,undefined)
    assert.notEqual(ask,gift)
  }
  assert.equal(readGift('#tape/1/01!invalid/곡'),null)
})
