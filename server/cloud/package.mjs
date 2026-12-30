// A release contains public files only. The D1 binding and API key are configured
// on the production project separately, never passed as bundler definitions.
import { createRequire } from 'node:module'
import { readFile, writeFile, readdir, rename } from 'node:fs/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { join, resolve } from 'node:path'
import { publicationStart } from '../source/publication.mjs'
import { siteUrl } from '../site/model.mjs'
import { withReplay, songCover } from '../site/html.mjs'
import { publicFiles } from '../web.mjs'
import { renderer } from '../site/renderer.mjs'
import { validBoard } from '../../public/lib/http.mjs'

export const rules={version:1,include:['/','/index.html','/category/*','/question/*','/brand/*',
  '/sitemap.xml','/app.mjs','/robots.txt','/usage','/data/*','/og/*'],exclude:[]}

export async function compile({site,template,baseline,sheet,usage=false}) {
  const {build}=createRequire(import.meta.url)('esbuild')
  const source='import {pages} from "./pages.mjs"\nexport default pages('+
    JSON.stringify({site,template,baseline,sheet,usage})+')'
  const result=await build({stdin:{contents:source,resolveDir:fileURLToPath(new URL('.',import.meta.url)),
    sourcefile:'edition.mjs'},platform:'node',format:'esm',bundle:true,target:'es2022',minify:true,
    write:false,legalComments:'none',logLevel:'silent',metafile:true})
  const denied=['node:fs','node:fs/promises','node:child_process','node:sqlite','node:process']
  if (result.outputFiles.length!==1 || Object.values(result.metafile.outputs).some(
    o=>o.imports.some(x=>denied.includes(x.path)))) throw Error('Unexpected worker import')
  return result.outputFiles[0].text
}

// A deployment switch must not mix different versions of imported game modules.
async function browserCode(assets,origin) {
  const {build}=createRequire(import.meta.url)('esbuild')
  const result=await build({
    absWorkingDir:fileURLToPath(new URL('../../public/',import.meta.url)),
    define:{__USAGE_ORIGIN__:JSON.stringify(origin)},
    entryPoints:['app.mjs'],platform:'browser',format:'esm',bundle:true,target:'es2022',
    minify:true,charset:'utf8',write:false,legalComments:'none',logLevel:'silent',metafile:true
  })
  if (result.outputFiles.length!==1 || Object.keys(result.metafile.inputs).some(path=>!assets.has(path)) ||
    Object.values(result.metafile.outputs).some(file=>file.imports.length)) throw Error('Unexpected game import')
  return result.outputFiles[0].contents
}

export async function pack(dir,site,{usage=false}={}) {
  site=siteUrl(site)
  if (new URL(site).pathname!=='/') throw Error('Cloudflare Pages needs a root site')
  const publicData=join(dir,'data')
  const main=JSON.parse(await readFile(join(publicData,'current.json'),'utf8'))
  const prior=(await readdir(publicData)).filter(n=>/^[a-f0-9]{20}\.json$/.test(n)&&n!==main.reference+'.json')
  const previous=prior.length?JSON.parse(await readFile(join(publicData,prior[0]),'utf8')):null
  const issue=publicationStart(main.week)
  if (main.state!=='cached' || !validBoard(main,'',issue) || prior.length>1 ||
      (prior.length && (previous?.state!=='archive' || prior[0]!==previous.reference+'.json' ||
        !validBoard(previous,previous.reference,issue)))) throw Error('Invalid release')
  const html=await readFile(join(dir,'index.html'),'utf8')
  if (!html.includes('rel="canonical" href="'+site+'"')||!html.includes('data-issue="'+main.reference+'"')) {
    throw Error('Mismatched publication')
  }
  const assets=await publicFiles()
  const entry=join(dir,'app.mjs')
  if (!(await readFile(entry)).equals(assets.get('app.mjs'))) throw Error('Mismatched game')
  const app=await browserCode(assets,usage?new URL(site).origin:'')
  const painter=await renderer(assets)
  let sheet
  try { sheet=await painter.covers([main,previous]) } finally {await painter.close()}
  // Invitations can point to different choices. Keep the home poster independent of any single list.
  const homeArt=await readFile(join(dir,'og',main.reference+'-home.png'))
  for (const art of [homeArt,await readFile(join(dir,songCover))]) {
    if (art.length>450000 || art.readUInt32BE(16)!==1200 || art.readUInt32BE(20)!==630) throw Error('Invalid cover')
  }
  // A measured example belongs to this issue only. For a future D1 issue
  // use the dated, per-page picture generated from that issue's own answers.
  sheet.coffeeHome=html.includes('class="coffee"')
  if (!sheet.coffeeHome) sheet.home=homeArt.toString('base64')
  const week=html.match(/<body data-encore="(\d{4}-\d\d-\d\d)" /)?.[1]
  if (!week) throw Error('Missing encore')
  const replay=JSON.parse(await readFile(join(dir,'encore',week+'.json'),'utf8'))
  if (replay.week!==week || !html.includes('data-recording="'+replay.reference+'"') || !validBoard(replay,'',Date.parse(week+'T00:00:00+09:00'))) throw Error('Invalid encore')
  const order=html.match(/<body [^>]*data-prelude="([^"]+)"/)?.[1] || ''
  const template=withReplay(assets.get('index.html').toString('utf8'),replay,order)
  const worker=await compile({site,template,baseline:main.reference,sheet,usage})
  const opts={flag:'wx',mode:0o600}
  await writeFile(join(dir,'_worker.js'),worker,opts)
  await writeFile(join(dir,'_routes.json'),JSON.stringify(rules),opts)
  const staged=join(dir,'.app.tmp')
  await writeFile(staged,app,opts)
  await rename(staged,entry)
  return {week:main.week,bytes:Buffer.byteLength(worker)}
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url) {
  try {
    const info=await pack(resolve(process.env.SITE_DIR||'dist'),process.env.SITE_URL,{usage:process.env.PLAY_COUNTS==='1'})
    console.log('Cloudflare Pages',info.week,info.bytes+' bytes')
  } catch (error) {
    console.error('Cloudflare Pages 빌드 실패. 새 출력 경로와 주간 자료, esbuild 및 브라우저를 확인하세요.')
    process.exitCode=1
  }
}
