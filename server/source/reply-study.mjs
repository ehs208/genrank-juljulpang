// node server/source/reply-study.mjs [current.json [previous.json]]
// Only the weekly answers vary. The exits, routes and time budget stay fixed.
import {readFileSync} from 'node:fs'
import {sample} from '../../public/lib/coffeesample.mjs'
import {sameMethod} from '../../public/lib/contrast.mjs'
import {coffeeWeek} from '../../public/lib/meet.mjs'
import {exitWalks} from '../../public/lib/exitwalks.mjs'
import {initialBreak,branchName,placeName,sameServices,withoutService} from '../../public/lib/roundtrip.mjs'
import {replyBoard,rankReversals} from '../../public/lib/replytime.mjs'

const read=path=>coffeeWeek(JSON.parse(readFileSync(path,'utf8')))
const current=process.argv[2]?read(process.argv[2]):coffeeWeek(sample)
const prior=process.argv[3]?read(process.argv[3]):null
if (!current || (process.argv[3] && !prior)) throw Error('추천 자료를 확인할 수 없어요.')
if (prior && !sameMethod(current,prior)) throw Error('다른 방식이나 질문으로 측정한 두 주는 비교하지 않아요.')

const plan=initialBreak()
const delay=2
const describe=row=>({
  branch:branchName(row),exit:row.exit,metres:row.metres,need:row.need,wait:row.wait,
  bestRank:row.brand.ranks[0].rank,firstVotes:row.brand.first
})
function summarize(data,includeExamples=false) {
  const reversed=rankReversals(data,plan,delay)
  const fixedExit={firstNow:0,topThreeNow:0,firstAfterDelay:0,topThreeAfterDelay:0,
    reversals:reversed.length,reversalStations:new Set(reversed.map(r=>r.station)).size}
  const offers={two:0,differentExits:0,firstOnly:0,secondOnly:0,both:0,neither:0}
  for (const [station,exit] of exitWalks) {
    const p={...plan,station,exit}
    const now=replyBoard(data,p)
    const later=replyBoard(data,{...p,minutes:plan.minutes-delay})
    if (now.topCount) fixedExit.firstNow++
    if (now.fixedCount) fixedExit.topThreeNow++
    if (later.topCount) fixedExit.firstAfterDelay++
    if (later.fixedCount) fixedExit.topThreeAfterDelay++
    // Count only the two specific offers at the start. Reopening a link
    // must not replace an expired shop with a fresh recommendation.
    const [a,b]=now.options
    if (!b) continue
    offers.two++
    if (a.exit!==b.exit) offers.differentExits++
    if (a.wait>=delay) offers[b.wait>=delay?'both':'firstOnly']++
    else offers[b.wait>=delay?'secondOnly':'neither']++
  }
  return {week:data.week,answers:data.rows.length,fixedExit,offers,
    examples:includeExamples?reversed.map(r=>({place:placeName(r),before:describe(r.before),after:describe(r.after)})):undefined}
}

const common=sameServices(current,prior)
const currentCounts=summarize(current,true)
console.log(JSON.stringify({
  minutes:plan.minutes,order:plan.order,spare:plan.spare,speed:plan.speed,delay,exits:exitWalks.length,
  first:'Brand ranked first in at least one answer',
  current:currentCounts,
  prior:prior?summarize(prior):undefined,
  common:common?{answers:common.count,current:summarize(common.current),prior:summarize(common.prior)}:undefined,
  removed:current.rows.map(({name})=>({name,...summarize(withoutService(current,name))}))
},null,2))
