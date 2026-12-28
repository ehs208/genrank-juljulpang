// The longest public invitation is 147 ASCII bytes. One QR size keeps
// the print width stable. Version 8, M level, byte mode, no remote encoder.
const size=49
const format=[0x5412,0x5125,0x5e7c,0x5b4b,0x45f9,0x40ce,0x4f97,0x4aa0]

function times(x,y) {
  let product=0
  for (;y;y>>=1) {
    if (y&1) product^=x
    x=(x<<1)^(x&128?0x11d:0)
  }
  return product
}

// Each of the four interleaved groups has 22 check bytes.
function checkBytes(block) {
  let factors=[1]
  for (let power=1;factors.length<=22;power=times(power,2)) {
    const next=[...factors,0]
    factors.forEach((v,i)=>{next[i+1]^=times(v,power)})
    factors=next
  }
  const words=[...block,...Array(22).fill(0)]
  for (let i=0;i<block.length;i++) {
    const first=words[i]
    for (let j=0;j<factors.length;j++) words[i+j]^=times(first,factors[j])
  }
  return words.slice(-22)
}

function stream(text) {
  const n=text.length
  const bytes=[0x40|(n>>4),n<<4&255]
  for (const ch of text) {
    const b=ch.charCodeAt(0)
    bytes[bytes.length-1]|=b>>4
    bytes.push(b<<4&255)
  }
  for (let i=0;bytes.length<154;i++) bytes.push(i%2?17:236)
  const parts=[bytes.slice(0,38),bytes.slice(38,76),bytes.slice(76,115),bytes.slice(115)]
  const interleave=blocks=>blocks[3].flatMap((_,i)=>blocks.flatMap(a=>a.slice(i,i+1)))
  return [...interleave(parts),...interleave(parts.map(checkBytes))]
}

const masks=[
  (x,y)=>(x+y)%2,(_,y)=>y%2,x=>x%3,(x,y)=>(x+y)%3,
  (x,y)=>(Math.floor(x/3)+Math.floor(y/2))%2,(x,y)=>x*y%2+x*y%3,
  (x,y)=>(x*y%2+x*y%3)%2,(x,y)=>((x+y)%2+x*y%3)%2
]

function make(words,mask) {
  const a=Array.from({length:size},()=>Array(size).fill(-1))
  const mark=(x,y,max,on)=>{
    for (let j=-max;j<=max;j++) for (let i=-max;i<=max;i++) {
      if (a[y+j]?.[x+i]!==undefined) a[y+j][x+i]=Number(on(Math.max(Math.abs(i),Math.abs(j))))
    }
  }
  for (let i=0;i<size;i++) a[i][6]=a[6][i]=1-i%2
  for (const [x,y] of [[3,3],[45,3],[3,45]]) mark(x,y,4,r=>r<=1 || r===3)
  for (const x of [6,24,42]) for (const y of [6,24,42]) {
    if (x===24 || y===24 || x===42 && y===42) mark(x,y,2,r=>r!==1)
  }
  for (let i=0;i<18;i++) {
    const x=38+i%3,y=Math.floor(i/3)
    a[y][x]=a[x][y]=0x85bc>>i&1
  }
  for (let i=0;i<15;i++) {
    const f=format[mask]>>i&1
    if (i<=7) a[i<6?i:i+1][8]=a[8][48-i]=f
    else a[8][i===8?7:14-i]=a[34+i][8]=f
  }
  a[41][8]=1
  let k=0,up=true
  for (let edge=size-1;edge>0;edge-=2) {
    if (edge===6) edge--
    for (let row=0;row<size;row++) for (let x=edge;x>=edge-1;x--) {
      const y=up?size-1-row:row
      if (a[y][x]!==-1) continue
      const bit=words[k>>3]>>(7-k%8)&1
      a[y][x]=bit^Number(masks[mask](x,y)===0)
      k++
    }
    up=!up
  }
  if (k!==words.length*8) throw Error('QR placement')
  return a
}

function penalty(a) {
  let cost=0,dark=0
  function line(bits) {
    let run=0,previous=-1,pattern=0
    for (const dot of bits) {
      run=dot===previous?run+1:1
      if (run>=5) cost+=run===5?3:1
      pattern=(pattern<<1|dot)&2047
      if (pattern===0x5d0 || pattern===0x05d) cost+=40
      previous=dot
    }
  }
  for (let i=0;i<size;i++) {
    line(a[i])
    line(a.map(row=>row[i]))
    for (let j=0;j<size;j++) {
      const bit=a[i][j]
      dark+=bit
      if (i && j && bit===a[i-1][j] && bit===a[i][j-1] && bit===a[i-1][j-1]) cost+=3
    }
  }
  return cost+10*Math.floor(Math.abs(20*dark/(size*size)-10))
}

export function inviteQR(link) {
  if (typeof link!=='string' || link.length>152 || !/^https?:\/\/[!-~]+\/#trip\/[a-zA-Z0-9/~_-]+$/.test(link)) return null
  const words=stream(link)
  let best,low=Infinity
  for (let mask=0;mask<8;mask++) {
    const matrix=make(words,mask)
    const cost=penalty(matrix)
    if (cost<low) {low=cost;best=matrix}
  }
  return best
}
