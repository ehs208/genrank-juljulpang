import {candy,ears,hull} from './art.mjs'

const glint=(x,y,k)=>`<path transform="translate(${x} ${y}) scale(${k})" d="M0-10Q2-2 8 0Q2 2 0 10Q-2 2-8 0Q-2-2 0-10Z" fill="#ffdd44" stroke="#ae621d" stroke-width="1.8"/>`

const crown=`<g transform="translate(49 18) rotate(-11)">
  <path d="M-15 9-19-7-8-2 0-13 8-2 19-7 15 9Q0 7-15 9Z" fill="#ffda3d"/>
  <path d="M-13 4Q0 2 13 4" fill="none" stroke="#f79732" stroke-width="3"/>
  <path d="M0-6 4-2 0 2-4-2Z" fill="#ff5a62" stroke="none"/>
</g>`

const iced=`<g transform="rotate(8 110 72)">
  <path d="M113 51 118 24 128 19" fill="none" stroke-width="7"/>
  <path d="M113 51 118 24 128 19" fill="none" stroke="#ff725d" stroke-width="3"/>
  <path d="M91 46H130L126 89Q109 94 96 89Z" fill="#fff8e7"/>
  <path d="M94 51Q104 56 127 51L124 87Q108 91 98 87Z" fill="#975044" stroke="none"/>
  <path d="M98 54 108 53 109 62 99 63ZM114 56 122 53 125 61 117 64Z" fill="#ffce8a" stroke="none"/>
  <path d="M95 66Q112 69 127 66L126 80Q111 85 96 80Z" fill="#ffc73f" stroke-width="1.7"/>
  <path d="M88 47V41H132V47Q111 50 88 47Z" fill="#f0fdff"/>
  <path d="M98 53 99 61M100 70 100 76" stroke="#fff" stroke-width="3"/>
</g>`

const hot=`<g transform="rotate(5 111 76)">
  <path d="M122 62Q142 55 139 69T121 82" fill="none" stroke-width="10"/>
  <path d="M122 62Q142 55 139 69T121 82" fill="none" stroke="#ffba41" stroke-width="5"/>
  <path d="M88 55Q89 84 99 89Q109 94 120 88Q128 80 129 55Z" fill="#ffb736"/>
  <path d="M95 63 97 74" stroke="#fff2ba" stroke-width="4"/>
  <ellipse cx="108.5" cy="55" rx="20.5" ry="7" fill="#fff6ce"/>
  <ellipse cx="109" cy="56" rx="15.5" ry="4" fill="#9e5341" stroke="none"/>
  <path d="M109 59C92 54 107 51 109 55C114 51 124 54 109 59" fill="#fff4cf" stroke="none"/>
  <path d="M104 40C91 30 111 30 103 20M116 39C109 33 121 31 117 25" fill="none" stroke="#9b614e" stroke-width="3.4"/>
</g>`

function slice(friend) {
  return `<g transform="translate(-2 4) rotate(${friend?10:-6} 113 69)">
    <path d="M88 55Q105 33 134 43L112 92Q110 95 108 92Z" fill="#ec8144"/>
    <path d="M88 53Q105 31 134 41L113 86Q111 89 109 86L103 76V84A3 3 0 0 1 97 84V67Z" fill="#ffdb4b"/>
    <path d="M84 51Q99 30 133 35C142 37 138 47 132 46Q111 42 92 58C87 62 81 56 84 51Z" fill="#ed8846"/>
    <path d="M91 51Q103 39 120 40" fill="none" stroke="#ffd782" stroke-width="3.5"/>
    <g fill="#ed4b45" stroke="#a63733" stroke-width="1.5">
      <circle cx="104" cy="58" r="5"/><circle cx="121" cy="52" r="4.5"/><circle cx="112" cy="70" r="5"/>
    </g>
    <path d="m115 59 4 2m-9-9 2-3" stroke="#398459" stroke-width="3"/>
  </g>`
}

export function outingArt(topic,player,won=false) {
  const kind=player?0:4
  const [light,fill,shade,rim,edge]=candy[kind]
  const drink=player?hot:iced
  const eyes=won?'<path d="M42 41q6-12 12 0m24 0q6-12 12 0" stroke-width="5" fill="none"/>' :
    `<ellipse cx="49" cy="40" rx="4.6" ry="6.6"/>${player?
      '<path d="m80 36 10 4-10 5" fill="none" stroke-width="4"/>' :
      '<ellipse cx="85" cy="40" rx="4.6" ry="6.6"/>'}`
  return `<svg class="ot-art" viewBox="0 0 150 106" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg">
    <g transform="${player?'translate(150 0) scale(-1 1)':'translate(0 0)'}" stroke="#39253d" stroke-linejoin="round" stroke-linecap="round" stroke-width="2.7">
      <ellipse cx="74" cy="96" rx="61" ry="6" fill="#a7583e" opacity=".19" stroke="none"/>
      ${glint(10,29,.72)}${glint(77,10,.57)}${won?glint(142,31,.7)+glint(8,79,.57):''}
      <g transform="translate(12 18) rotate(-4 48 45) scale(.77)" fill="${fill}" stroke="${edge}" stroke-width="3.6">
        <path d="${ears[kind]}"/>
        <path d="${hull}" transform="translate(0 4)" fill="${rim}"/>
        <path d="${hull}"/>
        <path d="M7 57Q12 83 43 81H88Q116 81 121 57Q123 85 100 88Q62 95 27 88Q7 85 7 57Z" fill="${shade}" stroke="none"/>
        <path d="M9 47Q11 18 38 19H91Q108 19 114 31Q102 25 75 27H43Q16 26 9 47Z" fill="${light}" stroke="none"/>
        <path d="M21 31Q26 25 35 25M44 24H46" stroke="white" stroke-width="5"/>
        <g fill="#f6496d" opacity=".53" stroke="none">
          <ellipse cx="35" cy="50" rx="8" ry="4"/><ellipse cx="97" cy="50" rx="8" ry="4"/>
        </g>
        <g fill="#39253d" stroke="#39253d">${eyes}
          <path d="M58 45Q67 48 76 45C74 60 60 60 58 45Z" stroke-width="2"/>
          <path d="M62 53Q67 48 72 53Q67 59 62 53Z" fill="#ff8e95" stroke="none"/>
        </g>
      </g>
      ${won?crown:''}
      ${topic==='pizza'?slice(player):drink}
      <path d="M78 81C88 97 104 85 98 76Q91 68 81 73" fill="${fill}" stroke="${edge}"/>
      <path d="M87 75Q91 74 93 77" stroke="${light}" fill="none"/>
    </g>
  </svg>`
}
