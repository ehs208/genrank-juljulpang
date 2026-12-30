import { createServer } from 'node:http'
import { readFile, realpath } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { once } from 'node:events'
import { siteHeaders } from '../web.mjs'
import { playDocument } from './html.mjs'

const mime={
  html:'text/html; charset=utf-8', css:'text/css; charset=utf-8', mjs:'text/javascript; charset=utf-8',
  woff2:'font/woff2', png:'image/png', svg:'image/svg+xml', xml:'application/xml', txt:'text/plain; charset=utf-8', json:'application/json'
}
const permitted=/^(?:(?:(?:category|question)\/[a-z]+\/|brand\/[a-z]+\/[0-9a-f]{12}\/)?index\.html|style\.css|tape\.css|trip\.css|coffee\.css|jua\.(?:woff2|txt)|(?:icon|sail|cup)\.svg|app\.mjs|lib\/[a-z]+\.mjs|robots\.txt|sitemap\.xml|og\/[a-z0-9-]+\.png|encore\/\d{4}-\d\d-\d\d\.json|data\/(?:current|[0-9a-f]{20})\.json)$/

export async function preview(dir,port=4173) {
  const root=await realpath(dir)
  async function asset(name) {
    const path=join(root,name)
    if (await realpath(path)!==path) throw Error('Unexpected file')
    return readFile(path)
  }
  const home=(await asset('index.html')).toString()
  const start=home.match(/<html lang="ko" data-site="(\/(?:[a-z0-9_-]+\/)*)"/i)?.[1]
  if (!start) throw Error('Build the static site first')
  const error=await asset('404.html')
  const server=createServer(async(req,res)=>{
    function send(status,ext,data) {
      res.writeHead(status,{...siteHeaders,'Cache-Control':'no-cache','Content-Type':mime[ext],'Content-Length':data.length})
      res.end(req.method==='HEAD'?undefined:data)
    }
    if (!['GET','HEAD'].includes(req.method)) return send(405,'txt',Buffer.from('GET or HEAD only'))
    const path=req.url.split('?')[0]
    if (path.startsWith(start)) {
      const name=path.slice(start.length)+(path.endsWith('/')?'index.html':'')
      if (permitted.test(name)) {
        try {
          const raw=await asset(name)
          const play=name==='index.html' && new URL(req.url,'http://localhost').searchParams.has('play')
          return send(200,name.split('.').at(-1),play?Buffer.from(playDocument(raw.toString())):raw)
        } catch { /* Missing or unsafe. */ }
      }
    }
    send(404,'html',error)
  })
  server.listen(port,'127.0.0.1')
  await once(server,'listening')
  return {server,url:'http://127.0.0.1:'+server.address().port+start}
}

if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const {url}=await preview(process.env.SITE_DIR||'dist',Number(process.env.PORT||4173))
  console.log(url)
}
