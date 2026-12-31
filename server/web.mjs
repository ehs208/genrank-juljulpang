import { siteHeaders as security } from './headers.mjs'
import { createServer } from 'node:http'
import { constants } from 'node:fs'
import { open, realpath } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { unavailable } from '../public/lib/http.mjs'

const types = {
  html: 'text/html; charset=utf-8', mjs: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8', svg: 'image/svg+xml', woff2: 'font/woff2',
  txt: 'text/plain; charset=utf-8', json: 'application/json; charset=utf-8'
}
const root = fileURLToPath(new URL('../public/', import.meta.url))
const publicNames = new Set([
  'index.html', 'style.css', 'tape.css', 'trip.css', 'coffee.css', 'app.mjs', 'icon.svg', 'sail.svg', 'cup.svg', 'jua.woff2', 'jua.txt',
  ...['start', 'article', 'catalog', 'game', 'draw', 'sound', 'music', 'view', 'http', 'art', 'share', 'insights',
    'effects', 'levels', 'storage', 'choice', 'duet', 'duetview', 'chorus','trio','trioart','trioview','needle','needleview','players','pairs','pairview','bluff','bluffview','ranks','pressing','tape','tapeart','tapeview','tapegame','itinerary','tapeletter','recount','second','tapeplayer','tapesound','beat','beatview','usage',
    'platforms','coffeestops','exitwalks','roundtrip','coffeeview','coffeeplay','replytime','replyview','replyplay','street','coffeesample','rail','meet','meetplay','meetview','meetproof','meetstudy','metroart',
    'play','trip','tripcheck','tripreply','tripcount','tripplay','tripview','tripevidence','tripweeks','inviteqr','postcard','crossing','ferry','ballot','contrast',
    'outing','outingart','outingdata','outingview'].map(name => 'lib/' + name + '.mjs')
])


async function readAsset(name) {
  const path = join(root, name)
  // A link at the requested file or in a parent directory must not expose private files.
  if (await realpath(path) !== path) throw Error('Invalid asset')
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
  try {
    if (!(await file.stat()).isFile()) throw Error('Invalid asset')
    return await file.readFile()
  } finally { await file.close() }
}

// Only a validated reference may reach the game feed. No player event is uploaded.
export function webServer(feed) {
  return createServer(async (req, res) => {
    function send(status, type, body, cache = 'no-store') {
      if (res.destroyed) return
      res.writeHead(status, {
        ...security, 'Content-Type': type, 'Cache-Control': cache, 'Content-Length': Buffer.byteLength(body)
      })
      res.end(req.method === 'HEAD' ? undefined : body)
    }
    const json = (status, body) => send(status, types.json, JSON.stringify(body))
    const fail = (status, reason, retryAt) => json(status, unavailable(reason, retryAt))
    const path = req.url.split('?')[0]
    const api = path.startsWith('/api/')
    if (req.method !== 'GET' && (api || req.method !== 'HEAD')) {
      res.setHeader('Allow', api ? 'GET' : 'GET, HEAD')
      return send(405, types.txt, 'Method not allowed')
    }
    if (api) {
      if (req.headers['sec-fetch-site'] === 'cross-site') return fail(403, 'forbidden')
      const game = /^\/api\/game(?:\?ref=([0-9a-f]{20}))?$/.exec(req.url)
      if (!game) return fail(404, 'not-found')
      const ref = game[1]
      try {
        const { state, reason, reference, week, version, services, questions, retryAt } = await feed(ref)
        if (typeof reason !== 'string' || !/^[a-z-]{0,32}$/.test(reason)) return fail(503, 'invalid-data')
        if (state === 'unavailable') return fail(reason === 'edition-changed' ? 409 : 503, reason, retryAt)
        if (!['live', 'cached', 'stale', 'archive'].includes(state) ||
            typeof reference !== 'string' || !/^[0-9a-f]{20}$/.test(reference) ||
            !Array.isArray(services) || !Array.isArray(questions)) return fail(503, 'invalid-data')
        if (ref && ref !== reference) return fail(409, 'edition-changed')
        return json(200, { state, reason, reference, week, version, services, questions })
      } catch { return fail(503, 'upstream') }
    }
    const name = path === '/' ? 'index.html' : path.slice(1)
    if (path.startsWith('/') && publicNames.has(name)) {
      try {
        const body = await readAsset(name)
        return send(200, types[name.split('.').at(-1)], body, 'no-cache')
      } catch { /* Missing or unsafe assets return the same response. */ }
    }
    send(404, types.txt, 'Not found')
  })
}

export function start(feed) {
  const port = Number(process.env.PORT || 3000)
  const host = process.env.HOST?.trim() || '127.0.0.1'
  const server = webServer(feed)
  server.listen(port, host, () => console.log('http://' + host + ':' + server.address().port + '/'))
  for (const event of ['SIGTERM', 'SIGINT']) process.once(event, () => server.close())
  return server
}

// Static exports use the same explicit allow-list and path checks as the server.
export async function publicFiles() {
  return new Map(await Promise.all([...publicNames].map(async name=>[name,await readAsset(name)])))
}
export { siteHeaders } from './headers.mjs'
