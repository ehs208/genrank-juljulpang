import {tripName} from './trip.mjs'
import {travelName} from './crossing.mjs'
import {ferry} from './ferry.mjs'
import {inviteQR} from './inviteqr.mjs'

const night='#192533',blue='#124697',paper='#faf9f5'
const type='system-ui,"Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",sans-serif'

// Reuse the local lighthouse paths without an image request or an SVG URL.
function coast(c) {
  const art=document.createElement('template')
  art.innerHTML=ferry
  c.save()
  c.translate(645,39)
  c.scale(.81,.81)
  for (const shape of art.content.querySelectorAll('circle,path')) {
    const fill=shape.closest('[fill]')?.getAttribute('fill')
    const stroke=shape.getAttribute('stroke')
    const path=new Path2D(shape.getAttribute('d') || '')
    if (shape.localName==='circle') path.arc(+shape.getAttribute('cx'),+shape.getAttribute('cy'),
      +shape.getAttribute('r'),0,Math.PI*2)
    if (fill && fill!=='none') {c.fillStyle=fill;c.fill(path)}
    if (stroke) {
      c.strokeStyle=stroke
      c.lineWidth=Number(shape.getAttribute('stroke-width'))
      c.lineCap='round'
      c.stroke(path)
    }
  }
  c.restore()
}

// Preserve full names and numbering. Very large custom lists still have
// the regular invitation as a fallback, never a partially drawn ballot.
export function poster(found,link) {
  const qr=inviteQR(link)
  if (!qr || !found.size || found.size!==found.picks.length) return null
  const canvas=document.createElement('canvas')
  const c=canvas.getContext('2d')
  if (!c) return null
  const font=(w,size)=>{c.font=w+' '+size+'px '+type}
  const nameRows=found.picks.map(place=>{
    const name=travelName(place.name)
    let size=61
    font(740,size)
    while (c.measureText(name).width>805 && size>44) font(740,--size)
    const lines=['']
    for (const letter of name) {
      if (c.measureText(lines.at(-1)+letter).width>805) lines.push('')
      lines[lines.length-1]+=letter
    }
    return {lines,size}
  })
  const rowHeight=found.size>6?105:134
  const footer=306+nameRows.reduce((h,row)=>h+rowHeight+60*(row.lines.length-1),0)
  if (footer+530>3920) return null
  canvas.width=1080
  canvas.height=footer+530
  const print=(text,x,y,size,weight=600,color=night)=>{
    font(weight,size)
    c.fillStyle=color
    c.fillText(text,x,y)
  }
  const rule=y=>{c.fillStyle='#becbd7';c.fillRect(66,y,948,2)}
  const solo=found.size===1
  c.fillStyle=paper
  c.fillRect(0,0,canvas.width,canvas.height)
  coast(c)
  print(tripName,66,99,42,850,blue)
  print(solo?'같이 갈래?':'어디로 갈까?',62,227,86,850)
  let top=306
  nameRows.forEach(({lines,size},i)=>{
    rule(top)
    const mid=top+rowHeight/2
    print(String(i+1).padStart(2,'0'),69,mid+16,41,650,blue)
    lines.forEach((s,j)=>print(s,193,mid+size*.35+60*j,size,740))
    top+=rowHeight+60*(lines.length-1)
  })
  rule(footer)
  print(solo?'갈 수 있는지':'번호로 답장해 줘.',66,footer+116,47,780)
  print(solo?'답장해 줘!':'못 가는 섬도 알려 줘!',66,footer+185,47,780)
  print('QR로 지도와 투표 열기',66,footer+304,35,620,blue)
  const code=link.split('~')[1]
  if (code) print('모임 표시   '+code,66,footer+363,32,540,'#485b6f')
  const left=615,y=footer+28
  c.fillStyle='#fff'
  c.fillRect(left,y,399,399)
  c.fillStyle=night
  qr.forEach((row,j)=>row.forEach((ink,i)=>{
    if (ink) c.fillRect(left+28+7*i,y+28+7*j,7,7)
  }))
  const dated=found.paired?found.paired.prior.week.week+', '+found.week.week:found.week.week
  print('출처: GenRank.com    '+dated+' 측정',66,footer+479,32,560,'#45576a')
  return canvas
}
