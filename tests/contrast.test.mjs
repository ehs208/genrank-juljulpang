import test from 'node:test'
import assert from 'node:assert/strict'
import {solveBallot} from '../public/lib/ballot.mjs'
import {comparePopularity, compareWeeks, bridgeWeeks, shorterBallot, coverChoices} from '../public/lib/contrast.mjs'

function slate(lists, week = '2027-01-03') {
  const rows = lists.map((list, i) => ({
    service: 'S' + i,
    stops: list.flatMap((id, j) => id ? [{id, name: '섬', rank: j + 1}] : [])
  }))
  return {...solveBallot(rows), rows, week: {week, version: '7.1', question: '어디로 갈까요?'},
    choice: {pin: '', local: false, skip: []}}
}
const prior = lists => slate(lists, '2026-12-27')

test('경계에서 동점인 후보의 모든 묶음을 세고 언제나 빠지는 답을 구분한다', () => {
  const found = slate([['x', 'y'], ['x', 'y', 'z'], ['x', 'z'], ['w', 'v'], ['w', 'v'], [,,,,, 'u']])
  const result = comparePopularity(found)
  assert.deepEqual(result, {
    total: 6, complete: 0, minMissed: 1, maxMissed: 3, absent: ['S5'],
    example: ['x', 'w', 'v'], missed: ['S5'], cutoff: 2
  })
  assert.equal(comparePopularity({...found, choice: {...found.choice, pin: 'x'}}), null)
  assert.deepEqual(comparePopularity({...found, choice: {...found.choice, local: true}}), result)
})

test('같은 답의 중복 ID를 한 번만 세고 가장 많은 답을 담는 예를 보여 준다', () => {
  const found = slate([['x', 'x', 'z'], ['y'], ['z']])
  assert.deepEqual(comparePopularity(found), {
    total: 2, complete: 1, minMissed: 0, maxMissed: 1, absent: [],
    example: ['z', 'y'], missed: [], cutoff: 1
  })
  const allTied = comparePopularity(slate([['a', 'b'], ['c', 'd'], [,,,,, 'e']]))
  assert.equal(allTied.total, 10)
  assert.equal(allTied.complete, 4)
  assert.equal(allTied.minMissed, 0)
  assert.equal(allTied.maxMissed, 1)
})

test('두 주에 공통인 최소 조합과 지금 고른 후보를 유지하는 경우를 분리한다', () => {
  const now = slate([['a', 'b'], [, 'c']])
  assert.deepEqual(compareWeeks(now, prior([['b', 'd'], [, 'c']])), {
    size: 2, count: 1, overlap: 1, add: ['b'], missed: ['S0']
  })
  assert.deepEqual(compareWeeks(now, prior([['a', 'b'], [, 'd']])), {
    size: 3, count: 2, overlap: 0, add: ['d'], missed: ['S1']
  })
  assert.deepEqual(compareWeeks(now, prior([['b', 'a'], [, 'c']])), {
    size: 2, count: 2, overlap: 2, add: [], missed: []
  })
})

test('누락된 주와 다른 질문이나 선택 조건을 섞지 않는다', () => {
  const now = slate([['a'], ['b']])
  const old = prior([['a'], ['b']])
  assert.equal(compareWeeks(old, now), null)
  assert.equal(compareWeeks(null, old), null)
  assert.equal(comparePopularity(null), null)
  for (const other of [null, {}, now, {...old, week: null}, {...old, depth: 2}, {...old, size: 1},
    {...old, week: {...old.week, week: '2026-12-20'}}, {...old, week: {...old.week, question: '다른 질문'}},
    {...old, week: {...old.week, week: '2026-12-32'}}]) {
    assert.equal(compareWeeks(now, other), null)
  }
  for (const condition of [{local: true}, {pin: 'a'}, {skip: ['z']}]) {
    assert.equal(compareWeeks(now, {...old, choice: {...old.choice, ...condition}}), null)
    assert.equal(compareWeeks({...now, choice: {...now.choice, ...condition}}, old), null)
  }
})

// Independent enumeration over a small pool. A popularity ballot has the
// greatest total frequency among all sets with the same number of places.
const subsets = ids => ids.reduce((sets, id) => [...sets, ...sets.map(s => [...s, id])], [[]])
const visible = found => found.rows.map(row => row.stops.filter(s => s.rank <= found.depth).map(s => s.id))
const missing = (rows, ids) => rows.flatMap((row, i) => row.some(id => ids.includes(id)) ? [] : ['S' + i])
const smallest = sets => Math.min(...sets.map(s => s.length))

function verify(now, old) {
  const rows = visible(now)
  const previous = visible(old)
  const ids = [...new Set(rows.flat())]
  const frequency = id => rows.filter(r => r.includes(id)).length
  const equalSize = subsets(ids).filter(s => s.length === now.size)
  const sum = set => set.reduce((n, id) => n + frequency(id), 0)
  const max = Math.max(...equalSize.map(sum))
  const popular = equalSize.filter(s => sum(s) === max)
  const lost = popular.map(s => missing(rows, s))
  const result = comparePopularity(now)
  assert.equal(result.total, popular.length)
  assert.equal(result.complete, lost.filter(s => !s.length).length)
  assert.equal(result.minMissed, smallest(lost))
  assert.equal(result.maxMissed, Math.max(...lost.map(s => s.length)))
  assert.equal(result.cutoff, Math.min(...popular[0].map(frequency)))
  assert.deepEqual(result.absent, lost[0].filter(name => lost.every(s => s.includes(name))))
  assert.deepEqual(result.missed, missing(rows, result.example))
  assert.equal(result.missed.length, result.minMissed)
  assert.equal(sum(result.example), max)
  assert.equal(new Set(result.example).size, now.size)

  const joint = [...rows, ...previous]
  const covers = subsets([...new Set(joint.flat())]).filter(set => !missing(joint, set).length)
  const both = compareWeeks(now, old)
  assert.equal(both.size, smallest(covers))
  assert.equal(both.count, covers.filter(s => s.length === both.size).length)
  assert.equal(both.overlap, covers.filter(s => s.length === now.size).length)
  assert.deepEqual(both.missed, missing(previous, now.ids))
  assert.deepEqual(missing(previous, [...now.ids, ...both.add]), [])
  const keeping = covers.filter(set => now.ids.every(id => set.includes(id)))
  assert.equal(both.add.length, smallest(keeping) - now.size)
}

test('두 주의 후보와 순위에 빈칸이 있는 300쌍을 완전탐색과 대조한다', () => {
  let seed = 75
  const random = n => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return Math.floor(seed / 2 ** 32 * n)
  }
  const pool = 'abcdefg'
  for (let i = 0; i < 300; i++) {
    const lists = Array.from({length: 1 + random(8)}, () => {
      const row = Array.from({length: 6}, () => random(3) ? pool[random(pool.length)] : '')
      if (!row.some(Boolean)) row[random(6)] = 'a'
      return row
    })
    const shift = random(pool.length)
    const other = lists.toReversed().map(list => list.map(id =>
      id && pool[(pool.indexOf(id) + shift) % pool.length]))
    verify(slate(lists), prior(other))
  }
})

test('두 주 16개의 답에서 같은 범위의 후보도 서로 다른 ID로 세고 큰 수를 보존한다', () => {
  const distinct = prefix => Array.from({length: 8}, (_, i) =>
    Array.from({length: 6}, (_, j) => i || j === 5 ? prefix + i + j : ''))
  const now = slate(distinct('a'))
  const old = prior(distinct('b'))
  const popular = comparePopularity(now)
  assert.equal(popular.total, 145008513)
  assert.equal(popular.complete, 6 ** 7)
  assert.equal(popular.maxMissed, 6)
  const both = compareWeeks(now, old)
  assert.equal(both.size, 16)
  assert.equal(both.count, 6 ** 14)
  assert.equal(both.overlap, 0)
  assert.equal(both.add.length, 8)
  assert.equal(both.missed.length, 8)
})

test('두 주의 투표 칸이나 순위가 달라져도 지난 투표의 모든 조합을 같은 순위에서 다시 센다', () => {
  let seed = 209
  const pick = n => {
    seed = (Math.imul(seed, 1103515245) + 12345) >>> 0
    return Math.floor(seed / 4294967296 * n)
  }
  const sample = () => Array.from({length: 1 + pick(6)}, () => {
    const stop = Array.from({length: 6}, () => pick(3) ? 'abcdefg'[pick(7)] : '')
    if (!stop.some(Boolean)) stop[pick(6)] = 'a'
    return stop
  })
  let changed = 0
  for (let i = 0; i < 360; i++) {
    const now = slate(sample())
    const old = prior(sample())
    const bridge = bridgeWeeks(now, old)
    const full = visible({...now, depth:6}).concat(visible({...old, depth:6}))
    const extended = subsets([...new Set(full.flat())]).filter(s => !missing(full, s).length)
    const shortest = smallest(extended)
    const alternative = shorterBallot(now,old,bridge)
    if (shortest < now.size + bridge.add.length) {
      assert.ok(alternative)
      assert.equal(alternative.size,shortest)
      assert.equal(alternative.ids.length,shortest)
      assert.equal(new Set(alternative.ids).size,shortest)
      const at = depth => visible({...now,depth}).concat(visible({...old,depth}))
      const mask = at(alternative.depth)
      assert.deepEqual(missing(mask,alternative.ids),[])
      assert.equal(alternative.count,extended.filter(s => s.length === shortest && !missing(mask,s).length).length)
      for(let n = Math.max(now.depth, old.depth);n < alternative.depth;n++) {
        assert.equal(extended.filter(s => s.length === shortest && !missing(at(n),s).length).length,0)
      }
    } else assert.equal(alternative,null)
    if (now.depth === old.depth && now.size === old.size) {
      assert.deepEqual(bridge, compareWeeks(now, old))
      continue
    }
    changed++
    const depth = Math.max(now.depth, old.depth)
    const a = visible({...now, depth})
    const b = visible({...old, depth})
    const before = visible(old)
    const joint = [...a, ...b]
    const choices = subsets([...new Set(joint.flat())])
    const priorBallots = choices.filter(s => s.length === old.size && !missing(before, s).length)
    const scores = priorBallots.map(s => a.length - missing(a, s).length)
    assert.equal(priorBallots.length, old.count)
    assert.equal(bridge.depth, depth)
    assert.deepEqual(bridge.carry, {min: Math.min(...scores), max: Math.max(...scores),
      all: scores.filter(n => n === a.length).length})
    const both = choices.filter(s => !missing(joint, s).length)
    assert.equal(bridge.size, smallest(both))
    assert.equal(bridge.count, both.filter(s => s.length === bridge.size).length)
    assert.deepEqual(bridge.missed, missing(b, now.ids))
    assert.deepEqual(missing(joint, [...now.ids, ...bridge.add]), [])
    assert.equal(now.size + bridge.add.length, smallest(both.filter(s => now.ids.every(id => s.includes(id)))))
  }
  assert.ok(changed > 220)
})

test('바뀐 최소 칸 비교는 다른 질문, 다른 조건과 떨어진 두 주를 거절한다', () => {
  const old = prior([['b','a'], ['x','a']])
  const now = slate([['a'], ['b'], ['c']])
  for (const other of [null, {...old, choice:{local:true}}, {...old, choice:{pin:'a'}},
    {...old, choice:{skip:['z']}}, {...old, week:{...old.week, week:'2026-12-20'}},
    {...old, week:{...old.week, question:'다른 질문'}}]) assert.equal(bridgeWeeks(now, other),null)
})

test('편집한 투표의 최소 크기와 조합 수를 부분집합 전수 조사와 대조한다',()=>{
  let seed=9948
  const next=n=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)>>>10)%n
  for (let i=0;i<72;i++) {
    const ids=Array.from({length:3+next(7)},(_,i)=>'place'+i)
    const depth=3+next(4)
    const rows=Array.from({length:1+next(16)},(_,row)=>({
      service:'AI '+(row%8),
      stops:Array.from({length:1+next(depth)},(_,j)=>({rank:j+1,id:ids[next(ids.length)]}))
    }))
    for (const pin of ['',ids[next(ids.length)]]) {
      const pool=ids.filter(id=>rows.some(row=>row.stops.some(s=>s.id===id)))
      const options=Array.from({length:2**pool.length},(_,mask)=>pool.filter((_,j)=>mask&(1<<j)))
        .filter(set=>(!pin || set.includes(pin)) && rows.every(row=>row.stops.some(s=>set.includes(s.id))))
      const result=coverChoices(rows,depth,ids.slice(2,4),pin)
      if (!options.length) {
        assert.equal(result,null)
        continue
      }
      const min=Math.min(...options.map(list=>list.length))
      const best=options.filter(list=>list.length===min)
      assert.equal(result.size,min)
      assert.equal(result.count,best.length)
      assert.equal(result.ids.length,min)
      assert.ok(best.some(set=>set.every(id=>result.ids.includes(id))))
    }
  }
})
