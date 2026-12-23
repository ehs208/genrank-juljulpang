import assert from 'node:assert/strict'
import test from 'node:test'
import { destinations } from '../public/lib/players.mjs'

const song='달빛 & #2 / 내 노래?'
const row=(lane,...names)=>({lane,stops:names.map((name,i)=>({id:name,name,rank:i+1}))})
const sample={topic:'music',lines:[
  row(2,'Melon','지니뮤직','FLO'),
  row(1,'Melon','네이버 바이브','지니뮤직'),
  row(0,'YouTube Music','Spotify','Melon')
]}
test('a track has exactly the search destinations supported by measured recommendations',()=>{
  const links=destinations(sample,song)
  assert.equal(links.length,6)
  assert.deepEqual(links.map(x=>x.item.name),['Melon','YouTube Music','지니뮤직','네이버 바이브','Spotify','FLO'])
  assert.deepEqual(links.map(x=>x.rank),[1,1,2,2,2,3])
  assert.deepEqual(links.map(x=>x.lane),[2,0,2,1,0,2])
  assert.equal(links[1].label,'YouTube')
  const parsed=links.map(x=>new URL(x.href))
  assert.deepEqual(parsed.map(x=>x.hostname),['www.melon.com','www.youtube.com','www.genie.co.kr','vibe.naver.com','open.spotify.com','www.music-flo.com'])
  for(const u of parsed) {
    assert.equal(u.protocol,'https:')
    assert.equal(u.hash,'')
    assert.equal(u.hostname==='open.spotify.com'?decodeURIComponent(u.pathname.slice('/search/'.length)):[...u.searchParams.values()][0],song)
  }
})
test('only explicit names and ranks are eligible for music searches',()=>{
  const q={topic:'music',lines:[row(2,'https://fake.example','Melon Plus','Unknown','FLO'),row(1,'Spotify','B','C')]}
  assert.deepEqual(destinations(q,song).map(x=>x.label),['Spotify'])
  assert.deepEqual(destinations({...q,topic:'movie'},song),[])
  assert.deepEqual(destinations(null,song),[])
  assert.deepEqual(destinations(q,' '),[])
  assert.deepEqual(destinations(q,'text\nsecond'),[])
  assert.deepEqual(destinations(q,'..'),[])
  const missing=structuredClone(sample)
  missing.lines[0].stops[2].rank=4
  assert.ok(!destinations(missing,song).some(x=>x.label==='FLO'))
})
