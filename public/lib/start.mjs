// This script can still run when one of the game module downloads fails.
{
  const entry=document.querySelector('script[type="module"]')
  const page=document.documentElement
  const trip=page.hasAttribute('data-trip')
  const label=location.hash.startsWith('#trip/meet')?'만날 역 찾기':location.hash.startsWith('#trip/coffee/') || (!location.hash && document.getElementById('meet-data'))?'커피 왕복 시간':'여행 투표'
  const watch=(show,ready)=>{
    const name=trip?label+(label==='커피 왕복 시간'?'을':'를'):'게임을'
    const timer=setTimeout(()=>retry('여는 데 시간이 걸려요.'),8000)
    const failed=()=>retry('불러오지 못했어요.')
    const message=document.createElement('span')
    const text=document.createTextNode('')
    message.append(text)
    const button=document.createElement('button')
    button.type='button'
    button.textContent=trip?label+' 다시 열기':'게임 다시 열기'
    button.onclick=()=>location.reload()
    function retry(reason) {
      clearTimeout(timer)
      text.data=name+' '+reason
      if (!button.isConnected) show(message,button)
    }
    entry.addEventListener('error',failed)
    document.addEventListener('game-ready',()=>{
      clearTimeout(timer)
      entry.removeEventListener('error',failed)
      ready()
    },{once:true})
  }
  function textForMissingInvitation(message) {
    const home=document.createElement('a')
    home.href=page.dataset.site || location.pathname
    home.textContent='처음 화면에서 보기'
    message.append(home)
  }
  if (trip) {
    const status=document.getElementById('trip-loading')
    if (status) {
      const saved=Array.from(status.childNodes)
      watch((message,button)=>{
        status.hidden=false
        status.classList.add('trip-retry')
        if (page.hasAttribute('data-invitation')) {
          textForMissingInvitation(message)
        }
        status.replaceChildren(message,button)
      },()=>{
        status.hidden=true
        status.classList.remove('trip-retry')
        status.replaceChildren(...saved)
      })
    }
  } else {
    const status=document.querySelector('.board-loading, #loading')
    const deck=document.getElementById('tape')
    const banner=document.getElementById('tp-loading')
    const opening=()=>!location.hash || location.hash==='#apps/01'
    if (location.hash && !/^#(?:apps|tape)\//.test(location.hash)) delete page.dataset.tape
    // The printed choices only describe the opening pair.
    if (deck && (!deck.dataset.music || !opening())) deck.inert=true
    let restore
    watch((message,button)=>{
      const keep=deck && banner && opening() && page.dataset.tape==='loading'
      const keys=keep && deck.querySelector('.tp-keys')
      const inert=deck?.inert
      const target=keep?banner:status
      const flag=keep?'tp-retry':'boot-retry'
      const saved=Array.from(target.childNodes)
      if (keep) {
        // Keep the hint and sources readable without accepting a new guess.
        if (keys) keys.inert=true
        deck.inert=false
      } else delete page.dataset.tape
      button.className='primary'
      message.append(button)
      target.classList.add(flag)
      target.replaceChildren(message)
      restore=()=>{
        target.classList.remove(flag)
        target.replaceChildren(...saved)
        if (keys) keys.inert=false
        if (keep) deck.inert=inert
      }
    },()=>restore?.())
  }
}
