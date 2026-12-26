import {screens,steps} from '../../public/lib/usage.mjs'

// No event log or visitor identifiers. Only counters for fixed 5 minute windows.
// Run the schema once before enabling the counters on a production build.
export const schema=`CREATE TABLE IF NOT EXISTS play_counts (
  bucket INTEGER NOT NULL, event TEXT NOT NULL, screen TEXT NOT NULL,
  hits INTEGER NOT NULL, PRIMARY KEY(bucket,event,screen)
) WITHOUT ROWID`

const increment=`INSERT INTO play_counts(bucket,event,screen,hits) VALUES(?,?,?,1)
  ON CONFLICT(bucket,event,screen) DO UPDATE SET hits=hits+1`
const expire='DELETE FROM play_counts WHERE bucket < ?'
const interval=300
const keep=30*86400

export function eligible(request,site) {
  return new URL(request.url).origin===new URL(site).origin &&
    request.headers.get('DNT')!=='1' && request.headers.get('Sec-GPC')!=='1'
}

export function stepFrom(request) {
  // Workers can represent a zero-length POST as a non-null stream.
  const size=request.headers.get('Content-Length')
  if (request.method!=='POST' || request.headers.get('Origin')!==new URL(request.url).origin ||
    request.headers.has('Transfer-Encoding') || (size===null?request.body!==null:size!=='0') ||
    ![null,'same-origin'].includes(request.headers.get('Sec-Fetch-Site'))) return
  const label=request.headers.get('X-Play-Step')
  if (!label || label.length>40) return
  const parts=label.split('.')
  if (parts.length===2 && steps.includes(parts[0]) && screens.includes(parts[1])) return parts
}

export function requestStep(path,method,status) {
  if (!['GET','HEAD'].includes(method)) return
  if (status>=500) return 'server_error'
  if (status===404) return 'missing'
  if (![200,304].includes(status)) return
  if (method==='HEAD') return 'head'
  if (path==='/' || path==='/index.html') return 'html_home'
  if (path==='/app.mjs') return 'bundle'
  if (path==='/robots.txt') return 'robots'
  if (path==='/sitemap.xml') return 'sitemap'
  if (path.startsWith('/data/')) return 'data'
  if (path.startsWith('/og/')) return 'image'
  for (const part of ['category','question','brand']) {
    if (path.startsWith('/'+part+'/')) return 'html_'+part
  }
}

export function count(db,ctx,now,event,screen='server') {
  if (!event || !db || !ctx?.waitUntil) return
  const bucket=Math.floor(now/1000/interval)*interval
  // Errors and delays in this separate table never block the weekly publication.
  const task=async()=>db.batch([
    db.prepare(increment).bind(bucket,event,screen),
    db.prepare(expire).bind(bucket-keep+interval)
  ])
  try { ctx.waitUntil(task().catch(()=>{})) } catch {}
}
