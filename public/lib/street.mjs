// The storefront is a time diagram, not a street map. The route detail
// uses north-up walking geometry from the selected exit.
import {esc} from './article.mjs'
export const coffeeMark=`<svg class="cf-mark" viewBox="0 0 40 36" fill="none" aria-hidden="true">
 <path d="M3 11h24v8a12 12 0 0 1-24 0z" fill="#126253"/>
 <path d="M26 13h4.5a5 5 0 0 1 0 10H26M10 5h11" stroke="#126253" stroke-width="4" stroke-linecap="round"/>
 <path d="M2 32h31" stroke="#172e30" stroke-width="3" stroke-linecap="round"/>
 <circle cx="15" cy="19" r="7.2" fill="#fffbef"/><path d="M15 15v4l3 2" stroke="#172e30" stroke-width="2.15" stroke-linecap="round"/>
</svg>`
const person=`<g stroke-linecap="round" stroke-linejoin="round">
 <g data-foot="l"><path d="M-1 -28 -6 -14 -14 -3" stroke="#273f50" stroke-width="8"/>
 <path d="M-16 -5 -10 -2" stroke="#fff8dc" stroke-width="5"/><path d="m-18 -3 10 2" stroke="#20343c" stroke-width="2.5"/></g>
 <g data-foot="r"><path d="M0 -29 10 -18 14 -4" stroke="#182f39" stroke-width="8"/>
 <path d="M13 -4h7" stroke="#fff8dc" stroke-width="5"/><path d="M11 -1h12" stroke="#20343c" stroke-width="2.5"/></g>
 <path d="M-14 -30q-6-4-2-16l8-5 5 21Z" fill="#0d5745"/>
 <path d="M-2 -55q8 0 10 8l4 20-23-1q-1-27 9-27" fill="#d34b21"/>
 <path d="M-2 -60 0 -51" stroke="#cf8c63" stroke-width="7"/>
 <path d="M-5 -64q3-8 14-2l1 5 3 4h-3q0 7-8 4l-6-5Z" fill="#f5b680"/>
 <path d="M8 -65q-7-1-6 4h-3q-2-2-2 3h-4q-6-7-1-12 9-6 17 1Z" fill="#1b3235"/>
 <path d="M-9 -65q1-10 10-9 7 1 8 7l6 1v2Z" fill="#164e56"/>
 <path d="M0 -46 5 -37 17 -40" stroke="#f67536" stroke-width="7"/><path d="m17 -40 3 -1" stroke="#edac74" stroke-width="6"/>
 <g data-drink=""><path d="M16 -49h11l-1 13h-8Z" fill="#fffef7"/><path d="M16 -49h11" stroke="#19373d" stroke-width="3"/><path d="M18 -43h8" stroke="#126253" stroke-width="4"/></g>
</g>`
const tree=(x,y,k)=>`<g transform="translate(${x} ${y}) scale(${k})">
 <path d="M0 1V-70M0-13l15-27M0-30l-13-12" stroke="#284840" stroke-width="5" fill="none"/>
 <path d="M-18-35q-20-11-8-29-5-12 9-24 8-18 28-9 12 8 13 24 14 7 4 26-4 17-25 13z" fill="#73a385"/>
 <path d="M3-99q-15 10-7 29-17 12-5 27 4 8 14 10-31 4-37-12-6-15 2-21 1-20 14-25 6-10 19-8" fill="#2e7963"/>
 <path d="M1-19v-47M0-41l12-10M0-50l-9-10" stroke="#1b5349" stroke-width="3" fill="none"/>
</g>`

function block(x,w,h,shade) {
  const panes=[]
  for(let y=174-h+10;y<153;y+=13) for(let a=x+7;a<x+w-6;a+=10)
    panes.push(`M${a} ${y}h5`)
  return `<path d="M${x} 174v-${h}h${w}v${h}" fill="${shade}"/><path d="${panes.join('')}" stroke="#f5f5df" stroke-width="5" opacity=".61"/>`
}
const skyline=`<path fill="#dfefeb" d="M0 0H720V224H0z"/>
 <circle cx="469" cy="53" r="27" fill="#ffb57a"/>
 <path fill="#fffdf2" d="M34 38q6-10 23-8 13-20 34-4 16-1 21 8 16-1 20 4Zm279 28q4-6 13-6 12-19 29-5 15-2 19 4 20 1 23 7zm146-39q13-11 33-7 8-12 25-4 9 0 14 6l35 5Z"/>
 <path d="M0 150 58 115 79 116 138 77 181 103 203 94 280 133 323 114 366 134 443 97 502 127 542 123 627 66 720 122V186H0Z" fill="#bfd8ce"/>
 <path d="M0 136 110 135 220 106 334 151 474 122 542 135 647 100 720 119V172H0Z" fill="#a5cbbe"/>
 <g fill="#86aaa2"><path d="m184 95 1-28h-5V55h4l3-25 2 25h5v12h-5l2 30Z"/><path d="M186 33V20" stroke="#86aaa2" stroke-width="2"/></g>
 ${[[163,46,64],[210,38,92],[244,42,67],[274,58,48],[334,31,40],[362,47,62],[411,30,41],[460,38,83],[491,40,66],[9,22,56]].map(([x,w,h],i)=>block(x,w,h,i%2?'#c2d9cf':'#accbc1')).join('')}
 <g stroke="#386761" fill="none" stroke-width="2.6" stroke-linecap="round"><path d="M369 32q7 0 11 5 4-6 12-7m-46 19q5 0 8 4 4-5 10-5"/></g>
 <path d="M0 161H720V224H0Z" fill="#e8e2ce"/><path d="M0 189H720" stroke="#cfcaaf" stroke-width="2"/>
 <g stroke="#628a7e" fill="none" stroke-width="4"><path d="M173 161v-21h355v21M204 141v20m62-20v20m61-20v20m62-20v20m62-20v20m63-20v20"/></g>`

// When both choices fit on opposite sides, show the cafe at its suggested exit.
export function twoShops() {
  const shop=(x,wall,trim)=>`<g transform="translate(${x} 0)" stroke="#1e4240" stroke-width="3.5" stroke-linejoin="round">
    <path fill="${wall}" d="M0 66H210V182H0Z"/>
    <path fill="#305858" d="M17 94H74V182H17ZM91 94H194V158H91Z"/>
    <path stroke="#77998d" fill="none" d="M23 146V101H67M98 140V101H188"/>
    <path fill="#ffdd88" d="M35 153H56V159H35ZM110 134H126V148H110ZM159 134H175V148H159Z"/>
    <path d="M140 100V158M92 150H194"/>
    <path fill="#fff2d6" d="M0 64H210L220 96H-10Z"/>
    <path fill="${trim}" stroke="none" d="M2 66H27L20 95H-8ZM53 66H79L76 95H47ZM105 66H131L134 95H105ZM157 66H183L191 95H163Z"/>
    <path d="M-10 96H220" stroke-width="4"/>
    <path fill="#255451" d="M164 181 173 148H201L208 181Z"/>
    <path d="M177 158H194M176 166H189" stroke="#f2dbac"/>
  </g>`
  return `<svg class="cf-street" viewBox="0 0 720 218" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMax meet" aria-hidden="true" focusable="false">
    ${skyline}
    ${tree(251,174,.91)}${tree(461,174,.73)}
    ${shop(25,'#ffdea4','#d6633a')}${shop(485,'#f1edcb','#33856b')}
    <g transform="translate(359 183) scale(1.33)"><ellipse rx="27" ry="3.5" fill="#adc0a8"/>${person}</g>
    <path d="M0 201H720V218H0Z" fill="#47665e"/><path stroke="#e3dfc0" stroke-width="4" stroke-dasharray="38 20" d="M0 211H720"/>
  </svg>`
}

export function street(exit='4',metres=91,mode='ready') {
  const small=String(exit).length>2
  const heading=mode==='heading'
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 218" class="cf-street" data-scene="${mode}" aria-hidden="true" focusable="false">
   ${heading?'':skyline}
   ${tree(235,171,.85)}${tree(486,169,.74)}
   <path d="M5 183H221L189 175H16Zm488 0h192l-25-8H528Z" fill="#b8b99e"/>
   <g stroke="#153b3b" stroke-width="4" stroke-linejoin="round">
    <path d="M17 180V90l33-15 123 2 15 18v85" fill="#7eb5a6"/>
    <path d="M48 180V95H186V180" fill="#18474a"/>
    <path d="M55 99v79h122V99" fill="#568284"/>
    <path d="m54 178 28-47h65l25 47Z" fill="#dde2d0" stroke="none"/>
    <path d="M79 138h71m-76 9h82m-89 11h97m-103 11h107" stroke="#66858a" stroke-width="5"/>
    <path d="M22 182v-49l50 19v30m83 0v-30l44-19v49" fill="#f3f1df"/>
    <path d="M6 94 35 71h145l18 23Z" fill="#f8f3dd"/>
    <path d="M39 79h152v19H39Z" fill="#14634e"/>
    <path d="M22 177v-76" stroke-width="7"/>
    <path d="M84 141v-45m64 45v-45" stroke-width="3"/>
    <path d="M44 156v-50m126 52v-52" stroke-width="7" stroke="#ebdfb7"/>
    <rect x="34" y="28" width="140" height="48" rx="6" fill="#183a3b"/>
    <rect x="41" y="34" width="54" height="36" rx="2" fill="#ffdb66" stroke="none"/>
    <path d="M108 59h12V48h11V38h13M142 38h13v13m0-13-16 17" stroke="#fffdf1" stroke-width="4" fill="none"/>
   </g>
   <text data-exit-sign="" x="68" y="63" font-size="${small?21:30}" font-family="system-ui,sans-serif" font-weight="900" text-anchor="middle" fill="#163438">${esc(exit)}</text>
   <g stroke="#253d39" stroke-linecap="round" stroke-width="4" stroke-linejoin="round">
    <path fill="#ffedc1" d="M522 177V69h168v108Z"/>
    <path fill="#f6c980" d="M688 177V70L722 87v90Z"/>
    <path d="M537 113h53v64h-53zM599 113h75v48h-75Z" fill="#386566"/>
    <path d="M542 138v-20h41m24 17v-15h57" fill="none" stroke="#719591"/>
    <path d="M605 150h60m-25-34v36" fill="none"/>
    <path d="M542 163h33m-26-17v-6" stroke="#ffe3a0"/>
    <path d="M615 139h11v10h-11zM646 139h11v10h-11Z" fill="#ffdd88" stroke-width="2"/>
    <path d="M515 65h181v15H515Z" fill="#ca5125"/>
    <path d="M526 80h159l13 24H512Z" fill="#fff2ce"/>
    <path d="M516 102l12-20h17l-9 20Zm43 0 6-20h15l-1 20Zm40 0V82h16v20Zm39 0-3-20h17l7 20Zm40 0-8-20h13l10 20Z" fill="#e36934" stroke="none"/>
    <path d="M512 104q9 15 19 0 10 15 20 0 10 15 20 0 10 15 20 0 10 15 20 0 10 15 20 0 10 15 20 0 10 15 20 0 15 15 24 0" stroke-width="3.5" fill="#fff5d4"/>
    <path d="M578 34h51v7q0 22-22 22h-7q-22 0-22-22Zm51 5h4q11 0 6 8-2 5-12 5" fill="#fff8e3"/>
    <path d="M596 26c5-6-5-9-1-15m15 15c6-5-4-9 1-15" fill="none" stroke-width="3"/>
    <path d="m657 174 7-34h18l7 34" fill="#b46e3f"/><path d="M658 169l6-29h19l-6 29Z" fill="#225349"/>
    <path d="M668 148h9m-10 5h6" stroke="#fff5d7" stroke-width="2"/>
   </g>
   ${tree(714,181,1.03)}
   <path d="M0 201H720V218H0Z" fill="#47665e"/><path stroke="#e3dfc0" stroke-width="4" stroke-dasharray="38 20" d="M0 211H720"/>
   <g fill="none" stroke="#1a4f44" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M204 178H519m-10-8 10 8-10 8m-295-16-10 8 10 8"/></g>
   <g data-walker="" transform="translate(290 178)"><ellipse cx="0" cy="0" rx="25" ry="4" fill="#2b675e" opacity=".26"/>${person}</g>
   <g transform="translate(359 0)">
    <text x="0" y="88" font-size="31" font-family="system-ui,sans-serif" font-weight="850" letter-spacing="-1" fill="#193d39" text-anchor="middle">${heading?'':metres?'편도 '+Number(metres)+'m':'왕복'}</text>
   </g>
  </svg>`
}

// Both traces end at the same building. Translate the two sets of metre
// offsets to that common point, retain north and use one scale for the pair.
export function twoWays(row,alternative) {
  if (row.store!==alternative?.store) return pathSketch(row)
  const relative=r=>{
    const line=[0,0,...r.shape]
    const points=[]
    for(let i=0;i<line.length;i+=2) points.push([line[i]-line.at(-2),line[i+1]-line.at(-1)])
    return points
  }
  const paths=[relative(row),relative(alternative)]
  const coords=paths.flat()
  const x=coords.map(p=>p[0]),y=coords.map(p=>p[1])
  const x0=Math.min(...x),x1=Math.max(...x),y0=Math.min(...y),y1=Math.max(...y)
  const scale=Math.min(237/(x1-x0||1),151/(y1-y0||1))
  const plot=([east,south])=>[Math.round(164+(east-(x0+x1)/2)*scale),Math.round(98+(south-(y0+y1)/2)*scale)]
  const lines=paths.map(p=>p.map(plot))
  const draw=(path,i)=>`<polyline points="${path.join(' ')}" fill="none" stroke-linejoin="round" stroke="${i?'#1765a3':'#146457'}"
     stroke-width="${i?4:5}" ${i?'stroke-dasharray="6 3"':''}/>`
  const [[u,v]]=lines[0],[[r,s]]=lines[1],[a,b]=plot([0,0])
  return `<svg viewBox="0 0 320 196" aria-hidden="true" class="cf-trace">
    ${lines.map(draw).join('')}
    <circle cx="${u}" cy="${v}" r="8" stroke="#146457" stroke-width="4" fill="white"/>
    <path d="M${r} ${s-9}l9 16h-18Z" fill="#1765a3" stroke="white" stroke-width="2"/>
    <rect x="${a-7}" y="${b-7}" width="14" height="14" fill="#b84121" stroke="#fff" stroke-width="2"/>
    <path d="M21 12l-5 14 5-3 5 3Z" fill="#405f59"/><text x="21" y="39" font-size="12" text-anchor="middle" fill="#263a34">북</text>
  </svg>`
}
function walkProjection(row) {
  const coords=[0,0,...row.shape]
  const xs=coords.filter((_,i)=>i%2===0),ys=coords.filter((_,i)=>i%2===1)
  const a=Math.min(...xs),b=Math.max(...xs),c=Math.min(...ys),d=Math.max(...ys)
  const scale=Math.min(252/(b-a||1),132/(d-c||1))
  const x=p=>Math.round(160+(p-(a+b)/2)*scale)
  const y=p=>Math.round(90+(p-(c+d)/2)*scale)
  const dots=xs.map((v,i)=>x(v)+','+y(ys[i]))
  const line=dots.join(' ')
  return {line,x0:x(0),y0:y(0),x1:x(xs.at(-1)),y1:y(ys.at(-1))}
}

// Use the same north-up projection as the full map, even for a short walk.
export function walkPreview(row) {
  const {line,x0,y0,x1,y1}=walkProjection(row)
  return `<svg viewBox="0 0 320 180" aria-hidden="true" class="rt-walk">
    <polyline points="${line}" pathLength="1" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="10" stroke-linejoin="round"/>
    <circle cx="${x0}" cy="${y0}" r="15" stroke="currentColor" stroke-width="8" fill="#10604e"/>
    <rect x="${x1-15}" y="${y1-15}" width="30" height="30" rx="4" fill="#ffc28b" stroke="#163733" stroke-width="4"/>
  </svg>`
}

export function pathSketch(row) {
  const {line,x0,y0,x1,y1}=walkProjection(row)
  return `<svg viewBox="0 0 320 180" aria-hidden="true" class="cf-trace">
    <polyline points="${line}" fill="none" stroke="#fff" stroke-width="12" stroke-linejoin="round"/>
    <polyline points="${line}" fill="none" stroke="#146457" stroke-width="5" stroke-linejoin="round"/>
    <circle cx="${x0}" cy="${y0}" r="8" stroke="#164c41" stroke-width="4" fill="white"/>
    <rect x="${x1-8}" y="${y1-8}" width="16" height="16" fill="#b84121" stroke="#fff" stroke-width="2"/>
    <path d="M21 12l-5 14 5-3 5 3Z" fill="#405f59"/><text x="21" y="39" font-size="12" text-anchor="middle" fill="#263a34">북</text>
  </svg>`
}
