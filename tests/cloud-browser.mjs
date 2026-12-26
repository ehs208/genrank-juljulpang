// Exercise the actual Worker module, D1 SQL and two journeys without an API credential.
import { createRequire } from 'node:module'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
import { exportSite } from '../server/site/build.mjs'
import { preview } from '../server/site/preview.mjs'
import { pack } from '../server/cloud/package.mjs'
import { prepare, read } from '../server/cloud/weekly.mjs'
import { now as monday, current as nextWeek, prior, token, replies } from './cloud-fixture.mjs'
import { SLUGS } from '../server/source/edition.mjs'
import { weekAt } from '../public/lib/http.mjs'
import { catalog } from '../public/lib/catalog.mjs'

const require=createRequire(import.meta.url)
const {Miniflare,convertV4MiniflareOptions}=require('miniflare')
const {chromium,webkit}=require('playwright')
const current={
  state:'cached',reason:'',week:weekAt(Date.now()),reference:'3'.repeat(20),version:'1.2',
  services:['One','Two','Three','Four'],
  questions:Object.entries(catalog).slice(0,5).map(([topic,slug])=>({
    topic,slug,question:topic+' 다음 순서는?',
    lines:['ABCD','BCDA','BCDA','CDAB'].map((order,lane)=>({lane,domains:[],
      stops:[...order].map((name,i)=>({name,id:name.charCodeAt(0).toString(16).padStart(12,'0'),rank:i+1}))}))
  }))
}
const site='https://example.org/'
const dir=await mkdtemp(join(tmpdir(),'jjp-cloud-'))
const target=join(dir,'dist')
let browser,server,mf
try {
  await exportSite({target,site,board:current})
  await pack(target,site)
  const local=await preview(target,0)
  server=local.server
  const script=await readFile(join(target,'_worker.js'),'utf8')
  const out=[], answer=replies({calls:out})
  const runtime=contents=>convertV4MiniflareOptions({
    host:'127.0.0.1',port:0,cf:false,workers:[{
      name:'juljulpang',compatibilityDate:'2026-12-22',compatibilityFlags:['nodejs_compat'],
      modules:[{type:'ESModule',path:'worker.mjs',contents}],
      bindings:{GENRANK_API_KEY:token},d1Databases:['EDITION'],
      serviceBindings:{ASSETS:r=>fetch(local.url+new URL(r.url).pathname.slice(1))},
      outboundService:async r=>answer(r.url,{headers:{Authorization:r.headers.get('authorization')}})
    }]
  })
  mf=new Miniflare(await runtime(script))
  const url=(await mf.ready).href
  const db=await mf.getD1Database('EDITION')
  await prepare(db,current,null)
  const engine=process.env.ENGINE==='webkit'?webkit:chromium
  browser=await engine.launch(engine===chromium ? {args:['--mute-audio'],executablePath:process.env.CHROMIUM_PATH}:{})
  const viewport={width:390,height:844},errors=[]
  const p=await browser.newPage({viewport,isMobile:true,hasTouch:true,reducedMotion:'reduce',locale:'ko-KR'})
  p.setDefaultTimeout(6500)
  const scripts=[]
  p.on('request',r=>{if (r.resourceType()==='script') scripts.push(new URL(r.url()).pathname)})
  p.on('request',r=>{if(!r.url().startsWith(url))errors.push(r.url())})
  p.on('pageerror',e=>errors.push(e.message))
  await p.goto(url)
  await p.locator('#tape:not([inert]) .tp-duel').tap()
  await p.waitForSelector('#game:not([inert]) .front')
  assert.deepEqual(scripts.sort(),['/app.mjs','/lib/start.mjs'])
  const late=await browser.newPage({viewport,hasTouch:true})
  let resume
  const hold=new Promise(resolve=>{resume=resolve})
  await late.route('**/app.mjs',async route=>{await hold;await route.continue()})
  await late.goto(url,{waitUntil:'commit'})
  const reload=late.getByRole('button',{name:'게임 다시 열기'})
  await reload.waitFor({timeout:12000})
  assert.ok(await late.locator('#foot .source').isVisible())
  resume()
  await late.waitForSelector('#tape:not([inert]) .tp-key',{timeout:6500})
  await late.locator('.tp-duel').tap()
  await late.waitForSelector('#game:not([inert]) .front',{timeout:6500})
  assert.equal(await reload.count(),0)
  await late.close()
  assert.equal(await p.locator('#encore-jump').count(),0)
  await p.locator('.front').first().tap()
  assert.match(await p.locator('.turns').innerText(),/1번/)
  const changed=JSON.parse(JSON.stringify(current).replaceAll('다음 순서는','새 측정 순서는'))
  changed.reference='5'.repeat(20)
  for (const q of changed.questions) for (const line of q.lines)
    for (const stop of line.stops) if (stop.name==='B') stop.name='새로운 이름'
  await db.prepare('UPDATE publication SET current_json=? WHERE slot=1').bind(JSON.stringify(changed)).run()
  await p.reload()
  await p.waitForSelector('#game:not([inert]) .duet')
  assert.match(await p.locator('#journal').innerText(),/새 측정 순서는/)
  assert.equal(await p.locator('#encore-jump').getAttribute('href'),'#encore-'+current.week)
  assert.ok((await p.locator('#encore-jump').innerText()).includes(current.week.replaceAll('-','.')))
  await p.locator('[data-action=pickmatch]').tap()
  await p.locator('.match-picker a[href$="#encore-'+current.week+'"]').tap()
  await p.waitForSelector('#week:has-text("앙코르")')
  assert.equal(await p.locator('#encore-jump').count(),0)
  assert.doesNotMatch(await p.locator('#journal').innerText(),/새 측정 순서는/)
  assert.match(await p.locator('.turns').innerText(),/0번/)
  await p.locator('[data-action=duet]').tap()
  await p.waitForSelector('#week:has-text("측정 주")')
  await p.locator('#encore-jump').tap()
  await p.waitForSelector('#week:has-text("앙코르")')
  await p.locator('[data-action=duet]').tap()
  await p.waitForSelector('#week:has-text("측정 주")')
  assert.match(await p.locator('#journal').innerText(),/새 측정 순서는/)
  await p.goto(url+'question/pizza/')
  await p.waitForSelector('#game:not([inert]) .front')
  assert.match(await p.locator('#journal').innerText(),/새 측정 순서는/)
  assert.equal(await p.locator('#journal .fork-paths').count(),1)
  assert.match(await p.locator('#journal').innerText(),/기본판 후보/)
  assert.equal(await p.locator('#journal .journal-action[href*="~"]').count(),1)
  assert.equal(await p.locator('html').getAttribute('data-live'),'question')
  const brandPath=await p.locator('#journal a',{hasText:'새로운 이름'}).first().getAttribute('href')
  const res=await p.goto(new URL(brandPath,url).href)
  assert.ok((await res.text()).includes('새로운 이름'))
  await p.waitForSelector('#game:not([inert]) .tile.chosen')
  assert.match(await p.locator('.tile.chosen').first().innerText(),/새로운 이름/)
  const src=await p.locator('meta[property="og:image"]').getAttribute('content')
  const picture=await fetch(url+new URL(src).pathname.slice(1))
  assert.equal(picture.status,200)
  assert.equal(picture.headers.get('content-type'),'image/png')
  const png=Buffer.from(await picture.arrayBuffer())
  assert.equal(png.readUInt32BE(16),1200)
  const dirXml=await (await fetch(url+'sitemap.xml')).text()
  assert.ok(dirXml.includes(new URL(brandPath,site).href))
  assert.equal((await fetch(url+'data/'+'9'.repeat(20)+'.json')).status,404)
  assert.deepEqual(errors,[])
  assert.deepEqual(out,[])
  // Replay Monday in a fresh runtime. Use the actual HTTP adapter with local responses.
  await mf.dispose()
  mf=new Miniflare(await runtime('Date.now=()=>'+monday+';\n'+script))
  await mf.ready
  const liveDb=await mf.getD1Database('EDITION')
  await prepare(liveDb,{...current,week:prior},null)
  await Promise.all(Array.from({length:8},async()=>{
    const r=await mf.dispatchFetch(site+'data/current.json')
    assert.equal(r.status,200)
    await r.json()
  }))
  let state=await read(liveDb)
  const limit=Date.now()+6000
  while (state.current.week!==nextWeek && Date.now()<limit) {
    await new Promise(resolve=>setTimeout(resolve,30))
    state=await read(liveDb)
  }
  assert.equal(out[0],'runs')
  assert.deepEqual(out.slice(1).sort(),[...SLUGS].sort())
  assert.equal(state.current.week,nextWeek)
  assert.equal(state.previous.week,prior)
  const updated=await mf.dispatchFetch(site)
  assert.ok((await updated.text()).includes(nextWeek))
  assert.equal(out.length,9)
  console.log(engine.name(),'Cloudflare runtime, D1, weekly player, new name, sitemap and cover OK')
} finally {
  await browser?.close()
  await mf?.dispose()
  server?.close()
  await rm(dir,{recursive:true,force:true})
}
