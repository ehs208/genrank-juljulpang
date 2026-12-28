import { count, eligible, requestStep, stepFrom } from './usage.mjs'
import { siteHeaders } from '../headers.mjs'
import { render, sitemap, playDocument, songCover } from '../site/html.mjs'
import { collectionStart, read, refresh, targetWeek } from './weekly.mjs'
import { directory, routePage, artKey } from './routes.mjs'
import { drawCard } from './card.mjs'

const html='text/html; charset=utf-8'
const toAsset=/^(?:style\.css|tape\.css|trip\.css|jua\.(?:woff2|txt)|icon\.svg|app\.mjs|lib\/[a-z]+\.mjs|robots\.txt|encore\/\d{4}-\d\d-\d\d\.json)$/
const route=/^(?:(?:(?:category|question)\/[a-z]+|brand\/[a-z]+\/[a-f0-9]{12})(?:\/(?:index\.html)?)?|index\.html)?$/
const data=/^data\/(current|[a-f0-9]{20})\.json$/
const image=/^og\/([a-f0-9]{20})-([a-z0-9-]+)\.png$/

export function pages({site,template,baseline,sheet,usage=false,now=Date.now,fetchImpl=fetch}) {
  return {async fetch(request,env,ctx) {
    const {pathname,search}=new URL(request.url)
    const track=usage && eligible(request,site)
    if (pathname==='/usage') {
      const step=track && !search && stepFrom(request)
      if (step) count(env.EDITION,ctx,now(),...step)
      return new Response(null,{status:request.method==='POST'?204:404,
        headers:{...siteHeaders,'Cache-Control':'no-store'}})
    }
    const res=await serve(request,env,ctx)
    if (track) count(env.EDITION,ctx,now(),requestStep(pathname,request.method,res.status))
    return res
  }}
  async function serve(request,env,ctx) {
    const url=new URL(request.url)
    const name=url.pathname.slice(1)
    const head=request.method==='HEAD'
    const respond=(body,type=html,status=200,cache='no-store')=>new Response(head?null:body,
      {status,headers:{...siteHeaders,'Content-Type':type,'Cache-Control':cache}})
    const missing=()=>respond('<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>닫힌 판 | 줄줄팡!</title><main><h1>이 판은 닫혔어요</h1><p>측정된 이름과 질문이 바뀔 수 있어요.</p><a href="/">기본판 열기</a></main></html>',html,404)
    if (request.method!=='GET' && !head) return respond('GET or HEAD only','text/plain',405)
    if (toAsset.test(name) || name===songCover) return env.ASSETS.fetch(request)
    const file=data.exec(name),card=image.exec(name)
    if (!file && !card && name!=='sitemap.xml' && !route.test(name)) return missing()
    const path=name.replace(/index\.html$/,'').replace(/([^/])$/,'$1/')
    if (route.test(name) && path!==name) return Response.redirect(site+path+url.search,308)

    const play=name==='' && url.searchParams.has('play')
    const renderEntry=markup=>play?playDocument(markup):markup
    let state
    try { state=await read(env.EDITION) }
    catch {
      // Do not expose exception details, account information or upstream responses.
      console.warn(JSON.stringify({event:'publication-unavailable'}))
      const copy=await env.ASSETS.fetch(request)
      if (!copy.ok || head || card || name==='sitemap.xml') return copy
      if (file) {
        const fallback=await copy.json().catch(()=>null)
        if (!fallback || (file[1]!=='current' && file[1]!==fallback.reference)) return missing()
        return respond(JSON.stringify({...fallback,update:{state:'backup'}}),'application/json; charset=utf-8')
      }
      // Keep a dated board usable even when client scripts cannot run.
      const alert='<noscript><p class="noscript">최신 판을 확인할 수 없어 저장해 둔 예비판을 열었어요.</p></noscript>'
      const source=renderEntry(await copy.text())
      return respond(source.replace(/<body(?:\s[^>]*)?>/,tag=>tag+alert))
    }
    const {current,previous}=state
    const time=now()
    const late=current.week<targetWeek(time)
    const opens=collectionStart(time)
    if (!head && !card && env.GENRANK_API_KEY && state.retry<=time && time>=opens && late) {
      ctx.waitUntil(refresh({db:env.EDITION,key:env.GENRANK_API_KEY,now,fetchImpl})
        .then(result=>console.log(JSON.stringify({event:'weekly-edition',result})))
        .catch(()=>console.warn(JSON.stringify({event:'weekly-edition',result:'unavailable'}))))
    }
    if (file) {
      const row=file[1]==='current'||file[1]===current.reference ? current :
        file[1]===previous?.reference ? previous : undefined
      if (!row) return missing()
      // A sheet can open between the HTML request and publication. Finish the
      // displayed game intact and offer a new tab for the newer measurement.
      let update
      if (row===previous) update={state:'ready'}
      else if (late) {
        if (!env.GENRANK_API_KEY) update={state:'failed'}
        else if (time<opens && state.retry<=opens) update={state:'waiting',retryAt:opens}
        else if (state.retry<=time || state.checking) update={state:'checking'}
        else update={state:state.notice,retryAt:state.retry}
      }
      return respond(JSON.stringify(update?{...row,update}:row),'application/json; charset=utf-8')
    }
    // Use the prerendered machine whenever the release matches the data.
    if (current.reference===baseline || (card && card[1]===baseline)) {
      const asset=await env.ASSETS.fetch(request)
      if (!play || !asset.ok) return asset
      return respond(head?null:renderEntry(await asset.text()))
    }
    if (card) {
      const board=card[1]===current.reference ? current : card[1]===previous?.reference ? previous : undefined
      if (!board) return missing()
      const row=directory(board).find(item=>artKey(item.path)===card[2])
      if (!row) return missing()
      const png=drawCard(sheet,routePage(board,row,board===current?state.opener:null,board===current?previous:null),board.week)
      return respond(png,'image/png',200,'public, max-age=604800, immutable')
    }
    const all=directory(current)
    if (name==='sitemap.xml') return respond(sitemap(site,all),'application/xml; charset=utf-8')
    const found=all.find(item=>item.path===path)
    if (!found) return missing()
    const page=routePage(current,found,state.opener,previous)
    return respond(renderEntry(render(template,site,current,page,'',previous)))
  }
}
