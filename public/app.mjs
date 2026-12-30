// The travel ballot has its own controls. Older invitations still open
// directly in the same room that created them.
import {startUsage} from './lib/usage.mjs'
import {startPlay} from './lib/play.mjs'
import {tripName,tripTitle} from './lib/trip.mjs'
import {mountCoffee} from './lib/coffeeplay.mjs'
import {coffeeTitle,breakPrefix} from './lib/roundtrip.mjs'
import {mountMeeting} from './lib/meetplay.mjs'
import {meetTitle,meetRoot} from './lib/meet.mjs'
import {mountTrip} from './lib/tripplay.mjs'

const pageRoot=document.documentElement
const isTrip=hash=>hash==='#trip' || hash.startsWith('#trip/') ||
  !hash && !new URLSearchParams(location.search).has('play')
const ballot=(!pageRoot.dataset.site || document.getElementById('trip')) && isTrip(location.hash)

// A link fragment is never sent to the server. Match the tab to the room
// opened by a saved invitation, including links shared from the other room.
const icon=document.querySelector('link[rel="icon"]')
const coffee=ballot && (location.hash.startsWith(breakPrefix) ||
  (!location.hash && (!pageRoot.dataset.site || document.getElementById('meet-data'))))
const file=coffee?'cup.svg':ballot?'sail.svg':'icon.svg'
if (icon && !icon.href.endsWith('/'+file)) icon.href=new URL(file,icon.href).href
const tint=document.querySelector('meta[name="theme-color"]')
if (tint) tint.content=ballot?'#faf9f5':'#fff5d9'
const siteName=document.querySelector('meta[property="og:site_name"]')
if (siteName) siteName.content=ballot?tripName:'줄줄팡!'
if (ballot) {
  const meeting=location.hash==='#trip/meet' || location.hash.startsWith(meetRoot)
  const titleText=coffee?coffeeTitle:meeting?meetTitle:tripTitle
  if ((!pageRoot.dataset.site || pageRoot.dataset.pageKind==='home') && document.title!==titleText) {
    document.title=titleText
    const title=document.querySelector('meta[property="og:title"]')
    if (title) title.content=titleText
  }
  pageRoot.dataset.trip=''
  if (typeof __USAGE_ORIGIN__==='string') startUsage(__USAGE_ORIGIN__)
  if (coffee) mountCoffee()
  else if (meeting) mountMeeting()
  else mountTrip()
} else {
  delete pageRoot.dataset.trip
  startPlay(isTrip)
}
