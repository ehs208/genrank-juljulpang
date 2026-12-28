import test from 'node:test'
import assert from 'node:assert/strict'
import {solveBallot} from '../public/lib/ballot.mjs'

const answers = (...lists) => lists.map((list, lane) => ({
  lane, stops: list.flatMap((id, i) => id ? [{id, name: '섬', rank: i + 1}] : [])
}))

// Independent reference for small fixtures. Visit each ID combination,
// then read the actual ranks in the original answers.
function exhaustive(rows, {limit = 6, pinned = [], excluded = []} = {}) {
  const allowed = rows.map(row => row.stops.filter(s => s.rank <= limit && !excluded.includes(s.id)))
  const pool = [...new Set(allowed.flat().map(stop => stop.id))].sort()
  const first = (stops, ids) => Math.min(...stops.filter(s => ids.includes(s.id)).map(s => s.rank))
  const sets = []
  function visit(ids, i) {
    if (i < pool.length) {
      visit(ids, i + 1)
      visit([...ids, pool[i]], i + 1)
      return
    }
    if (!pinned.every(id => ids.includes(id))) return
    const ranks = allowed.map(row => first(row, ids))
    if (ranks.includes(Infinity)) return
    const depth = Math.max(...ranks, ...pinned.map(id => first(allowed.flat(), [id])))
    sets.push({ids, depth, rankSum: ranks.reduce((sum, rank) => rank + sum, 0)})
  }
  visit([], 0)
  if (!sets.length) return null
  const size = Math.min(...sets.map(s => s.ids.length))
  const shortest = sets.filter(s => s.ids.length === size)
  const depth = Math.min(...shortest.map(s => s.depth))
  const covers = shortest.filter(s => s.depth === depth)
  const frequency = id => allowed.filter(row => first(row, [id]) <= depth).length
  const top = id => first(allowed.flat(), [id])
  const order = pool.sort((a, b) => frequency(b) - frequency(a) || top(a) - top(b))
  const mandatory = order.filter(id => covers.every(s => s.ids.includes(id)))
  const rankSum = Math.min(...covers.map(s => s.rankSum))
  let tied = covers.filter(s => s.rankSum === rankSum)
  for (const id of order) {
    const withId = tied.filter(s => s.ids.includes(id))
    if (withId.length) tied = withId
  }
  const ids = order.filter(id => tied[0].ids.includes(id))
  return {size, depth, count: covers.length, mandatory, ids, rankSum}
}

test('빈 순위를 유지하고 최소 크기에 처음 도달한 순위의 묶음만 센다', () => {
  const rows = answers(['a',,,, 'x'], ['b',,, 'x'], ['c', 'd',,,, 'e'])
  assert.deepEqual(solveBallot(rows), {
    size: 2, depth: 5, count: 2, mandatory: ['x'], ids: ['x', 'c'], rankSum: 10
  })
  assert.equal(solveBallot(rows, {limit: 4}).size, 3)
  assert.equal(solveBallot(rows, {limit: 5, excluded: ['x']}).depth, 1)
  assert.equal(solveBallot(rows, {limit: 5, pinned: ['e']}), null)
})

test('같은 답을 두 후보가 채워도 한 묶음이다. 순위 합에는 더 높은 쪽만 쓴다', () => {
  const rows = answers(['x', 'a',, 'b'], ['b', 'a'], [,,, 'x'])
  assert.deepEqual(solveBallot(rows), {
    size: 2, depth: 4, count: 2, mandatory: ['x'], ids: ['b', 'x'], rankSum: 6
  })
  assert.deepEqual(solveBallot(rows, {excluded: ['b']}), {
    size: 2, depth: 4, count: 1, mandatory: ['x', 'a'], ids: ['x', 'a'], rankSum: 7
  })
})

test('고정한 곳이 어떤 답에서도 최고 순위가 아니어도 실제로 등장해야 한다', () => {
  const rows = answers(['a',,, 'b'], ['a'])
  assert.deepEqual(solveBallot(rows, {pinned: ['b', 'b']}), {
    size: 2, depth: 4, count: 1, mandatory: ['a', 'b'], ids: ['a', 'b'], rankSum: 2
  })
  assert.equal(solveBallot(rows, {pinned: ['b'], excluded: ['b']}), null)
  assert.equal(solveBallot(rows, {pinned: ['none']}), null)
  assert.equal(solveBallot(rows, {excluded: ['a']}), null)
})

test('이름이 같아도 ID로 구별한다. 출현 수와 순위가 같으면 ID 순이다', () => {
  const rows = answers(['b',, 'a'], ['a',, 'b'], ['z',, 'z'])
  const original = structuredClone(rows)
  const expected = {size: 2, depth: 3, count: 2, mandatory: ['z'], ids: ['a', 'z'], rankSum: 5}
  assert.deepEqual(solveBallot(rows), expected)
  assert.deepEqual(rows, original)
  for (const row of rows.reverse()) row.stops.reverse()
  assert.deepEqual(solveBallot(rows), expected)
})

test('답을 모두 채울 수 없거나 조건이 잘못되면 결과를 만들지 않는다', () => {
  const rows = answers(['x'])
  for (const invalid of [null, [], {}, [null], [{}], answers([]), Array(9).fill(rows[0]),
    [{stops: [null]}], [{stops: [{id: ' ', rank: 1}]}], [{stops: [{id: 'x', rank: 0}]}],
    [{stops: [{id: 'x', rank: 7}]}], [{stops: [{id: 'x', rank: 1}, {id: 'y', rank: 1}]}]]) {
    assert.equal(solveBallot(invalid), null)
  }
  for (const invalid of [null, [], 'x', {limit: 0}, {limit: 7}, {limit: 1.5}, {limit: '6'},
    {pinned: 'x'}, {excluded: [null]}, {pinned: [1]}, {excluded: ['']}]) {
    assert.equal(solveBallot(rows, invalid), null)
  }
})

test('순위가 비거나 고정과 제외가 겹치는 600가지 입력을 완전탐색과 대조한다', () => {
  let seed = 21
  const random = n => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return Math.floor((seed / 2 ** 32) * n)
  }
  const pool = ['a', 'b', 'c', 'd', 'e', 'f', 'g']
  const pick = () => pool[random(pool.length)]
  for (let run = 0; run < 600; run++) {
    const rows = answers(...Array.from({length: 1 + random(8)}, () => {
      const list = Array.from({length: 6}, () => random(4) ? pick() : null)
      if (!list.some(Boolean)) list[random(6)] = pick()
      return list
    }))
    const options = {
      limit: 1 + random(6),
      pinned: Array.from({length: random(3)}, pick),
      excluded: Array.from({length: random(3)}, pick)
    }
    const expected = exhaustive(rows, options)
    assert.deepEqual(solveBallot(rows, options), expected, JSON.stringify({rows, options}))
    const shuffled = rows.toReversed().map(row => ({...row, stops: row.stops.toReversed()}))
    assert.deepEqual(solveBallot(shuffled, options), expected)
  }
})

test('여덟 답과 48개 ID를 구별하고 최소 묶음 279936개를 센다', () => {
  const rows = answers(...Array.from({length: 8}, (_, i) =>
    Array.from({length: 6}, (_, j) => String(i) + j)))
  const all = rows.flatMap(row => row.stops.map(s => s.id))
  const forced = solveBallot(rows, {pinned: all})
  assert.equal(forced.size, 48)
  assert.deepEqual(forced.mandatory.toSorted(), all)
  assert.deepEqual(forced.ids.toSorted(), all)
  assert.equal(forced.rankSum, 8)
  const first = rows.map(row => row.stops[0].id)
  assert.deepEqual(solveBallot(rows), {
    size: 8, depth: 1, count: 1, mandatory: first, ids: first, rankSum: 8
  })
  rows[0].stops = rows[0].stops.slice(5)
  assert.deepEqual(solveBallot(rows), {
    size: 8, depth: 6, count: 6 ** 7, mandatory: ['05'], ids: [...first.slice(1), '05'], rankSum: 13
  })
})
