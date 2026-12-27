import {digest} from './digest.mjs'
import {catalog,topics,entityPage} from '../../public/lib/catalog.mjs'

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
