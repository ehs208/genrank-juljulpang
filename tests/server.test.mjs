import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFile, mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { webServer, publicFiles } from '../server/web.mjs'
import { productionFeed } from '../server/service.mjs'
import { gameFeed, makeBoard } from '../server/show.mjs'
import { SLUGS } from '../public/lib/catalog.mjs'
import { getBoard } from '../public/lib/http.mjs'

test('the container includes all files needed by the local web server', async () => {
  const ignore = await readFile(new URL('../.dockerignore', import.meta.url), 'utf8')
  const inclusions = new Set(ignore.split(/\r?\n/).map(line => line.trim()))
  assert.equal(ignore.split(/\r?\n/)[0], '**')
  for (const name of (await publicFiles()).keys()) {
    const rule = name.startsWith('lib/') ? '!public/lib/*.mjs' : '!public/' + name
    assert.ok(inclusions.has(rule), 'missing ' + name + ' in Docker build context')
  }
})

// Exercise the same Node request handler without binding a socket or running fetch.
function client(server) {
  const [handle] = server.listeners('request')
  assert.equal(server.listening, false)
  return async (url, method = 'GET', headers = {}) => {
    const result = { headers: {} }
    const response = {
      setHeader(name, value) { result.headers[name] = value },
      writeHead(status, values) {
        result.status = status
        Object.assign(result.headers, values)
      },
      end(body) { result.body = body?.toString() ?? '' }
    }
    await handle({ url, method, headers }, response)
    assert.ok(result.status)
    assert.equal(result.headers['X-Content-Type-Options'], 'nosniff')
    assert.equal(result.headers['Cross-Origin-Resource-Policy'], 'same-origin')
    assert.equal(result.headers['Referrer-Policy'], 'no-referrer')
    assert.match(result.headers['Content-Security-Policy'], /frame-ancestors 'none'/)
    assert.match(result.headers['Content-Security-Policy'], /style-src 'self'; style-src-attr 'none'/)
    assert.doesNotMatch(result.headers['Content-Security-Policy'], /unsafe-inline/)
    assert.equal(result.headers['Set-Cookie'], undefined)
    if (method !== 'HEAD') assert.equal(result.headers['Content-Length'], Buffer.byteLength(result.body))
    return result
  }
}

function issue(week) {
  return {
    week, version: '7.1',
    questions: SLUGS.slice(0, 3).map((slug, i) => ({
      slug, text: '질문 ' + i,
      lines: ['첫째', '둘째', '셋째'].map((name, j) => ({
        id: 'private-model-' + j, name, domains: ['source.test'], response_text: 'never-send',
        stops: [1, 2].map(rank => ({ id: 'private-id-' + rank, rank, name: '선택 ' + rank }))
      }))
    }))
  }
}

test('one game endpoint returns an exact current or previous board with no private data', async () => {
  const current = issue('2026-12-13')
  const prior = issue('2026-12-06')
  const feed = gameFeed({
    read: async () => ({ state: 'live', reason: '', edition: current }), previous: () => prior
  })
  const call = client(webServer(feed))
  const now = makeBoard(current)
  const old = makeBoard(prior)
  for (const [query, board, state, reason] of [
    ['', now, 'live', ''], ['?ref=' + now.reference, now, 'live', ''],
    ['?ref=' + old.reference, old, 'archive', 'previous']
  ]) {
    const response = await call('/api/game' + query)
    assert.equal(response.status, 200)
    assert.equal(response.headers['Content-Type'], 'application/json; charset=utf-8')
    assert.equal(response.headers['Cache-Control'], 'no-store')
    assert.deepEqual(JSON.parse(response.body), { state, reason, ...board })
    assert.doesNotMatch(response.body, /private-|never-send|response_text|checkedAt/)
  }
  const changed = await call('/api/game?ref=' + '0'.repeat(20))
  assert.equal(changed.status, 409)
  assert.deepEqual(JSON.parse(changed.body), { state: 'unavailable', reason: 'edition-changed' })
})

test('invalid methods, foreign requests and extra query parameters never touch the source', async () => {
  let reads = 0
  const call = client(webServer(async () => { reads++; throw Error('unexpected') }))
  const ref = 'a'.repeat(20)
  for (const path of [
    '/api/game?', '/api/game?ref=', '/api/game?ref=' + ref.toUpperCase(), '/api/game?ref=' + ref + '1',
    '/api/game?ref=' + ref + '&ref=' + ref, '/api/game?week=2026-12-13', '/api/game?refresh=1',
    '/api/game?ref=../secret', '/api/game?url=https://example.test/', '/api/game/',
    '/api/round/' + ref + '/r1/answer', '/api/events', '/api/score', '/api', '/health'
  ]) assert.equal((await call(path)).status, 404, path)
  for (const method of ['POST', 'HEAD', 'OPTIONS', 'PUT', 'DELETE']) {
    const response = await call('/api/game', method)
    assert.equal(response.status, 405)
    assert.equal(response.headers.Allow, 'GET')
  }
  assert.equal((await call('/api/game', 'GET', { 'sec-fetch-site': 'cross-site' })).status, 403)
  assert.equal((await call('/', 'POST')).status, 405)
  assert.equal(reads, 0)
})

test('no data yields a private 503 and an unexpected current reference never replaces an invitation', async () => {
  for (const [feed, reason] of [
    [async () => ({ state: 'unavailable', reason: 'missing-key' }), 'missing-key'],
    [async () => ({ state: 'unavailable', reason: 'no-game' }), 'no-game'],
    [async () => ({ state: 'unavailable', reason: 'private path /never-send' }), 'invalid-data'],
    [async () => ({ state: 'live', reason: '' }), 'invalid-data'],
    [async () => { throw Error('private transport message') }, 'upstream']
  ]) {
    const response = await client(webServer(feed))('/api/game')
    assert.equal(response.status, 503)
    assert.deepEqual(JSON.parse(response.body), { state: 'unavailable', reason })
    assert.equal(response.headers['Cache-Control'], 'no-store')
  }
  const data = { state: 'cached', reason: '', ...makeBoard(issue('2026-12-13')) }
  const call = client(webServer(async () => data))
  assert.equal((await call('/api/game?ref=' + '0'.repeat(20))).status, 409)
})

test('a delayed board exposes only the retry time from the feed through the client error', async () => {
  const retryAt = Date.now() + 3_600_000
  for (const reason of ['quota', 'rate-limit', 'upstream', 'upstream-stale', 'timeout', 'network',
    'interrupted', 'pending', 'invalid-data']) {
    const feed = gameFeed({ read: async () => ({
      state: 'unavailable', reason, retryAt, checkedAt: 'private', budget: { daily: 97 }, raw: 'never-send'
    }) })
    const call = client(webServer(feed))
    await assert.rejects(getBoard('', async url => {
      const { status, headers, body } = await call('/' + url)
      assert.equal(status, 503)
      assert.equal(headers['Cache-Control'], 'no-store')
      assert.deepEqual(JSON.parse(body), { state: 'unavailable', reason, retryAt })
      return new Response(body, { status })
    }), { message: reason, retryAt })
  }
})

test('a synthetic quota response keeps the same deadline after restart without a second request', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'queue-delay-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const settings = { GENRANK_CACHE_DIR: dir, GENRANK_API_KEY: ['grk', 'unit', 'delay'].join('_') }
  let time = Date.now(), requests = 0
  const retryAt = time + 3 * 3_600_000
  const options = {
    now: () => time,
    fetchImpl: async () => {
      requests++
      return Response.json({ code: 'QUOTA_EXCEEDED', retryAt: time + 10, message: 'never-send' },
        { status: 429, headers: { 'Retry-After': '10800' } })
    }
  }
  for (let run = 0; run < 2; run++) {
    const feed = productionFeed(settings, options)
    try {
      const { status, body } = await client(webServer(feed))('/api/game')
      assert.equal(status, 503)
      assert.deepEqual(JSON.parse(body), { state: 'unavailable', reason: 'quota', retryAt })
      await assert.rejects(getBoard('', async () => new Response(body, { status })), { message: 'quota', retryAt })
      assert.equal(requests, 1)
      time += 60_000
    } finally { await feed.close() }
  }
})

test('both HTTP boundaries reject private or implausible retry details without exposing raw text', async () => {
  const now = Date.now()
  const future = now + 3_600_000
  for (const [reason, retryAt, expected = reason] of [
    ...['denied', 'missing-key', 'invalid-key', 'clock', 'storage', 'cache-busy', 'no-game',
      'edition-changed'].map(reason => [reason, future]),
    ...[null, 0, now, now - 1, future + 0.5, String(future), { time: future }, [future],
      'never-send', now + 32 * 86_400_000].map(value => ['quota', value]),
    ['unexpected-private-text', future, 'invalid-data']
  ]) {
    const payload = { state: 'unavailable', reason, retryAt, message: 'never-send' }
    const response = await client(webServer(async () => payload))('/api/game')
    assert.deepEqual(JSON.parse(response.body), { state: 'unavailable', reason: expected })
    await assert.rejects(getBoard('', async () => Response.json(payload, { status: response.status })), error => {
      assert.equal(error.message, expected)
      assert.ok(!Object.hasOwn(error, 'retryAt'))
      return true
    })
  }
  const payload = { state: 'unavailable', reason: 'quota', retryAt: future }
  for (const status of [200, 403, 409]) {
    await assert.rejects(getBoard('', async () => Response.json(payload, { status })), error => {
      assert.ok(!Object.hasOwn(error, 'retryAt'))
      return true
    })
  }
  await assert.rejects(getBoard('', async () => new Response('never-send', { status: 503 })),
    { message: 'invalid-data' })
  await assert.rejects(getBoard('', async () => {
    throw Object.assign(Error('never-send'), { retryAt: future })
  }), error => {
    assert.equal(error.message, 'network')
    assert.ok(!Object.hasOwn(error, 'retryAt'))
    return true
  })
})

test('the public file list works with no UI present and blocks sensitive or unlisted paths', async () => {
  const call = client(webServer(async () => { throw Error('No data needed') }))
  const module = await call('/lib/catalog.mjs')
  assert.equal(module.status, 200)
  assert.equal(module.headers['Content-Type'], 'text/javascript; charset=utf-8')
  assert.equal(module.headers['Cache-Control'], 'no-cache')
  assert.match(module.body, /export const catalog/)
  const head = await call('/lib/catalog.mjs', 'HEAD')
  assert.equal(head.status, 200)
  assert.equal(head.body, '')
  assert.equal(head.headers['Content-Length'], module.headers['Content-Length'])
  for (const path of [
    '/.env', '/.env.example', '/genrank.json', '/.cache/genrank.json', '/server/show.mjs',
    '/package.json', '/lib/unknown.mjs', '/lib/helpers/other.mjs', '/lib/%2e%2e/server/main.mjs',
    '/lib/../server/main.mjs', '//lib/catalog.mjs', '/art/movie.webp', '/fonts/unlisted.woff2',
    '/lib/catalog.mjs.map', '/README.md', '/tests/server.test.mjs'
  ]) assert.equal((await call(path)).status, 404, path)
})

test('only the expected local HTML, CSS, JS, SVG and font files are served, with no symbolic links', async t => {
  const dir = await realpath(await mkdtemp(join(tmpdir(), 'queue-static-')))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const server = join(dir, 'server')
  const root = join(dir, 'public')
  const hidden = join(dir, 'other')
  await Promise.all([server, root, hidden].map(path => mkdir(path)))
  for (const file of ['web.mjs','headers.mjs']) {
    await copyFile(new URL('../server/'+file, import.meta.url), join(server,file))
  }
  await symlink(fileURLToPath(new URL('../public/lib', import.meta.url)), join(root, 'lib'))
  const isolated = await import(pathToFileURL(join(server, 'web.mjs')).href)
  const call = client(isolated.webServer(async () => { throw Error('No data needed') }))
  assert.equal((await call('/lib/http.mjs')).status, 404)
  await rm(join(root, 'lib'))
  for (const [name, type] of [
    ['index.html', 'text/html'], ['style.css', 'text/css'], ['app.mjs', 'text/javascript'],
    ['icon.svg', 'image/svg+xml'], ['sail.svg', 'image/svg+xml'], ['cup.svg', 'image/svg+xml'],
    ['jua.woff2', 'font/woff2'], ['jua.txt', 'text/plain']
  ]) {
    await writeFile(join(root, name), name)
    const result = await call('/' + name + '?v=1')
    assert.equal(result.status, 200)
    assert.ok(result.headers['Content-Type'].startsWith(type))
    assert.equal(result.body, name)
  }
  assert.equal((await call('/')).body, 'index.html')
  await writeFile(join(hidden, 'game.mjs'), 'sensitive')
  await symlink(hidden, join(root, 'lib'))
  assert.equal((await call('/lib/game.mjs')).status, 404)
  await rm(join(root, 'lib'))
  await mkdir(join(root, 'lib'))
  await symlink(join(hidden, 'game.mjs'), join(root, 'lib', 'game.mjs'))
  assert.equal((await call('/lib/game.mjs')).status, 404)
  for (const name of ['levels', 'storage']) {
    await writeFile(join(root, 'lib', name + '.mjs'), name)
    assert.equal((await call('/lib/' + name + '.mjs')).body, name)
  }
})

test('the real CLI runs without inherited credentials and the example contains only blank key settings', async () => {
  const file = fileURLToPath(new URL('../server/check.mjs', import.meta.url))
  for (const args of [[], ['--fresh']]) {
    const cli = spawnSync(process.execPath, [file, ...args], { env: {}, encoding: 'utf8', timeout: 5000 })
    assert.equal(cli.status, 1)
    assert.equal(cli.stderr, '')
    const report = JSON.parse(cli.stdout)
    assert.equal(report.state, 'unavailable')
    assert.equal(report.reason, 'missing-key')
    assert.equal(report.questions, 0)
  }
  const example = await readFile(new URL('../.env.example', import.meta.url), 'utf8')
  assert.match(example, /^GENRANK_API_KEY=$/m)
  assert.match(example, /^HOST=127\.0\.0\.1$/m)
  assert.match(example, /^PORT=3000$/m)
  const ignore = await readFile(new URL('../.gitignore', import.meta.url), 'utf8')
  assert.match(ignore, /\.env\.\*\n!\.env\.example\n/)
})
