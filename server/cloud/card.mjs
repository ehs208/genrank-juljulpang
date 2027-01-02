// A small indexed PNG avoids a browser or an image service on each share.
// The baked-in art has no measurements. Stamp the edition and answer count at request time.
import { Buffer } from 'node:buffer'
import { crc32, deflateSync, inflateSync } from 'node:zlib'
import { topicsKO } from '../../public/lib/levels.mjs'
import { comparisonQuestion } from '../../public/lib/insights.mjs'
import { writeLabel } from './lettering.mjs'

const digits=['75557','26227','71747','71717','55711','74717','74757','71111','75757','75717']
function stamp(pixels,value,x,y,unit) {
  for (const n of value) {
    if (n==='-') {
      for(let i=0;i<unit;i++) pixels.fill(1,(y+4*unit+i)*1201+x+1,(y+4*unit+i)*1201+x+1+unit)
      x+=unit*2
      continue
    }
    for (const [row,mask] of [...digits[Number(n)]].entries()) for(let c=0;c<3;c++) {
      if (!(Number(mask)&(4>>c))) continue
      for(let j=0;j<unit;j++) {
        const start=(y+row*unit+j)*1201+x+1+c*unit
        pixels.fill(1,start,start+unit)
      }
    }
    x+=unit*4
  }
}

function chunk(name,data) {
  const content=Buffer.concat([Buffer.from(name),data])
  const size=Buffer.alloc(4),check=Buffer.alloc(4)
  size.writeUInt32BE(data.length)
  check.writeUInt32BE(crc32(content))
  return Buffer.concat([size,content,check])
}

// A shared layout for the export and weekly updates. Only labels that match
// this week's calculation are reused. New text uses the offline stroke set.
export function coffeeLines(meeting,week) {
  const {kind,label,subtitle,options,example,detail}=meeting
  const lines=[]
  const line=(text,x,y,width,size,color='#192533')=>{
    const height=Math.ceil(size*.72)*2
    lines.push({text,x,y,width,size,height,color,key:JSON.stringify([text,width,size,color])})
  }
  const green='#126253'
  if (meeting.orders?.length===2) {
    line('약속 전 커피',60,215,550,72)
    line('주문 몇 분까지?',60,297,550,61)
    line(example,60,418,550,42,green)
    line(meeting.exit+'번 출구에서 왕복',60,477,550,30,'#435563')
    for (const [i,order] of meeting.orders.entries()) {
      const y=366+98*i
      const range=order.from===order.until?String(order.from):order.from+'~'+order.until
      line(order.name,648,y,270,40)
      line(range+'분',930,y,225,57,green)
    }
    line('친구 답장은 바로 올 때',648,560,482,29,'#435563')
    if (week) line(week,145,560,184,29,'#435563')
    return lines
  }
  line(label,60,215,550,72)
  line(subtitle,60,297,550,kind==='home'?61:46)
  line(example,60,418,550,42,green)
  line(detail,60,477,550,30,'#435563')
  for (const [i,o] of options.entries()) {
    const y=options.length===1?414:366+98*i
    line(o.exit+'번 '+o.name,648,y,245,40)
    if (o.wait) {
      line(o.wait+'분',909,y,104,62,green)
      line('안에 답장',1026,y+4,135,30,green)
    } else line('바로 출발',909,y,235,46,green)
  }
  if (options.some(o=>o.exit!==meeting.exit)) line('출구 간 이동 제외',648,560,380,29,'#435563')
  if (week) line(week,145,560,184,29,'#435563')
  return lines
}

function drawCoffee(pixels,sheet,page,week) {
  for (const {text,x,y,width,height,size,key} of coffeeLines(page.meeting,week)) {
    const label=sheet.captions[key]
    if (label) {
      const data=inflateSync(Buffer.from(label,'base64'),{maxOutputLength:width*height})
      for (let n=0;n<height;n++) data.copy(pixels,1201*(n+y-height/2)+x+1,width*n,(n+1)*width)
    } else if (text===week) {
      stamp(pixels,week,x,y-13,5)
    } else if (!writeLabel(pixels,text,x,y,width,size) && page.item) {
      writeLabel(pixels,'ID '+page.item.id,x,y,width,size)
    }
  }
}

export function drawCard(sheet,page,week) {
  if (page.kind==='home' && sheet.home && !page.meeting && !sheet.coffeeHome) return Buffer.from(sheet.home,'base64')
  const coffee=page.meeting && sheet.captions
  const backdrop=coffee ? (page.meeting.options.length?sheet.shops:
    !page.meeting.hasRoute || page.kind==='category'?sheet.cafes:sheet.metro) :
    page.landing && sheet.island ? sheet.island : sheet.background
  const pixels=inflateSync(Buffer.from(backdrop,'base64'),{maxOutputLength:1201*630})
  const {label,kind,question,visits}=page
  if (coffee) drawCoffee(pixels,sheet,page,week)
  else {
    const key=kind==='home'?(page.landing?'섬 여행 투표':'AI 추천 젤리 퍼즐'):label
    const strip=Object.hasOwn(sheet.labels,key)?sheet.labels[key]:null
    if (strip) {
      const data=inflateSync(Buffer.from(strip,'base64'),{maxOutputLength:570*112})
      for (let n=0;n<112;n++) data.copy(pixels,1201*(n+235)+57,570*n,(n+1)*570)
    } else if (!writeLabel(pixels,key)) {
      // The URL uses this same item identifier. Never invent ranks or truncate names.
      const suffix=page.item ? ' ID '+page.item.id : ''
      writeLabel(pixels,topicsKO[question.topic]+suffix)
    }
    const count=page.landing?.answers ?? visits?.length ?? comparisonQuestion(question).lines?.length ?? 0
    stamp(pixels,week,148,503,6)
    stamp(pixels,String(count),122,391,8)
  }
  const header=Buffer.alloc(13)
  header.writeUInt32BE(1200,0)
  header.writeUInt32BE(630,4)
  header[8]=8
  header[9]=3
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),
    chunk('PLTE',Buffer.from(sheet.palette,'base64')),
    chunk('iTXt',Buffer.from('Title\0\0\0\0\0'+(page.title||label))),
    chunk('IDAT',deflateSync(pixels,{level:1})),chunk('IEND',Buffer.alloc(0))
  ])
}
