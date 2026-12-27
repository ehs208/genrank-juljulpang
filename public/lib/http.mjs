import { catalog } from './catalog.mjs'

const safe = (s, n) => typeof s === 'string' && !!s.trim() && s.length <= n &&
  !/[\p{Cc}\p{Cf}<>@]|https?:|grk_/iu.test(s)
const domain = s => typeof s === 'string' && s.length <= 253 && /^(?:[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?\.)+[a-z]{2,63}$/.test(s)
const ref = /^[a-f0-9]{20}$/
export const validRef = s => typeof s === 'string' && ref.test(s)
const retryable = new Set([
  'quota', 'rate-limit', 'upstream', 'upstream-stale', 'network', 'timeout', 'pending', 'interrupted', 'invalid-data'
])
const reasons = new Set([...retryable, 'missing-key', 'invalid-key', 'denied', 'clock', 'storage', 'cache-busy',
  'no-game', 'edition-changed', 'not-found', 'forbidden', 'unavailable'])

// Both ends of the game API accept only a future timestamp within one monthly quota cycle.
export function unavailable(reason, retryAt, now = Date.now()) {
  const failure = { state: 'unavailable', reason: reasons.has(reason) ? reason : 'invalid-data' }
  if (retryable.has(reason) && Number.isSafeInteger(retryAt) && retryAt > now && retryAt - now <= 31 * 86400000) {
    failure.retryAt = retryAt
  }
  return failure
}

export const weekAt = time => {
  const local = new Date(time + 9 * 3600000)
  local.setUTCDate(local.getUTCDate() - local.getUTCDay())
  return local.toISOString().slice(0,10)
}

// A reference may still be valid across a Sunday boundary. Keep an open sheet or run intact.
export function refreshNeeded(week, checkedAt, idle, now = Date.now()) {
  const current = weekAt(now)
  if (week === current) return false
  if (week !== weekAt(now-7*86400000)) return true
  return idle && (weekAt(checkedAt) !== current || now-checkedAt >= 3600000)
}

function questionOK(q, n) {
  if (!q || !Object.hasOwn(catalog, q.topic) || catalog[q.topic] !== q.slug ||
      !safe(q.question, 500) || !Array.isArray(q.lines) || q.lines.length < 3 || q.lines.length > n) return false
  const names = new Map(), ids = new Map()
  const verified = (rows, gaps) => rows.every((row, i) => {
    if (!row || !Number.isInteger(row.lane) || row.lane < 0 || row.lane >= n ||
        (i && rows[i-1].lane >= row.lane) || !Array.isArray(row.domains) ||
        row.domains.length > 20 || !row.domains.every(domain) ||
        new Set(row.domains).size !== row.domains.length) return false
    if (!Array.isArray(row.stops) || row.stops.length < 2 || row.stops.length > 6) return false
    const seen = new Set()
    return row.stops.every((s, j) => {
      if (!s || !Number.isInteger(s.rank) || s.rank>6 ||
          (gaps ? s.rank <= (row.stops[j-1]?.rank ?? 0) : s.rank !== j+1) || typeof s.id !== 'string' || !/^[a-f0-9]{12}$/.test(s.id) ||
          seen.has(s.id) || !safe(s.name, 120) || (names.has(s.id) && names.get(s.id) !== s.name) ||
          (ids.has(s.name) && ids.get(s.name) !== s.id)) return false
      seen.add(s.id)
      names.set(s.id, s.name)
      ids.set(s.name, s.id)
      return true
    })
  })
  if (!verified(q.lines,false)) return false
  if (q.answers===undefined) return true
  if (!Array.isArray(q.answers) || q.answers.length>n || !verified(q.answers,true)) return false
  // Every playable prefix and response-level citation must have the same evidence.
  return q.lines.every(row=>{
    const answer = q.answers.find(a=>a.lane===row.lane)
    return answer && row.domains.join(' ')===answer.domains.join(' ') &&
      row.stops.every((s,i)=>s.id===answer.stops[i]?.id && s.rank===answer.stops[i].rank)
  })
}

function servicesOK(services) {
  return Array.isArray(services) && services.length >= 3 && services.length <= 6 &&
    new Set(services).size === services.length && services.every(s => safe(s,120))
}

// The home page embeds one snapshot per playable topic. Validate the same
// fields as the full edition without treating one question as a puzzle board.
export function openingTrack(text,page,topic='music') {
  if (!['music','cafe','pizza'].includes(topic)) return null
  if (!page?.site || !validRef(page.issue) || !text || text.length>64000) return null
  const time=Date.parse(page.week+'T00:00:00+09:00')
  if (!Number.isFinite(time) || weekAt(time)!==page.week) return null
  try {
    const [ref,week,version,services,q]=JSON.parse(text)
    if (ref!==page.issue || week!==page.week || typeof version!=='string' ||
        !/^\d{1,4}(?:\.\d{1,4}){1,3}$/.test(version) || !servicesOK(services) ||
        q?.topic!==topic || !questionOK(q,services.length)) return null
    return {reference:ref,week,version,services,questions:[q]}
  } catch { return null }
}

export function validBoard(b, requested = '', now = Date.now()) {
  if (!b || !validRef(b.reference) || (requested && requested !== b.reference) ||
      !['live','cached','stale','archive'].includes(b.state) ||
      typeof b.version !== 'string' || !/^\d{1,4}(?:\.\d{1,4}){1,3}$/.test(b.version)) return false
  const recent = b.week === weekAt(now), last = b.week === weekAt(now - 7 * 86400000)
  if ((!recent && !last) || (b.state === 'archive' && (!requested || !last))) return false
  const { services, questions } = b
  return servicesOK(services) &&
    Array.isArray(questions) && questions.length >= 3 && questions.length <= Object.keys(catalog).length &&
    questions.every(q => questionOK(q,services.length)) &&
    new Set(questions.map(q => q.topic)).size === questions.length
}

export function getEncore(week,fetcher=fetch,root=globalThis.document?.documentElement?.dataset?.site) {
  const time=Date.parse(week+'T00:00:00+09:00')
  if (!root || !/^\d{4}-\d\d-\d\d$/.test(week) || !Number.isFinite(time) ||
      time>Date.now() || weekAt(time)!==week) return Promise.reject(Error('edition-changed'))
  return loadGame('',fetcher,root,undefined,week)
}

export function getBoard(reference = '', fetcher = fetch, root = globalThis.document?.documentElement?.dataset?.site,
  page = globalThis.document?.documentElement?.dataset) {
  return loadGame(reference,fetcher,root,page)
}

// Only a confirmed closure returns null. Never infer the edition from a date
// alone or extend the previous invitation into another Sunday (Korean time).
export async function getWeeklyTape(reference,text,page,fetcher=fetch) {
  if (!validRef(reference)) throw Error('invalid-data')
  const start=Date.parse(page?.week+'T00:00:00+09:00')
  if (text && validRef(page?.issue) && reference!==page.issue &&
      Number.isFinite(start) && start<=Date.now() && weekAt(start)===page.week) {
    const saved=openingTrack(text,{site:page.site,issue:reference,week:weekAt(start-7*86400000)})
    if (saved) return weekAt(Date.now())===page.week ? {...saved,state:'archive'} : null
  }
  return loadGame(reference,fetcher,page?.site,page,undefined,true)
}

async function loadGame(reference,fetcher,root,page,encore,tape=false) {
  if (root && !/^\/(?:[a-z0-9_-]+\/)*$/i.test(root)) throw Error('invalid-data')
  if (reference && !validRef(reference)) throw Error('edition-changed')
  const abort = new AbortController()
  const timeout = setTimeout(() => abort.abort(), 53000)
  try {
    let response, data
    try {
      const path = encore ? root+'encore/'+encore+'.json' : root ? root+'data/'+(reference||'current')+'.json' :
        'api/game' + (reference ? '?ref=' + reference : '')
      response = await fetcher(path, { signal: abort.signal, cache: 'no-store', redirect: 'error' })
      if (response.status !== 409 && response.status !== 204 && (!root || response.ok)) data = await response.json()
    } catch {
      if (abort.signal.aborted) throw Error('timeout')
      throw Error(response ? 'invalid-data' : 'network')
    }
    if (response.status===204 || (response.ok && data?.state==='cached' &&
        Array.isArray(data.questions) && !data.questions.length)) throw Error('no-game')
    if (tape && (response.status===409 || (root && response.status===404 && reference!==page.issue))) return null
    if (tape && response.ok && data?.reference!==reference) throw Error('invalid-data')
    if (response.status === 409 || (encore && response.status===404)) throw Error('edition-changed')
    if (root && reference && (response.status===404 || (response.ok && reference!==data?.reference))) {
      throw Error(reference===page?.issue && root===page.site?'invalid-data':'edition-changed')
    }
    if (root && response.status===429) {
      const header=response.headers?.get('Retry-After')
      const seconds=/^\d{1,7}$/.test(header) ? Number(header) : 0
      const error=Error('rate-limit')
      if (seconds>0 && seconds<=31*86400) error.retryAt=Date.now()+seconds*1000
      throw error
    }
    if (root && !response.ok) throw Error('upstream')
    if (!response.ok || data?.state === 'unavailable') {
      const delayed = response.status === 503 && data?.state === 'unavailable'
      const failure = unavailable(data?.reason || 'unavailable', delayed ? data.retryAt : undefined)
      const error = Error(failure.reason)
      if (failure.retryAt !== undefined) error.retryAt = failure.retryAt
      throw error
    }
    if (encore) {
      const start=Date.parse(encore+'T00:00:00+09:00')
      if (data?.state!=='cached' || data.week!==encore || !validBoard(data,'',start)) throw Error('invalid-data')
      return data
    }
    if (!validBoard(data, reference)) {
      // A dated publication can survive a delayed collection. Do not reopen arbitrary
      // expired invitations, failed editions, or the dynamic server's old cache.
      const time=Date.parse(page?.week+'T00:00:00+09:00')
      const pinned=root && root===page?.site && data?.state==='cached' && data.reference===page.issue &&
        data.week===page.week && Number.isFinite(time) && time<Date.now() && validBoard(data,reference,time)
      // A Sunday can expire an invitation before the next Monday publication.
      // The server still has that archive, but retrying it cannot extend its life.
      if (!pinned && (root || tape) && reference && data?.state==='archive') {
        const start=Date.parse(data.week+'T00:00:00+09:00')
        const week=7*86400000
        if (Number.isFinite(start) && start+2*week<=Date.now() &&
            validBoard(data,reference,start+week)) {
          if (tape) return null
          throw Error('edition-changed')
        }
      }
      if (!pinned) throw Error('invalid-data')
    }
    return data
  } finally { clearTimeout(timeout) }
}
