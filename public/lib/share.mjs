import { candy, ears, hull, letters } from './art.mjs'
import { checkRun } from './storage.mjs'
import { STAGES } from './levels.mjs'

export const fmt = n => n.toLocaleString('ko-KR')
export const version = 'p3'
export const courseHash = (ref, seed) => '#' + version + '/' + ref + '/' + seed
// Keep the originating comparison in the launch fragment only. A friend
// receives the same course and taps without the player's personal choices.
function openerIds(level) {
  return [...new Set(level.rows.flatMap(row=>row.stops.map(item=>item.id)))]
}

export function pairMarker(level, pair) {
  const names = openerIds(level)
  const slots = pair.map(id=>names.indexOf(id))
  if (slots.length!==2 || slots[0]===slots[1] || slots.some(i=>i<0 || i>15)) return ''
  return slots.map(i=>i.toString(16)).join('')
}

export function markedPair(level, marker) {
  if (!/^[0-9a-f]{2}$/.test(marker) || marker[0]===marker[1]) return null
  const names = openerIds(level)
  const pair = [...marker].map(n=>names[parseInt(n,16)])
  return pair.every(Boolean) ? pair : null
}

export function parseLink(hash) {
  if (!hash) return { ref: '', seed: 0, rival: '' }
  const local = /^#p3\/([0-9a-f]{20})\/(m[1-9]\d{0,2}|s[0-7][0-9a-f]{8})~([0-9a-f]{2})$/.exec(hash)
  if (local) return { ref:local[1], seed:local[2], marker:local[3], rival:'' }
  const result = /^#p3\/([0-9a-f]{20})\/(0|[1-9]\d{0,4}|m[1-9]\d{0,2}|s[0-7][0-9a-f]{8})(?:\/([0-3.]{7,119}~[01]{7}))?$/.exec(hash)
  if (!result) return null
  return { ref: result[1], seed: /^[ms]/.test(result[2]) ? result[2] : +result[2], rival: result[3] || '' }
}

// A challenge carries the actual taps, not a claimed score or a name.
export function challengeUrl(base, board, seed, game) {
  const url = new URL(base)
  url.search = ''
  url.hash = courseHash(board.reference,seed) + '/' + game.paths.map(p => p.join('')).join('.') +
    '~' + game.help.map(Number).join('')
  return url.href
}
export function readChallenge(payload, levels) {
  if (!payload || !/^[0-3.]{7,119}~[01]{7}$/.test(payload)) return null
  const [text,used] = payload.split('~')
  return checkRun(levels, {
    index: STAGES, paths: text.split('.').map(p => Array.from(p, Number)),
    help: Array.from(used, c => c === '1')
  }, true)
}

export async function offerShare(url, game, fact, week) {
  const text = '줄줄팡! ' + (game.help.includes(true) ? '힌트 사용, ' : '') +
    fmt(game.done.score) + '점. 난 ' + game.done.moves + '번에 다 터뜨렸어. 너는 몇 번?' +
    (fact ? '\n' + fact.summary + '\n' + fact.text : '') +
    '\n측정 주 '+week+' / 출처: GenRank.com'
  try {
    if (navigator.share) {
      await navigator.share({ title:'줄줄팡!', text, url })
      return 'shared'
    }
  } catch (e) { if (e.name === 'AbortError') return 'cancelled' }
  try {
    await navigator.clipboard.writeText(text + '\n' + url)
    return 'copied'
  } catch { return 'manual' }
}

function mascot(ctx, k, x, y, width, angle) {
  const [shine,body,base,rim,outline] = candy[k]
  ctx.save()
  ctx.translate(x,y)
  ctx.rotate(angle)
  ctx.scale(width/128,width/128)
  ctx.translate(-64,-50)
  const path = (d,fill,stroke = '',line = 3) => {
    const obj = new Path2D(d)
    if (fill) { ctx.fillStyle = fill; ctx.fill(obj) }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = line; ctx.stroke(obj) }
  }
  const oval = (x,y,w,h,color) => {
    ctx.fillStyle=color
    ctx.beginPath()
    ctx.ellipse(x,y,w,h,0,0,Math.PI*2)
    ctx.fill()
  }
  const fill = ctx.createLinearGradient(0,12,0,96)
  for (const [t,color] of [[0,shine],[.35,body],[.7,body],[1,base]]) fill.addColorStop(t,color)
  path(ears[k],body,outline)
  ctx.translate(0,3)
  path(hull,rim,outline)
  ctx.translate(0,-3)
  path(hull,fill,outline)
  path('M15 39Q18 24 39 24L74 23','','#ffffffc7',5)
  path('M13 62Q14 85 35 83H94Q114 82 115 64Q111 76 90 76H36Q18 76 13 62',shine)
  const ink = '#3b2945'
  for (const x of [43,85]) {
    if (k % 2) path('M'+(x-6)+' 52q6-13 12 0','',ink,4)
    else oval(x,49,4.3,6,ink)
    oval(x<64?30:98,58,7,4,'#ef487070')
  }
  path('M54 53Q64 58 74 53C73 69 55 69 54 53Z',ink)
  oval(64,62,5,2.5,'#ff8299')
  ctx.restore()
}

// Draw locally. A record never embeds the page URL, a browser ID or a network image.
export function resultCard(board, game, highlight, seed, fact) {
  const canvas = document.createElement('canvas')
  canvas.width=1080
  canvas.height=1350
  const ctx = canvas.getContext('2d')
  if (!ctx || typeof Path2D !== 'function') return null
  ctx.scale(2,2)
  ctx.lineJoin=ctx.lineCap='round'
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  const ink='#422b48', coral='#c72e50'
  function write(text,y,px,color=ink,x=270,width=424) {
    ctx.font='900 '+px+'px "Apple SD Gothic Neo", "Malgun Gothic", system-ui, sans-serif'
    ctx.fillStyle=color
    ctx.fillText(text,x,y,width)
  }
  function plate(x,y,w,h,r,fill,outline='') {
    ctx.beginPath()
    ctx.roundRect(x,y,w,h,r)
    ctx.fillStyle=fill
    ctx.fill()
    if (outline) {
      ctx.strokeStyle=outline
      ctx.lineWidth=4
      ctx.stroke()
    }
  }
  const bg=ctx.createLinearGradient(20,0,490,675)
  bg.addColorStop(0,'#88eee3')
  bg.addColorStop(1,'#54cbbb')
  ctx.fillStyle=bg
  ctx.fillRect(0,0,540,675)
  for (let y=10;y<675;y+=24) for (let x=10;x<540;x+=24) {
    plate(x,y,3,3,1.5,'#ffffff55')
  }
  for (const [c,w,dy] of [[ink,19,4],[ink,19,0],['#bb415b',9,3],['',8,0]]) {
    letters.forEach(([d,x,y,r,cx,cy],i)=>{
      ctx.save()
      ctx.translate(144+x+cx,17+y+cy+dy)
      ctx.rotate(Math.PI*r/180)
      ctx.translate(-cx,-cy)
      ctx.strokeStyle=c || (i<2 ? '#fff8de' : '#ffe144')
      ctx.lineWidth=w+(i===3 ? 4 : 0)
      ctx.stroke(new Path2D(d))
      ctx.restore()
    })
  }
  plate(24,132,492,477,46,'#ca7049',ink)
  plate(24,122,492,477,46,'#ffcb50',ink)
  plate(39,137,462,446,34,'#fff8df')
  mascot(ctx,0,92,126,112,-.22)
  mascot(ctx,2,448,126,112,.23)
  const { score, moves, records, perfect, links }=game.done
  const course = String(seed).startsWith('s') ? '추천 구간 맞춤판' : typeof seed==='string' ? '맞춤 코스 '+seed.slice(1) : seed ? '새 조합 '+seed : '기본 코스'
  write(course+' / '+(game.help.includes(true)?'힌트 사용':'힌트 없이'),174,18)
  write(fmt(score)+'점',237,72,coral)
  write('목표 달성 '+perfect+'판  /  번개 '+links+'번',294,21)
  plate(57,326,426,116,22,'#ffebb6')
  records.forEach(({path},i)=>{
    const x=90+i*60
    mascot(ctx,i,x,370,52,(i%2 ? .12 : -.1))
    write(path.length+'번',411,18,ink,x,56)
  })
  if (fact) {
    plate(57,454,426,65,18,'#ccf5df')
    write(fact.summary,472,16,'#285b5c',270,392)
    write(fact.text,498,20,'#12494a',270,399)
  } else write(highlight,482,20,'#73505e')
  write('난 '+moves+'번! 넌 몇 번?',551,37)
  write('측정 주 '+board.week.replaceAll('-','.')+'   /   출처: GenRank.com',646,18)
  canvas.className='result-card'
  canvas.setAttribute('role','img')
  canvas.setAttribute('aria-label','줄줄팡! '+fmt(score)+'점, '+moves+'번, '+(fact ? fact.summary+', '+fact.text : highlight))
  return canvas
}
