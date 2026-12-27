import {catalog,questionPages} from './catalog.mjs'
import {picnic} from './outingdata.mjs'

const label=(s,n=120)=>typeof s==='string' && s.trim() && s.length<=n && s.isWellFormed() &&
  !/[\p{Cc}\p{Cf}<>@]|https?:|grk_/iu.test(s) && s!=='.' && s!=='..'

// Only use the public prefix. Never move a later place into an unreadable slot.
function weekly(board,topic) {
  if (!Array.isArray(board?.questions) || !Array.isArray(board.services)) return null
  const {week,version,services}=board
  if (typeof week!=='string' || !/^\d{4}-\d\d-\d\d$/.test(week) ||
      typeof version!=='string' || !/^\d{1,4}(?:\.\d{1,4}){1,3}$/.test(version)) return null
  const day=new Date(week+'T00:00:00Z')
  if (day.getUTCDay()!==0 || day.toISOString().slice(0,10)!==week) return null
  if (services.length>6 || new Set(services).size!==services.length) return null
  const [q,duplicate]=board.questions.filter(q=>q?.topic===topic)
  if (duplicate) return null
  if (!q || q.slug!==catalog[topic] || !label(q.question,500) || !Array.isArray(q.lines)) return null
  const models=new Set(), rows=[]
  let prefix2=0
  for (const line of q.lines) {
    if (!Number.isInteger(line?.lane) || !Array.isArray(line.stops)) return null
    const ai=services[line.lane], order=[]
    if (!label(ai) || models.has(ai)) return null
    models.add(ai)
    for (const stop of line.stops.slice(0,4)) {
      if (stop?.rank!==order.length+1 || !label(stop.name) || order.includes(stop.name)) break
      order.push(stop.name)
    }
    if (order.length>=2) prefix2++
    if (order.length>=3) rows.push({ai,order})
  }
  const totalAnswers=Array.isArray(q.answers) ? q.answers.length : null
  if (totalAnswers!==null && (totalAnswers<q.lines.length || totalAnswers>services.length)) return null
  return {week,version,rows,question:q.question,totalAnswers,prefix2,
    excluded:(totalAnswers??prefix2)-rows.length}
}

function deck(data,topic,fixed) {
  if (!data || data.rows.length<3) return null
  const {rows}=data
  const names=[...new Set(rows.flatMap(row=>row.order.slice(0,3)))]
  if (names.length<4) return null
  const outing={...data,topic,source:questionPages[topic],names,fixed}
  // A cafe pair highlights the effect of reading one place further.
  // For pizza prefer counting a pair seen in some, but not all, answers.
  let counting
  let best=-1, pair
  for (let i=0;i<names.length;i++) for (const other of names.slice(i+1)) {
    const trial=outingRound(outing,names[i],other)
    if (topic==='pizza' && trial.kind==='count' && trial.count3<trial.total &&
        (!counting || trial.count3>counting.count3)) counting=trial
    const gain=trial.count4-trial.count3
    if (trial.kind==='together' && gain>best) {
      best=gain
      pair=trial.pair
    }
  }
  if (counting) pair=counting.solo[0]<counting.solo[1]?counting.pair.toReversed():counting.pair
  return {...outing,pair:pair || names.slice(0,2)}
}

export function makeOuting(board,topic) {
  if (topic!=='cafe' && topic!=='pizza') return null
  const current=deck(weekly(board,topic),topic,false)
  if (current) return current
  const {week,version}=picnic
  const {rows,...sample}=picnic[topic]
  return deck({week,version,...sample,rows:rows.map(([ai,...order])=>({ai,order}))},topic,true)
}

export function outingLink(hash) {
  const match=/^#(cafe|pizza)(?:\/([a-f0-9]{12}))?$/.exec(hash)
  return match?{topic:match[1],id:match[2]||''}:null
}

// Only match names that can actually be played this week. A stale link must
// not turn an unrelated brand into the player's choice without explanation.
export function brandPair(day,board,id) {
  if (!day || day.fixed || !/^[a-f0-9]{12}$/.test(id)) return null
  const q=board?.questions?.find(item=>item.topic===day.topic)
  const name=q?.lines.flatMap(line=>line.stops).find(s=>s.id===id)?.name
  if (!day.names.includes(name)) return null
  const other=day.pair.find(n=>n!==name)
  return other?[name,other]:null
}

function quiz(total,solo,count3) {
  if (solo[0]+solo[1]<=total) return {
    kind:'together',prompt:'AI가 뽑은 세 곳에 이 둘이 같이 나온 적 있을까?',
    choices:['있다','없다'],answer:count3?'있다':'없다'
  }
  // At least one match is certain. Hide individual totals until after the guess.
  const options=Array.from({length:total},(_,i)=>i+1).filter(n=>n!==count3)
  const offset=(solo[0]*solo[1]+total)%options.length
  const choices=[count3,options[offset],options[(offset+1)%options.length]]
  return {
    kind:'count',prompt:'AI가 뽑은 세 곳에 이 둘이 몇 번 같이 나왔을까?',
    choices:choices.sort((a,b)=>a-b).map(n=>n+'번'),answer:count3+'번'
  }
}

export function outingRound(outing,leftName,rightName) {
  const pair=[leftName,rightName]
  if (!outing || leftName===rightName || !pair.every(n=>outing.names.includes(n))) return null
  const rows=outing.rows.map(({ai,order})=>({
    ai,order,x:order.indexOf(leftName)+1,y:order.indexOf(rightName)+1
  }))
  const total=rows.length
  const solo=pair.map(n=>rows.filter(r=>r.order.slice(0,3).includes(n)).length)
  const count3=rows.filter(r=>r.x && r.y && r.x<=3 && r.y<=3).length
  const count4=rows.filter(r=>r.x && r.y).length
  const complete=rows.filter(r=>r.order.length===4)
  const full4=complete.length
  const onlyFull3=complete.filter(r=>r.x && r.y && r.x<=3 && r.y<=3).length
  const onlyFull4=complete.filter(r=>r.x && r.y).length
  const reason=`AI 답 ${total}개 중 두 가게가 함께 3위 안에 든 건 ${count3}번이에요.`
  const links=pair.map(name=>'https://map.naver.com/p/search/'+encodeURIComponent(name))
  return {pair,total,solo,count3,count4,full4,onlyFull3,onlyFull4,rows,reason,links,...quiz(total,solo,count3)}
}
