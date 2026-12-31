import assert from 'node:assert/strict'
import test from 'node:test'
import {DatabaseSync} from 'node:sqlite'
import {counter,entryKind,journey,screenGroup,steps} from '../public/lib/usage.mjs'
import {pages} from '../server/cloud/pages.mjs'
import {schema,requestStep,stepFrom} from '../server/cloud/usage.mjs'

const site='https://example.org/'
const send=(code,headers={},options={})=>new Request(site+(options.path||'usage'),{
  method:'POST',headers:{Origin:new URL(site).origin,'X-Play-Step':code,...headers},...options
})

test('entry categories follow the game links and never include their payload',()=>{
  const cases={
    home:[''],fixed:['#side-a'],beat:['#beat'],apps:['#apps/01'],trip:['#trip/1/바닷가/abc','#trip/invalid'],
    cafe:['#cafe','#cafe/0123456789ab'],pizza:['#pizza'],
    song:['#tape/2/01~4!near/첫째/둘째','#tape/1/01~4/첫곡'],turn:['#tape/1/01~4!near!pick'],
    quiz:['#tape/1/01~4!near'],puzzle:['#duel','#solo','#monday','#trio','#dig','#pair','#bluff',
      '#encore-2026-12-20','#trio-2026-12-20','#p3/0123456789ab01234567/1','#mix/2026-12-20/0/2000112.220100.000112.220100'],
    other:['#puzzle-notes','#mixing','#duelist','#unknown/개인정보','#apps-at-home','#triptych/1']
  }
  for (const [name,fragments] of Object.entries(cases)) for (const fragment of fragments) {
    const kind=entryKind(fragment)
    assert.equal(kind,name)
    assert.ok(steps.includes('entry_'+kind))
  }
  assert.equal(entryKind('','?play'),'play')
  assert.equal(entryKind('','?a=play&play=1'),'play')
  assert.equal(entryKind('','?replay'),'home')
  assert.equal(entryKind('#apps/01','?play'),'apps')
  assert.equal(entryKind('#trip/1/abc','?play'),'trip')
  assert.equal(entryKind('#trip/meet/from/test'),'meet_search')
  assert.equal(entryKind('#trip/meet/test'),'meet')
  assert.equal(entryKind('#trip/meet'),'meet')
  assert.equal(entryKind('#trip/coffee/example/1234'),'meet_cup')
  const tags=steps.filter(s=>s.includes('meet_cup'))
  assert.ok(tags.includes('act_meet_cup_copy') && tags.includes('act_meet_cup_manual'))
  for (const k of ['open','edit','use','receive','reply']) assert.ok(tags.includes('act_meet_cup_pair_'+k))
  assert.ok(tags.includes('act_meet_cup_swap_exit') && tags.includes('act_meet_cup_exchange'))
  assert.ok(tags.includes('act_meet_cup_go') && tags.includes('act_meet_cup_empty'))
  assert.ok(tags.includes('act_meet_cup_pin') && tags.includes('act_meet_cup_today'))
  assert.ok(tags.includes('act_meet_cup_revisit') && tags.includes('act_meet_cup_time_check'))
  for (const part of ['votes','route_go','sent_route','sent_resume','sent_new','ask_retry','ask_other','ask_late','ask_share','reply_share'])
    assert.ok(tags.includes('act_meet_cup_'+part))
  assert.equal(tags.length,new Set(tags).size)
  for (const event of tags) assert.deepEqual(stepFrom(send(event+'.landscape')),[event,'landscape'])
  assert.equal(stepFrom(send('act_meet_cup_1234.narrow')),undefined)
})

test('trip links and actions use fixed labels without votes, places or link text',()=>{
  const visits=['open','received','edit','ready','revisit','stale','sent','vote','answer','evidence',
    'changed_week','impossible','fallback','map','tally','result','source','manual','play'].map(k=>'trip_'+k)
  const actions=['skip','pin','options','swap','limits','restrict','drive','road_source','areas','batch','repoll','picture','decline','trade','prefer','editions','undo','reset','copy','share','week','filter','more','restore','vote','map'].map(k=>'act_trip_'+k)
  const hits=[]
  const hit=counter(code=>hits.push(code),'landscape')
  for (const step of [...visits,...actions,'entry_trip','entry_play']) {
    const code=step+'.landscape'
    assert.deepEqual(stepFrom(send(code)),[step,'landscape'])
    for (let i=0;i<15;i++) hit(step)
    assert.equal(hits.filter(k=>k===code).length,actions.includes(step)?12:1)
  }
  for (const step of ['trip_abc','trip_vote_1','act_trip_map_123','trip_source.foo','trip_exit_secret','trip_received/#abc']) {
    hit(step)
    assert.equal(stepFrom(send(step+'.landscape')),undefined)
  }
  assert.equal(hits.length,visits.length+12*actions.length+2)
})

test('leaving a trip reports only the last stage, including edits after a successful share',()=>{
  for (const [phase,events] of [
    ['start',[]],['edit',['trip_edit','act_trip_pin']],['ready',['trip_edit','trip_ready','trip_manual']],
    ['sent',['trip_ready','act_trip_copy','trip_sent','trip_source']],
    ['received',['trip_received','trip_evidence']],['answer',['trip_received','trip_vote','act_trip_vote','trip_answer','trip_map']],
    ['edit',['trip_edit','trip_sent','trip_edit']],['start',['trip_sent','act_trip_reset']]
  ]) {
    const hits=[]
    const hit=journey(counter(k=>hits.push(k),'narrow'))
    for (const step of ['trip_open',...events,'exit','exit']) hit(step)
    assert.deepEqual(hits.filter(k=>k.includes('_exit_')),['trip_exit_'+phase+'.narrow'])
  }
  const hits=[]
  const hit=journey(counter(k=>hits.push(k),'wide'))
  for (const step of ['trip_open','trip_received','trip_play','music_open','music_pick','exit']) hit(step)
  assert.deepEqual(hits,['trip_open.wide','trip_received.wide','trip_play.wide','music_open.wide','music_pick.wide','music_exit_picked.wide'])
})

test('trip controls report once and only source clicks also reach the shared total',async t=>{
  const calls=[],events={}
  const listen=(name,handler)=>{ events[name]=handler }
  class Control {
    constructor(source=false) { this.source=source }
    closest(selector) {
      if (this.source) return selector.includes('www.genrank.com/')?this:null
      return selector.includes('[data-choice]')?this:null
    }
  }
  const env={
    location:new URL(site+'?from=private#trip/1/private'),
    window:{innerWidth:390,innerHeight:844,addEventListener:listen},
    document:{hidden:true,documentElement:{dataset:{trip:''}},addEventListener:listen},
    navigator:{},Element:Control,fetch:(url,opts)=>calls.push([url,opts])
  }
  for (const [name,value] of Object.entries(env)) {
    const prior=Object.getOwnPropertyDescriptor(globalThis,name)
    Object.defineProperty(globalThis,name,{value,configurable:true})
    t.after(()=>prior?Object.defineProperty(globalThis,name,prior):delete globalThis[name])
  }
  const {startUsage,reached,action}=await import('../public/lib/usage.mjs?trip')
  startUsage(env.location.origin)
  reached('trip_open')
  reached('trip_received')
  events.click({target:new Control()})
  action('trip_vote')
  reached('trip_vote')
  reached('trip_answer')
  events.click({target:new Control(true)})
  reached('trip_source')
  events.pagehide()
  assert.deepEqual(calls.map(([,opts])=>opts.headers['X-Play-Step']),[
    'entry_trip','js_home','trip_open','trip_received','act_trip_vote','trip_vote','trip_answer',
    'source','trip_source','trip_exit_answer'
  ].map(k=>k+'.narrow'))
  for (const [url,opts] of calls) {
    assert.equal(url,'/usage')
    assert.equal(opts.body,undefined)
    assert.equal(opts.credentials,'omit')
    assert.equal(opts.referrerPolicy,'no-referrer')
    assert.deepEqual(Object.keys(opts.headers),['X-Play-Step'])
  }
})

test('only the first occurrence of a known step on this page is sent',()=>{
  const hits=[]
  const visit=counter(code=>hits.push(code),screenGroup(390,844))
  for (const key of ['music_open','song','song','unknown','song.secret','song',null]) visit(key)
  assert.deepEqual(hits,['music_open.narrow','song.narrow'])
  assert.equal(new Set(steps).size,steps.length)
  assert.equal(screenGroup(568,320),'landscape')
  assert.equal(screenGroup(1440,900),'wide')
  assert.doesNotThrow(()=>counter(()=>{throw Error()},'wide')('pizza_open'))
})

test('milestones, action limits and switching stages do not require user identifiers',()=>{
  const hits=[]
  const hit=journey(counter(k=>hits.push(k.split('.')[0]),'landscape'))
  for (const step of ['music_open','music_pick','cafe_open','hint','cafe_pick','cafe_result',
    'use','pizza_open','pizza_result','exit','exit']) hit(step)
  for (let i=0;i<24;i++) hit('act_pizza_retry')
  assert.deepEqual(hits.slice(0,-12),['music_open','music_pick','music_switch_picked',
    'cafe_open','hint','cafe_pick','cafe_after_pick','cafe_after_hint','cafe_result',
    'cafe_use','cafe_switch_used','pizza_open','pizza_result','pizza_exit_result'])
  assert.deepEqual(hits.slice(-12),Array(12).fill('act_pizza_retry'))
  assert.ok(steps.every(k=>/^[a-z0-9_]+$/.test(k) && (k+'.landscape').length<=40))
})

test('the weekly sound game keeps the first bet distinct from a repeated answer and a song lookup',()=>{
  const hits=[]
  const hit=journey(counter(k=>hits.push(k.split('.')[0]),'narrow'))
  for (const step of ['music_open','beat_open','beat_listen','beat_visual','act_beat_first',
    'beat_result','act_beat_retry','beat_result','music_open','beat_song','use','exit']) hit(step)
  assert.deepEqual(hits,['music_open','beat_open','beat_listen','beat_visual','act_beat_first',
    'beat_result','act_beat_retry','beat_song','music_use','music_exit_used'])
})

test('request labels discard the original route, status and brand',()=>{
  for(const [p,want] of [['/','html_home'],['/app.mjs','bundle'],['/sitemap.xml','sitemap'],
      ['/data/example.json','data'],['/brand/pizza/abcd/','html_brand'],['/og/picture.png','image'],
      ['/question/pizza/','html_question'],['/category/leisure/','html_category'],['/unknown',undefined]]) {
    assert.equal(requestStep(p,'GET',200),want)
    assert.equal(requestStep(p,'HEAD',200),'head')
    assert.equal(requestStep(p,'GET',404),'missing')
    assert.equal(requestStep(p,'GET',503),'server_error')
    assert.equal(requestStep(p,'POST',200),undefined)
  }
})

test('the private table holds only rolling totals, never arbitrary event text',async t=>{
  const sql=new DatabaseSync(':memory:')
  t.after(()=>sql.close())
  sql.exec(schema)
  const db={prepare:q=>({bind:(...args)=>()=>sql.prepare(q).run(...args)}),
    batch:async queries=>queries.map(q=>q())}
  const work=[]
  const ctx={waitUntil:p=>work.push(p)}
  let time=Date.UTC(2026,10,1,15,2,13)
  const app=pages({site,usage:true,now:()=>time})
  const call=async (req,server=app,edition=db)=>{
    const res=await server.fetch(req,{EDITION:edition},ctx)
    await Promise.all(work.splice(0))
    assert.equal(await res.text(),'')
    assert.equal(res.headers.get('cache-control'),'no-store')
    return res.status
  }
  const rows=()=>sql.prepare('SELECT * FROM play_counts ORDER BY bucket').all().map(r=>({...r}))
  const label='music_result.narrow'
  for (const req of [
    send(label,{Origin:'null'}),send(label,{Origin:'https://other.org'}),
    send(label,{'Sec-Fetch-Site':'cross-site'}),send(label,{DNT:'1'}),send(label,{'Sec-GPC':'1'}),
    send(label,{}, {path:'usage?name=abc'}),send(label,{}, {body:'abc'}),
    send(label,{'Content-Length':'4'}),send('free.text'),send('music_result.phone'),
    send('music_result.narrow.secret'),send('html_home.narrow'),send('song.server')
  ]) assert.equal(await call(req),204)
  assert.equal(await call(new Request(site+'usage')),404)
  assert.equal(await call(send(label),pages({site})),204)
  assert.equal(await call(send(label),pages({site:site.replace('example','preview'),usage:true})),204)
  assert.equal(await call(send(label),app,{}),204)
  assert.deepEqual(rows(),[])
  const payload={'User-Agent':'ignored','Cookie':'test=1','CF-Connecting-IP':'192.0.2.1'}
  await call(send(label,payload))
  await call(send(label))
  const bucket=Math.floor(time/300000)*300
  assert.deepEqual(rows(),[{bucket,event:'music_result',screen:'narrow',hits:2}])
  time+=300000
  await call(send(label))
  assert.equal(rows().length,2)
  time+=30*86400000-300000
  await call(send('pizza_result.wide'))
  assert.deepEqual(rows().map(r=>r.bucket),[bucket+300,bucket+30*86400])
})
