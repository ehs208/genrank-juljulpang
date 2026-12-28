import { fileURLToPath } from 'node:url'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { load, digest } from '../source/store.mjs'
import { publicationStart } from '../source/publication.mjs'
import { makeBoard } from '../show.mjs'
import { exportSite } from './build.mjs'
import { siteUrl } from './model.mjs'
import {tripName} from '../../public/lib/trip.mjs'

const { SITE_URL, SITE_DIR, GENRANK_CACHE_DIR, GENRANK_UPDATE_TAG }=process.env
const now=Date.now()
try {
  const site=siteUrl(SITE_URL)
  const path=resolve(GENRANK_CACHE_DIR || fileURLToPath(new URL('../../.cache',import.meta.url)))
  const data=await load(path,now)
  const tag=GENRANK_UPDATE_TAG?.trim()
  if (!data.edition || data.progress || data.reason || (tag && data.tag!==digest(tag)) ||
      data.rejected===data.edition.week || data.checked>now) throw Error('Complete collection first')
  const board={state:'cached',...makeBoard(data.edition)}
  const previous=data.previous && {state:'archive',...makeBoard(data.previous)}
  const issue=publicationStart(board.week,now)
  const pathToEncore=process.env.SITE_ENCORE_FILE
  const encore=pathToEncore ? JSON.parse(await readFile(resolve(pathToEncore),'utf8')) : undefined
  const result=await exportSite({site,board,previous,encore,now:issue,target:SITE_DIR || 'dist'})
  console.log(tripName,result.week,result.pages+'개 주소',result.files+'개 파일',result.bytes+' bytes')
} catch (error) {
  const safe=['Complete collection first','No current issue','Choose a new output directory',
    'SITE_URL must be an HTTPS site or a directory on it','Invalid public hostname',
    'Playwright and Chromium are required','Korean font required']
  console.error(safe.includes(error.message) ? error.message : '정적 사이트 생성 실패. 저장본, 브라우저와 출력 위치를 확인하세요.')
  process.exitCode=1
}
