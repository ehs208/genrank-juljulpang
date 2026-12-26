import {jelly} from './art.mjs'
import {apps} from './ranks.mjs'

// All moving parts are geometry. The faces are the same six sweets as the puzzle.
const colors=[4,3,0,1,2,6]
const circle=(x,y,r)=>`<circle cx="${x}" cy="${y}" r="${r}"/>`
const screw=(x,y)=>`<g transform="translate(${x} ${y}) rotate(-35)" stroke="#34283f" stroke-width="2">
  <circle r="6" fill="#fff2c5"/><path d="M-3 0h6M0-3v6"/></g>`
const ticks=n=>Array.from({length:n},(_,i)=>`<path d="M${(i-n/2)*5} -12v${i%5?5:9}"/>`).join('')
const wheel=()=>`<svg viewBox="-60 -60 120 120" aria-hidden="true" class="tp-spool">
  <circle r="57" fill="#261d35"/><circle r="52" fill="#53445b" stroke="#8b7881" stroke-width="2"/>
  <circle r="47" fill="none" stroke="#fff0cc" stroke-width="5" stroke-dasharray="8 16.61"/>
  <circle r="40" fill="#2a2039" stroke="#1c182f" stroke-width="3"/></svg>`

function hardware() {
  return `<svg class="tp-case" aria-hidden="true" viewBox="0 0 480 282" fill="none" stroke-linejoin="round">
    <rect x="3" y="9" width="474" height="270" rx="27" fill="#ba4657" stroke="#35243e" stroke-width="5"/>
    <rect x="3" y="3" width="474" height="267" rx="27" fill="#ff765e" stroke="#35243e" stroke-width="5"/>
    <path d="M10 45V30Q10 10 31 10H448Q469 10 469 30V45" stroke="#ffbaa0" stroke-width="5"/>
    <rect x="23" y="23" width="434" height="187" rx="15" fill="#fff4cf" stroke="#39283e" stroke-width="3.8"/>
    <path d="M25 96h430v72H25" fill="#ffbe35"/><path d="M25 107h430v10H25" fill="#ff775c"/>
    <path d="M25 130h430v18H25" fill="#ec4b5c"/>
    <path d="M25 158h430v10H25" fill="#583850"/>
    <rect x="70" y="101" width="340" height="79" rx="39.5" fill="#34263d"/>
    <g transform="translate(240 141)">
      <rect x="-54" y="-26" width="108" height="52" rx="9" fill="#675261" stroke="#271a32" stroke-width="4"/>
      <path d="M-51 -22h102v44H-51Z" fill="#ffe9b1"/>
      <path d="M-49 -22q17 22 0 44M49 -22q-17 22 0 44" stroke="#724355" stroke-width="5"/>
      <g stroke="#6d4e47" stroke-width="1.8">${ticks(14)}</g>
      <path d="M0 16C-24 3-8-7 0 3C8-7 24 3 0 16" fill="#e24255"/>
    </g>
    <path d="M89 270l15-40q2-6 12-6h248q10 0 12 6l15 40Z" fill="#bc3c4b" stroke="#7d3448" stroke-width="3"/>
    <g fill="#35243e">${circle(136,249,10)}${circle(344,249,10)}
      <rect x="167" y="238" width="12" height="16" rx="4"/><rect x="301" y="238" width="12" height="16" rx="4"/></g>
    <g stroke="#8f3b49" stroke-width="3.4">${[0,1,2,3].map(i=>`<path d="M32 ${224+7*i}h44m328 0h44"/>`).join('')}</g>
    ${screw(16,16)}${screw(464,16)}${screw(16,256)}${screw(464,256)}
  </svg>`
}

export function cassette(pair,solo,editable=true,side='A') {
  const knobs=pair.map((id,i)=>{
    const name=apps[id].short
    const text=`<strong>${name}</strong>`
    const picker=editable ? `<select aria-label="${i?'친구':'내'} 음악 앱 바꾸기" data-app="${i}">
      ${apps.map((a,k)=>`<option value="${k}"${k===id?' selected':''}>${a.short}${k===pair[1-i]?' (서로 바꾸기)':''}</option>`).join('')}
      </select>` : ''
    return `<div class="tp-deckside"><div class="tp-label">${text}${picker}</div>
      <div class="tp-reel">${wheel()}<div>${jelly(colors[id])}</div></div>
      <span>${editable?(i?'친구':'나'):solo?`3위 안 ${solo[i]}번`:i?'낮은 음':'높은 음'}</span></div>`
  })
  return `<div class="tp-cassette">${hardware()}${knobs.join('')}
    <span class="tp-stamp" aria-hidden="true">SIDE ${side}</span></div>`
}

export const pickIcon=yes=>`<svg viewBox="0 0 28 28" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round">
  ${yes?circle(14,14,10):'<path d="m5 5 18 18M5 23 23 5"/>'}</svg>`
