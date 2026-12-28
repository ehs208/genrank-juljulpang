import {islandTag} from './tripweeks.mjs'
import {coverChoices} from './contrast.mjs'

// The public question showed ranks 1, 2 and 3 twice in just this answer.
// See https://www.genrank.com/ko-kr/q/islands-visit-ko (2026-12-27).
// The working ballot always excludes ambiguous ranks. Keep this dated
// comparison separate, even if the same provider appears again next week.
const reported=[
  ['코사무이','세인트루시아'],
  ['몰디브','포르투 산투'],
  ['갈라파고스','프랄랭']
]
export function repeatedRanks(week,service) {
  if (week?.reference!=='2026122703a30a6f2015' || service!=='Claude Haiku 5.5' ||
      !week.rows.some(row=>row.service===service) ||
      week.reference!==islandTag(week.week,week.version,week.question,week.rows)) return null
  return reported
}

// Compare the same answers at exactly the same depth. Use names only in
// the calculation below. Names from a tie never enter a draft or a link.
export function ifIncluded(found) {
  if (!found || found.paired?.custom || found.choice.pin || found.choice.local ||
      found.choice.only || found.choice.away || found.choice.skip.length) return null
  const {week,depth}=found
  if (!week.rows.some(row=>repeatedRanks(week,row.service))) return null
  const normalize=(week,include)=>week.rows.map(({service,stops})=>{
    const extra=include && repeatedRanks(week,service)
    return {service,stops:stops.map(({name,rank})=>({id:name,rank})).concat(
      extra?extra.flatMap((names,i)=>names.map(id=>({id,rank:i+1}))):[]
    )}
  })
  const prior=found.paired?normalize(found.paired.prior.week,false):[]
  const compare=include=>coverChoices([...normalize(week,include),...prior],depth,[])
  const before=compare(false),after=compare(true)
  if (!before || !after || before.size===after.size && before.count===after.count) return null
  return {before,after}
}
