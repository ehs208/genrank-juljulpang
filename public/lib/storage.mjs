import { summarize, replay } from './game.mjs'

// Positions and scores are derived from the sequence of taps on every read.
export function checkRun(levels, data, complete = false) {
  if (!data || !Array.isArray(data.paths) || !Array.isArray(data.help) ||
      data.help.length !== levels.length || data.help.some(x => typeof x !== 'boolean') ||
      !Number.isInteger(data.index) || data.index < 0 || data.index > levels.length ||
      (complete && data.index !== levels.length)) return null
  const paths = data.paths
  if (paths.length !== Math.min(levels.length, data.index + 1)) return null
  const done = summarize(levels, paths.slice(0,data.index))
  if (!done) return null
  const level = levels[data.index]
  const current = level ? replay(level, paths[data.index]) : null
  if (level && !current) return null
  const game = { index: data.index, paths, help: data.help, done, current }
  if (level && data.kept) {
    const record = replay(level, data.kept.path)
    if (!record || record.removed !== level.total || typeof data.kept.help !== 'boolean') return null
    game.kept = { path:record.path, help:data.kept.help }
  }
  if (level && data.from) {
    // A single-stage retry holds one validated, complete return point. Never recurse through input.
    const from = checkRun(levels, base(data.from), true)
    if (!from) return null
    game.from = from
  }
  return game
}

export function startRun(levels) {
  return checkRun(levels, { index: 0, paths: [[]], help: levels.map(() => false) })
}

function base({ index,paths,help }) {
  return { index,paths,help }
}

function snapshot(data) {
  return JSON.stringify({ ...base(data), kept:data.kept, from:data.from && base(data.from) })
}

// Keep the best valid path, not an isolated number. A worse retry cannot lower the score.
export function bankStage(levels, game) {
  const i = game.index, level = levels[i]
  if (!level || game.current.removed !== level.total) return null
  const previous = game.kept && replay(level,game.kept.path)
  if (!previous || game.current.score > previous.score ||
      (game.current.score === previous.score && game.kept.help && !game.help[i])) {
    game.kept = { path:game.current.path, help:game.help[i] }
  }
  const paths = (game.from || game).paths.slice()
  const help = (game.from || game).help.slice()
  paths[i] = game.kept.path
  help[i] = game.kept.help
  const index = game.from ? levels.length : i+1
  if (index < levels.length) paths.push([])
  return checkRun(levels,{ index, paths, help })
}

export function revisit(levels, completed, i) {
  if (!Number.isInteger(i) || !levels[i] || completed.index !== levels.length) return null
  return checkRun(levels,{
    index:i, paths:[...completed.paths.slice(0,i),[]], help:completed.help.slice(),
    kept:{ path:completed.paths[i], help:completed.help[i] }, from:base(completed)
  })
}

export function records(levels, reference, seed, track = '', storage = () => globalThis.localStorage) {
  const key = 'jjp:3:' + reference + ':' + seed
  const resumeKey = key + ':run:' + track
  let stored = true
  function read(name, complete = true) {
    try { return checkRun(levels, JSON.parse(storage().getItem(name)), complete) }
    catch { return null }
  }
  function write(name, data) {
    try { storage().setItem(name, snapshot(data)) }
    catch { stored = false }
  }
  function finish(data) {
    if (data.index !== levels.length) return
    const type = data.help.includes(true) ? 'guided' : 'solo'
    if (!read(key + ':first')) write(key + ':first',data)
    // Separate score keys prevent a late write in a second tab lowering the record.
    const previous = best(type)
    if (data.done.score > (previous?.done.score ?? -1)) {
      write(key + ':' + type + ':' + data.done.score, data)
    }
  }
  function best(type) {
    const prefix = key + ':' + type + ':'
    try {
      for (const name of Object.keys(storage()).filter(k => k.startsWith(prefix))
        .sort((a,b) => Number(b.slice(prefix.length))-Number(a.slice(prefix.length)))) {
        const candidate = read(name)
        if (candidate && String(candidate.done.score) === name.slice(prefix.length) &&
            candidate.help.includes(true) === (type === 'guided')) return candidate
      }
    } catch { return null }
    return null
  }
  return {
    resume: () => read(resumeKey, false),
    save: data => write(resumeKey, data),
    first: () => read(key + ':first'), finish, best, available: () => stored
  }
}
