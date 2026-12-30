// Compare the same departure conditions with and without the weekly answers.
// Only candidate eligibility and preference change. These are exits, not people.
import {readFileSync} from 'node:fs'
import {sameMethod} from '../../public/lib/contrast.mjs'
import {sample} from '../../public/lib/coffeesample.mjs'
import {coffeeWeek} from '../../public/lib/meet.mjs'
import {exitWalks} from '../../public/lib/exitwalks.mjs'
import {initialBreak,outAndBack,byService,survey,splitPairs,withoutService,placeName,branchName} from '../../public/lib/roundtrip.mjs'

const load=path=>JSON.parse(readFileSync(path,'utf8'))
const week=coffeeWeek(process.argv[2]?load(process.argv[2]):sample)
const prior=process.argv[3]?coffeeWeek(load(process.argv[3])):null
if (!week || (process.argv[3] && !prior)) throw Error('카페 측정값을 확인할 수 없어요.')
if (prior && !sameMethod(week,prior)) throw Error('질문이나 측정 방식이 달라 두 주를 비교할 수 없어요.')
const plan=initialBreak()
const counts=survey(week,prior,plan)
const row=x=>x?{shop:branchName(x),metres:x.metres,minutes:x.need,turnAfter:x.fits?x.turn:null}:null
const floors=byService(week,plan).map(({name,quickest})=>({name,rank:quickest?.rank,nearest:row(quickest?.item)}))
const reduced=week.rows.map(({name})=>[name,withoutService(week,name)])
const removed=reduced.map(([name,remainder])=>({name,pickChanged:0,noLongerFits:0,
  oppositeExitPairs:splitPairs(remainder,plan).pairs.size}))
const any={available:0,outsideTopThree:0,differentPick:0,notNearestAmongEligible:0}
for (const [station,exit,paths] of exitWalks) {
  const p={...plan,station,exit}
  const {pick,closest}=outAndBack(week,p)
  const nearest=paths.filter(([,d])=>2*Math.ceil(d/p.speed)+p.order+p.spare<=p.minutes)
    .sort(([a,x],[b,y])=>x-y || a-b)[0]
  if (nearest) any.available++
  if (nearest && !pick) any.outsideTopThree++
  if (pick && nearest[0]!==pick.store) any.differentPick++
  if (pick && pick.metres>closest.metres) any.notNearestAmongEligible++
  for (const [i,[,d]] of reduced.entries()) {
    const x=outAndBack(d,p)
    if (pick?.store!==x.pick?.store) removed[i].pickChanged++
    if (pick && !x.pick) removed[i].noLongerFits++
  }
}
console.log(JSON.stringify({
  week:week.week,prior:prior?.week,first:counts.top?.name,
  plan:{...plan,place:placeName(plan)},example:outAndBack(week,plan).rows.map(row),floors,
  exits:counts.exits,compared:counts.compared,fit:counts.fits,
  stations:counts.stationCount,sameShopSplitStations:counts.mixedStations,sameShopSplitExits:counts.mixedExits,
  oppositeExitPairs:counts.switchPairs,oppositeExitStations:counts.switchStations,
  firstNearby:counts.present,late:counts.late,otherInTime:counts.backup,bothAtStation:counts.split,
  additionalWithLowerRanks:counts.extended,allChainsWithoutRanks:any,removed,
  weekly:prior?{addedPairs:counts.addedPairs,lostPairs:counts.lostPairs,added:counts.appeared,lost:counts.disappeared,changed:counts.changed,held:counts.held,bothEmpty:counts.bothEmpty,
    priorServices:prior.rows.length,currentServices:week.rows.length,sameServices:counts.common}:undefined
},null,2))
