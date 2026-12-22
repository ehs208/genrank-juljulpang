// A pair of sugar hoppers feed the playfield through the curved side pipes.
const range = (n,fn) => Array.from({length:n},(_,i)=>fn(i)).join('')
const gleam = (x,y,r) => `<path fill="#fffde3" transform="translate(${x} ${y}) scale(${r})" d="M0-16Q3-2 14 0Q3 3 0 16Q-2 3-14 0Q-2-2 0-16"/>`
function pipe(d, colors, width) {
  return `<g fill="none" stroke-linecap="round">${colors.map((c,i)=>
    `<path d="${d}" stroke="${c}" stroke-width="${width*[1,.88,.54,.12][i]}" transform="translate(0 ${-i*width*.095})"/>`).join('')}</g>`
}
const berry = ['#be5a6d','#ed6872','#ff8e89','#ffc1a3']
const jade = ['#277c87','#329c9f','#58c1bd','#96ebdb']
const gold = ['#cd7d4f','#ffa345','#ffcd55','#fff6b4']
function hopper(flip) {
  const shells=flip?jade:berry
  const fill = range(28,i => {
    const x=(i%5)*44+46+(i%2)*7, y=341-Math.floor(i/5)*40 + Math.sin(i*1.1)*10
    const t=(i*7+Number(flip)*3)%9
    return `<g transform="translate(${x} ${y}) rotate(${(i*47)%90-45}) scale(.42 .45)"><use href="#j${t}" x="-64" y="-50"/></g>`
  })
  return `<g transform="translate(${flip?1424:166} ${flip?252:245}) scale(${flip?-1:1} 1)">
    ${pipe('M-200 395H-54Q-11 395-11 445V560Q-11 590 52 590H215Q260 590 260 650',jade,68)}
    ${pipe('M133 460V538Q133 605 200 605H490',shells,104)}
    ${pipe('M-260 617H32Q69 617 69 664V688',gold,63)}
    <path d="M16 342L70 439H203L257 342" fill="#8ed6ce" stroke="#4d9da3" stroke-width="7"/>
    <path d="M14 343V149Q14 72 136 72T258 149V343Z" fill="#b5f1eb" opacity=".84" stroke="#448995" stroke-width="6"/>
    ${fill}
    <path d="M31 295V158Q31 120 67 108L84 111Q58 142 58 187V269Q58 300 31 295" fill="#fff" opacity=".51"/>
    <path d="M238 328V158" stroke="white" opacity=".52" stroke-width="6" stroke-linecap="round"/>
    <rect x="3" y="328" width="266" height="52" rx="20" fill="${shells[0]}"/>
    <rect x="4" y="329" width="264" height="42" rx="17" fill="${shells[2]}"/>
    <path d="M20 338H250" stroke="${shells[3]}" stroke-width="6" stroke-linecap="round"/>
    ${range(8,i=>`<circle cx="${28+31*i}" cy="354" r="6" fill="${shells[0]}"/>`)}
    <path d="M11 113Q33 49 136 49T261 113" fill="${shells[2]}" stroke="${shells[0]}" stroke-width="6"/>
    <rect y="101" width="273" height="28" rx="14" fill="${shells[0]}"/>
    <rect y="98" width="273" height="22" rx="11" fill="${shells[1]}"/>
    <rect x="14" y="101" width="204" height="5" rx="3" fill="${shells[3]}"/>
    <rect x="105" y="31" width="61" height="32" rx="11" fill="${shells[0]}"/>
    <path d="M117 29Q120-8 136-9Q152-8 155 29" fill="#ffcf56" stroke="#d98f44" stroke-width="5"/>
    <rect x="57" y="428" width="156" height="42" rx="16" fill="${shells[0]}"/>
    <rect x="58" y="428" width="154" height="32" rx="14" fill="${shells[1]}"/>
    <path d="M76 437H191" stroke="${shells[3]}" stroke-width="6" stroke-linecap="round"/>
  </g>`
}
function cloud(x,y,r) {
  return `<path transform="translate(${x} ${y}) scale(${r})" d="M0 58Q-10 19 30 26C33-20 100-13 101 24C120 6 147 21 146 33Q174 30 174 58Z" fill="#fffce6"/>`
}
export function factory() {
  return `<svg class="world" viewBox="0 0 1600 950" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#68d8db"/><stop offset=".62" stop-color="#b8f0dc"/><stop offset="1" stop-color="#6ecabe"/></linearGradient>
      <pattern id="dots" width="27" height="27" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r="1.9" fill="#fffde1"/></pattern>
    </defs>
    <rect width="1600" height="950" fill="url(#sky)"/>
    <rect width="1600" height="950" fill="url(#dots)" opacity=".21"/>
    <g opacity=".66">${cloud(-70,137,1.4)}${cloud(380,84,.85)}${cloud(1180,135,1.18)}${cloud(1450,252,1.6)}${cloud(70,314,.66)}${cloud(1020,286,.67)}</g>
    <path fill="#90dcc6" d="M0 566C155 387 241 665 460 504Q550 429 685 530L960 653C1266 397 1300 617 1600 448V950H0Z"/>
    <path fill="#67beb3" d="M0 769Q115 555 334 654T700 606H940Q1064 662 1324 590Q1510 541 1600 646V950H0Z"/>
    <g opacity=".62">
      ${pipe('M-60 14H83Q136 14 136 67V281Q136 337 83 337H-60',jade,69)}
      ${pipe('M1660 32H1480Q1443 32 1443 97V137Q1443 214 1520 214H1680',jade,62)}
      ${pipe('M-97 820V530Q-97 451-19 451H40Q98 451 98 509V850',gold,52)}
      ${pipe('M1499 825V437Q1499 385 1560 385H1690',berry,58)}
      ${hopper(false)}${hopper(true)}
    </g>
    ${range(23,i=>gleam(40+(i*337)%1510,44+(i*751)%703,(i%4+1)*.31))}
  </svg>`
}
