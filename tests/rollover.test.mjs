// 실제로 재현한 현상이 다시 나타나는지 정상 결과와 대조한다.
// 가상 응답과 키 및 시계를 사용하고 JSON은 메모리 안에서만 읽고 쓴다.
// SQLite 잠금은 시험마다 새로 만든 임시 디렉터리 안에서만 확인한다.
import assert from 'node:assert/strict'
import test from 'node:test'
import { syncBuiltinESMExports } from 'node:module'
import fs from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { productionFeed } from '../server/service.mjs'
import { check } from '../server/check.mjs'
import { startKST, sunday, HOUR, SLUGS } from '../server/source/edition.mjs'

async function setup(t) {
  const cache = new Map()
  const root = await fs.mkdtemp(join(tmpdir(), 'juljulpang-lease-audit-'))
  const feeds = new Set()
  const ctx = { now: startKST('2026-12-13') + HOUR, calls: [], version: '1', fail: false, empty: false }
  function checkPath(path) {
    assert.ok(path === root || path.startsWith(root + '/'))
  }
  function put(name, fn) {
    t.mock.method(fs, name, async (path, ...args) => { checkPath(path); return fn(path, ...args) })
  }
  put('open', path => {
    if (!cache.has(path)) throw Object.assign(new Error('missing'), { code: 'ENOENT' })
    const raw = cache.get(path)
    return { stat: async () => ({ isFile: () => true, size: Buffer.byteLength(raw), mode: 0o600 }),
      readFile: async () => raw, close: async () => {} }
  })
  put('writeFile', (path, raw) => { if (ctx.fail) throw Error('synthetic storage fault'); cache.set(path, raw) })
  put('rename', (from, to) => { checkPath(to); cache.set(to, cache.get(from)); cache.delete(from); ctx.committed?.() })
  put('unlink', path => { cache.delete(path) })
  syncBuiltinESMExports()
  t.after(async () => {
    t.mock.restoreAll()
    syncBuiltinESMExports()
    for (const feed of feeds) await feed.close()
    await fs.rm(root, { recursive: true, force: true })
  })
  ctx.state = () => JSON.parse(cache.get(root + '/genrank.json')).state
  ctx.settings = { GENRANK_API_KEY: ['grk', 'unit', 'synthetic'].join('_'), GENRANK_CACHE_DIR: root }
  const meta = { api_version: 'v2', language: 'ko', scope: 'national', region_id: null }
  const orders = ['123456', '214356', '512346', '215436', '125436', '236541']
  const models = orders.map((_, i) => ({ model_id: 'unit/' + i, name: '모형 ' + i }))
  const entities = Array.from({length: 6}, (_, i) => ({
    id: '00000000-0000-4000-8000-' + String(i+1).padStart(12,'0'), name: '항목 ' + (i+1)
  }))
  ctx.options = {
    now: () => ctx.now,
    fetchImpl: async url => {
      const u = new URL(url)
      const slug = u.pathname.split('/')[4]
      const week = u.searchParams.get('week') ?? sunday(ctx.now)
      ctx.calls.push({slug, week})
      const override = await ctx.reply?.(slug, week)
      if (override) return override
      if (!slug) return Response.json({meta, runs: [{ ...meta, week_start: week, status:'completed' }]})
      const responses = ctx.empty ? [] : models.map(({model_id}, i) => ({
        model_id, status: 'ok', search_location: null, week_start: week, citations: [],
        entities: Array.from(orders[i], (id,j) => ({id: entities[Number(id)-1].id, rank:j+1, role:'answer'}))
      }))
      return Response.json({
        meta: { ...meta, week_start: week, methodology_version: '7.1' },
        week_start: week, methodology_version:'7.1', models, entities, responses,
        question:{slug, text:'합성 질문 ' + SLUGS.indexOf(slug) + ' 판 ' + ctx.version, status:'active', region_id:null}
      })
    }
  }
  ctx.feed = () => {
    const feed = productionFeed(ctx.settings, ctx.options)
    feeds.add(feed)
    return feed
  }
  ctx.verify = () => check(ctx.settings, {...ctx.options, fresh:true})
  return ctx
}

test('키 교체 후 새로 검사하면 이전 키의 일곱 문항을 재사용하지 않는다', async t => {
  const e = await setup(t)
  e.reply = slug => slug === SLUGS.at(-1) ? new Response(null, { status: 401 }) : null
  const denied = await e.verify()
  assert.equal(denied.ok, false)
  assert.equal(denied.report.reason, 'denied')
  assert.deepEqual(e.calls.map(item => item.slug), [undefined, ...SLUGS])
  const before = e.calls.length
  e.now += HOUR
  e.reply = null
  e.empty = true
  e.settings.GENRANK_API_KEY = ['grk', 'unit', 'replacement'].join('_')

  const checked = await e.verify()
  assert.deepEqual(e.calls.slice(before).map(item => item.slug), [undefined, ...SLUGS])
  assert.deepEqual([checked.ok, checked.report.reason, checked.report.questions], [false, 'no-game', 0])
  const server = e.feed()
  const issued = await server()
  assert.deepEqual(issued, { state: 'unavailable', reason: 'no-game' })
  await server.close()

  // 같은 빈 응답으로 태그까지 교체하면 여덟 문항을 모두 확인한다.
  e.now += HOUR
  e.settings.GENRANK_UPDATE_TAG = 'replacement'
  const retry = await e.verify()
  assert.deepEqual([retry.ok, retry.report.reason], [false, 'no-game'])
  assert.deepEqual(e.calls.slice(-8).map(item => item.slug), SLUGS)
})

test('서버 실행 중 외부 검사를 막고 서버 종료 후 철회 상태와 사용량을 보존한다', async t => {
  const e = await setup(t)
  const running = e.feed()
  const first = await running()
  assert.equal(first.state, 'live')
  assert.equal(e.calls.length, 9)
  e.now += HOUR
  e.empty = true
  const busy = await e.verify()
  assert.deepEqual([busy.ok, busy.report.reason, e.calls.length], [false, 'cache-busy', 9])
  assert.equal(e.state().budget.monthly, 9)
  await running.close()
  const withdrawal = await e.verify()
  assert.equal(withdrawal.report.reason, 'no-game')
  assert.equal(e.state().budget.monthly, 18)
  const restarted = e.feed()
  const reopened = await restarted(first.reference)
  assert.deepEqual(reopened, { state: 'unavailable', reason: 'no-game' })
  e.now = startKST('2026-12-20')
  e.empty = false
  assert.equal((await restarted()).week, '2026-12-20')
  await restarted.close()
  const restored = await e.feed()(first.reference)
  assert.equal(restored.reason, 'edition-changed')
  assert.deepEqual({
    sameWeek: reopened.state, followingWeek: restored.state,
    requests: e.calls.length, monthly: e.state().budget.monthly
  }, { sameWeek: 'unavailable', followingWeek: 'unavailable', requests: 27, monthly: 27 })
})

test('주차를 넘긴 정상 저장은 지난주 판을 이번 주의 실시간 검증 성공으로 처리하지 않는다', async t => {
  const e = await setup(t)
  const midnight = startKST('2026-12-20')
  e.now = midnight - 1
  e.reply = slug => {
    if (slug === SLUGS.at(-1)) e.committed = () => { e.now = midnight }
  }
  const checked = await e.verify()
  assert.equal(sunday(e.now), '2026-12-20')
  assert.equal(e.calls.length, 9)
  assert.deepEqual([checked.ok, checked.report.state, checked.report.week],
    [false, 'stale', '2026-12-13'])
  assert.equal(checked.report.reason, 'pending')
})

test('부적합 판정과 재시도 계산 사이에 주가 바뀌면 새 판을 한 주 동안 차단하지 않는다', async t => {
  const e = await setup(t)
  const midnight = startKST('2026-12-20')
  e.now = midnight - 1
  let rejected = false
  e.options.accept = () => { rejected = true; return false }
  e.options.now = () => {
    const instant = e.now
    if (rejected) e.now = midnight
    return instant
  }
  const prior = await e.verify()
  assert.equal(prior.ok, false)
  assert.equal(prior.report.reason, 'pending')
  assert.equal(e.state().rejected, '2026-12-13')
  assert.equal(e.now, midnight)
  assert.equal(e.calls.length, 9)
  delete e.options.accept
  e.options.now = () => e.now
  e.now += HOUR
  const next = await e.feed()()
  assert.deepEqual([next.state, next.week, e.calls.length], ['live', '2026-12-20', 18])
})

for (const fault of [false, true]) {
  const title = fault ? '응답이 자정을 넘고 마지막 저장이 실패하면' : '마지막 저장 중 자정을 넘으면'
  test(title + ' 만료된 2주 전 초대를 차단한다', async t => {
    const e = await setup(t)
    const feed = e.feed()
    const first = await feed()
    assert.equal(first.week, '2026-12-13')
    const midnight = startKST('2026-12-27')
    e.now = midnight - 1
    e.reply = () => {
      if (fault) {
        e.now = midnight
        e.fail = true
      } else {
        e.committed = () => { e.now = midnight }
      }
      return new Response(null, { status: 503 })
    }
    const expired = await feed(first.reference)
    assert.equal(sunday(e.now), '2026-12-27')
    assert.deepEqual(expired, fault ? { state: 'unavailable', reason: 'storage' } :
      { state: 'unavailable', reason: 'upstream', retryAt: midnight - 1 + HOUR })
    e.fail = false
    assert.equal((await feed(first.reference)).state, 'unavailable')
  })
}
