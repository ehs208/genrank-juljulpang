// This script can still run when one of the game module downloads fails.
{
  const entry=document.querySelector('script[type="module"]')
  const status=document.querySelector('.board-loading, #loading')
  const saved=Array.from(status.childNodes)
  if (location.hash && !/^#(?:apps|tape)\//.test(location.hash)) delete document.documentElement.dataset.tape
  const deck=document.getElementById('tape')
  // The static controls describe just the opening pair. Never answer a
  // different pair, a song or an archived tape with that pending choice.
  if (deck && (!deck.dataset.music || location.hash && location.hash!=='#apps/01')) deck.inert=true
  const timer=setTimeout(()=>retry('게임을 여는 데 시간이 걸려요.'),8000)
  const failed=()=>retry('게임을 불러오지 못했어요.')
  function retry(reason) {
    delete document.documentElement.dataset.tape
    clearTimeout(timer)
    const message=document.createElement('span')
    message.textContent=reason
    const button=document.createElement('button')
    button.type='button'
    button.className='primary'
    button.textContent='게임 다시 열기'
    button.onclick=()=>location.reload()
    message.append(button)
    status.classList.add('boot-retry')
    status.replaceChildren(message)
  }
  entry.addEventListener('error',failed)
  document.addEventListener('game-ready',()=>{
    clearTimeout(timer)
    entry.removeEventListener('error',failed)
    if (status.classList.contains('boot-retry')) {
      status.classList.remove('boot-retry')
      status.replaceChildren(...saved)
    }
  },{once:true})
}
