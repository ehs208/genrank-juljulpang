import test from 'node:test'
import assert from 'node:assert/strict'
import { validBoard } from '../public/lib/http.mjs'
import { catalog, topics } from '../public/lib/catalog.mjs'
import { digest } from '../server/source/store.mjs'
import { gameFeed, makeBoard } from '../server/show.mjs'

const services = [
  'GPT-6 Luna', 'Naver AI Briefing', 'Claude Haiku 5.5',
  'Gemini 3.5 Flash-Lite', 'Google AI Overviews', 'Naver AI Tab'
]

function edition(count = 4, names = services) {
  return {
    week: '2026-12-13', version: '7.1',
    questions: topics.slice(0, count).map((topic, i) => ({
      slug: catalog[topic], text: '테스트 질문 ' + (i + 1),
      lines: names.map((name, lane) => ({
        id: 'private-service-' + lane, name,
        domains: ['source' + lane + '.test', 'common.test'],
        stops: Array.from({ length: 6 }, (_, j) => {
          const item = j === 5 ? 6 + lane : (j + lane) % 5 + 1
          return { id: 'private-item-' + item, name: '항목 ' + item, rank: j + 1 }
        })
      }))
    }))
  }
}

test('complete public queues preserve singletons, answer domains and displayed service names', () => {
  const ed = edition(8)
  const copy = structuredClone(ed)
  const board = makeBoard(ed)
  assert.deepEqual(ed, copy)
  assert.deepEqual(Object.keys(board).sort(), ['questions', 'reference', 'services', 'version', 'week'])
  assert.match(board.reference, /^[0-9a-f]{20}$/)
  assert.deepEqual(board.services, services)
  assert.deepEqual(board.questions.map(q => q.topic), topics)
  for (const [i, q] of board.questions.entries()) {
    const raw = ed.questions[i]
    assert.equal(q.slug, raw.slug)
    assert.equal(q.question, raw.text)
    assert.deepEqual(q.lines.map(l => l.lane), [0, 1, 2, 3, 4, 5])
    for (const line of q.lines) {
      const source = raw.lines[line.lane]
      assert.deepEqual(Object.keys(line).sort(), ['domains', 'lane', 'stops'])
      assert.deepEqual(line.domains, [...source.domains].sort())
      assert.deepEqual(line.stops, source.stops.map(({ id, name, rank }) => ({
        id: digest(JSON.stringify([q.slug, id])).slice(0, 12), name, rank
      })))
    }
    assert.equal(new Set(q.lines.map(l => l.stops[5].id)).size, 6)
    assert.equal(q.lines[0].stops[1].id, q.lines[1].stops[0].id)
  }
  assert.notEqual(board.questions[0].lines[0].stops[0].id, board.questions[1].lines[0].stops[0].id)
  assert.ok(!JSON.stringify(board).includes('private-'))
})

test('provider order survives renamed versions, Korean aliases and shuffled inputs', () => {
  for (const names of [
    services,
    ['ChatGPT', '네이버 AI 브리핑', 'Claude', 'Gemini', '구글 AI 개요', '네이버 AI탭'],
    ['GPT-9', 'NAVER AI Briefing 2', 'Claude Sonnet 8', 'Gemini 7', 'Google AI Overview', 'Naver AI Tab 3']
  ]) {
    const ed = edition(3, names)
    const board = makeBoard(ed)
    assert.deepEqual(board.services, names)
    for (const q of ed.questions.reverse()) for (const l of q.lines.reverse()) {
      l.stops.reverse()
      l.domains.reverse()
      l.id = 'different-' + l.id
    }
    assert.deepEqual(makeBoard(ed), board)
    for (const q of ed.questions) for (const l of q.lines) for (const stop of l.stops) {
      stop.id = 'remapped-' + stop.id
    }
    const replacement = makeBoard(ed)
    assert.equal(replacement.reference, board.reference)
    assert.notEqual(replacement.questions[0].lines[0].stops[0].id, board.questions[0].lines[0].stops[0].id)
  }
})

test('data affecting the visible puzzle changes its reference', () => {
  const baseline = makeBoard(edition()).reference
  for (const edit of [
    e => { e.week = '2026-12-20' },
    e => { e.version = '7.2' },
    e => { e.questions[0].text += '?' },
    e => { e.questions[0].lines[0].domains.push('another.test') },
    e => {
      const s = e.questions[0].lines[0].stops
      ;[s[0].rank, s[1].rank] = [2, 1]
    }
  ]) {
    const ed = edition()
    edit(ed)
    assert.notEqual(makeBoard(ed).reference, baseline)
  }
})

test('ties, gaps, a repeated item and a seventh stop cannot change explicit earlier ranks', () => {
  const ed = edition()
  const lines = ed.questions[0].lines
  lines[0].stops[3].rank = 3
  lines[1].stops.splice(3, 1)
  lines[2].stops[4].id = lines[2].stops[1].id
  lines[3].stops.push({ id: 'seven', name: '일곱 번째', rank: 7 })
  lines[4].stops[1].rank = 1
  lines[5].stops[0].rank = 0
  const rows = makeBoard(ed).questions[0].lines
  assert.deepEqual(rows.map(l => l.lane), [0, 1, 2, 3])
  assert.deepEqual(rows.map(l => l.stops.length), [2, 3, 4, 6])
  for (const line of rows) assert.ok(line.stops.every((s, i) => s.rank === i + 1))
})

test('conflicting model IDs, names or provider aliases do not provide multiple votes', () => {
  for (const edit of [
    line => { line.id = 'new-id' },
    line => { line.name = '새 서비스' },
    line => { line.id = 'another-id'; line.name = 'ChatGPT' }
  ]) {
    const ed = edition()
    const q = ed.questions[0]
    const extra = structuredClone(q.lines[0])
    edit(extra)
    q.lines.push(extra)
    const board = makeBoard(ed)
    assert.deepEqual(board.questions[0].lines.map(l => l.lane), [1, 2, 3, 4, 5])
    q.lines.reverse()
    assert.deepEqual(makeBoard(ed), board)
  }
  const ed = edition()
  ed.questions[0].lines[0].name = 'GPT-7'
  assert.deepEqual(makeBoard(ed).services, services.slice(1))
})

test('ambiguous registration within one question never conflates IDs or shifts later ranks', () => {
  for (const edit of [
    stop => { stop.id = 'other-id' },
    stop => { stop.name = '두 번째 표기' }
  ]) {
    const ed = edition()
    edit(ed.questions[0].lines[0].stops[0])
    assert.deepEqual(makeBoard(ed).questions.map(q => q.topic), topics.slice(1, 4))
    ed.questions.pop()
    assert.equal(makeBoard(ed), null)
  }
})

test('citation lists are bounded, canonical, de-duplicated and free of paths or fabricated entries', () => {
  const ed = edition()
  const lines = ed.questions[0].lines
  lines[0].domains = [null, 'EXAMPLE.test', 'example.test', 'http://source.test/file', '127.0.0.1',
    'intranet.local', 'intranet.internal', 'mail@example.test', 'other.test']
  lines[1].domains = []
  lines[2].domains = Array.from({ length: 25 }, (_, i) => 'source' + i + '.test')
  const board = makeBoard(ed)
  const rows = board.questions[0].lines
  assert.deepEqual(rows[0].domains, ['example.test', 'other.test'])
  assert.deepEqual(rows[1].domains, [])
  assert.deepEqual(rows[2].domains, [...lines[2].domains].sort().slice(0, 20))
  lines[2].domains.reverse()
  assert.deepEqual(makeBoard(ed), board)
})

test('invalid input, too few questions or services, and disjoint lists fail the quality gate', () => {
  for (const bad of [null, false, {}, { week: '2026-12-13' }, edition(2), edition(4, services.slice(0, 2))]) {
    assert.equal(makeBoard(bad), null)
  }
  for (const edit of [
    ed => { ed.week = '2026-12-14' },
    ed => { ed.version = 'invalid' },
    ed => { ed.questions = {} },
    ed => { ed.questions.push(ed.questions[0]) },
    ed => { ed.questions[0].slug = 'unknown' },
    ed => { ed.questions[0].text = '<injected>' },
    ed => { ed.questions[0].lines = [null, {}, { name: '무효' }] },
    ed => { for (const line of ed.questions[0].lines) line.stops = [line.stops[0]] },
    ed => {
      for (const [i, l] of ed.questions[0].lines.entries()) for (const stop of l.stops) {
        stop.name += '/' + i
        stop.id += '/' + i
      }
    }
  ]) {
    const ed = edition(3)
    edit(ed)
    assert.equal(makeBoard(ed), null)
  }
  const ed = edition(3, [...services, '다른 서비스'])
  assert.deepEqual(makeBoard(ed).services, services)
  assert.equal(makeBoard(edition(3, services.slice(0, 3))).services.length, 3)
})

test('only an exact previous-week reference selects the archive, never a corrected or distant board', async () => {
  const current = edition()
  const prior = { ...edition(), week: '2026-12-06' }
  const now = makeBoard(current)
  const previous = makeBoard(prior)
  const feed = gameFeed({
    read: async () => ({ state: 'cached', reason: '', edition: current }),
    previous: () => prior
  })
  assert.deepEqual(await feed(), { state: 'cached', reason: '', ...now })
  assert.deepEqual(await feed(now.reference), { state: 'cached', reason: '', ...now })
  assert.deepEqual(await feed(previous.reference), { state: 'archive', reason: 'previous', ...previous })
  const changed = { state: 'unavailable', reason: 'edition-changed' }
  assert.deepEqual(await feed('0'.repeat(20)), changed)
  prior.week = '2026-11-29'
  assert.deepEqual(await feed(makeBoard(prior).reference), changed)
  prior.week = current.week
  prior.questions[0].text += ' 수정 전'
  assert.deepEqual(await feed(makeBoard(prior).reference), changed)
  const stale = gameFeed({ read: async () => ({ state: 'stale', reason: 'pending', edition: current }) })
  assert.deepEqual(await stale(), { state: 'stale', reason: 'pending', ...now })
})

test('unavailable, malformed and interrupted sources never issue a substitute puzzle', async () => {
  for (const [result, reason] of [
    [{ state: 'unavailable', reason: 'missing-key' }, 'missing-key'],
    [{ state: 'live', edition: edition(2) }, 'no-game'],
    [{ state: 'unknown', edition: edition() }, 'invalid-data'],
    [{ state: 'cached' }, 'invalid-data'],
    [null, 'invalid-data']
  ]) {
    const feed = gameFeed({ read: async () => result })
    assert.deepEqual(await feed(), { state: 'unavailable', reason })
  }
  const feed = gameFeed({ read: async () => { throw Error('private transport details') } })
  assert.deepEqual(await feed(), { state: 'unavailable', reason: 'invalid-data' })
})

test('optional comparison rows preserve the invitation and are checked against every game rank',()=>{
  const data=edition()
  const q=data.questions[0]
  const more=structuredClone(q.lines[0])
  q.lines[0].stops=q.lines[0].stops.slice(0,2)
  const basic=makeBoard(data)
  more.stops.splice(2,2)
  q.extra=[more]
  const board={state:'cached',...makeBoard(data)}
  const valid=b=>validBoard(b,basic.reference,Date.parse('2026-12-14T00:00:00Z'))
  assert.ok(valid(board))
  assert.deepEqual(board.questions[0].lines,basic.questions[0].lines)
  assert.deepEqual(board.questions[0].answers[0].stops.map(s=>s.rank),[1,2,5,6])
  assert.doesNotMatch(JSON.stringify(board),/private-item|private-service/)
  for(const mutate of [
    answers=>answers.shift(),
    answers=>{answers[0].stops[1].rank=3},
    answers=>{answers[0].stops[3].rank=5},
    answers=>{answers[0].stops[3].rank=7},
    answers=>{answers[0].domains=[]},
    answers=>{answers[0].stops[0].name='다른 이름'}
  ]){
    const copy=structuredClone(board)
    mutate(copy.questions[0].answers)
    assert.equal(valid(copy),false)
  }
})
