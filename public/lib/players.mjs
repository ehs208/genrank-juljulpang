import { trackName, searches } from './duet.mjs'

// These are destinations, never a source of recommendations. No URL, title
// or query comes from a provider until the player explicitly follows a link.
const providers=new Map([
  ['melon',t=>searches(t)[0]],
  ['멜론',t=>searches(t)[0]],
  ['youtube music',t=>searches(t)[1]],
  ['유튜브 뮤직',t=>searches(t)[1]],
  ['spotify',t=>({label:'Spotify',href:'https://open.spotify.com/search/'+encodeURIComponent(t)})],
  ['flo',t=>({label:'FLO',href:'https://www.music-flo.com/search/all?'+new URLSearchParams({keyword:t})})],
  ['지니뮤직',t=>({label:'지니',href:'https://www.genie.co.kr/search/searchMain?'+new URLSearchParams({query:t})})],
  ['네이버 바이브',t=>({label:'바이브',href:'https://vibe.naver.com/search?'+new URLSearchParams({query:t})})]
])

export function findSong(provider,raw) {
  const title=trackName(raw)
  if (!title || /^\.{1,2}$/.test(title) || typeof provider!=='string') return null
  if (provider==='YouTube Music') return {label:'유튜브 뮤직',href:'https://music.youtube.com/search?'+new URLSearchParams({q:title})}
  return providers.get(provider.toLowerCase())?.(title) ?? null
}

export function destinations(question,raw) {
  const title=trackName(raw)
  if (!title || /^\.{1,2}$/.test(title) || question?.topic!=='music') return []
  const links=new Map()
  for(const {lane,stops} of question.answers||question.lines) {
    for (const item of stops) {
      if (![1,2,3].includes(item.rank)) continue
      const search=providers.get(item.name.trim().toLowerCase())
      if (!search) continue
      const {label,href}=search(title)
      if (!links.has(label) || links.get(label).rank>item.rank) {
        links.set(label,{item,lane,rank:item.rank,label,href})
      }
    }
  }
  return [...links.values()].sort((a,b)=>a.rank-b.rank)
}
