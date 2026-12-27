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

// Let the two paper labels grow with text size. Only the frame stretches,
// never the round reels or the tape between them.
function hardware(side) {
  const panel=(slot,y,h)=>`<svg class="tp-case tp-${slot}" aria-hidden="true" viewBox="0 ${y} 480 ${h}" preserveAspectRatio="none" fill="none" stroke-linejoin="round">`
  const frame=`<rect x="3" width="474" height="240" fill="#ff765e" stroke="#35243e" stroke-width="5"/>
    <rect x="23" width="434" height="240" fill="#fff4cf" stroke="#39283e" stroke-width="3.8"/>`
  return `${panel('top',0,86)}
    <rect x="3" y="9" width="474" height="270" rx="27" fill="#ba4657" stroke="#35243e" stroke-width="5"/>
    <rect x="3" y="3" width="474" height="267" rx="27" fill="#ff765e" stroke="#35243e" stroke-width="5"/>
    <path d="M10 45V30Q10 10 31 10H448Q469 10 469 30V45" stroke="#ffbaa0" stroke-width="5"/>
    <rect x="23" y="23" width="434" height="187" rx="15" fill="#fff4cf" stroke="#39283e" stroke-width="3.8"/>
    ${screw(16,16)}${screw(464,16)}</svg>
    ${panel('band',86,106)}${frame}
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
    </svg>${panel('under',192,14)}${frame}</svg>
    ${panel('base',206,76)}
    <rect x="3" y="9" width="474" height="270" rx="27" fill="#ba4657" stroke="#35243e" stroke-width="5"/>
    <rect x="3" y="3" width="474" height="267" rx="27" fill="#ff765e" stroke="#35243e" stroke-width="5"/>
    <path d="M23 180v17q0 13 15 13h404q15 0 15-13v-17" fill="#fff4cf" stroke="#39283e" stroke-width="3.8"/>
    <path d="M89 270l15-40q2-6 12-6h248q10 0 12 6l15 40Z" fill="#bc3c4b" stroke="#7d3448" stroke-width="3"/>
    <g fill="#35243e">${circle(136,249,10)}${circle(344,249,10)}
      <rect x="167" y="238" width="12" height="16" rx="4"/><rect x="301" y="238" width="12" height="16" rx="4"/></g>
    <g stroke="#8f3b49" stroke-width="3.4">${[0,1,2,3].map(i=>`<path d="M32 ${224+7*i}h44m328 0h44"/>`).join('')}</g>
    <text x="240" y="256" font-family="Jua,sans-serif" font-size="20" fill="#fffbdf" text-anchor="middle" letter-spacing="1.2">SIDE ${side}</text>
    ${screw(16,256)}${screw(464,256)}
  </svg>`
}

export function cassette(pair,editable=true,side='A',cover=false) {
  const knobs=pair.map((id,i)=>{
    const name=apps[id].short
    const text=`<strong>${name}</strong>`
    const picker=editable ? `<select aria-label="${i?'친구':'내'} 음악 앱 바꾸기" data-app="${i}">
      ${apps.map((a,k)=>`<option value="${k}"${k===id?' selected':''}>${a.short}${k===pair[1-i]?' (서로 바꾸기)':''}</option>`).join('')}
      </select>` : ''
    return `<div class="tp-deckside"><div class="tp-label">${text}${picker}</div>
      <div class="tp-reel">${wheel()}<div>${jelly(colors[id])}</div></div>
      <span>${editable || cover?(i?'친구 앱':'내 앱')+(editable?' 선택':''):i?'낮은 음':'높은 음'}</span></div>`
  })
  return `<div class="tp-cassette">${hardware(side)}${knobs.join('')}</div>`
}

export const pickIcon=yes=>`<svg viewBox="0 0 28 28" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round">
  ${yes?circle(14,14,10):'<path d="m5 5 18 18M5 23 23 5"/>'}</svg>`

// A player keeps the same jelly on the spool and under the headphones.
export function headphones(app) {
  return `<svg class="tp-dj" aria-hidden="true" viewBox="0 0 184 134">
    <ellipse cx="92" cy="122" rx="61" ry="6" fill="#d8b680" opacity=".48"/>
    <g transform="rotate(-6,95,80)">
      <path d="M29 88C17 -5 158 -12 155 87" stroke="#36243e" fill="none" stroke-width="16" stroke-linecap="round"/>
      <path d="M29 88C17 -5 158 -12 155 87" stroke="#ffb43f" fill="none" stroke-width="8"/>
      <svg x="28" y="29" width="130" height="98" viewBox="0 0 128 100"><use href="#j${colors[app]}"/></svg>
      <g stroke="#39263f" stroke-width="4">
        <rect x="11" y="64" width="20" height="34" rx="10" fill="#ff9672"/>
        <rect x="22" y="56" width="18" height="50" rx="9" fill="#443653"/>
        <rect x="152" y="64" width="20" height="34" rx="10" fill="#ff9672"/>
        <rect x="143" y="56" width="18" height="50" rx="9" fill="#443653"/>
      </g>
      <path d="M17 82v-6m150 6v-6" stroke="#fff3bd" stroke-width="4" stroke-linecap="round"/>
    </g>
    <g fill="#ffc841" stroke="#894153" stroke-linejoin="round" stroke-width="2">
      <path d="M16 24Q17 35 25 36Q17 37 16 48Q15 37 7 36Q15 35 16 24Z"/>
      <path d="M150 3Q151 15 161 17Q151 19 150 31Q149 19 139 17Q149 15 150 3Z"/>
    </g>
  </svg>`
}
