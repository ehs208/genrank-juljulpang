// A first tap versus a choice of one AI. Include a pair only if each side can
// force a different unique shortest opening, with identical bottom jellies.
import {firstMoves, matchup, shape} from './duet.mjs'
import {solver} from './game.mjs'

export function bluffDeck(book) {
  const cards=[],seen=new Set()
  for (const [index,pair] of book.games.entries()) {
    if (pair.kind!=='flip' || pair.a.topic!=='music') continue
    const {boards,changed}=matchup(book,index)
    if (changed<0 || !boards.every(b=>b.rows.length===3 && b.rows.every(r=>
      r.stops.length===3 && r.stops.every((s,i)=>s.rank===i+1)))) continue
    const [a,b]=boards.map(firstMoves)
    if (![a,b].every(opts=>opts.length===2 && opts[0].moves<opts[1].moves)) continue
    const choices=[...a].sort((x,y)=>y.count-x.count)
    const routes=[a,b].map(options=>choices.map(c=>options.find(o=>o.item.id===c.item.id)))
    if (routes[1].some((r,i)=>!r || r.count!==choices[i].count) ||
        (routes[0][0].moves<routes[0][1].moves)===(routes[1][0].moves<routes[1][1].moves)) continue
    const id=shape(...boards)
    if (seen.has(id)) continue
    seen.add(id)
    cards.push({index,boards,changed,choices,routes})
  }
  return cards
}

export function showdown(card,secret,line) {
  if (!card || ![0,1].includes(secret) || ![0,1].includes(line)) return null
  const paths=card.routes[line]
  const win=paths[secret].moves<paths[1-secret].moves
  return {winner:win?1:2,first:win?secret:1-secret,paths,
    taps:[paths[secret].moves,paths[1-secret].moves]}
}

// Count all unordered triples, including ones that never became playable
// duels. Only complete consecutive ranks are comparable. A tie is not a loss.
export function majority(rows) {
  if (!Array.isArray(rows) || rows.length<3 || rows.length>6 ||
      new Set(rows.map(r=>r.lane)).size!==rows.length ||
      !rows.every(r=>r.stops.length===3 && new Set(r.stops.map(s=>s.id)).size===3 &&
        r.stops.every((s,i)=>s.id && s.rank===i+1))) return null
  const total={all:0,split:0,single:0,tie:0}
  for (const [i,a] of rows.entries()) for (let j=i+1;j<rows.length;j++) for (const c of rows.slice(j+1)) {
    const group=[a,rows[j],c]
    total.all++
    if (new Set(group.map(r=>r.stops[0].id)).size!==2) continue
    total.split++
    const [best,other]=solver(group)().choices
    if (best.moves===other.moves) total.tie++
    else if (best.count===1) total.single++
  }
  return total
}

export function majorityNote(summary) {
  if (!summary) return ''
  const {all,split,single,tie}=summary
  return 'AI 세 곳을 고르는 '+all+'조합 중 '+(split ?
    split+'개는 1위가 2 대 1로 갈려요. 이 중 하나부터 눌러야 더 빠른 건 '+single+'개, 둘부터가 빠른 건 '+
    (split-single-tie)+'개, 동점은 '+tie+'개예요.' : '1위가 2 대 1로 갈린 조합은 없어요.')
}
