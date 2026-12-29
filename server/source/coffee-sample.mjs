// Offline example. Feed a checked, projected edition on standard input.
// Keep just the question, brands and positions, never provider responses.
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {coffeeWeek} from '../../public/lib/meet.mjs'
const board=JSON.parse(readFileSync(0,'utf8'))
const data=coffeeWeek(board)
if (!data || !/^\d{4}-\d\d-\d\d$/.test(data.week) || !/^[a-f0-9]{20}$/.test(data.ref)) throw Error('Invalid week')
const example={week:data.week,version:data.version,services:[...data.rows.map(row=>row.name),...data.omitted],
  questions:[{topic:'cafe',slug:board.questions.find(q=>q.topic==='cafe').slug,question:data.question,
    lines:data.rows.map((row,lane)=>({lane,stops:row.picks}))}]}
// The optional directory is the checked set of public entity slugs.
if (process.argv[2]) {
  const origin=JSON.parse(readFileSync(process.argv[2],'utf8'))
  if (origin.reference!==data.ref || origin.week!==data.week) throw Error('Different edition')
  example.origins={cafe:Object.fromEntries(data.brands.map(b=>{
    const slug=origin.entityLinks.cafe[b.id]
    if (typeof slug!=='string' || !/^[a-z0-9가-힣-]{1,120}$/u.test(slug)) throw Error('Invalid profile')
    return [b.id,slug]
  }))}
}
// An offline one-question snapshot is a separate document. Its links
// must not be mistaken for the reference of a full published edition.
example.reference=createHash('sha256').update(JSON.stringify(example)).digest('hex').slice(0,20)
console.log('// Dated example from server/source/coffee-sample.mjs. Published pages use their own weekly answers.')
console.log('export const sample='+JSON.stringify(example))
