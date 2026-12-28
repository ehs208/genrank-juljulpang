// Mainland road connections checked on 2026-12-28. Not a live traffic feed.
// The local name "선유도" is used only in its Gunsan interpretation.
const roads=new Map(Object.entries({
  "강화도":["김포에서 강화대교 또는 초지대교","인천시","https://www.incheon.go.kr/world/wd020302/3056254"],
  "교동도":["강화도에서 교동대교","인천투어","https://itour.incheon.go.kr/ssst/ssst/detail.do?cotId=ITD21123011001383939","신분증 지참, 검문소 안내 확인","https://itour.incheon.go.kr/thmtour/thmtour/detail.do?cotId=ITA26070810034793821"],
  "선재도":["시화방조제, 대부도, 선재대교","인천교육청","https://isptc.ice.go.kr/isptc/sub.do?ci=0106_2&mi=206"],
  "선유도":["군산 신시도에서 무녀도 경유","군산시","https://www.gunsan.go.kr/tour/m2197"],
  "남해도":["하동에서 노량대교","국토교통부","https://www.korea.kr/news/policyNewsView.do?newsId=148853814"],
  "거제도":["통영에서 신거제대교","한국학중앙연구원","https://encykorea.aks.ac.kr/Article/E0001877"]
}).map(([key,[via,source,url,note,rule]])=>
  [key,{name:key==='선유도'?'군산 선유도':key,via,source,url,note,rule}]))
export const crossing=name=>roads.get(name)
export const travelName=name=>crossing(name)?.name || name
export const driveSet=found=>found.active.filter(p=>crossing(p.name))
export const roadTrip=found=>(!!found.choice.drive || !!found.choice.only) && found.active.length>0 &&
  found.active.every(p=>crossing(p.name))
export function offerRoads(found) {
  const {paired,choice}=found
  if (paired || choice.only || choice.drive) return false
  const roads=driveSet(found)
  return choice.pin?roads.some(p=>p.id===choice.pin):roads.length>0
}

// Compare observed ranks, not distinct destinations. Repeated ranks cannot
// be assigned to a single slot without guessing, so skip ambiguous charts.
export function answersByPlace(weeks,domestic) {
  if (weeks.length!==2) return
  const groups=[]
  for (const [label,test] of [['구글 AI 개요',/^Google AI Overviews$/],['Gemini',/^Gemini(?: |$)/]]) {
    const rows=[]
    for (const w of weeks) {
      const matches=w.rows.filter(r=>test.test(r.service))
      if (matches.length!==1) return
      const {stops,service}=matches[0]
      const cells=Array.from({length:5},(_,i)=>stops.filter(p=>p.rank===i+1))
      if (cells.some(c=>c.length>1) || !cells.some(c=>c.length)) return
      rows.push({week:w,service,items:cells.map(([p])=>p?{...p,local:domestic(p.name)}:null)})
    }
    const all=rows.flatMap(r=>r.items)
    const known=all.filter(Boolean).length
    groups.push({label,rows,known,local:all.filter(p=>p?.local).length})
  }
  return groups
}
