import {voteMessage,pollCode} from './trip.mjs'
import {travelName} from './crossing.mjs'

const prefix=' 못 가는 곳은 '
const noChoice='전부 어려워. 다른 섬은 어때? '
const unavailable=found=>noChoice+found.picks.map(label).join(', ')+'.'
const label=({name},i)=>(i+1)+'번 '+travelName(name)

// Keep the confirmation of a completed action visible on a short screen.
// Never move a view that has navigated away while the action was pending.
export function showReceipt(status) {
  if (!status?.isConnected || !status.getClientRects().length) return
  const r=status.getBoundingClientRect()
  const view=globalThis.visualViewport
  const start=view?.offsetTop || 0,end=start+(view?.height || innerHeight)
  if (r.top<start || r.bottom>end-6) status.scrollIntoView({block:'nearest',behavior:'instant'})
}

export const manualCopyHint=()=>globalThis.matchMedia?.('(pointer: fine)').matches?
  '선택된 글을 Ctrl+C 또는 ⌘C로 복사하세요.':'아래 글을 길게 눌러 복사하세요.'

function valid(found) {
  const {size,ids,picks}=found || {}
  if (!Number.isInteger(size) || size<1 || size>16 || !Array.isArray(ids) || ids.length!==size ||
      !Array.isArray(picks) || picks.length!==size || new Set(ids).size!==size) return false
  for (let i=0;i<size;i++) {
    const p=picks[i]
    if (typeof ids[i]!=='string' || !ids[i].trim() || typeof p?.name!=='string' || !p.name.trim() ||
        /[\r\n\u2028\u2029]/.test(p.name) || (p.id!==undefined && p.id!==ids[i])) return false
  }
  return true
}

export function replyText(found,id,blocked=[]) {
  if (!valid(found) || !Array.isArray(blocked) || blocked.length>=found.size) return ''
  if (found.size>1 && id==='none' && !blocked.length) return unavailable(found)
  const vote=voteMessage(found,id)
  if (!vote || !blocked.length) return vote
  const skip=new Set(blocked)
  if (skip.size!==blocked.length || skip.has(id)) return ''
  for (const key of skip) if (!found.ids.includes(key)) return ''
  const places=found.picks.flatMap((p,i)=>skip.has(found.ids[i])?[label(p,i)]:[])
  return vote+prefix+places.join(', ')+'.'
}

export function copyReply(found,id,blocked=[]) {
  const reply=replyText(found,id,blocked)
  return reply && /^[0-9A-Z]{7}$/.test(found.replyCode || '')?reply+' ['+found.replyCode+']':reply
}

// Plain numbers and old replies remain valid. Check every tagged line
// before accepting any of the batch. Do not persist the text of a reply.
export function checkGroup(found,group,value) {
  if (typeof value!=='string' || value.length>1000000) return null
  if (!value.includes('[')) return {value}
  if (!found.week || !found.choice) return null
  const code=pollCode(found,group)
  const lines=value.split(/\r?\n/,999*found.size+1)
  if (!code || lines.length>999*found.size) return null
  const cleaned=[]
  for (const line of lines) {
    if (!line.includes('[')) {cleaned.push(line);continue}
    const match=/ \[([0-9A-Z]{7})\]$/.exec(line)
    if (!match || !(line.includes('에 한 표!') || line.startsWith(noChoice))) return null
    if (match[1]!==code) return {mismatch:true}
    cleaned.push(line.slice(0,-10))
  }
  return {value:cleaned.join('\n')}
}

export function repeatedText(value) {
  const seen=new Set()
  for (const line of value.split(/\r?\n/)) {
    if (!line.includes('에 한 표!') && !line.startsWith(noChoice)) continue
    if (seen.has(line)) return true
    seen.add(line)
  }
  return false
}

// Match complete labels in ballot order. A name can itself contain a comma.
// A draft can end partway through a label, but can never produce a vote.
function readLine(line,votes,places,skip) {
  if (!skip && votes.some(vote=>vote.startsWith(line))) return -1
  const chosen=votes.findIndex(vote=>line.startsWith(vote))
  if (chosen<0) return 0
  let at=votes[chosen].length
  if (at===line.length) return chosen+1
  if (!skip && prefix.startsWith(line.slice(at))) return -1
  if (!line.startsWith(prefix,at)) return 0
  at+=prefix.length
  for (let i=0;i<places.length;i++) {
    if (i===chosen) continue
    if (!skip && places[i].startsWith(line.slice(at))) return -1
    if (!line.startsWith(places[i],at)) continue
    skip?.add(i)
    at+=places[i].length
    if (at===line.length-1 && line[at]==='.') return chosen+1
    if (!skip && ', '.startsWith(line.slice(at))) return -1
    if (!line.startsWith(', ',at)) return 0
    at+=2
  }
  return 0
}

export function numberLine(size,line) {
  if (/[^0-9 ]/.test(line)) return null
  const numbers=[]
  for (const [number] of line.matchAll(size<10?/[0-9]/g:/[0-9]+/g)) {
    if (number[0]==='0' || number.length>2 || Number(number)>size || numbers.length>=999*size) return null
    numbers.push(number)
  }
  return numbers.length?numbers:null
}

// Accept incomplete text only while typing. A paste must pass readReplies
// or numberLine in full before anything is inserted into the field.
export function replyDraft(found,value) {
  if (!valid(found) || found.size<2 || typeof value!=='string') return false
  const votes=found.ids.map(id=>voteMessage(found,id))
  const places=found.picks.map(label)
  const limit=999*found.size
  const lines=value.split('\n',limit+1)
  const none=unavailable(found)
  return lines.length<=limit && lines.every(line=>!/[^0-9 ]/.test(line) || none.startsWith(line) || readLine(line,votes,places))
}

export function readReplies(found,value) {
  if (typeof value!=='string' || !value || !valid(found) || found.size<2 || !/[^0-9 ]/.test(value)) return null
  const votes=found.ids.map(id=>voteMessage(found,id))
  const places=found.picks.map(label)
  // A counter holds at most 999 votes per place. Bound allocation before splitting.
  const limit=999*found.size
  const none=unavailable(found)
  const width=Math.max(none.length+2,Math.max(...votes.map(v=>v.length))+prefix.length+places.join(', ').length+3)
  if (value.length>limit*width) return null
  const lines=value.split(/\r?\n/,limit+1)
  if (lines.length>limit) return null
  const skip=new Set(),numbers=[]
  for (const line of lines) {
    if (line===none) {
      for (let i=0;i<found.size;i++) skip.add(i)
      continue
    }
    if (/[^0-9 ]/.test(line)) {
      const number=readLine(line,votes,places,skip)
      if (!number) return null
      numbers.push(number)
    } else {
      const row=numberLine(found.size,line)
      if (!row) return null
      numbers.push(...row)
    }
    if (numbers.length>limit) return null
  }
  return {numbers:numbers.join(' '),blocked:found.ids.filter((_,i)=>skip.has(i))}
}
