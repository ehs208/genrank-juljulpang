import {digest} from './digest.mjs'
import {catalog,topics} from '../../public/lib/catalog.mjs'

// The API supplies only an entity slug. The origin and path never come from a user.
export function entityPage(slug) {
  return typeof slug==='string' && /^[a-z0-9가-힣][a-z0-9가-힣-]{0,119}$/u.test(slug) &&
    !slug.includes('--') ? 'https://www.genrank.com/ko-kr/e/'+encodeURIComponent(slug) : null
}

export function entityLinks(question,entities) {
  const topic=topics.find(key=>catalog[key]===question?.slug)
  if (!topic || !Array.isArray(entities)) return {}
  const ids=new Map()
  for (const {stops} of [...question.lines,...(question.extra||[])]) {
    for (const item of stops) ids.set(item.id,item.name)
  }
  const links=new Map()
  for (const row of entities) {
    if (!row?.id || ids.get(row.id)!==row.name || !entityPage(row.slug)) continue
    const key=digest(JSON.stringify([question.slug,row.id])).slice(0,12)
    links.set(key,links.has(key) && links.get(key)!==row.slug ? null : row.slug)
  }
  return {[topic]:Object.fromEntries([...links].filter(([,slug])=>slug))}
}
