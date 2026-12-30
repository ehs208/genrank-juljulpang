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

export function drawCard(sheet,page,week) {
  if (page.kind==='home' && sheet.home && !page.meeting && !sheet.coffeeHome) return Buffer.from(sheet.home,'base64')
  const backdrop=page.meeting && sheet.metro ? sheet.metro : page.landing && sheet.island ? sheet.island : sheet.background
  const pixels=inflateSync(Buffer.from(backdrop,'base64'),{maxOutputLength:1201*630})
  const {label,kind,question,visits}=page
  const key=kind==='home'?(page.meeting?'커피 사려면 몇 번 출구?':page.landing?'섬 여행 투표':'AI 추천 젤리 퍼즐'):
    page.meeting && kind==='question'?'AI가 고른 저가 커피':label
  const strip=Object.hasOwn(sheet.labels,key)?sheet.labels[key]:null
  if (strip) {
    const data=inflateSync(Buffer.from(strip,'base64'),{maxOutputLength:570*112})
    for (let n=0;n<112;n++) data.copy(pixels,1201*(n+235)+57,570*n,(n+1)*570)
  } else if (!writeLabel(pixels,key)) {
    // The URL uses this same item identifier. Never invent ranks or truncate names.
    const suffix=page.item ? ' ID '+page.item.id : ''
    writeLabel(pixels,topicsKO[question.topic]+suffix)
  }
  const count=page.meeting?.answers ?? page.landing?.answers ?? visits?.length ?? comparisonQuestion(question).lines?.length ?? 0
  stamp(pixels,week,148,503,6)
  stamp(pixels,String(count),122,391,8)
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
