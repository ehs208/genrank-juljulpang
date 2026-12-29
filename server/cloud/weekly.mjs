// One D1 row publishes the game, incoming links and search pages together.
// The table stores reduced editions and counts only. Raw API replies are transient.
import { entityLinks } from '../source/links.mjs'
import { randomUUID } from 'node:crypto'
import { DAY, HOUR, SLUGS, SourceError, assemble, completedWeek, parsePart,
  isPreviousWeek, startKST, sunday } from '../source/edition.mjs'
import { request, reserve, validBudget, emptyBudget } from '../source/transport.mjs'
import { makeBoard } from '../show.mjs'
import { validBoard } from '../../public/lib/http.mjs'
import { openingDuel } from '../../public/lib/duet.mjs'
import { buildRun, candidates, canStart } from '../../public/lib/levels.mjs'

import { chooseWeek } from '../site/monday.mjs'
import { coffeeWeek,shortWalks } from '../../public/lib/meet.mjs'
import { openingStudy } from '../../public/lib/game.mjs'

// The source labels its run with Sunday. The game switches at 09:00 Monday KST.
const openingDelay=DAY+9*HOUR
export function collectionStart(time) {
  return startKST(sunday(time))+openingDelay
}

export function targetWeek(time) {
  return sunday(time-openingDelay)
}

// Only these outcomes can be saved alongside the quota counters or shown
// to a player. Never persist an exception message or an upstream response.
const notices=new Map([
  ['no-game','incomplete'],['timeout','delayed'],['pending','waiting'],
  ['quota','limited'],['rate-limit','limited'],['retained','failed']
])

export const schema=`CREATE TABLE IF NOT EXISTS publication (
  slot INTEGER PRIMARY KEY CHECK(slot=1), week TEXT NOT NULL, current_json TEXT NOT NULL,
  previous_json TEXT, ticket TEXT NOT NULL DEFAULT '', retry INTEGER NOT NULL DEFAULT 0,
  failures INTEGER NOT NULL DEFAULT 0, budget TEXT NOT NULL
)`

// Bootstrapping is idempotent. Never reset a live quota or replace a newer issue.
export async function prepare(db,current,previous,budget=emptyBudget(startKST(current.week))) {
  await db.prepare(schema).bind().run()
  if (!validBoard(current,'',startKST(current.week)) || !canStart(current) ||
    (previous && (!isPreviousWeek(previous.week,current.week) ||
    !validBoard(previous,previous.reference,startKST(current.week)))) || !validBudget(budget)) {
    throw Error('Invalid publication')
  }
  await db.prepare('INSERT OR IGNORE INTO publication (slot,week,current_json,previous_json,budget) VALUES(1,?,?,?,?)')
    .bind(current.week,JSON.stringify(current),previous?JSON.stringify(previous):null,JSON.stringify(budget)).run()
}

// Calculate the weekly opener once, keeping the derived first-move counts
// out of the browser payload. Old D1 records remain readable.
function publication(board,previous,links) {
  const pool=candidates(board)
  if (!buildRun(board,0,pool)) throw new SourceError('no-game')
  const duel=openingDuel(pool)
  const study=openingStudy(pool)
  if (study.example) {
    study.exampleCode='m'+(1+pool.indexOf(study.example))
    study.example={topic:study.example.topic}
  }
  const weekly=chooseWeek(board,previous,pool,duel?.match)
  return JSON.stringify({...board,opener:{duel,study,weekly,entityLinks:links}})
}

// Check the cached opening rows against the published answers without
// solving the game on each HTML or data request.
function openingMatches(board,duel) {
  const pair=duel?.match?.boards
  if (!Array.isArray(pair) || pair.length!==2) return false
  return pair.every(level=>{
    const topic=board.questions.find(q=>q.topic===level?.topic)
    if (!topic || !Array.isArray(level.rows) || ![3,4].includes(level.rows.length)) return false
    return level.rows.every(row=>{
      const line=topic.lines.find(l=>l.lane===row?.lane)
      if (!line || !Array.isArray(row.stops) || ![3,4].includes(row.stops.length)) return false
      return row.stops.every((s,i)=>s?.id && line.stops[i]?.id===s.id &&
        line.stops[i].rank===s.rank && line.stops[i].name===s.name)
    })
  })
}

// Keep extra storage fields out of the public JSON, even if a future
// maintenance job adds them to an otherwise valid publication.
function publicBoard({state,week,reference,version,services,questions}) {
  const rows=lines=>lines.map(({lane,domains,stops})=>({
    lane,domains,stops:stops.map(({id,name,rank})=>({id,name,rank}))
  }))
  return {state,reason:state==='archive'?'previous':'',week,reference,version,services,
    questions:questions.map(({topic,slug,question,lines,answers})=>({
      topic,slug,question,lines:rows(lines),...(answers?{answers:rows(answers)}:{})
    }))}
}

export async function read(db) {
  const row=await db.prepare('SELECT week,current_json,previous_json,retry,failures,ticket,budget FROM publication WHERE slot=?').bind(1).first()
  if (!row) throw Error('Missing publication')
  const {opener,...current}=JSON.parse(row.current_json)
  const previous=JSON.parse(row.previous_json)
  // Validate against the stored Sunday. An older intact issue must still be
  // readable while the upstream API is behind or a new release is pending.
  const time=startKST(row.week)
  if (current.week!==row.week || !validBoard(current,'',time) ||
      (previous!==null && (!isPreviousWeek(previous.week,row.week) ||
        !validBoard(previous,previous.reference,time)))) throw Error('Invalid saved edition')
  if (opener?.duel && !openingMatches(current,opener.duel)) throw Error('Invalid saved duet')
  let notice
  if (row.retry>0 && !row.ticket) {
    const {lastResult,retryAt}=JSON.parse(row.budget)
    // Publications saved before lastResult only have the counters and retry time.
    notice=notices.get(lastResult) || (retryAt===row.retry?'limited':row.failures>0?'failed':'waiting')
  }
  return {current:publicBoard(current),previous:previous && publicBoard(previous),opener,
    retry:row.retry,checking:!!row.ticket,notice,failed:notice==='failed',limited:notice==='limited'}
}

export async function collect({key,budget,now=Date.now,fetchImpl=fetch,links={}}) {
  if (!/^grk_[!-~]+$/.test(key||'')) throw new SourceError('denied')
  const fetchPart=path=>{
    reserve(budget,now())
    return request({path,key,fetchImpl,now,budget})
  }
  const run=await fetchPart('/runs?language=ko&scope=national&weeks=4')
  const week=completedWeek(run.data,now())
  if (!week || week!==targetWeek(now()) || week!==sunday(now())) throw new SourceError('pending')
  const parts=[]
  for (let i=0;i<SLUGS.length;i+=4) {
    const group=await Promise.allSettled(SLUGS.slice(i,i+4).map(async slug=>{
      const part=await fetchPart('/questions/'+slug+'/results?language=ko&week='+week)
      const ready=part.missing ? null : parsePart(part.data,slug,week)
      if (ready) Object.assign(links,entityLinks(ready.question,part.data.entities))
      return ready
    }))
    const failed=group.filter(x=>x.status==='rejected')
    if (failed.length) throw failed.sort((a,b)=>(b.reason.retryAt||0)-(a.reason.retryAt||0))[0].reason
    parts.push(...group.map(x=>x.value))
  }
  if (week!==sunday(now())) throw new SourceError('pending')
  const board={state:'cached',reason:'',...makeBoard(assemble(week,parts))}
  if (!validBoard(board,'',now()) || !canStart(board)) throw new SourceError('no-game')
  return board
}

// The first expiring request may release just one slot. Try the whole batch
// on a copy at each expiry, including daily and monthly boundaries.
function batchWindow(budget,time) {
  let at=time
  for (let i=0;i<budget.recent.length+4;i++) {
    const reserved=structuredClone(budget)
    try {
      for (let j=0;j<=SLUGS.length;j++) reserve(reserved,at)
      return {reserved,retry:at}
    } catch (error) {
      if (!(error instanceof SourceError) || !['quota','rate-limit'].includes(error.reason) || error.retryAt<=at) throw error
      at=Math.max(error.retryAt,budget.retryAt)
    }
  }
  throw Error('Invalid collection window')
}

// Reserve a whole batch before network I/O. A crash leaves an hour of backoff
// and conservatively counts every request that might have been sent.
export async function refresh({db,key,now=Date.now,fetchImpl=fetch}) {
  const time=now()
  const target=targetWeek(time)
  if (!key || target!==sunday(time)) return 'deferred'
  const prior=await db.prepare('SELECT week,retry,failures,budget,current_json FROM publication WHERE slot=?').bind(1).first()
  if (!prior || prior.week>=target || time<prior.retry) return 'unchanged'
  const budget=JSON.parse(prior.budget)
  if (!validBudget(budget)) throw Error('Invalid quota')
  delete budget.lastResult
  const {reserved,retry}=batchWindow(budget,time)
  if (retry>time) {
    // No requests left this worker. Keep the real counters and defer only
    // if nobody claimed the batch or published it since our read.
    const hold=await db.prepare(`UPDATE publication SET retry=?,budget=?,ticket='',failures=0
      WHERE slot=1 AND week=? AND retry=? AND budget=?`)
      .bind(retry,JSON.stringify({...budget,retryAt:retry,lastResult:'quota'}),prior.week,prior.retry,prior.budget).run()
    return hold.meta.changes?'quota':'busy'
  }
  const ticket=randomUUID()
  const claim=await db.prepare(`UPDATE publication SET retry=?,ticket=?,budget=?
    WHERE slot=1 AND week=? AND retry=? AND budget=?`)
    .bind(time+HOUR,ticket,JSON.stringify(reserved),prior.week,prior.retry,prior.budget).run()
  if (!claim.meta.changes) return 'busy'
  let next,encoded
  try {
    const links={}
    next=await collect({key,budget,now,fetchImpl,links})
    if (next.week!==target) throw new SourceError('pending')
    // A new edition must still produce a café under the default 100 m
    // rule. Keep the last working publication while a partial week fills in.
    const last=JSON.parse(prior.current_json)
    const usable=board=>shortWalks(coffeeWeek(board)).matches.length>0
    if (usable(last) && !usable(next)) throw new SourceError('no-game')
    const old=prior.week===sunday(time-7*DAY) ? last : null
    encoded=publication(next,old,links)
  } catch (error) {
    const lastResult=notices.has(error.reason)?error.reason:'retained'
    const pending=lastResult==='pending'
    const failures=pending?0:Math.min(4,prior.failures+1)
    const retry=Math.max(now()+HOUR*(pending?1:Math.min(6,2**(failures-1))),
      Number.isSafeInteger(error.retryAt)?error.retryAt:0,budget.retryAt)
    const saved=await db.prepare('UPDATE publication SET retry=?,ticket=?,budget=?,failures=? WHERE slot=1 AND ticket=?')
      .bind(retry,'',JSON.stringify({...budget,lastResult}),failures,ticket).run()
    return saved.meta.changes?lastResult:'busy'
  }
  const published=await db.prepare(`UPDATE publication SET
    previous_json=CASE WHEN week=? THEN json_set(current_json,'$.state','archive','$.reason','previous') ELSE NULL END,
    week=?,current_json=?,retry=0,failures=0,ticket='',budget=? WHERE slot=1 AND ticket=?`)
    .bind(sunday(time-7*DAY),target,encoded,JSON.stringify(budget),ticket).run()
  return published.meta.changes?'updated':'busy'
}
