import { productionFeed } from './service.mjs'
import { start } from './web.mjs'

const feed = productionFeed(process.env)
start(feed).once('close',()=>feed.close())
