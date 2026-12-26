import { targetWeek } from '../cloud/weekly.mjs'
import { startKST } from './edition.mjs'

// The publication changes on Monday at 09:00 KST. Check the wall clock
// first, then validate both snapshots against that issue's Sunday label.
export function publicationStart(week, now=Date.now()) {
  const expected=targetWeek(now)
  if (week!==expected) throw Error('No current issue')
  return startKST(expected)
}
