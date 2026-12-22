import { constants } from 'node:fs';
import { lstat, mkdir, open, rename, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { checkEdition, checkProgress, isPreviousWeek, validWeek } from './edition.mjs';
import { emptyBudget, validBudget } from './transport.mjs';

const FILE = 'genrank.json';
const MAX_SIZE = 512 * 1024;
const REASONS = new Set([
  '', 'pending', 'no-game', 'interrupted', 'clock', 'quota', 'rate-limit', 'invalid-data',
  'denied', 'upstream', 'upstream-stale', 'timeout', 'network',
]);

import { digest } from './digest.mjs';
export { digest };
const tag = value => typeof value === 'string' && (value === '' || /^[a-f0-9]{64}$/.test(value));
const timestamp = value => Number.isSafeInteger(value) && value >= 0 && Number.isFinite(new Date(value).getTime());

function validate(state) {
  if (state?.format !== 1 || !validBudget(state.budget) || !timestamp(state.checked) ||
      !timestamp(state.retryAt) || !Number.isSafeInteger(state.failures) || state.failures < 0 ||
      !REASONS.has(state.reason) || !tag(state.tag) ||
      (state.rejected !== null && !validWeek(state.rejected))) throw new Error('Invalid private cache');
  if (state.edition !== null) checkEdition(state.edition);
  if (state.previous != null) {
    checkEdition(state.previous);
    if (!state.edition || !isPreviousWeek(state.previous.week, state.edition.week)) {
      throw new Error('Invalid previous week');
    }
  }
  if (state.progress !== null) {
    checkProgress(state.progress);
    if (!tag(state.progress.tag)) throw new Error('Invalid refresh marker');
  }
}

// One server instance owns this directory. Losing the counters is a reason to stop, not reset.
export async function load(dir, now) {
  await mkdir(dir, { recursive: true, mode: 0o700 });
  if (!(await lstat(dir)).isDirectory()) throw new Error('Private directory required');
  let file;
  try {
    file = await open(join(dir, FILE), constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return {
      format: 1, budget: emptyBudget(now), checked: now, retryAt: 0, failures: 0, reason: '',
      tag: '', edition: null, previous: null, progress: null, rejected: null,
    };
  }
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.size > MAX_SIZE || (stat.mode & 0o077)) throw new Error('Unsafe cache file');
    const { state, checksum } = JSON.parse(await file.readFile('utf8'));
    if (digest(JSON.stringify(state)) !== checksum) throw new Error('Corrupt cache file');
    validate(state);
    return state;
  } finally {
    await file.close();
  }
}

export async function save(dir, state) {
  validate(state);
  const checksum = digest(JSON.stringify(state));
  const text = JSON.stringify({ state, checksum });
  if (Buffer.byteLength(text) > MAX_SIZE) throw new Error('Cache too large');
  const temp = join(dir, '.' + FILE + '.' + randomUUID());
  try {
    await writeFile(temp, text, { flag: 'wx', mode: 0o600, flush: true });
    await rename(temp, join(dir, FILE));
  } finally {
    await unlink(temp).catch(() => {});
  }
}
