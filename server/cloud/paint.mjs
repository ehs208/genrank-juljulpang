// Rasterize completed cover labels in an offline browser. Do not distribute font files.
import { deflateSync } from 'node:zlib'
import { jelly, jellyDefs, wordmark } from '../../public/lib/art.mjs'
import { ferry, pennant } from '../../public/lib/ferry.mjs'
import { topicsKO } from '../../public/lib/levels.mjs'
import {tripName} from '../../public/lib/trip.mjs'
import {street,twoShops,coffeeMark} from '../../public/lib/street.mjs'
import {meetingPage} from '../../public/lib/meet.mjs'
import {coffeeLines} from './card.mjs'
import { directory } from './routes.mjs'

export async function prepareCards(page,boards) {
  const captions=Object.create(null),lines=new Map()
  const coast=new Set()
  const names=new Set(['AI 추천 젤리 퍼즐',...Object.values(topicsKO)])
  for (const b of boards.filter(Boolean)) for (const row of directory(b)) {
    names.add(row.label)
    if (row.question?.topic==='island' && (row.kind==='brand' || row.kind==='question')) coast.add(row.label)
    const meeting=meetingPage(b,row)?.meeting
    if (meeting) for (const line of coffeeLines(meeting,b.week)) lines.set(line.key,line)
  }
  const defs=jellyDefs().match(/<defs>.*<\/defs>/s)[0]
  const svg=(html,w,h)=>html.replace(' xmlns="http://www.w3.org/2000/svg"','').replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" ')
  const toys=[0,2,1,3].map(i=>svg(jelly(i).replace('<use',defs+'<use'),302,254))
  const prepare=async ({logo,toys,boat,flag,islands,brand,station,shops,mark})=>{
    const canvas=document.createElement('canvas')
    canvas.width=1200
    canvas.height=630
    const ctx=canvas.getContext('2d',{willReadFrequently:true})
    const ink='#39273f',mint='#91ead8'
    const font=size=>'950 '+size+'px "Apple SD Gothic Neo","Malgun Gothic","Noto Sans CJK KR","Noto Sans KR",sans-serif'
    const color=c=>{ctx.fillStyle=c}
    const box=(x,y,w,h,r,c)=>{
      color(c)
      ctx.beginPath()
      ctx.roundRect(x,y,w,h,r)
      ctx.fill()
    }
    const type=(s,x,y,size,c=ink)=>{
      color(c)
      ctx.font=font(size)
      ctx.fillText(s,x,y)
    }
    const art=async(src,x,y,angle)=>{
      const image=new Image()
      image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(src)
      await image.decode()
      ctx.save()
      ctx.translate(x,y)
      ctx.rotate(angle)
      ctx.drawImage(image,-image.width/2,-image.height/2)
      ctx.restore()
    }
    color(mint)
    ctx.fillRect(0,0,1200,630)
    for (let y=15;y<630;y+=27) for (let x=14;x<1200;x+=27) {
      if (x<630 && y>225 && y<348) continue
      box(x,y,5,5,2.5,'#baf5e8')
    }
    await art(logo,264,132,-.085)
    box(54,368,534,86,23,'#fff2bd')
    type('AI',76,425,36)
    type('곳의 답변에서 찾은 순서',162,424,36)
    type('측정 주',60,528,26)
    type('출처: GenRank.com',60,575,25)
    box(644,52,505,544,51,ink)
    box(649,57,495,534,46,'#c66f39')
    box(649,57,495,514,46,'#ffcb54')
    box(668,77,457,473,36,'#543750')
    await art(toys[2],775,212,-.13)
    await art(toys[3],1014,212,.08)
    await art(toys[1],767,427,-.05)
    await art(toys[0],1017,425,.13)
    const palette=[...[[145,234,216],[57,39,63],[255,242,189],[186,245,232],[255,203,84],[84,55,80],[250,249,245],[18,70,151],[244,95,60],[25,37,51]]]
    for(let r=0;r<6;r++) for(let g=0;g<6;g++) for(let b=0;b<6;b++) palette.push([r*51,g*51,b*51])
    const rgb=new Map()
    const compact=(x,y,w,h,offset=0)=>{
      const image=ctx.getImageData(x,y,w,h).data
      let pack=''
      for(let j=0;j<h;j++) {
        if (offset) pack+='\0'
        for(let i=0;i<w;i++) {
          const k=(j*w+i)*4
          const [r,g,b]=[image[k],image[k+1],image[k+2]]
          const key=(r<<16)|(g<<8)|b
          if (!rgb.has(key)) {
            let id=0,best=Infinity
            for(let n=0;n<palette.length;n++) {
              const c=palette[n],d=(c[0]-r)**2+(c[1]-g)**2+(c[2]-b)**2
              if (d<best) {id=n;best=d}
            }
            if (best>225 && palette.length<256) id=palette.push([r,g,b])-1
            rgb.set(key,id)
          }
          pack+=String.fromCharCode(rgb.get(key))
        }
      }
      return btoa(pack)
    }
    globalThis.coverLabels=labels=>labels.map(text=>{
      color(islands.includes(text)?'#faf9f5':mint)
      ctx.fillRect(56,235,570,112)
      ctx.font=font(70)
      const size=Math.min(70,Math.floor(560/ctx.measureText(text).width*70))
      type(text,60,291+size*.33,Math.max(1,size))
      return compact(56,235,570,112)
    })
    const background=compact(0,0,1200,630,1)
    globalThis.coverPalette=()=>btoa(String.fromCharCode(...palette.flat()))
    color('#faf9f5')
    ctx.fillRect(0,0,1200,630)
    await art(boat,889,334,0)
    await art(flag,94,139,0)
    type(brand,147,156,45,'#124697')
    type('섬 여행 투표',347,156,36,'#124697')
    type('AI',76,425,36)
    type('곳의 섬 추천으로 투표하기',162,424,34)
    type('측정 주',60,528,26)
    type('출처: GenRank.com',60,575,25)
    const island=compact(0,0,1200,630,1)
    color('#faf9f5')
    ctx.fillRect(0,0,1200,630)
    await art(mark,95,92,0)
    type(brand,144,109,45,'#126253')
    type('측정 주',60,568,25,'#435563')
    type('출처: GenRank.com',365,568,25,'#435563')
    const scene=async (artwork,y)=>{
      color('#faf9f5')
      ctx.fillRect(620,0,580,630)
      await art(artwork,898,y,0)
      return compact(0,0,1200,630,1)
    }
    const metro=await scene(station,309)
    const cafes=await scene(shops,309)
    const pair=await scene(shops,184)
    globalThis.coffeeCaptions=lines=>lines.map(({text,width,height,size,color:ink})=>{
      color('#faf9f5')
      ctx.fillRect(0,0,width,height)
      ctx.font=font(size)
      const fit=Math.min(size,Math.floor((width-6)/ctx.measureText(text).width*size))
      type(text,2,height/2+fit*.34,Math.max(1,fit),ink)
      return compact(0,0,width,height)
    })
    return {background,island,metro,pair,cafes}
  }
  const zip=x=>deflateSync(Buffer.from(x,'base64'),{level:9}).toString('base64')
  const frames=await page.evaluate(prepare,{logo:svg(wordmark(),416,165),toys,brand:tripName,
    station:svg(street('↗',0,'cover'),526,166),shops:svg(twoShops(),526,166),mark:svg(coffeeMark,70,56),
    boat:svg(ferry,542,314),flag:svg(pennant.replace('currentColor','#124697'),66,55),islands:[...coast]})
  const background=zip(frames.background),island=zip(frames.island)
  const labels=Object.create(null)
  for(let i=0;i<names.size;i+=20) {
    const batch=Array.from(names).slice(i,i+20)
    const images=await page.evaluate(ids=>globalThis.coverLabels(ids),batch)
    batch.forEach((name,k)=>{labels[name]=zip(images[k])})
  }
  for(let i=0;i<lines.size;i+=20) {
    const batch=Array.from(lines.values()).slice(i,i+20)
    const images=await page.evaluate(ids=>globalThis.coffeeCaptions(ids),batch)
    batch.forEach(({key},k)=>{captions[key]=zip(images[k])})
  }
  const palette=await page.evaluate(()=>globalThis.coverPalette())
  return {palette,background,island,labels,captions,metro:zip(frames.metro),cafes:zip(frames.cafes),shops:zip(frames.pair)}
}
