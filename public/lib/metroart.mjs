import {stationName,linesAt,lineColors} from './rail.mjs'

const paths={
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',
  send:'M3 10 21 3l-7 18-3.3-7.7L3 10Zm7.7 3.3L21 3',
  arrow:'M4 12h16m-6-6 6 6-6 6',back:'M19 12H5m6-6-6 6 6 6',
  map:'M12 22s8-7 8-13a8 8 0 1 0-16 0c0 6 8 13 8 13ZM9 9a3 3 0 1 0 6 0 3 3 0 1 0-6 0Z',
  time:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0Zm-9-5v5l4 2',
  next:'M8 5l7 7-7 7',drop:'m5 9 7 7 7-7',close:'M6 6l12 12m0-12L6 18',
  copy:'M9 9H21V21H9ZM5 15H3V3h12v2',
  switch:'m4 7 4-4m-4 4h16m0 10-4 4m4-4H4',
  redo:'M3 12a9 9 0 1 1 2 6m-2-6V5m0 7h7',
  play:'M7 4l13 8-13 8Z',check:'m4 13 5 5L20 6',
  plus:'M4 12H20M12 4v16',minus:'M4 12h16',
  save:'M6 3h12v18l-6-4-6 4Z',go:'M6 18 18 6M7 6h11v11',
  mug:'M3 8h14v6q0 6-7 6t-7-6Zm14 1h2a3 3 0 0 1 0 6h-2M7 2v2m5-2v2',
  rain:'M2 13a10 10 0 1 1 20 0Q19 10 16 13Q12 10 8 13Q5 10 2 13ZM12 1V3M12 12V19a2 2 0 0 1-4 0'
}
export const sign=k=>`<svg class="me-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[k]}"/></svg>`
export const logo=`<svg class="me-logo" viewBox="0 0 45 36" fill="none" aria-hidden="true"><g stroke-width="7"><path stroke="#124697" d="M0 10h13c10 0 9 16 19 16h13"/><path stroke="#cf4828" d="M0 26h13c10 0 9-16 19-16h13"/></g><circle cx="22.5" cy="18" r="6" fill="#fffef8" stroke="#192533" stroke-width="3"/></svg>`

// A schematic platform. The position of each train follows its elapsed
// journey in the replay. Distances in the city illustration are decorative.
function car(side) {
  const navy=side===0
  const coat=navy?'#1b50a3':'#c04325'
  const shade=navy?'#0c3676':'#902d1d'
  const light=navy?'#a8c9e6':'#fbd0ac'
  return `<g transform="${navy?'translate(0 119)':'translate(720 119) scale(-1 1)'}">
  <g data-car="${side}">
    <path fill="#203646" d="M-300 69H223V83H-300zM35 6l5-6h67l5 6zm115 0 5-6h36l5 6z"/>
    <g stroke="#1b3046" stroke-width="3">
      <path d="M-285 8H190q18 0 23 21l9 35q3 12-12 12h-495" fill="#fbf9ee"/>
      <path d="M169 10h22q16 0 21 19l10 35q3 12-12 12h-41" fill="${coat}"/>
    </g>
    <path fill="${coat}" d="M-284 52H170V65H-284z"/>
    <path fill="${shade}" d="M-284 69H170V74H-284zM169 64H221Q223 74 210 74H169Z"/>
    <path fill="#1c3145" d="M177 18h16q9 0 12 13l4 17h-32Z"/>
    <path fill="#b1d2da" d="M181 22h11q8 0 10 12l2 9h-23Z"/>
    <path fill="#fffbe3" d="M186 23h8l-12 18V30Z" opacity=".75"/>
    <path d="M209 54h-10" stroke="#fff3b9" stroke-width="6" stroke-linecap="round"/>
    <g fill="#cee3e6" stroke="#274054" stroke-width="3">
      <rect x="-11" y="22" width="67" height="24" rx="5"/><rect x="116" y="22" width="41" height="24" rx="5"/>
      <rect x="68" y="16" width="36" height="56" rx="3" fill="${light}"/>
      <path d="M86 17v55"/><path d="M76 23v17m20-17v17" stroke-width="6" stroke-linecap="round"/>
    </g>
    <path d="M4 44q2-7 9-7t9 7Zm24 0q3-7 9-7t9 7Zm96 0q3-7 11-7t9 7Z" fill="#253e51"/>
    <g fill="#253e51"><circle cx="13" cy="34" r="5"/><circle cx="37" cy="34" r="5"/><circle cx="135" cy="33" r="6"/></g>
    <path d="M-267 22h230v24h-230" fill="#264154"/>
    <g fill="#fefcf0"><path d="M-241 16h10v33h-10zm58 0h10v33h-10zm58 0h10v33h-10zm58 0h10v33h-10Z"/></g>
    <g stroke="#fff8e8" stroke-width="3" fill="none"><path d="m124 58h26m-5-4 5 4-5 4"/></g>
    <path d="M-284 77H209" stroke="#1c3046" stroke-width="4"/>
    <g fill="#192e45"><circle cx="35" cy="80" r="8"/><circle cx="50" cy="80" r="8"/><circle cx="156" cy="80" r="8"/><circle cx="171" cy="80" r="8"/></g>
  </g></g>`
}

function sky() {
  return `<path d="M0 0H720V218H0Z" fill="#d8e9e9"/>
  <circle cx="590" cy="60" r="39" fill="#fb784e"/>
  <path fill="#fff9e7" d="M-8 55h109c-5-8-16-9-24-7-7-16-31-18-42-4-23-1-29 7-43 11ZM300 34h154q-10-7-38-6-11-16-32-6-20-8-34 6-29-2-50 6ZM563 72h163V49q-22-4-40 10-23-8-40 4-62-1-83 9Z"/>
  <path fill="#a7c7c4" d="M0 104l54-23 38 7 40-18 107 50 104-19 55-10 59 8 34-16 15 6 30-6 59 25 78-31 47 9v80H0Z"/>
  <g fill="#577a84"><path d="m121 99 4-46h6l4 46Zm-4-55h21l-3 11h-15Z"/><rect x="123" y="37" width="10" height="7"/><path d="M128 41V9" stroke="#577a84" stroke-width="3"/><path d="M128 12v11" stroke="#c7452b" stroke-width="3"/></g>
  <path fill="#729c97" d="M0 111Q50 103 87 95T143 90Q187 96 219 120T388 129L569 99Q613 91 678 111L720 91V180H0Z"/>
  <path fill="#91b5b0" d="m0 95h28V69h32v39h16V91h19v36h54V99h20v16h31v21h162V91h45v32h70v-17h60v-7h18V84h21v45h27v-20h25V89h31v13h32V83h34v91H0Z"/>
  <g fill="#557e83"><path d="M5 125V99h34v32h63v-12h39v19h21v-28h23v25h15v-9h31v31h249v-27h30v-8h47v-10h18v12h22v-20h16v-9h22v42h35V85h16v-4h6v4h13v31h15v67H0Z"/></g>
  <path d="M13 108h18m-18 9h18m79 11h22m36-9h12m-12 9h12m370 4h-29m98-29h10m-10 10h10m47-18h22m-22 9h22" stroke="#d9ddd1" stroke-width="4" stroke-dasharray="4 3"/>
  <path d="M0 169h720v47H0Z" fill="#8db4b3"/>
  <path d="M234 183h58m35 9h64m22-13h80" stroke="#cce2df" stroke-width="3"/>
  <path d="M176 43q5-1 9 4 4-6 10-6m8-16q4-1 8 4 4-6 10-5" stroke="#527883" stroke-width="3" fill="none"/>`
}

// At the meeting station the remaining leg is a walk through the exit.
function onFoot(side) {
  const coat=side?'#c04325':'#1b50a3'
  return `<g transform="${side?'translate(720 0) scale(-1 1)':'translate(0 0)'}">
    <path d="M0 193H212L248 208H0Z" fill="#dbc9a7"/>
    <path fill="#fff4d9" stroke="#20384c" stroke-width="3" d="M10 204v-80h81v80z"/>
    <path fill="#a7ccd5" stroke="#20384c" stroke-width="3" d="M21 148h39v31H21zm48 0h13v56H69Z"/>
    <path fill="#fffbec" d="M25 151h11l-11 19zm21 0h7l-15 25h-7z"/>
    <path fill="${coat}" stroke="#20384c" stroke-width="3" stroke-linejoin="round" d="M9 117h83l7 18q-7 11-17 4-8 7-16 0-7 7-16 0-9 7-16 0-8 7-16 0-10 7-17-4Z"/>
    <path fill="#fff6de" d="M22 119h12l-2 18q-6 6-13 0Zm23 0h11l1 18q-7 6-14 0zm22 0h12l3 18q-6 6-13 0Z"/>
    <path d="M36 96h23v8q0 9-11 9t-12-9zm24 2q15-2 5 8h-5M33 114h31" fill="#fff6de" stroke="#23384d" stroke-linejoin="round" stroke-width="3"/>
    <g data-car="${side}" data-walk="">
      <ellipse cx="167" cy="204" rx="27" ry="3" fill="#c0ab87"/>
      <g stroke="#20384c" stroke-width="8" fill="none" stroke-linecap="round" stroke-linejoin="round">
        <path data-step="1" d="M164 177l-5 13-10 8 3 3"/>
        <path data-step="-1" d="M165 177l8 10 5 13h6"/>
      </g>
      <path d="M170 158l7 12 11-1" stroke="#20384c" stroke-width="7" fill="none" stroke-linecap="round"/>
      <path d="M156 155q10-7 16 2l3 22h-24Z" fill="${coat}" stroke="#20384c" stroke-width="3"/>
      <path d="M157 160l-9 10-8 1" stroke="#20384c" stroke-width="6" fill="none" stroke-linecap="round"/>
      <path d="M157 159q-13-6-12 8l-1 7h10Z" fill="#ecad3b" stroke="#20384c" stroke-width="3"/>
      <circle cx="168" cy="142" r="11" fill="#ffcca6" stroke="#20384c" stroke-width="3"/>
      <path d="M159 150q-12-14 1-20 14-6 21 8h-15l-3 11Z" fill="#20384c"/>
      <circle cx="174" cy="143" r="1.7" fill="#20384c"/>
      <path d="M161 152h12" stroke="#ffce52" stroke-width="4" stroke-linecap="round"/>
    </g>
  </g>`
}
export function platform(item,plan) {
  const label=item?stationName(item.station):'약속역'
  const width=Math.max(215,Math.min(364,48*label.length+48))
  const size=Math.min(48,Math.floor((width-42)/label.length))
  const line=item?linesAt[item.station][0]:'2'
  const x=360-width/2
  return `<svg class="me-scene" viewBox="0 0 720 226" aria-hidden="true" focusable="false">
  ${sky()}
  <path d="M308 113v94m104-94v94" stroke="#20384c" stroke-width="10"/>
  <path d="M309 119v88m104-88v88" stroke="#f7f4de" stroke-width="3"/>
  <rect x="${x}" y="61" width="${width}" height="91" rx="45" fill="#20384c"/>
  <rect x="${x}" y="55" width="${width}" height="91" rx="45" fill="#fffef8" stroke="#20384c" stroke-width="4"/>
  <rect x="${x+8}" y="63" width="${width-16}" height="75" rx="37" fill="none" stroke="${lineColors[line]}" stroke-width="5"/>
  <text x="360" y="${100+size*.37}" text-anchor="middle" font-size="${size}" font-weight="900" letter-spacing="-1.2" fill="#142536">${label}</text>
  ${plan && item?.station===plan.a?onFoot(0):car(0)}${plan && item?.station===plan.b?onFoot(1):car(1)}
  <path d="M0 207H720V226H0Z" fill="#1b3048"/>
  <path d="M0 213H720" stroke="#92adac" stroke-width="5" stroke-dasharray="21 9"/>
  </svg>`
}
