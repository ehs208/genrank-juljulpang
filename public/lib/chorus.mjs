import { initial, play } from './game.mjs'
import { resultOf, finalScore } from './duet.mjs'

// Each tap is a beat, and every jelly in that tap is one voice. A later
// recommendation is a higher note. The two players use different octaves.
const intervals=[0,2,4,7]
export function scoreNotes(match,paths) {
  const result=paths?.length===4 ? finalScore(match,paths) : resultOf(match,paths)
  if (!result) return null
  const parts=[[],[]]
  for (const [step,path] of paths.entries()) {
    const level=match.boards[step%2], i=step===0||step===3?0:1
    let state=initial(level)
    for (const col of path) {
      const turn=play(level,state,col)
      state=turn.state
      parts[i].push(turn.step.lanes.map((lane,j)=>{
        const rank=turn.step.ranks[j]
        return {name:turn.step.item.name,rank,service:level.rows[lane].lane,
          midi:(i===0?62:50)+intervals[rank-1]}
      }))
    }
  }
  const beats=4*Math.ceil(Math.max(...result.taps)/4)
  return {beats,parts}
}

export function synthesize({beats,parts}) {
  const rate=24000, stride=6720
  const samples=new Float32Array(beats*stride*3+Math.round(rate*.55))
  const cache=new Map()
  function note(midi,player,service) {
    const key=midi*100+player*10+service
    if (cache.has(key)) return cache.get(key)
    const wave=new Float32Array(Math.round(rate*.78))
    const hz=440*2**((midi-69)/12)
    const omega=2*Math.PI*hz/rate
    const overtone=(service%4+2)*omega
    for (let i=0;i<wave.length;i++) {
      const t=i/rate
      const gain=Math.min(1,t/.005,(wave.length-1-i)/720)
      const base=Math.sin(omega*i)*Math.exp(-(player?5:8)*t)
      const color=Math.sin(overtone*i)*Math.exp(-12*t)*(player ? .23 : .14)
      const chime=Math.sin((player?2.01:4.06)*omega*i)*.31*Math.exp(-20*t)
      wave[i]=gain*(base+color+chime)
    }
    cache.set(key,wave)
    return wave
  }
  for (const [player,moves] of parts.entries()) {
    for (const [beat,chord] of moves.entries()) {
      const gain=(beat%4===0?1:.83)/Math.sqrt(chord.length)
      const start=(player*beats+beat)*stride
      const both=(2*beats+beat)*stride
      for (const {midi,service} of chord) {
        const clip=note(midi,player,service)
        for (let i=0;i<clip.length;i++) {
          samples[start+i]+=gain*clip[i]
          samples[both+i]+=gain*.73*clip[i]
        }
      }
    }
  }
  let peak=0
  for (const value of samples) peak=Math.max(peak,Math.abs(value))
  if (peak) for (let i=0;i<samples.length;i++) samples[i]*=.84/peak
  return {samples,rate,stride,beats}
}

// The file contains synthesized PCM only. Neither playlist text nor the
// names of performers, services or players are embedded in it.
export function encodeWav({samples,rate}) {
  const out=new Uint8Array(44+samples.length*2)
  const data=new DataView(out.buffer)
  const text=(at,s)=>out.set(new TextEncoder().encode(s),at)
  const dword=(at,x)=>data.setUint32(at,x,true)
  const word=(at,x)=>data.setUint16(at,x,true)
  text(0,'RIFF')
  dword(4,out.length-8)
  text(8,'WAVEfmt ')
  dword(16,16)
  word(20,1)
  word(22,1)
  dword(24,rate)
  dword(28,rate*2)
  word(32,2)
  word(34,16)
  text(36,'data')
  dword(40,samples.length*2)
  for (let i=0;i<samples.length;i++) data.setInt16(44+i*2,Math.round(samples[i]*32767),true)
  return out
}
