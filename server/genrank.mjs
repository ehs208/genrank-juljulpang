import {
  HOUR, DAY, SLUGS, SourceError, assemble, completedWeek, isPreviousWeek, parsePart, startKST, sunday,
} from './source/edition.mjs';
import { load, save, digest } from './source/store.mjs';
import { request, reserve } from './source/transport.mjs';
import { unavailable } from '../public/lib/http.mjs';

function result(state, reason, edition, time) {
  return { state, reason, edition, checkedAt: new Date(time).toISOString() };
}

function fallback(record, reason, time) {
  const edition = record?.edition ?? null;
  return result(edition ? 'stale' : 'unavailable', reason, edition, time);
}

const inWindow = (week, current) => week === current || isPreviousWeek(week, current);

// Older caches may still carry the superseded edition alongside its rejection.
// Only an independently verified prior week can replace it.
function retainEditions(state, current) {
  const { previous, edition, rejected } = state;
  if (previous && (previous.week === rejected || !isPreviousWeek(previous.week, current))) {
    state.previous = null;
  }
  if (edition && (edition.week === rejected || !inWindow(edition.week, current))) {
    state.edition = state.previous ?? null;
    state.previous = null;
  }
  return previous !== state.previous || edition !== state.edition;
}

function postpone(state, error, time) {
  // Only the rejected issue is closed for a week. A new Sunday may have
  // started between validating the old questions and setting the delay.
  state.reason = error.reason === 'no-game' && state.rejected !== sunday(time)
    ? 'pending' : error.reason;
  if (state.reason === 'no-game') {
    state.failures = 0;
    state.retryAt = startKST(state.rejected) + 7 * DAY;
  } else if (state.reason === 'pending') {
    state.failures = 0;
    state.retryAt = time + HOUR;
  } else {
    state.failures = Math.min(4, state.failures + 1);
    const wait = Math.min(6, 2 ** (state.failures - 1)) * HOUR;
    state.retryAt = Math.max(time + wait, error.retryAt);
  }
}

// Construct once at server startup. No read() argument can select a URL, date or refresh.
export function createSource({
  key, cacheDir, fetchImpl = globalThis.fetch, now = Date.now, accept = () => true, updateTag = '', fresh = false,
} = {}) {
  const marker = typeof updateTag === 'string' && updateTag.trim() ? digest(updateTag.trim()) : '';
  // An explicit key check requests one live verification without changing the operator's update tag.
  let verifyOnce = fresh === true;
  let record;
  let checking;
  let refreshing = false;
  let runsCache;

  function playable(edition) {
    try { return !!edition && accept(structuredClone(edition)) === true; }
    catch { return false; }
  }

  async function fetchPart(state, path, etag) {
    const time = now();
    reserve(state.budget, time);
    // Count the request before sending. A restart can serve only the previous verified edition.
    state.checked = time;
    state.reason = 'interrupted';
    state.retryAt = time + HOUR;
    // If the process dies after obtaining the last correction response, its outcome is unknown
    // on restart. Do not let that checkpoint reissue a potentially revoked edition.
    const progress = state.progress;
    const replacing = path.startsWith('/questions/') && progress.week === state.edition?.week &&
      progress.parts.length === SLUGS.length - 1;
    await save(cacheDir, replacing ? { ...state, edition: state.previous ?? null, previous: null } : state);
    return request({ path, key, etag, fetchImpl, now, budget: state.budget });
  }

  async function refresh(state, tag, verify) {
    const current = sunday(now());
    const correction = verify || tag !== state.tag;
    const begin = week => ({ week, tag, parts: [], ...(verify ? { fresh: true } : {}) });
    if (correction && (state.progress?.tag !== tag || (verify && !state.progress.fresh))) {
      state.progress = begin(current);
    }
    const previousRuns = runsCache?.current === current ? runsCache : null;
    const runs = await fetchPart(state, '/runs?language=ko&scope=national&weeks=4', previousRuns?.etag);
    const week = runs.unchanged ? previousRuns.week : completedWeek(runs.data, now());
    if (!runs.unchanged) runsCache = { current, week, etag: runs.etag };
    if (!week || !inWindow(week, sunday(now())) || (state.edition && week < state.edition.week) ||
        (state.rejected && week < state.rejected)) throw new SourceError('pending');
    if (!correction && (state.edition?.week === week || state.rejected === week)) {
      throw new SourceError('pending');
    }

    if (state.progress?.week !== week || state.progress.tag !== tag) {
      state.progress = begin(week);
    }
    const { parts } = state.progress;
    for (const slug of SLUGS.slice(parts.length)) {
      const path = '/questions/' + slug + '/results?language=ko&week=' + week;
      const response = await fetchPart(state, path);
      const part = response.missing ? null : parsePart(response.data, slug, week);
      parts.push(part);
    }

    // Never publish part of a refresh. A contradictory batch must be rebuilt as a unit.
    state.progress = begin(week);
    const candidate = assemble(week, parts);
    state.progress = null;
    state.tag = tag;
    if (!playable(candidate)) {
      state.rejected = week;
      throw new SourceError(week === sunday(now()) ? 'no-game' : 'pending');
    }
    state.rejected = null;
    // Only the preceding weekly issue can be reopened by an invitation.
    // Never keep the superseded version of a corrected issue.
    if (state.edition && state.edition.week !== week) {
      state.previous = isPreviousWeek(state.edition.week, week) ? state.edition : null;
    }
    state.edition = candidate;
    if (week !== sunday(now())) throw new SourceError('pending');
    state.reason = '';
    state.retryAt = 0;
    state.failures = 0;
  }

  async function check() {
    const time = now();
    const current = sunday(time);
    if (!record) {
      const stored = await load(cacheDir, time);
      if (retainEditions(stored, sunday(Math.max(time, stored.checked)))) await save(cacheDir, stored);
      // Validate a saved archive once on startup. Unknown invitations must never
      // trigger another pass through the level solver.
      if (stored.previous && !playable(stored.previous)) stored.previous = null;
      if (stored.edition && !playable(stored.edition)) {
        const rejectedCurrent = stored.edition.week === current;
        if (!stored.rejected || stored.edition.week > stored.rejected) stored.rejected = stored.edition.week;
        stored.edition = stored.previous ?? null;
        stored.previous = null;
        if (rejectedCurrent && !stored.reason) postpone(stored, new SourceError('no-game'), time);
      }
      record = stored;
    }
    if (time < record.checked) {
      const safe = record.edition && inWindow(record.edition.week, current);
      return fallback(safe ? record : null, 'clock', record.checked);
    }
    retainEditions(record, current);
    // An interrupted correction can outlive the process that requested it.
    const tag = marker && marker !== record.tag ? marker : record.progress?.tag ?? record.tag;
    const verify = verifyOnce || record.progress?.fresh === true;
    const correction = verify || tag !== record.tag;
    if (!correction && !record.reason && record.edition?.week === current) {
      return result('cached', '', record.edition, record.checked);
    }
    // A new operator tag can verify a replacement credential once. Server limits still apply.
    const recheck = (verifyOnce || (correction && tag !== record.progress?.tag)) &&
      (record.reason === 'no-game' || (record.reason === 'denied' && time >= record.budget.retryAt));
    if (time < record.retryAt && !recheck) {
      return fallback(record, record.reason, record.checked);
    }

    refreshing = true;
    const next = structuredClone(record);
    // An explicit check is always a new batch. Only an ordinary restart may
    // resume the unfinished questions from a prior verification.
    if (verifyOnce) next.progress = null;
    verifyOnce = false;
    try {
      await refresh(next, tag, verify);
    } catch (error) {
      if (!(error instanceof SourceError)) throw error;
      if (error.reason === 'denied' && next.progress) next.progress.parts = [];
      postpone(next, error, now());
    }
    next.checked = now();
    retainEditions(next, sunday(next.checked));
    // After a confirmed correction, readers must await the commit even if that write fails.
    if (next.tag !== record.tag || (verify && !next.progress)) record = null;
    await save(cacheDir, next);
    record = next;
    return next.reason ? fallback(next, next.reason, next.checked) :
      result('live', '', next.edition, next.checked);
  }

  async function read() {
    if (!key) return fallback(null, 'missing-key', now());
    if (typeof key !== 'string' || !/^grk_[!-~]+$/.test(key)) return fallback(null, 'invalid-key', now());
    if (refreshing && record?.edition && inWindow(record.edition.week, sunday(now()))) {
      return structuredClone(fallback(record, 'refreshing', record.checked));
    }
    if (!checking) {
      checking = check().catch(() => {
        const previous = record;
        record = null;
        return fallback(previous, 'storage', previous?.checked ?? now());
      }).finally(() => {
        checking = null;
        refreshing = false;
      });
    }
    let answer = await checking;
    // Saving and error recovery can themselves cross the KST week boundary.
    const time = now();
    if (answer.edition && !inWindow(answer.edition.week,sunday(time))) {
      answer = fallback(null,answer.reason || 'pending',time);
    }
    // Expose only the saved delay for this failure, never an in-flight reservation.
    if (answer.state === 'unavailable' && answer.reason === record?.reason) {
      return { ...answer, ...unavailable(answer.reason, record.retryAt, time) };
    }
    if (answer.edition && answer.edition.week !== sunday(time) && answer.state !== 'stale') {
      return structuredClone(result('stale','pending',answer.edition,time));
    }
    return structuredClone(answer);
  }

  function previous() {
    if (!key || !record?.previous || !record.edition || record.edition.week !== sunday(now())) return null;
    return structuredClone(record.previous);
  }

  return { read, previous };
}
