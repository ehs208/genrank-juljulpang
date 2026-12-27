import assert from 'node:assert/strict'
import test from 'node:test'
import {DatabaseSync} from 'node:sqlite'
import {counter,entryKind,journey,screenGroup,steps} from '../public/lib/usage.mjs'
import {pages} from '../server/cloud/pages.mjs'
import {schema,requestStep} from '../server/cloud/usage.mjs'

const site='https://example.org/'
const send=(code,headers={},options={})=>new Request(site+(options.path||'usage'),{
  method:'POST',headers:{Origin:new URL(site).origin,'X-Play-Step':code,...headers},...options
})

test('entry categories follow the game links and never include their payload',()=>{
  const cases={
    home:[''],fixed:['#side-a'],beat:['#beat'],apps:['#apps/01'],
    cafe:['#cafe','#cafe/0123456789ab'],pizza:['#pizza'],
    song:['#tape/2/01~4!near/첫째/둘째','#tape/1/01~4/첫곡'],turn:['#tape/1/01~4!near!pick'],
    quiz:['#tape/1/01~4!near'],puzzle:['#duel','#solo','#monday','#trio','#dig','#pair','#bluff',
      '#encore-2026-12-20','#trio-2026-12-20','#p3/0123456789ab01234567/1','#mix/2026-12-20/0/2000112.220100.000112.220100'],
    other:['#puzzle-notes','#mixing','#duelist','#unknown/개인정보','#apps-at-home']
  }
  for (const [name,fragments] of Object.entries(cases)) for (const fragment of fragments) {
    const kind=entryKind(fragment)
    assert.equal(kind,name)
    assert.ok(steps.includes('entry_'+kind))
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
