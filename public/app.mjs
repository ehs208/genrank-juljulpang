// The travel ballot has its own controls. Older invitations still open
// directly in the same room that created them.
import {startUsage} from './lib/usage.mjs'
import {startPlay} from './lib/play.mjs'
import {mountTrip} from './lib/tripplay.mjs'

const pageRoot=document.documentElement
const isTrip=hash=>hash==='#trip' || hash.startsWith('#trip/') ||
  !hash && !new URLSearchParams(location.search).has('play')
if ((!pageRoot.dataset.site || document.getElementById('trip')) && isTrip(location.hash)) {
  pageRoot.dataset.trip=''
  if (typeof __USAGE_ORIGIN__==='string') startUsage(__USAGE_ORIGIN__)
  mountTrip()
} else {
  delete pageRoot.dataset.trip
  startPlay(isTrip)
}
