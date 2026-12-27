// All shapes are authored here. Data labels are added separately as text nodes.
const svg = (box, body, extra='') => `<svg viewBox="${box}" aria-hidden="true" focusable="false" ${extra}>${body}</svg>`
const paths = {
  list:'<path d="M3 5h11M3 10h8M3 15h5M17 15V5l5 2"/><ellipse cx="14" cy="17" rx="3.3" ry="2.6"/>',
  note:'<path d="M9 17V5l12-2v12M9 9l12-2"/><ellipse cx="6" cy="18" rx="3.1" ry="2.6"/><ellipse cx="18" cy="16" rx="3.1" ry="2.6"/>',
  play:'<path d="M6 4l14 8-14 8z" fill="currentColor"/>',
  stop:'<rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor"/>',
  download:'<path d="M12 3v12M6 10l6 6 6-6M4 17v4h16v-4"/>',
  eject:'<path d="M6 5h13v14H5V8M13 3h8v8M20 4 11 13"/>',
  sound: '<path d="M3 9h4l5-5v16l-5-5H3z"/><path d="M16 8q4 4 0 8m3-11q7 7 0 14"/>',
  silent: '<path d="M3 9h4l5-5v16l-5-5H3z"/><path d="m16 9 6 6m0-6-6 6"/>',
  help: '<path d="M7.5 7.4C7.7 1.3 17 1.8 17 7c0 4.5-5 3.5-5 7"/><circle cx="12" cy="19" r=".95" fill="currentColor"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  undo:'<path d="M3 9h10a6 6 0 0 1 0 12H9M9 3 3 9l6 6"/>',
  hint:'<path d="M8 16c0-3-3-4-3-8a7 7 0 0 1 14 0c0 4-3 5-3 8ZM9 20h6m-4 3h2M9 8q0-2 2-2"/>',
  compare:'<path d="M3 20h18M5 16v-5h3v5zm6 0V4h3v12zm6 0V8h3v8z"/>',
  search:'<circle cx="10" cy="10" r="7"/><path d="m15.4 15.4 5.6 5.6"/>',
  next:'<path d="M4 12h16m-7-7 7 7-7 7"/>',
  replay:'<path d="M4 5v6h6M4 11a8.5 8.5 0 1 1 2 7"/>',
  share:'<circle cx="17.5" cy="4.5" r="3"/><circle cx="17.5" cy="19.5" r="3"/><circle cx="5" cy="12" r="3"/><path d="m8 10 6.5-4m-6.5 8 6.5 4"/>',
  card:'<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M3 16l6-6 5 5 3-3 4 4"/><circle cx="15.5" cy="7.5" r="1"/>',
  bolt:'<path d="M14 1 4 14h7l-1 9 10-14h-7z" fill="currentColor"/>',
  check:'<path d="m4 12 5 5L20 6"/>',
  down:'<path d="M12 3v16m-6-6 6 6 6-6"/>',
  star:'<path fill="currentColor" d="M11 2Q12 0 13 2l2.5 5 5.5 1q2.5.5 1 2l-4 4 .7 6q.3 2-1.7 1L12 18l-5 3q-2 1-1.7-1l.7-6-4-4Q.5 8.5 3 8l5.5-1z"/>'
}
export const icon = name => svg('0 0 24 24',paths[name],
  'fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"')

const sparkle = (x,y,r,c='#fffce3') => `<path transform="translate(${x} ${y}) scale(${r/10})" fill="${c}" d="M0-11Q2-2 10 0Q2 2 0 11Q-2 2-10 0Q-2-2 0-11Z"/>`

// The same rounded lettering is used on the machine and the saved record.
const jul = 'M9 3h40M29 4Q27 13 7 19M29 7l21 12M4 30h49M29 30v10M9 42h39v11H10v12h40'
const pang = 'M3 5h32M10 7v22M27 7v22M2 31h34M48 2v33M48 17h12M48 54a17 12 0 1 1-34 0a17 12 0 1 1 34 0'
export const letters = [
  [jul,15,20,-7,25,35], [jul,79,14,2,25,35], [pang,144,10,-5,25,30], ['M8 2 5 39M4 58v1',216,13,8,8,30]
]
export function wordmark() {
  const chars = letters.map(([path,x,y,r,cx,cy]) => [path, 'translate('+x+' '+y+') rotate('+r+' '+cx+' '+cy+')'])
  const draw = (c,w,y) => `<g transform="translate(0 ${y})" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="${w}">${chars.map(([d,t],i)=>`<path d="${d}" transform="${t}" stroke="${c || (i < 2 ? '#fffae0' : '#ffde45')}" stroke-width="${w+(i===3?4:0)}"/>`).join('')}</g>`
  return svg('0 0 260 102',draw('#46304c',19,5)+draw('#46304c',19,0)+draw('#bc435b',9,3)+draw('',8.2,0)+
    sparkle(245,51,11,'#ffdc3b')+sparkle(250,32,6)+sparkle(68,9,6))
}

// Highlight, body, lower light, rim and ink. Names and faces still work without colour.
export const candy = [
  ['#ffd8dc','#ff889b','#ff5479','#e1335b','#942d51'],
  ['#fff8b6','#ffe05a','#ffbc29','#e98923','#a45722'],
  ['#d3faff','#7edafc','#47acef','#3180d8','#32578e'],
  ['#f7ddff','#dca7ff','#ba80ef','#9763dd','#6449a4'],
  ['#d2ffde','#82edab','#47d699','#26ab83','#186c68'],
  ['#ffe4ad','#ffb776','#ff8555','#ed613c','#b53e38'],
  ['#e4fbff','#76f1e7','#35d5cf','#13a3b0','#1d717f'],
  ['#fff2fc','#ffa7da','#f26abc','#d4409a','#9c367e'],
  ['#f3ffb1','#cfe96d','#a3db49','#73b72e','#4e8129'],
  ['#f9ead9','#e4bb97','#ca8c6d','#ad6756','#884c49'],
  ['#e7ecff','#a9bbff','#808bf3','#6354c9','#493685'],
  ['#fffdec','#fff8db','#eee1b2','#d6b87c','#826042'],
  ['#fcffff','#ccdfe9','#94b5cd','#627d9e','#384869'],
  ['#fffceb','#f8d5b3','#ffa88d','#dc7b68','#944b4a'],
  ['#f8ebff','#e9ccff','#c8a2ec','#a772bf','#703c86'],
  ['#f4ffea','#b8e5bf','#8cc59b','#5b9c81','#355e59']
]
export const ears = [
  'M24 29C9 3 32-8 44 7L51 23M76 23 84 7C99-8 117 6 104 29',
  'M15 29C-3 11 27-5 39 17M89 17C105-5 131 11 113 29',
  'M16 33Q10-1 22 5L44 19M84 19 106 5Q118-1 112 33',
  'M48 21Q36-4 60 7L65 11Q75-6 87 5L81 22',
  'M12 35Q6 1 29 5Q43 5 44 20M84 20Q87 1 106 7Q123 12 115 34',
  'M9 35Q-2 7 23 12L44 20M84 20 105 12Q130 7 119 35',
  'M38 20C21 6 50-8 64 12C83-9 101 9 90 20',
  'M25 32Q-1 33 6 16Q9 4 25 9Q32-4 44 8L49 19M82 24L111 10Q127 7 118 30',
  'M37 22Q34 6 51 12Q64-7 77 12Q97 5 92 22',
  'M16 28Q4 5 26 8L46 15M82 15 102 8Q123 5 112 28',
  'M27 23Q13-3 48 14Q53 2 64 4Q75 2 80 14Q115-3 101 23',
  'M38 21 50 4Q55 0 64 12Q73 0 78 4L90 21',
  'M19 26Q7 23 9 10Q11 0 26 5L46 19M82 19 102 5Q117 0 119 10Q121 23 109 26',
  'M41 19Q38 7 52 10C45-5 77 1 73 11Q90 2 91 20',
  'M21 26 23 9Q23 2 29 4L41 10 49 19M79 19 87 10 99 4Q105 2 105 9L107 26',
  'M14 27Q8 11 26 12Q25-3 42 8L54 18M74 18 86 8Q103-3 102 12Q120 11 114 27'
]
const eyes = [
  '<ellipse cx="44" cy="40" rx="4.3" ry="6"/><ellipse cx="84" cy="40" rx="4.3" ry="6"/>',
  '<path d="M38 43q6-12 12 0M78 43q6-12 12 0" stroke-width="4.7" stroke="#39253d" fill="none"/>',
  '<circle cx="44" cy="41" r="5"/><path d="m79 37 10 4-10 4" stroke="#39253d" stroke-width="4" fill="none"/>',
  '<ellipse cx="44" cy="39" rx="4.5" ry="6"/><ellipse cx="84" cy="39" rx="4.5" ry="6"/><circle fill="white" cx="43" cy="37" r="1.5"/><circle fill="white" cx="83" cy="37" r="1.5"/>'
]
const mouths = [
  '<path d="M55 43Q64 46 73 43C73 57 55 57 55 43Z"/><path d="M59 50q5-5 10 0-5 5-10 0" fill="#ff7a87"/>',
  '<path d="M54 44q4 8 10 0 6 8 10 0" fill="none" stroke="#39253d" stroke-width="3.4"/>',
  '<path d="M56 44q8 12 16 0" stroke="#39253d" stroke-width="3.6" fill="none"/>',
  '<ellipse cx="64" cy="47" rx="5.5" ry="6"/>'
]
export const hull = 'M64 14C85 14 105 13 115 24C125 35 126 61 124 74C121 91 104 94 64 94S7 91 4 74C2 61 3 35 13 24C23 13 43 14 64 14Z'
const paint = k => {
  const [top, mid, low] = candy[k]
  return `<linearGradient id="g${k}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${top}"/><stop offset=".27" stop-color="${mid}"/><stop offset=".7" stop-color="${mid}"/><stop offset="1" stop-color="${low}"/></linearGradient>`
}
const body = k => {
  const [top, mid, , rim, ink] = candy[k]
  return `<g id="j${k}" stroke-linecap="round" stroke-linejoin="round">
  <path d="${ears[k]}" stroke="${ink}" stroke-width="3" fill="${mid}"/>
  <path d="${hull}" transform="translate(0 3)" stroke="${ink}" stroke-width="3" fill="${rim}"/>
  <path d="${hull}" fill="url(#g${k})" stroke="${ink}" stroke-width="2.5"/>
  <path d="M9 50C13 33 10 22 43 21L89 21Q111 21 116 35Q103 27 72 27H44Q14 27 9 50Z" fill="white" opacity=".36"/>
  <path d="M10 59Q6 84 30 86Q59 90 103 85Q121 83 118 60Q113 79 96 79L35 80Q17 79 10 59" fill="${top}" opacity=".46"/>
  <path d="M20 32Q24 25 36 25" fill="none" stroke="white" stroke-width="5" opacity=".94"/>
  <ellipse cx="44" cy="24" rx="3.8" ry="2.6" fill="white" opacity=".75"/>
  <path d="M115 43l1 8" stroke="white" stroke-width="4" opacity=".54"/>
  <g fill="#ef4870" opacity=".46"><ellipse cx="31" cy="48" rx="7" ry="3.7"/><ellipse cx="97" cy="48" rx="7" ry="3.7"/></g>
  <g fill="#39253d">${eyes[k%4]}${mouths[(k+Math.floor(k/4))%4]}</g></g>`
}
const definitions = part => svg('0 0 1 1','<defs>'+candy.map((_,i) => part(i)).join('')+'</defs>','class="defs"')
export const jellyPaint = () => definitions(paint)
export const jellyShapes = () => definitions(body)
export const jellyDefs = () => definitions(i=>paint(i)+body(i))
export const jelly = k => svg('0 0 128 100',`<use href="#j${k}"/>`,'preserveAspectRatio="none" class="gummy"')

export function glove() {
  return svg('0 0 68 74',`<g stroke="#422c45" stroke-linejoin="round" stroke-width="3.5">
    <path d="M28 60 9 39C1 30 11 24 19 31l4 4L17 11C15 1 28-1 30 9l5 16c1-9 12-8 13 0 3-5 12-3 12 4 7-1 8 6 6 14L60 61Z" fill="#fffdec"/>
    <path d="M23 35l1 6m11-16 1 6m12-6v6m12-2-1 5" fill="none" stroke-linecap="round"/>
    <rect x="26" y="56" rx="6" width="36" height="14" fill="#ffb745"/></g>`)
}
