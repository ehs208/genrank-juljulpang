// Exercise the actual Worker module, D1 SQL and two journeys without an API credential.
import { createRequire } from 'node:module'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
import { exportSite } from '../server/site/build.mjs'
import { preview } from '../server/site/preview.mjs'
import { pack } from '../server/cloud/package.mjs'
import { prepare } from '../server/cloud/weekly.mjs'
import { catalog } from '../public/lib/catalog.mjs'
import { weekAt } from '../public/lib/http.mjs'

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
  const out=[]
  mf=new Miniflare(await convertV4MiniflareOptions({
    host:'127.0.0.1',port:0,cf:false,workers:[{name:'juljulpang',compatibilityDate:'2026-12-17',compatibilityFlags:['nodejs_compat'],
    modules:[{type:'ESModule',path:'worker.mjs',contents:script}],d1Databases:['EDITION'],
    serviceBindings:{ASSETS:r=>fetch(local.url+new URL(r.url).pathname.slice(1))},
    outboundService:async r=>{out.push(new URL(r.url).origin);return new Response('blocked',{status:403})}
    }]
  }))
  const url=(await mf.ready).href
  const db=await mf.getD1Database('EDITION')
  await prepare(db,current,null)
  const engine=process.env.ENGINE==='webkit'?webkit:chromium
  browser=await engine.launch(engine===chromium ? {args:['--mute-audio'],executablePath:process.env.CHROMIUM_PATH}:{})
  const viewport={width:390,height:844},errors=[]
  const p=await browser.newPage({viewport,isMobile:true,hasTouch:true,reducedMotion:'reduce',locale:'ko-KR'})
  p.setDefaultTimeout(6500)
  p.on('request',r=>{if(!r.url().startsWith(url))errors.push(r.url())})
  p.on('pageerror',e=>errors.push(e.message))
  await p.goto(url)
  await p.waitForSelector('#game:not([inert]) .front')
  await p.locator('.front').first().tap()
  assert.match(await p.locator('.turns').innerText(),/1번/)
  const changed=JSON.parse(JSON.stringify(current).replaceAll('다음 순서는','새 측정 순서는'))
  changed.reference='5'.repeat(20)
  for (const q of changed.questions) for (const line of q.lines)
    for (const stop of line.stops) if (stop.name==='B') stop.name='새로운 이름'
  await db.prepare('UPDATE publication SET current_json=? WHERE slot=1').bind(JSON.stringify(changed)).run()
  await p.goto(url+'question/pizza/')
  await p.waitForSelector('#game:not([inert]) .front')
  assert.match(await p.locator('#journal').innerText(),/새 측정 순서는/)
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
  console.log(engine.name(),'Cloudflare runtime, D1, weekly player, new name, sitemap and cover OK')
} finally {
  await browser?.close()
  await mf?.dispose()
  server?.close()
  await rm(dir,{recursive:true,force:true})
}
