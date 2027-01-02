import test from 'node:test'
import assert from 'node:assert/strict'
import {deflateSync,inflateSync} from 'node:zlib'
import {sample} from '../public/lib/coffeesample.mjs'
import {coffeeWeek,meetingPage} from '../public/lib/meet.mjs'
import {breakFor,chainName,homeBreak,initialBreak,outAndBack,placeName} from '../public/lib/roundtrip.mjs'
import {replyBoard,replyHash} from '../public/lib/replytime.mjs'
import {coffeeLines,drawCard} from '../server/cloud/card.mjs'
import {writeLabel} from '../server/cloud/lettering.mjs'

const home={kind:'home',path:''}
const question={kind:'question',path:'question/cafe/',question:sample.questions[0]}
const category={kind:'category',path:'category/food/'}
const data=coffeeWeek(sample)
const brand=b=>({...question,kind:'brand',path:'brand/cafe/'+b.id+'/',item:b})
const labels=page=>coffeeLines(page.meeting).map(line=>line.text)

test('공개 예시는 주문 구간과 답장 기한을 구별하고 개인 링크의 시각과 조건을 받지 않는다',()=>{
  const p=homeBreak()
  const {options}=replyBoard(data,p)
  const page=meetingPage(sample,home)
  assert.equal(page.title,'커피 사 오려면 언제 나갈까? | 행선지')
  assert.match(page.description,/경복궁역 약속까지 12분.*1번 컴포즈커피 1분 안에 답장.*4번 빽다방 5분 안에 답장/)
  assert.match(page.description,/1번 메가커피 3분까지 출발.*출구 간 이동 제외/)
  assert.match(page.description,/주문 4분까지 컴포즈커피, 5~6분은 메가커피/)
  assert.deepEqual(labels(page).slice(0,4),['약속 전 커피','주문 몇 분까지?','경복궁역 약속까지 12분','1번 출구에서 왕복'])
  assert.deepEqual(labels(page).slice(4),['컴포즈커피','1~4분','메가커피','5~6분','친구 답장은 바로 올 때'])
  const fallback=structuredClone(page)
  fallback.meeting.orders=[]
  assert.ok(labels(fallback).includes('1번 메가커피 3분까지 출발'))
  assert.deepEqual(page.meeting.options,options.map(o=>({
    name:chainName(o.brand.name),exit:o.exit,need:o.need,wait:p.minutes-o.need
  })))
  assert.deepEqual(labels(fallback).slice(4),['1번 컴포즈커피','1분','안에 답장','4번 빽다방','5분','안에 답장','출구 간 이동 제외'])
  const plan={...p,minutes:34}
  const hash=replyHash(data,plan,1798701234567)
  assert.ok(hash)
  assert.deepEqual(meetingPage(sample,{...home,plan,hash,start:1798701234567,store:options[1].store}),page)
  assert.doesNotMatch(JSON.stringify(page),/1798701234567|#trip|34분/)
})

test('주간 추천 하나가 빠지면 사라진 선택지의 기한을 설명과 그림에 쓰지 않는다',()=>{
  const board=structuredClone(sample)
  board.questions[0].lines=board.questions[0].lines.filter(l=>l.lane!==4)
  board.week='2026-12-20'
  assert.equal(outAndBack(coffeeWeek(board),initialBreak()).closest.fits,false)
  assert.equal(meetingPage(board,home).meeting.options.length,2)
  const late=meetingPage(board,question)
  assert.match(late.description,/안에 다녀올 추천 카페가 없어요.*2026-12-20/)
  assert.ok(labels(late).includes('10분이면 3분 부족'))
  assert.doesNotMatch([late.description,...labels(late)].join(' '),/더리터|안에 답장|2026-12-27/)
  for (const line of board.questions[0].lines) {
    line.stops=line.stops.filter(o=>!['컴포즈커피','메가커피','빽다방'].includes(o.name))
  }
  const page=meetingPage(board,home)
  assert.deepEqual(page.meeting.options,[])
  assert.match(page.description,/경로가 없어요.*2026-12-20/)
  assert.ok(labels(page).some(l=>l.includes('경로 미확인')))
  assert.doesNotMatch([page.description,...labels(page)].join(' '),/컴포즈커피|빽다방|안에 답장|2026-12-27/)
})

// Compare displayed pixels, independently of titles in PNG text chunks or URLs.
// Empty captions exercise new weekly labels absent from the exported set.
const blank=deflateSync(Buffer.alloc(1201*630)).toString('base64')
const sheet={captions:{},metro:blank,cafes:blank,shops:blank,palette:Buffer.alloc(768).toString('base64')}
function pixels(page,week=sample.week) {
  const png=drawCard(sheet,page,week)
  const idat=png.indexOf('IDAT')
  return inflateSync(png.subarray(idat+4,idat+4+png.readUInt32BE(idat-4)))
}

test('홈, 카페 질문, 먹거리와 커피, 각 브랜드의 제목과 설명과 그림이 구별된다',()=>{
  const pages=[home,question,category,...data.brands.map(brand)].map(row=>meetingPage(sample,row))
  for (const key of ['title','description']) assert.equal(new Set(pages.map(p=>p[key])).size,pages.length)
  assert.ok(pages[1].title.includes(data.question))
  assert.ok(pages[1].description.includes('AI 답변 '+data.rows.length+'개'))
  assert.match(pages[2].description,/피자와 라면/)
  const seen=[]
  for (const page of pages) {
    assert.ok(page.description.includes(sample.week))
    for (const {text,x,y,width,size} of coffeeLines(page.meeting)) {
      assert.ok(writeLabel(Buffer.alloc(1201*630),text,x,y,width,size),text)
    }
    const raster=pixels(page)
    assert.equal(raster.length,1201*630)
    assert.ok(!seen.some(other=>raster.equals(other)),page.title)
    seen.push(raster)
    const b=data.brands.find(b=>b.id===page.meeting.focus)
    if (!b) continue
    assert.ok(page.title.includes(b.name))
    assert.ok(page.description.includes('최고 '+b.ranks[0].rank+'위'))
    const p=breakFor(data,b.id),{pick}=outAndBack(data,p,b.id)
    if (pick) {
      assert.ok(page.description.includes(placeName(p)))
      assert.ok(page.description.includes('왕복 '+pick.need+'분'))
    } else {
      assert.match(page.description,/지점 경로가 없어요/)
      assert.doesNotMatch(page.description,/왕복 [0-9]|당산역/)
    }
  }
  const changed=structuredClone(pages[0])
  changed.meeting.orders[1].until--
  assert.notDeepEqual(pixels(changed),seen[0])
  assert.notDeepEqual(pixels(pages[0],'2026-12-20'),seen[0])
})
