import {recordChoice} from './storage.mjs'

// Keep the first tap visible during a slow storage check. The topic tabs stay
// usable. A pending choice cannot be applied after its board is detached.
export async function answerOnce(button,apply,choice) {
  const board=button.closest('.tp-front,.out-play,.bt-round,.sc-turn')
  if (!board || board.inert) return
  const page=document.documentElement
  const queued=page.dataset.tape==='answering'
  board.inert=true
  board.setAttribute('aria-busy','true')
  button.dataset.answering=''
  const ready=()=>{
    if (!button.hasAttribute('data-answering')) return
    delete button.dataset.answering
    board.inert=false
    board.removeAttribute('aria-busy')
    if (queued && board.isConnected && page.dataset.tape==='answering') page.dataset.tape='play'
  }
  try {
    await recordChoice(button,()=>{
      ready()
      apply()
    },choice)
  } finally {ready()}
}

// The full message stays below the board. Add a shortcut next to the hint
// when the next measurement is late or unavailable.
export function updateLink(root) {
  root.querySelector('.tp-status')?.remove()
  const note=root.querySelector('#refresh-note')
  const clue=root.querySelector('.tp-front>.tp-ref>.tp-clue,.out-play .out-help>.tp-clue')
  if (!note || !clue) return
  const jump=document.createElement('button')
  jump.className='tp-status'
  jump.type='button'
  jump.textContent=note.dataset.short
  jump.setAttribute('aria-controls',note.id)
  jump.onclick=event=>{
    event.stopPropagation()
    note.tabIndex=-1
    note.focus({preventScroll:true})
    note.scrollIntoView({block:'center'})
  }
  clue.after(jump)
}
