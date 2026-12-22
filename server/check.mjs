import { pathToFileURL } from 'node:url'
import { productionFeed } from './service.mjs'

// Use the same buildRun gate as the web process. Print only the issue
// identity and aggregate counts, never the credential, source text or cache path.
export async function check(env, options = {}) {
  const feed = productionFeed(env, options)
  const { state, reason, reference, week, version, services, questions } = await feed().finally(feed.close)
  const lines = questions?.flatMap(q => q.lines) ?? []
  const report = {
    state, reason, reference, week, version,
    services: services?.length ?? 0, questions: questions?.length ?? 0, lines: lines.length,
    stops: lines.reduce((total, line) => total + line.stops.length, 0),
    citations: lines.reduce((total, line) => total + line.domains.length, 0)
  }
  const ok = (state === 'live' || (state === 'cached' && !options.fresh)) &&
    report.services >= 3 && report.questions >= 3
  return { ok, report }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const fresh = process.argv.includes('--fresh')
  const { ok, report } = await check(process.env, { fresh })
  console.log(JSON.stringify(report))
  if (!ok) process.exitCode = 1
}
