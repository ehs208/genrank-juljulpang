import {reached,action} from './usage.mjs'
import {icon} from './art.mjs'
import {orderSplit} from './ranks.mjs'
import {recordTape,slotAt} from './tapesound.mjs'
import {answerRecording,lastChange,weekDelta} from './beat.mjs'
import {encodeWav} from './chorus.mjs'
import {playRecording} from './sound.mjs'

// Every lamp represents the same slot that produces the corresponding audio.
// The large digits change only once per week. No rapid screen reader updates.
export function tapePlayer(root,m,exposed) {
  let recording,raf,control,label
  const find=s=>root.querySelector(s)
  function end() {
    cancelAnimationFrame(raf)
    recording=null
    root.querySelectorAll('.tp-now').forEach(el=>el.classList.remove('tp-now'))
    find('.tp-running')?.remove()
    if (control) {
      control.innerHTML=label
      control.setAttribute('aria-pressed','false')
      control=null
    }
  }
  const stop=()=>recording?.stop()
  function warn(text,local) {
    const target=find(local?'.tp-alert':'.tp-copy')
    if (target) target.textContent=text
  }
  function difference(button) {
    const {weeks,pair}=m
    const again=button.dataset.tp==='again'
    const depth=again?3:m.depth
    const row=again ? lastChange(weeks,m.recent) : weekDelta(weeks,pair,depth)?.rows[Number(button.dataset.row)]
    if(!row?.changed)return
    const track=answerRecording(weeks,row,depth)
    const area=again?find('#tp-changed'):find('.tp-prior')
    const message=area.querySelector('.tp-diff-alert')
    if(again) {
      exposed(m.recent,[row])
      button.setAttribute('aria-expanded','true')
      area.hidden=false
      if (area.getBoundingClientRect().bottom>innerHeight) area.parentElement.scrollIntoView({block:'nearest'})
    }
    recording=playRecording(track,end)
    if (!recording) {
      message.textContent='소리를 켤 수 없어요. 두 날짜의 순위를 비교해 보세요.'
      return
    }
    message.textContent=''
    control=button
    label=button.innerHTML
    button.querySelector('svg').outerHTML=icon('stop')
    button.setAttribute('aria-pressed','true')
    if (again) button.querySelector('strong').lastChild.textContent='두 박 멈추기'
    const cells=again ? area.querySelectorAll('[data-take]') : button.closest('tr').querySelectorAll('td')
    let last
    const step=()=>{
      if(!recording)return
      const cell=cells[slotAt(track.events,recording.elapsed())]
      if(last!==cell){
        last?.classList.remove('tp-now')
        cell?.classList.add('tp-now')
        last=cell
      }
      raf=requestAnimationFrame(step)
    }
    step()
  }
  function reversed(button) {
    const {example}=orderSplit(m.stats,m.depth)
    if (!example) return
    const track=recordTape([example.left,example.right],m.depth,{beat:1})
    const alert=find('.tp-order-alert')
    recording=playRecording(track,end)
    if (!recording) {
      alert.textContent='소리를 켤 수 없어요. 위의 두 답에서 순서를 비교해 보세요.'
      return
    }
    alert.textContent=''
    control=button
    label=button.innerHTML
    control.innerHTML=icon('stop')+'두 박 멈추기'
    control.setAttribute('aria-pressed','true')
    const cells=root.querySelectorAll('.tp-order li')
    let last
    const step=()=>{
      if (!recording) return
      const cell=cells[slotAt(track.events,recording.elapsed())]
      if (cell!==last) {
        last?.classList.remove('tp-now')
        cell?.classList.add('tp-now')
        last=cell
      }
      raf=requestAnimationFrame(step)
    }
    step()
  }
  function play(button) {
    const local=button.dataset.tp==='slow'
    const same=button===control
    stop()
    if (same) return
    if (button.dataset.tp==='reverse') return reversed(button)
    if (button.dataset.tp==='difference' || button.dataset.tp==='again') return difference(button)
    const week=local && button.dataset.date
    const rows=m.stats.samples.filter(s=>!week || week===s.week)
    const track=recordTape(rows,m.depth)
    warn('',local)
    if (!track.samples.some(x=>x)) {
      action('silent_range')
      warn('이 범위에 두 앱이 모두 없어 무음이에요. 다른 순위나 날짜를 골라 보세요.',local)
      return
    }
    if (button.dataset.tp==='save') {
      const a=document.createElement('a')
      a.href=URL.createObjectURL(new Blob([encodeWav(track)],{type:'audio/wav'}))
      const period=m.side.weekly?'week-'+m.side.last:'album-'+m.side.first+'_'+m.side.last
      a.download='juljulpang-'+period+'-'+m.pair.join('')+'-'+m.depth+'.wav'
      root.append(a)
      a.click()
      reached('wav')
      a.remove()
      setTimeout(()=>URL.revokeObjectURL(a.href),30000)
      return
    }
    recording=playRecording(track,end)
    if (!recording) {
      warn(local?'소리를 켤 수 없어요. 표에서 순위를 볼 수 있어요.':
        '소리를 켤 수 없어요. 결과에서 WAV로 저장해서 들어보세요.',local)
      return
    }
    control=button
    label=button.innerHTML
    control.innerHTML=icon('stop')+'소리 멈추기'
    control.setAttribute('aria-pressed','true')
    const scope=local?find('[data-week-pick="'+week+'"]'):root
    const cells=Array.from(scope.querySelectorAll(local?'i':'.tp-cells i'))
    const list=Array.from(root.querySelectorAll('.tp-values tbody tr'))
    const day=find('[data-week-pick][aria-pressed=true]')?.dataset.weekPick
    const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
    const period=find('.tp-how')
    let display
    if (period && !local) {
      display=document.createElement('span')
      display.className='tp-running'
      display.setAttribute('aria-hidden','true')
      display.innerHTML='<b></b><progress max="'+track.duration+'"></progress>'
      period.append(display)
    }
    const groups=new Map()
    for (const row of rows) {
      if (!groups.has(row.week)) groups.set(row.week,{count:0,n:0})
      const group=groups.get(row.week)
      group.n++
      if (row.meet && row.meet<=m.depth) group.count++
    }
    let last,prior,stamp=''
    const step=()=>{
      if (!recording) return
      const t=recording.elapsed()
      const i=slotAt(track.events,t)
      const entry=track.events[i]
      const active=reduced?cells[i]?.parentNode:cells[i]
      if (last!==active) {
        last?.classList.remove('tp-now')
        active?.classList.add('tp-now')
        last=active
      }
      if (!reduced && (local || m.side.weekly)) {
        const row=entry && entry.week===day?list[entry.slot]:null
        if (prior!==row) {
          prior?.classList.remove('tp-now')
          row?.classList.add('tp-now')
          prior=row
        }
      }
      if (display) {
        if (entry && stamp!==entry.week) {
          stamp=entry.week
          const {count,n}=groups.get(stamp)
          display.firstElementChild.textContent=stamp.slice(5).replace('-','.')+' 측정 / '+n+'개 중 '+count+'개 함께'
        }
        display.lastElementChild.value=reduced?Math.floor(t):t
      }
      raf=requestAnimationFrame(step)
    }
    step()
  }
  return {play,stop}
}
