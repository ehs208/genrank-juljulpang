// Count departure pairs, not visitors. The supplied fixture contains
// only the dated café question. No network or keys are needed.
import {readFileSync} from 'node:fs'
import {sample} from '../../public/lib/coffeesample.mjs'
import {coffeeWeek} from '../../public/lib/meet.mjs'
import {study} from '../../public/lib/meetstudy.mjs'

const board=process.argv[2]?JSON.parse(readFileSync(process.argv[2],'utf8')):sample
const week=coffeeWeek(board)
if (!week) throw new Error('카페 측정값을 확인할 수 없어요.')
console.log(JSON.stringify(await study(week),null,2))
