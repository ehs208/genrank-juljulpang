const topics=['music','cafe','pizza']
const tripStages=new Map([
  ['trip_open','start'],['trip_edit','edit'],['trip_ready','ready'],
  ['trip_sent','sent'],['trip_received','received'],['trip_answer','answer']
])
const frequent=[
  ...['expand','wider','compare','scope','search','doors','station','exit','other','jump','time','settings','tune','change',
    'short','empty','choose','why','week','route','walk','map','source','home',
    'all','branch','more','reply','service','reset','saved','save','save_use','blocked',
    'forget','go','turn','over','resume','stop','time_check','revisit','pin','today','copy','manual','pair_open','pair_edit','pair_use','pair_receive','swap_exit','pair_reply','exchange',
    'ask','ask_preview','ask_copy','ask_receive','ask_reply','ask_return','ask_go','ask_manual','fixed','flexible','reversals','flip',
    'votes','route_go','sent_route','sent_resume','sent_new','ask_retry','ask_other','ask_late','ask_share','reply_share'].map(k=>'meet_cup_'+k),
  ...['station','swap','first','second','delay','on_time','change_stop','same_stop','rain','coupon','impossible',
    'route','ride','finish','old','compare','source','how','map','list','skip','undo','save','restore','forget',
    'preview','copy','share','manual','decline','edit','reset','brand','jump','later','clock','extra','stay','move','renew','inspect','instead','all_stops','study','ranks','beyond','example','wait_swap','wait_shift','choose_first','answers','answer','new_exit','clock_error'].map(k=>'meet_'+k),
  ...['skip','pin','options','swap','limits','restrict','drive','road_source','areas','batch','repoll','picture','decline','trade','prefer','editions','undo','reset','copy','share','week','filter','more','restore','vote','map'].map(k=>'trip_'+k),
  'check_cut','copy_bet','pass_second','copy_second','hand_second','answer_second','join_second','resume_second',
  'audio_start','audio_stop','audio_end','audio_fail','silent_range',
  'copy_song','copy_turn','copy_quiz','copy_manual','native_done','native_cancel','song_invalid','song_confirm','song_accept',
  'week_select','switch_period','beat_first','beat_retry','try_beat','retry_pair','plan_copy','plan_clear','plan_manual',
  'music_adjacent','music_count','music_together','order_all','order_tight','order_skip','omit_service','copy_comparison','copy_duo',
  ...topics.flatMap(t=>['left','right','first','retry','restore'].map(k=>t+'_'+k)),
  ...['cafe','pizza'].flatMap(t=>['map','invite','manual'].map(k=>t+'_'+k)),
  ...[2,3,4,5,6].map(n=>'top_'+n)
]
const actions=new Set(frequent.map(k=>'act_'+k))
export const steps = [
  'entry_meet_cup','meet_cup_open',
  'entry_meet','entry_meet_search','meet_open','meet_saved','meet_received','meet_invalid','meet_sent','meet_adjusted','meet_returned','meet_compare','meet_empty','meet_reached',
  'entry_trip','entry_play',...tripStages.keys(),...Array.from(tripStages.values(),k=>'trip_exit_'+k),
  'trip_revisit','trip_stale','trip_vote','trip_evidence','trip_changed_week','trip_impossible',
  'trip_fallback','trip_map','trip_tally','trip_result','trip_source','trip_manual','trip_play',
  ...actions,'entry_home','entry_fixed','entry_apps','entry_song','entry_turn','entry_quiz','entry_beat',
  'entry_puzzle','entry_cafe','entry_pizza','entry_other','active_10','active_30','active_60',
  'second_open','second_turn','second_received',
  'beat_open','beat_result','beat_song','beat_visual','beat_listen',
  'music_practice','resume_turn','return_result','music_compare','music_more','seen_turn','seen_change','seen_order','seen_beat_answer','wav',
  'song_ready','manual_select','search_from_editor','search_from_link','new_pair',
  'plan_open','brand_play','brand_ready','brand_missing','order_samples','order_method','letter_math','comparison_received','song_extend','resume_draft','duo_ready','duo_received','second_search','music_link',
  'cafe_resume','pizza_resume','music_weekly','replay_change','compare_order','evidence_link','storage_unavailable',
  ...topics.flatMap(t=>['evidence','after_pick','after_hint','use',
    'switch_start','switch_picked','switch_result','switch_used',
    'exit_start','exit_picked','exit_result','exit_used'].map(k=>t+'_'+k)),
  'js_home','js_brand','js_question','js_category',
  'music_open','cafe_open','pizza_open','puzzle_open','fallback',
  'music_pick','cafe_pick','pizza_pick','music_result','cafe_result','pizza_result',
  'hint','weekly','ranks','play_sound','beat','source','records','next',
  'song','song_search','share','map_cafe','map_pizza','puzzle_move','read_more'
]
export const screens=['narrow','landscape','wide']

export function screenGroup(width,height) {
  if (height<=520 && width>=520 && width<=925) return 'landscape'
  return width<=600?'narrow':'wide'
}

// Width is bucketed once. No URL, song, chosen names, answer or identity is sent.
export function counter(send,screen) {
  const seen=new Map()
  return step=>{
    if (!steps.includes(step) || !screens.includes(screen)) return
    const n=seen.get(step)||0
    // Repeated actions are bounded independently. Milestones count once per document.
    if (n>=(actions.has(step)?12:1)) return
    seen.set(step,n+1)
    try { Promise.resolve(send(step+'.'+screen)).catch(()=>{}) } catch {}
  }
}

// Only transient stage and fixed categories. Never correlate separate page loads.
export function journey(emit) {
  let topic,phase
  const picked=new Set(),hinted=new Set()
  return step=>{
    const key=step.split('_')[0]
    if (tripStages.has(step)) {
      topic='trip'
      phase=tripStages.get(step)
    } else if (topics.includes(key) && step===key+'_open') {
      if (topic && topic!=='trip' && topic!==key) emit(topic+'_switch_'+phase)
      topic=key
      phase='start'
      picked.delete(topic)
      hinted.delete(topic)
    } else if (topic==='trip') {
      if (step==='act_trip_reset') phase='start'
      if (step==='exit') return emit('trip_exit_'+phase)
      if (step==='puzzle_open') topic=null
    } else if (topic) {
      if (step==='hint') hinted.add(topic)
      if (step===topic+'_pick') {
        picked.add(topic)
        phase='picked'
      }
      if (step===topic+'_result' || step==='resume_turn' || (topic==='music' && (step==='beat_result' || step==='beat_song' || step==='act_answer_second' || step==='second_turn' || step==='second_received')) || step===topic+'_resume' || step==='music_link' || topic!=='music' && step==='act_'+topic+'_restore') {
        phase='result'
        if (step===topic+'_result' && picked.has(topic)) emit(topic+'_after_pick')
        if (step===topic+'_result' && hinted.has(topic)) emit(topic+'_after_hint')
      }
      if (step==='exit') return emit(topic+'_exit_'+phase)
      if (step==='use' && (phase==='result' || phase==='used')) {
        phase='used'
        return emit(topic+'_use')
      }
      if (step==='puzzle_open') {
        emit(topic+'_switch_'+phase)
        topic=null
      }
    }
    if (!['exit','use','redraw'].includes(step)) emit(step)
  }
}

let report,scan
export function reached(step) {
  report?.(step)
  if (scan && (step.endsWith('_open') || step.endsWith('_result') || step==='redraw')) scan()
}
export function action(step) { report?.('act_'+step) }

export function entryKind(hash,search='') {
  if (!hash) return new URLSearchParams(search).has('play')?'play':'home'
  if (hash.startsWith('#trip/meet/from/')) return 'meet_search'
  if (hash.startsWith('#trip/coffee/')) return 'meet_cup'
  if (hash==='#trip/meet' || hash.startsWith('#trip/meet/')) return 'meet'
  if (hash.startsWith('#trip/')) return 'trip'
  if (hash==='#side-a') return 'fixed'
  if (['#cafe','#pizza','#beat'].includes(hash)) return hash.slice(1)
  if (/^#(cafe|pizza)\/[a-f0-9]{12}$/.test(hash)) return hash.slice(1,hash.indexOf('/'))
  if (hash.startsWith('#apps/')) return 'apps'
  if (hash.startsWith('#tape/2/')) return 'song'
  if (hash.startsWith('#tape/1/')) {
    const [, , pair,title]=hash.split('/')
    return pair.endsWith('!pick')?'turn':title?'song':'quiz'
  }
  if (/^#(?:duel|solo|monday)$/.test(hash) || /^#(?:mix|p3)\//.test(hash)) return 'puzzle'
  if (/^#(?:trio|pair|dig|bluff)(?:-\d{4}-\d\d-\d\d)?$/.test(hash) ||
      /^#encore-\d{4}-\d\d-\d\d$/.test(hash)) return 'puzzle'
  return 'other'
}

function watchTime() {
  const times=[10,30,60]
  let since,elapsed=0,timer
  function update() {
    clearTimeout(timer)
    const now=performance.now()
    if (since!=null) elapsed+=now-since
    since=document.hidden?null:now
    while (times.length && elapsed>=1000*times[0]) reached('active_'+times.shift())
    if (times.length && since!=null) timer=setTimeout(update,Math.ceil(1000*times[0]-elapsed))
  }
  document.addEventListener('visibilitychange',update)
  update()
}

const visible=new Map([
  ['.tp-turn','seen_turn'],['.tp-more','music_more'],['[data-tp=again]','seen_change'],
  ['.tp-board-score','seen_order'],['.bt-reveal','seen_beat_answer'],
  ['.tp-read','music_evidence'],['.out-facts','evidence']
])
function watchSections() {
  if (!('IntersectionObserver' in window)) return
  const observer=new IntersectionObserver(entries=>{
    for (const item of entries) {
      if (!item.target.isConnected || !item.isIntersecting || item.intersectionRect.height<1) continue
      const key=item.target.matches('.out-facts')?
        document.querySelector('.tp-choices [aria-current]')?.dataset.topic+'_evidence':
        visible.get([...visible.keys()].find(s=>item.target.matches(s)))
      if (key) reached(key)
      observer.unobserve(item.target)
    }
  })
  // Views are replaced when the player changes round or topic.
  let scheduled=false
  const scan=()=>{
    if (scheduled) return
    scheduled=true
    requestAnimationFrame(()=>{
      scheduled=false
      observer.disconnect()
      document.querySelectorAll([...visible.keys()].join(',')).forEach(el=>observer.observe(el))
    })
  }
  return scan
}

const sources='a[href^="https://www.genrank.com/ko-kr/q/"],a[href^="https://www.genrank.com/ko-kr/e/"]'
const clicks=[
  ['[data-entry-play]','brand_play'],
  ['.tp-clue:not([open]) summary','hint'],
  ['.tp-samples:not([open]) summary','order_samples'],
  ['.tp-order-method:not([open]) summary','order_method'],
  ['.tp-compare-math:not([open]) summary','letter_math'],
  ['[data-tp=live],[data-tp=switch]','weekly'],
  ['[data-depth],[data-week-pick],[data-step]','ranks'],
  ['[data-tp=listen],[data-tp=slow],[data-tp=reverse],[data-tp=flip],[data-tp=again],[data-beat=play]','play_sound'],
  ['[data-tp=ear],[data-beat=see],[data-choice]','beat'],
  [sources,'source'],
  ['[data-tp=book],.tp-book:not([open]) summary','records'],
  ['[data-tp=next],[data-out-next]','next'],
  ['[data-beat=write],[data-tp=write],[data-tp=gift],[data-tp=reply],[data-tp=extend]','song'],
  ['.tp-listen a,.picked a,.sc-links a','song_search'],
  ['[data-tp=make],[data-tp=propose],[data-tp=pass],[data-tp=native],[data-out-invite],[data-tp=share],[data-action=share]','share'],
  ['#puzzle-notes:not([open])>summary,.tp-values:not([open]) summary,.out-rows:not([open])>summary,[data-jump=journal]','read_more']
]

export function startUsage(origin) {
  if (!origin || location.origin!==origin || report ||
      navigator.doNotTrack==='1' || navigator.globalPrivacyControl===true) return
  const screen=screenGroup(window.innerWidth,window.innerHeight)
  report=journey(counter(code=>fetch('/usage',{
    method:'POST',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',
    keepalive:true,redirect:'error',headers:{'X-Play-Step':code}
  }),screen))
  // Static and freshly generated pages share the same fixed category.
  const page=document.documentElement.dataset
  const kind=page.pageKind || page.live || (page.trip!=null?'home':undefined)
  if (kind==='home' || location.hash) reached('entry_'+entryKind(location.hash,location.search))
  watchTime()
  if (page.trip==null) scan=watchSections()
  window.addEventListener('pagehide',()=>reached('exit'),{once:true})
  reached('js_'+kind)
  document.addEventListener('click',e=>{
    if (!(e.target instanceof Element) || e.target.closest(':disabled,[inert]')) return
    // Trip controls report their own actions. Only the shared source total also applies here.
    if (page.trip!=null) {
      if (e.target.closest(sources)) reached('source')
      return
    }
    if (e.target.closest('[data-out-map]')) {
      const topic=document.querySelector('.tp-choices [aria-current]')?.dataset.topic
      reached('map_'+topic)
      action(topic+'_map')
      reached('use')
      return
    }
    if (e.target.closest('.tp-listen a,.picked a,.sc-links a')) {
      if (e.target.closest('[data-track="1"],[data-preview="1"],.sc-links')) reached('second_search')
      reached(e.target.closest('.tp-preview')?'search_from_editor':'search_from_link')
      reached('use')
    }
    if (e.target.closest('[data-choice]')) action('try_beat')
    if (e.target.closest('[data-beat=see][aria-pressed=false]')) reached('beat_visual')
    if (e.target.closest('[data-beat=play]:not([aria-pressed=true])')) reached('beat_listen')
    if (e.target.closest(sources) && e.target.closest('.tp-pane,.out-facts,.tp-read,.entry-guide,#journal')) reached('evidence_link')
    for (const [selector,step] of clicks) if (e.target.closest(selector)) {
      reached(step)
      break
    }
  },{capture:true,passive:true})
}
