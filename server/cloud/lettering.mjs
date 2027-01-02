// A small, original set of pen strokes for new weekly labels on the server.
// Hangul syllables use the standard initial, medial and final decomposition.
const initials='ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'
const finals=['','ㄱ','ㄲ','ㄱㅅ','ㄴ','ㄴㅈ','ㄴㅎ','ㄷ','ㄹ','ㄹㄱ','ㄹㅁ','ㄹㅂ','ㄹㅅ','ㄹㅌ','ㄹㅍ','ㄹㅎ','ㅁ','ㅂ','ㅂㅅ','ㅅ','ㅆ','ㅇ','ㅈ','ㅊ','ㅋ','ㅌ','ㅍ','ㅎ']
const doubles={'ㄲ':'ㄱㄱ','ㄸ':'ㄷㄷ','ㅃ':'ㅂㅂ','ㅆ':'ㅅㅅ','ㅉ':'ㅈㅈ'}
const consonants={
  'ㄱ':'008088','ㄴ':'000888','ㄷ':'80000888','ㄹ':'008084040888',
  'ㅁ':'0080880800','ㅂ':'00088880 0484','ㅅ':'404308 4388','ㅇ':'206082866828060220',
  'ㅈ':'0080 404308 4388','ㅊ':'2050 0282 424508 4588',
  'ㅋ':'008088 0484','ㅌ':'80000888 0484','ㅍ':'0080 0888 2028 6068',
  'ㅎ':'2060 0282 246484866828060424'
}
const vowels=[
  '3038 3484','2028 2464 6068','3038 3282 3686','2028 2262 2666 6068',
  '5058 0454','3038 0434 7078','5058 0252 0656','3038 0232 0636 7078',
  '0787 4047',null,null,null,'0787 2027 6067',
  '0181 4148',null,null,null,'0181 2128 6168','0484',null,'4048'
]
const compound={9:[8,0],10:[8,1],11:[8,20],14:[13,4],15:[13,5],16:[13,20],19:[18,20]}

// Five columns per row. A straight edge lets repeated letters align at small sizes.
const letters={
  A:[14,17,17,31,17,17,17],B:[30,17,17,30,17,17,30],C:[15,16,16,16,16,16,15],
  D:[30,17,17,17,17,17,30],E:[31,16,16,30,16,16,31],F:[31,16,16,30,16,16,16],
  G:[14,17,16,23,17,17,14],H:[17,17,17,31,17,17,17],I:[14,4,4,4,4,4,14],
  J:[7,2,2,2,2,18,12],K:[17,18,20,24,20,18,17],L:[16,16,16,16,16,16,31],
  M:[17,27,21,21,17,17,17],N:[17,25,25,21,19,19,17],O:[14,17,17,17,17,17,14],
  P:[30,17,17,30,16,16,16],Q:[14,17,17,17,21,18,13],R:[30,17,17,30,20,18,17],
  S:[15,16,16,14,1,1,30],T:[31,4,4,4,4,4,4],U:[17,17,17,17,17,17,14],
  V:[17,17,17,17,17,10,4],W:[17,17,17,21,21,21,10],X:[17,17,10,4,10,17,17],
  Y:[17,17,10,4,4,4,4],Z:[31,1,2,4,8,16,31],
  a:[0,0,14,1,15,17,15],b:[16,16,30,17,17,17,30],c:[0,0,15,16,16,16,15],
  d:[1,1,15,17,17,17,15],e:[0,0,14,17,31,16,14],f:[6,9,8,28,8,8,8],
  g:[0,0,15,17,15,1,14],h:[16,16,30,17,17,17,17],i:[4,0,12,4,4,4,14],
  j:[2,0,6,2,2,18,12],k:[16,16,18,20,24,20,18],l:[12,4,4,4,4,4,14],
  m:[0,0,26,21,21,21,21],n:[0,0,30,17,17,17,17],o:[0,0,14,17,17,17,14],
  p:[0,0,30,17,30,16,16],q:[0,0,15,17,15,1,1],r:[0,0,22,25,16,16,16],
  s:[0,0,15,16,14,1,30],t:[8,8,28,8,8,9,6],u:[0,0,17,17,17,17,15],
  v:[0,0,17,17,17,10,4],w:[0,0,17,17,21,21,10],x:[0,0,17,10,4,10,17],
  y:[0,0,17,17,15,1,14],z:[0,0,31,2,4,8,31],
  0:[14,17,19,21,25,17,14],1:[4,12,4,4,4,4,14],2:[14,17,1,2,4,8,31],
  3:[30,1,1,14,1,1,30],4:[2,6,10,18,31,2,2],5:[31,16,16,30,1,1,30],
  6:[14,16,16,30,17,17,14],7:[31,1,2,4,8,8,8],8:[14,17,17,14,17,17,14],9:[14,17,17,15,1,1,14],
  '+':[0,4,4,31,4,4,0],'-':[0,0,0,31,0,0,0],'.':[0,0,0,0,0,6,6],
  '&':[12,18,20,8,21,18,13],'/':[1,1,2,4,8,16,16],"'":[4,4,8,0,0,0,0],
  '#':[10,31,10,10,31,10,0],':':[0,4,4,0,4,4,0],'!':[4,4,4,4,4,0,4],
  '~':[0,0,8,21,2,0,0],'?':[14,17,1,2,4,0,4],',':[0,0,0,0,0,6,4],
  '(':[2,4,8,8,8,4,2],')':[8,4,2,2,2,4,8],'_':[0,0,0,0,0,0,31]
}

function hangul(pixels,n,left,top,size) {
  const lead=initials[Math.floor(n/588)],middle=Math.floor(n/28)%21,end=finals[n%28]
  const upright=middle<8||middle===20
  const both=compound[middle]
  const base=end?61:93
  function stroke(path,x,y,w,h) {
    const sx=size/100
    const weight=Math.max(2,Math.round(sx*Math.min(8,Math.min(w,h)*.25)))
    const pen=(u,v)=>[Math.round(left+(x+u*w/8)*sx-weight/2),Math.round(top+(y+v*h/8)*sx-weight/2)]
    for (const segment of path.split(' ')) {
      let [ax,ay]=pen(+segment[0],+segment[1])
      for (let i=2;i<segment.length;i+=2) {
        const [bx,by]=pen(+segment[i],+segment[i+1])
        const steps=Math.max(1,Math.abs(bx-ax),Math.abs(by-ay))
        for (let j=0;j<=steps;j++) {
          const xx=Math.round(ax+(bx-ax)*j/steps),yy=Math.round(ay+(by-ay)*j/steps)
          for (let r=0;r<weight;r++) {
            const offset=(yy+r)*1201+1+xx
            pixels.fill(1,offset,offset+weight)
          }
        }
        ax=bx
        ay=by
      }
    }
  }
  function letter(symbol,x,y,w,h) {
    const keys=doubles[symbol]||symbol
    const width=keys.length===1?w:(w-8)/2
    for (let i=0;i<keys.length;i++) stroke(consonants[keys[i]],x+i*(width+8),y,width,h)
  }
  if (upright) {
    letter(lead,5,11,38,base-19)
    stroke(vowels[middle],57,5,35,base-5)
  } else if (both) {
    letter(lead,6,6,37,base*.43)
    stroke(vowels[both[0]],4,base*.7,43,base*.3)
    stroke(vowels[both[1]],59,5,34,base-5)
  } else {
    letter(lead,18,5,60,base*.45)
    stroke(vowels[middle],7,base*.7,82,base*.3)
  }
  if (end) letter(end,16,74,62,21)
}

export function writeLabel(pixels,text,left=60,middle=291,width=554,limit=76) {
  const glyphs=[...text.normalize('NFC')]
  if (glyphs.some(c=>c!==' ' && !Object.hasOwn(letters,c) && !/^[가-힣]$/.test(c))) return false
  const advance=c=>c===' ' ? 0.45 : Object.hasOwn(letters,c) ? 0.78 : 1.07
  const em=glyphs.reduce((sum,c)=>sum+advance(c),0)
  const size=Math.min(limit,Math.floor(width/em))
  if (size<Math.min(28,limit) || !em) return false
  let x=left
  const y=middle-Math.floor(size/2)
  for (const c of glyphs) {
    if (Object.hasOwn(letters,c)) {
      const unit=Math.max(2,Math.floor(size/8))
      const start=y+Math.floor((size-7*unit)/2)
      for (const [j,row] of letters[c].entries()) for (let i=0;i<5;i++) {
        if (row&(16>>i)) for(let k=0;k<unit;k++) {
          const n=1201*(start+j*unit+k)+1+Math.round(x)+i*unit
          pixels.fill(1,n,n+unit)
        }
      }
    } else if (c!==' ') hangul(pixels,c.codePointAt(0)-0xac00,x,y,size)
    x+=size*advance(c)
  }
  return true
}
