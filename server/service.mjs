import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { exclusive } from './source/lease.mjs'
import { createSource } from './genrank.mjs'
import { makeBoard, gameFeed } from './show.mjs'
import { buildRun } from '../public/lib/levels.mjs'

// The CLI and the web process must accept exactly the same weekly issue.
const playable = board => Boolean(buildRun(board))

// The production process has one data source. Query strings never select an adapter.
export function productionFeed(env = process.env, options = {}) {
  const accept = options.accept ?? playable
  const defaultCache = fileURLToPath(new URL('../.cache', import.meta.url))
  const key = env.GENRANK_API_KEY?.trim()
  const cacheDir = resolve(env.GENRANK_CACHE_DIR || defaultCache)
  const read = gameFeed(createSource({
    key, cacheDir,
    updateTag: env.GENRANK_UPDATE_TAG,
    fresh: options.fresh === true,
    accept: data => {
      const board = makeBoard(data)
      return !!board && accept(board) === true
    },
    fetchImpl: options.fetchImpl,
    now: options.now
  }), options.now)
  if (!key || !/^grk_[!-~]+$/.test(key)) return Object.assign(read,{close:async()=>{}})
  return exclusive(cacheDir,read)
}
