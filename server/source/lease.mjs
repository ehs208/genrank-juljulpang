import { lstat, mkdir } from 'node:fs/promises'
import { join } from 'node:path'

// A single process may update this cache. An empty SQLite transaction holds
// the OS file lock even between requests and is released on process exit.
// It contains neither the credential nor the edition. The data stays in JSON.
async function lock(dir) {
  await mkdir(dir,{ recursive:true, mode:0o700 })
  if (!(await lstat(dir)).isDirectory()) throw Error('Private directory required')
  const path = join(dir,'owner.sqlite')
  const info = await lstat(path).catch(e=>{
    if (e.code !== 'ENOENT') throw e
    return null
  })
  if (info && !info.isFile()) throw Error('Invalid owner file')
  const { DatabaseSync } = await import('node:sqlite')
  const db = new DatabaseSync(path)
  try {
    db.exec('BEGIN IMMEDIATE')
    return db
  } catch (err) {
    db.close()
    throw err
  }
}

export function exclusive(dir, read) {
  let lease, closing = false, readers = 0
  async function feed(reference) {
    if (closing) return { state:'unavailable', reason:'storage' }
    readers++
    try {
      if (!lease) lease = lock(dir).catch(err => { lease = null; throw err })
      await lease
      return await read(reference)
    } catch (err) {
      return { state:'unavailable', reason:err?.errcode === 5 ? 'cache-busy' : 'storage' }
    } finally {
      if (!--readers && closing) await release()
    }
  }
  async function release() {
    const held = lease
    lease = null
    if (held) (await held).close()
  }
  feed.close = async () => {
    closing = true
    if (!readers) await release()
  }
  return feed
}
