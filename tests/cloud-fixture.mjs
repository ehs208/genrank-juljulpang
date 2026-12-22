import assert from 'node:assert/strict'
import { DAY, SLUGS, sunday } from '../server/source/edition.mjs'
export { now, current, prior, token, meta, replies }

const now=Date.parse('2026-12-28T09:00:00+09:00')
const current=sunday(now),prior=sunday(now-7*DAY)
const token=['grk','cloud','synthetic'].join('_')
const meta={api_version:'v2',language:'ko',scope:'national',region_id:null}
const orders=['123456','214356','512346','215436','125436','236541']
const models=orders.map((_,i)=>({model_id:'sample/'+i,name:'서비스 '+i}))
const entities=Array.from({length:6},(_,i)=>({
  id:'00000000-0000-4000-8000-'+String(i+1).padStart(12,'0'),name:'항목 '+(i+1)
}))

function replies({calls=[],overrides,week=current}={}) {
  return async (url,init)=>{
    const u=new URL(url)
    assert.equal(u.origin,'https://www.genrank.com')
    if ('redirect' in init) assert.equal(init.redirect,'error')
    assert.equal(init.headers.Authorization,'Bearer '+token)
    const slug=u.pathname.split('/')[4]
    calls.push(slug||'runs')
    const override=overrides?.(slug)
    if (override) return override
    if (!slug) return Response.json({meta,runs:[{...meta,week_start:week,status:'completed'}]})
    const responses=models.map(({model_id},i)=>({
      model_id,status:'ok',search_location:null,week_start:week,citations:[],raw_answer:'DO_NOT_STORE',
      entities:Array.from(orders[i],(id,n)=>({id:entities[+id-1].id,rank:n+1,role:'answer'}))
    }))
    return Response.json({meta:{...meta,week_start:week,methodology_version:'7.1'},
      week_start:week,methodology_version:'7.1',models,entities,responses,
      question:{slug,text:'가상 질문 '+SLUGS.indexOf(slug)+'에 대한 답은?',status:'active',region_id:null}})
  }
}
