import { esc } from './article.mjs'
import { serviceName } from './insights.mjs'
import { topicsKO } from './levels.mjs'
import { source } from './view.mjs'
import { icon } from './art.mjs'
import { digPoster } from './needleview.mjs'
import { phrase, priorOrder } from './trio.mjs'

export const color=[0,4,1,2,3,5]
export const bandName=(board,row)=>serviceName(board.services[row.lane],board.services)
const date=week=>week.replaceAll('-','.')
const shine=(x,y,r)=>'<path transform="translate('+x+' '+y+') scale('+r+')" d="M0-1Q.15-.1 .8 0 .15.12 0 1-.15.12-.8 0-.15-.1 0-1" fill="#ffe98c"/>'

// Guitar, vocal and drums share the same jelly figures as the playable columns.
function stage() {
  const guitar=`<g transform="translate(53 93) rotate(-24)">
    <path d="M9-6h50V2H9z" fill="#ffa940"/>
    <path d="M52-6q9-8 19-4l-2 8-15 3z" fill="#6ce2d6"/>
    <path d="M66-6h-5m1 3h-5" stroke-width="1.5"/>
    <path d="M-22 6C-30-10-14-18-5-13Q1-9 8-14Q20-18 20-8L11-3Q10 5 22 3C22 12 12 16 3 12Q-13 21-22 6Z" fill="#55dcd5"/>
    <path d="M-16-3Q-7-9 0-5L11-6V4L-5 8Q-16 9-16-3" fill="#fff4ca" stroke-width="1.4"/>
    <path d="M-10-3v9m3-7h59m-59 3h55" stroke-width="1.5"/>
    <circle r="5" cx="32" cy="2" fill="#ffedab"/></g>`
  const singer=`<path d="M-42-8C-43-64 43-64 42-8" transform="translate(65 54)" stroke-width="7" fill="none"/>
    <path d="M-41-9C-43-62 43-62 41-9" transform="translate(65 53)" stroke="#ffd65a" stroke-width="3" fill="none"/>
    <g fill="#ffab41"><rect x="18" y="39" width="13" height="29" rx="6"/><rect x="99" y="39" width="13" height="29" rx="6"/></g>
    <path d="M68 74v30m-17 2q16-5 34 0" stroke-width="5"/>
    <rect x="56" y="61" height="27" width="23" rx="10" fill="#fff0b9"/>
    <path d="M62 68h11m-11 5h11m-10 5h8" stroke-width="2.4"/>`
  const drums=`<path d="m31 85 21-19m41 18-13-19m29-13v53" fill="none" stroke-width="4"/>
    <ellipse cx="110" cy="53" rx="18" ry="4" fill="#ffda58" transform="rotate(13 110 53)"/>
    <rect x="14" y="81" width="86" height="20" rx="6" fill="#fa5473"/>
    <path d="m20 84 8 14 9-14 10 14 8-14m28 0 8 14 5-11" fill="none" stroke="#ffe393" stroke-width="2"/>
    <ellipse cx="57" cy="81" rx="43" ry="5.5" fill="#ffefb2"/>
    <circle cx="65" cy="94" r="19" fill="#fe825c"/><circle cx="65" cy="94" r="14" fill="#fff0c1" stroke-width="1.8"/>
    <path d="m66 83 3 7 7 2-6 4v7l-6-4-6 3 1-7-5-5 8-1z" fill="#ed5973" stroke="none"/>`
  const musicians=[guitar,singer,drums].map((piece,i)=>`<g transform="translate(${10+106*i} ${i===1?5:17}) scale(${i===1?.93:.84})">
    <ellipse cx="63" cy="104" rx="62" ry="8" fill="#271831" opacity=".64" stroke="none"/>
    <g class="musician"><use x="14" y="13" transform="scale(.78 .87)" href="#j${[0,1,2][i]}"/>
    <g stroke="#392338" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round">${piece}</g></g></g>`).join('')
  return `<svg class="trio-stage" viewBox="0 0 340 121" aria-hidden="true">
    <path d="M0 99Q160 72 340 99V121H0Z" fill="#693d54"/>
    <path d="M10 0h48l53 109H0zM140 0h60l50 111H90zM284 0h45l11 111H232z" fill="#ffdf8a" opacity=".17"/>
    <path d="M0 0h340Q278 29 238 7Q172 35 102 7Q58 28 0 0" fill="#9e3653"/>
    <path d="M0 0Q53 40 103 5Q171 40 237 5Q288 36 340 0" stroke="#f9bd64" fill="none" stroke-width="2"/>
    ${Array.from({length:23},(_,i)=>'<circle cx="'+(5+15*i)+'" cy="'+(5+Math.abs(Math.sin(i*.437))*14)+'" r="2" fill="#fff2a7"/>').join('')}
    ${shine(23,46,8)+shine(112,55,6)+shine(101,30,4)+shine(222,39,9)+shine(322,43,7)+shine(237,59,4)}
    ${musicians}
  </svg>`
}

export function bandButton() {
  return '<button class="knob trio-open" type="button" data-jump="trio" aria-label="이번 주 미션, AI 세 곳으로 합주하기">'+icon('note')+'<span><i>이번 주 </i>미션</span></button>'
}

function oneOfAKind(board,{rows,required,total,max}) {
  if (max!==total) return ''
  return required.flatMap(row=>{
    const solo=row.stops.filter(s=>rows.every(other=>other===row || !other.stops.some(x=>x.id===s.id)))
    if (!solo.length) return []
    return ['<b>'+esc(bandName(board,row))+'만</b> 고른 '+solo.map(s=>esc(s.name)).join(', ')]
  }).join(' / ')
}

function performance(week,plan) {
  return '<div class="trio-notes"><b>'+date(week)+' 최소 '+plan.length+'박</b><ol>'+
    plan.map(beat=>'<li>'+esc(beat.item.name)+'</li>').join('')+'</ol></div>'
}

export function trioPoster(board,group,before=null,previousWeek='') {
  const {q,rows,max,wins,total,choices,common,required}=group
  const names=rs=>rs.map(r=>esc(bandName(board,r))).join(', ')
  const title=q.topic==='music'?'앱':'이름'
  const first=before?phrase(before):[],second=phrase(rows)
  const then=first.length,now=second.length
  const solo=oneOfAKind(board,group)
  const reason=solo?'<strong>1~3위 기준</strong> '+solo:''
  const when=before?date(previousWeek)+' / '+date(board.week):date(board.week)
  const together=priorOrder(rows,before)
  const hear=(then?then+'박 → ':'')+now+'박 듣기'
  const best=choices.find(c=>c.count===max)
  const commonSet=common.length>=3&&common.length!==rows.length?
    '<p>'+names(common)+' '+common.length+'곳의 첫 세 이름은 순서를 빼면 똑같아요. '+common[0].stops.map(s=>esc(s.name)).join(', ')+'.</p>':''
  const fact=before?'<p>'+rows.length+'곳 모두 1~3위에 든 이름이 두 주 내내 같아요. 순서를 지키면서 같은 이름을 함께 울리면 지난번엔 '+then+'박, 다음엔 '+now+'박이 가장 짧아요.</p>':''
  const shared=common.length>=3?phrase(common).length:0
  const cost=shared>3 && shared+total-3===now?
    '<p>같은 세 이름을 고른 '+common.length+'곳만 합쳐도 순서가 엇갈려 '+shared+'박이 필요해요. 여기에 나머지 '+(total-3)+'개가 한 박씩 더해져요.</p>':''
  const proof=(before?performance(previousWeek,first):'')+performance(board.week,second)
  const rowButtons=rows.map(r=>'<button type="button" class="voice" data-voice="'+r.lane+'" aria-pressed="false" disabled><span class="voice-light" aria-hidden="true"></span>'+
    '<strong>'+esc(bandName(board,r))+'</strong><span class="voice-picks">'+r.stops.map(s=>'<span class="pick-name">'+esc(s.name)+'</span>').join('<i aria-hidden="true"> › </i>')+'</span></button>').join('')
  const dig=digPoster(board,group,before,previousWeek,then,now)
  const meter=Array.from({length:max},()=>'<i></i>').join('')
  return `<section id="trio" data-topic="${group.topic}" data-before="${together}" tabindex="-1" aria-labelledby="trio-title">
  <header><button type="button" data-jump="game" aria-description="선곡전으로 돌아가기">${icon('next')}선곡전</button><strong>이번 주 미션</strong><a href="${esc(source(board,q.topic))}" target="_blank" rel="noopener noreferrer">${esc(topicsKO[q.topic])} 원문 ${icon('eject')}</a></header>
  <h2 id="trio-title">AI 세 곳으로 ${title} <em>${max}개</em> 모으기</h2>
  <p class="trio-invite">세 줄을 골라요. 1~3위에 겹친 이름은 한 번만!</p>
  <div class="club">${stage()}<div class="concert-bar"${dig.change?' data-change="'+dig.change+'"':''}>
    <button type="button" data-concert disabled>${icon('play')}<span>${hear}</span></button>
    ${dig.change?dig.jump:''}
    <p class="concert-label">${dig.caption || (then?'지난주와 이번 주':rows.length+'곳의 첫 세 추천')}</p>
  </div></div>
  <div class="trio-counter"><strong class="trio-score" role="status">0개 / ${max}개</strong><span class="trio-meter" aria-hidden="true">${meter}</span><button type="button" data-clear disabled>다시 고르기</button></div>
  <div class="voices" role="group" aria-label="추천 1위부터 3위까지, 세 곳 선택">${rowButtons}</div>
  <div class="trio-response" aria-live="polite"><p class="trio-feedback">첫 멤버를 골라요. ${choices.length}가지 중 ${wins}가지가 성공해요.</p><p class="trio-reason" hidden>${reason}</p><p class="trio-names"></p><p class="trio-route"></p></div>
  <button type="button" data-swap hidden></button>
  <div class="trio-controls"><button type="button" data-trio-clip disabled>${icon('play')}<span>내 합주 듣기</span></button><a class="trio-go" hidden>이 셋으로 7판</a></div>
  <p class="trio-line" role="status"></p>
  ${dig.change?'':dig.jump}
  <details class="trio-proof">
    <summary>어떤 조합이 가장 많이 찾을까?</summary>
    <p>${esc(q.question)}</p>${commonSet}
    <p>세 줄을 고르는 ${choices.length}가지 중 ${wins}가지가 ${max}개를 찾아요. ${required.length&&wins>1?'모든 성공 조합에 '+names(required)+' 포함! ':''}${names(best.rows)} 조합으로 해 보세요.</p>
    <p>${rows.length}곳이 고른 이름은 모두 ${total}개예요. 위에서 각 줄을 누르면 적힌 순서대로 모여요.</p>
    <h3>몇 박이면 모두 울릴까?</h3>
    <p>맨 앞에 나온 같은 이름은 한 박에 함께 울려요. 각 줄의 순서를 지키는 가장 짧은 연주 중 하나예요.</p>
    ${fact}${proof}${cost}
  </details>
  <footer><span>측정 주 ${when}</span><a target="_blank" rel="noopener noreferrer" href="${esc(source(board,q.topic))}">출처: GenRank.com</a></footer>
  <a class="trio-current" href="#trio" hidden>이번 주 미션 열기</a>
  <button type="button" data-jump="game">선곡전으로 돌아가기</button>
  </section>${dig.html}`
}
