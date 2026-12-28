import { lstat, mkdir, mkdtemp, rename, rm, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { publicFiles, siteHeaders } from '../web.mjs'
import { pagePlan, release, siteUrl } from './model.mjs'
import { render, robots, sitemap, replayOrder, withReplay, songCover } from './html.mjs'

function headers() {
  const lines=Object.entries(siteHeaders).filter(([key])=>key!=='Cross-Origin-Resource-Policy')
  return '/*\n'+lines.map(([k,v])=>'  '+k+': '+v).join('\n')+'\n  Cache-Control: no-cache\n'
}

function missing(root) {
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>판을 찾지 못했어요 | 줄줄팡!</title><link rel="stylesheet" href="${root}style.css"></head>
  <body><main id="shell"><section class="notice"><h1>이 판은 닫혔어요</h1>
  <p>질문이나 확인할 수 있는 이름이 바뀌었어요.</p><a href="${root}">이번 주 기본판 열기</a>
  </section></main></body></html>`
}

const chromium=async assets=>(await import('./renderer.mjs')).renderer(assets)

// No network collection or deployment takes place here. Only a fully rendered
// directory is returned. Never replace files in an existing publication.
export async function exportSite({target,site,board,previous,encore,entityLinks,now=Date.now(),renderer=chromium}) {
  const url=siteUrl(site)
  const root=new URL(url).pathname
  target=resolve(target)
  try {
    await lstat(target)
    throw Error('Choose a new output directory')
  } catch (error) { if (error.code!=='ENOENT') throw error }
  const {current,previous:past}=release(board,previous,now)
  // Keep one dated, playable snapshot outside the rotating invitation cache.
  const date=encore && Date.parse(encore.week+'T00:00:00+09:00')
  if (encore && (!Number.isFinite(date) || date>now)) throw Error('Invalid snapshot date')
  const stored=encore && release(encore,encore.previous||null,date)
  const replay=stored?.current || current
  const prelude=stored?.previous || (replay.reference===current.reference?past:null)
  const pages=pagePlan(current,past)
  const assets=await publicFiles()
  const template=withReplay(assets.get('index.html').toString('utf8'),replay,replayOrder(replay,prelude))
  assets.delete('index.html')
  await mkdir(dirname(target),{recursive:true,mode:0o700})
  const temp=await mkdtemp(join(dirname(target),'.building-'))
  let bytes=0, files=0
  async function put(name,content) {
    if (!/^[a-zA-Z0-9_./-]+$/.test(name) || name.startsWith('/') || name.includes('..')) throw Error('Invalid output')
    const path=join(temp,name)
    await mkdir(dirname(path),{recursive:true,mode:0o700})
    await writeFile(path,content,{flag:'wx',mode:0o600})
    bytes+=Buffer.byteLength(content)
    files++
  }
  try {
    for (const [name,content] of assets) await put(name,content)
    await put('data/current.json',JSON.stringify(current))
    await put('encore/'+replay.week+'.json',JSON.stringify(replay))
    for (const edition of [current,past].filter(Boolean)) {
      await put('data/'+edition.reference+'.json',JSON.stringify(edition))
    }
    await put('robots.txt',robots(url))
    await put('sitemap.xml',sitemap(url,pages))
    await put('404.html',missing(root))
    await put('_headers',headers())
    const painter=await renderer(assets)
    try {
      for (const page of pages) {
        const {png,frame}=await painter.draw(current,page)
        if (!png?.length || (page.level&&!frame)) throw Error('Missing preview')
        await put(page.image,png)
        // The exporter and the weekly worker both reduce source slugs in originIndex.
        const sheet=entityLinks ? {...page,entityLinks} : page
        await put(page.path+'index.html',render(template,url,current,sheet,frame,past))
      }
      const song=await painter.song()
      if (!song?.length) throw Error('Missing game preview')
      await put(songCover,song)
    } finally { await painter.close() }
    await rename(temp,target)
    return {week:current.week,pages:pages.length,files,bytes}
  } catch (error) {
    await rm(temp,{recursive:true,force:true})
    throw error
  }
}
