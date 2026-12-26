// One second per week on the A side. Each answer occupies a separate slot.
// Leave rests when there were fewer models. A rank never crosses into the next slot.
export function scoreTape(samples,depth,{beat}={}) {
  if (!Number.isInteger(depth) || depth<2 || depth>6 || !samples.length) throw Error('Invalid recording')
  const weeks=[...new Set(samples.map(s=>s.week))]
  if(beat!=null && (!Number.isFinite(beat) || beat<=0 || beat>1 || weeks.length!==1 || ![1,2,3].includes(samples.length)))throw Error('Invalid beat')
  const seconds=beat?beat*samples.length:weeks.length===1?3:1
  const events=weeks.flatMap((week,w)=>{
    const rows=samples.filter(s=>s.week===week)
    const step=beat||seconds/Math.max(8,rows.length)
    return rows.map((row,i)=>({
      week,ai:row.ai,slot:i,start:w*seconds+i*step,duration:step,
      ranks:[row.x,row.y].map(r=>r>0 && r<=depth ? r : 0)
    }))
  })
  return {events,duration:weeks.length*seconds}
}

// A silent answer still gets a cursor. Unused slots after the last answer do not.
export function slotAt(events,seconds) {
  return events.findIndex(e=>e.start<=seconds && seconds<e.start+e.duration)
}

// A high glass strike and a lower plucked string. The rank chooses the pitch
// within each voice. Only the pair crossing the dial produces a chord.
export function recordTape(samples,depth,options) {
  const plan=scoreTape(samples,depth,options)
  const rate=24000
  const pcm=new Float32Array(rate*plan.duration)
  const tones=new Map()
  function strike(rank,voice,length) {
    const key=[rank,voice,length].join(':')
    if (tones.has(key)) return tones.get(key)
    const tone=new Float32Array(length)
    const semitone=[0,12,9,7,4,2,0][rank]
    const freq=(voice ? 146.8324 : 440)*2**(semitone/12)
    for (let i=0;i<length;i++) {
      const x=i/length, t=i/rate, a=t*freq*2*Math.PI
      const env=Math.min(1,t/.003,(1-x)*12)*Math.exp(-(voice?2.95:3.8)*x)
      const color=voice ? .32*Math.sin(2*a)+.12*Math.sin(3*a) : .25*Math.sin(2.006*a)+.09*Math.sin(4.04*a)
      tone[i]=env*(Math.sin(a)+color*Math.exp(-6*x))*(voice?.43:.32)
    }
    tones.set(key,tone)
    return tone
  }
  for (const {ranks,start,duration,slot} of plan.events) {
    const from=Math.round(start*rate), n=Math.floor(duration*rate*.96)
    ranks.forEach((rank,voice)=>{
      if (!rank) return
      const sound=strike(rank,voice,n)
      const gain=slot%4===0 ? 1 : slot%2===0 ? .88 : .78
      for (let i=0;i<n;i++) pcm[from+i]+=gain*sound[i]
    })
  }
  return {...plan,rate,samples:pcm}
}
