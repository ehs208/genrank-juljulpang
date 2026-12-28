// A dated pair of worked examples, independent of the weekly feed.
// Island names, public page slugs and measured positions through sixth only.
// An unreported rank stays empty. No provider response or text is embedded.
// Scope invitation indices to this island question only. A refresh to
// another topic must not break a link. This is a version tag, not a secret.
export function islandTag(week,version,question,rows) {
  const data=JSON.stringify([version,question,rows.map(r=>[r.service,r.stops.map(s=>[s.id,s.name,s.rank])])])
  let mark=2166136261
  for (let i=0;i<data.length;i++) mark=Math.imul(mark ^ data.charCodeAt(i),16777619)
  return week.replaceAll('-','')+data.length.toString(16).padStart(4,'0')+(mark>>>0).toString(16).padStart(8,'0')
}
export const examples = [
  {week:'2026-12-20', version:'7.2',
    question:'여행하기 가장 좋은 섬은 어디인가?', rows:[
      {service:"GPT-6 Luna", stops:[["2a86adf0f4ae","오키나와",1],["09fff0632c0d","발리",3],["29be491c59a2","제주",5]]},
      {service:"Naver AI Briefing", stops:[["9dec3be61ffc","남이섬",1],["b6309ea9701f","청산도",2],["76a071c282eb","우도",3],["29be491c59a2","제주",4],["af22576a668c","강화도",5],["e9b5c68315fd","교동도",6]]},
      {service:"Claude Haiku 5.5", stops:[["07f1942f6847","세인트루시아",1],["6dd0569887b5","아루바",2],["62a872d766a1","푸껫",3],["b58d140ccb6a","프라슬린(Praslin)",4],["ca235549050b","마데이라",5],["09fff0632c0d","발리",6]]},
      {service:"Gemini 3.5 Flash-Lite", stops:[["2ae52cd0c4f7","몰디브",1],["d1b7f524cc5e","산토리니",2],["436ae13c496e","크레타",3],["c1667431b571","팔라완",4],["0d9ab2abfcbe","코론 섬",6]]},
      {service:"Google AI Overviews", stops:[["29be491c59a2","제주",1],["32544b4be898","울릉도",2],["7f98ba266a49","선재도",3],["70c052f728a5","소매물도",4],["6924cd77747a","선유도",5],["09fff0632c0d","발리",6]]},
      {service:"Naver AI Tab", stops:[["af22576a668c","강화도",1],["6924cd77747a","선유도",2],["fd188c797cf5","남해도",3],["b6309ea9701f","청산도",4],["2ae52cd0c4f7","몰디브",5],["0d9ab2abfcbe","코론 섬",6]]},
    ].map(({service,stops})=>({service,stops:stops.map(([id,name,rank])=>({id,name,rank}))})),
    origins:{"2a86adf0f4ae":"오키나와","09fff0632c0d":"발리","29be491c59a2":"제주","9dec3be61ffc":"남이섬","b6309ea9701f":"청산도","76a071c282eb":"우도","af22576a668c":"강화도","e9b5c68315fd":"교동도","07f1942f6847":"세인트루시아","6dd0569887b5":"아루바","62a872d766a1":"푸껫","b58d140ccb6a":"프라슬린-praslin","ca235549050b":"마데이라","2ae52cd0c4f7":"몰디브","d1b7f524cc5e":"산토리니","436ae13c496e":"크레타","c1667431b571":"팔라완","0d9ab2abfcbe":"코론-섬","32544b4be898":"울릉도","7f98ba266a49":"선재도","70c052f728a5":"소매물도","6924cd77747a":"선유도","fd188c797cf5":"남해도"}},
  {week:'2026-12-13', version:'7.1',
    question:'여행하기 가장 좋은 섬은 어디인가?', rows:[
      {service:"GPT-6 Luna", stops:[["29be491c59a2","제주",1],["32544b4be898","울릉도",2],["5e94b21a6981","거제도",3],["76a071c282eb","우도",4]]},
      {service:"Naver AI Briefing", stops:[["76a071c282eb","우도",1],["32544b4be898","울릉도",2],["ceb015b2efb4","마라도",3],["a280eefa7a48","가파도",4],["3ac913d55706","추자도",5],["9dec3be61ffc","남이섬",6]]},
      {service:"Claude Haiku 5.5", stops:[["09fff0632c0d","발리",1],["e59346a44480","마요르카",2],["6dd0569887b5","아루바",3],["3684c2139d00","코 사무이",4],["2ae52cd0c4f7","몰디브",5],["e9aab341b921","에콰도르 갈라파고스 제도",6]]},
      {service:"Gemini 3.5 Flash-Lite", stops:[["2ae52cd0c4f7","몰디브",1],["d1b7f524cc5e","산토리니",3],["27b8fded10a2","미코노스",4],["09fff0632c0d","발리",5],["6bc357fd51a3","누사 렘봉안",6]]},
      {service:"Google AI Overviews", stops:[["29be491c59a2","제주",1],["32544b4be898","울릉도",2],["5e94b21a6981","거제도",3],["70c052f728a5","소매물도",4],["76a071c282eb","우도",5]]},
      {service:"Naver AI Tab", stops:[["29be491c59a2","제주",1],["08120226a4cf","하와이",2],["9150ee4c051b","오아후",3],["168c6781affb","마우이",4],["495bacdf280d","가고시마 섬",5],["7f474ec50ccd","아마미오시마",6]]},
    ].map(({service,stops})=>({service,stops:stops.map(([id,name,rank])=>({id,name,rank}))})),
    origins:{"29be491c59a2":"제주","32544b4be898":"울릉도","76a071c282eb":"우도","9dec3be61ffc":"남이섬","09fff0632c0d":"발리","6dd0569887b5":"아루바","2ae52cd0c4f7":"몰디브","d1b7f524cc5e":"산토리니","70c052f728a5":"소매물도"}},
].map(w=>({...w,reference:islandTag(w.week,w.version,w.question,w.rows)}))
