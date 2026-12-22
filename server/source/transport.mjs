import { DAY, HOUR, localDate, startKST, SourceError } from './edition.mjs';

const ORIGIN = 'https://www.genrank.com/api/v2';
const MINUTE = 60_000;
const MAX_BYTES = 2 * 1024 * 1024;

export function emptyBudget(time) {
  return { day: localDate(time), daily: 0, monthly: 0, recent: [], retryAt: 0 };
}

export function validBudget(budget) {
  const count = (n, max) => Number.isSafeInteger(n) && n >= 0 && n <= max;
  return budget && typeof budget.day === 'string' && /^\d{4}-\d\d-\d\d$/.test(budget.day) &&
    localDate(startKST(budget.day)) === budget.day && count(budget.daily, 100) &&
    count(budget.monthly, 1000) && count(budget.retryAt, Number.MAX_SAFE_INTEGER) &&
    Array.isArray(budget.recent) && budget.recent.length <= 10 &&
    budget.recent.every((t, i) => count(t, Number.MAX_SAFE_INTEGER) && (!i || budget.recent[i - 1] <= t));
}

function nextMonth(day) {
  const next = new Date(day + 'T00:00:00Z');
  next.setUTCMonth(next.getUTCMonth() + 1, 1);
  return startKST(next.toISOString().slice(0, 10));
}

// Charge the local allowance before each request, even on timeouts and 304s.
export function reserve(budget, now) {
  const day = localDate(now);
  if (day < budget.day || budget.recent.at(-1) > now) throw new SourceError('clock');
  if (day.slice(0, 7) !== budget.day.slice(0, 7)) budget.monthly = 0;
  if (day !== budget.day) budget.daily = 0;
  budget.day = day;
  budget.recent = budget.recent.filter(t => t > now - MINUTE);
  if (budget.monthly >= 1000) throw new SourceError('quota', nextMonth(day));
  if (budget.daily >= 100) throw new SourceError('quota', startKST(day) + DAY);
  if (now < budget.retryAt) throw new SourceError('rate-limit', budget.retryAt);
  if (budget.recent.length >= 10) throw new SourceError('rate-limit', budget.recent[0] + MINUTE);
  budget.recent.push(now);
  budget.daily++;
  budget.monthly++;
}

function integer(value) {
  if (!/^\d+$/.test(value)) return null;
  const n = Number(value);
  return Number.isSafeInteger(n) ? n : null;
}

function observe(budget, headers, now) {
  // A request crossing KST midnight may already count in the new day.
  const day = localDate(now);
  if (day > budget.day) {
    if (day.slice(0, 7) !== budget.day.slice(0, 7)) budget.monthly = 1;
    budget.day = day;
    budget.daily = 1;
  }
  const daily = integer(headers.get('X-Quota-Remaining'));
  const monthly = integer(headers.get('X-Quota-Month-Remaining'));
  if (daily !== null) budget.daily = Math.max(budget.daily, 100 - daily);
  if (monthly !== null) budget.monthly = Math.max(budget.monthly, 1000 - monthly);
  const remaining = integer(headers.get('X-RateLimit-Remaining'));
  if (remaining !== null) {
    // Keep a conservative allowance even if the next response omits this account-wide header.
    while (budget.recent.length < 10 - remaining) budget.recent.push(now);
  }
  if (remaining === 0) {
    const reset = integer(headers.get('X-RateLimit-Reset')) * 1000;
    budget.retryAt = Number.isSafeInteger(reset) && reset > now ? reset : now + MINUTE;
  }
}

function retryTime(headers, now) {
  const value = headers.get('Retry-After');
  if (!value) return 0;
  const wait = integer(value);
  const retry = wait === null ? Date.parse(value) : now + wait * 1000;
  return Number.isSafeInteger(retry) && retry > now ? retry : 0;
}

async function readJSON(response, maxBytes) {
  if (!response.body || Number(response.headers.get('Content-Length')) > maxBytes) {
    throw new SourceError('invalid-data');
  }
  const chunks = [];
  let bytes = 0;
  for await (const chunk of response.body) {
    bytes += chunk.byteLength;
    if (bytes > maxBytes) throw new SourceError('invalid-data');
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks, bytes).toString('utf8'));
  } catch {
    throw new SourceError('invalid-data');
  }
}

async function handle(response, budget, time, etag) {
  const { status, headers } = response;
  observe(budget, headers, time);
  const retry = retryTime(headers, time);
  if (status === 401 || status === 403) {
    budget.retryAt = Math.max(budget.retryAt, retry);
    throw new SourceError('denied', Math.max(time + 6 * HOUR, retry));
  }
  if (status !== 429 && headers.has('X-GenRank-Stale')) throw new SourceError('upstream-stale', retry);
  if (status === 429 || status === 404) {
    let code;
    try { code = (await readJSON(response, 4096))?.code; } catch { /* HTTP status still applies. */ }
    if (status === 404) {
      if (code === 'NOT_FOUND' || code === 'WEEK_NOT_MEASURED') return { missing: true };
      throw new SourceError('upstream');
    }
    const quota = code === 'QUOTA_EXCEEDED' || budget.daily >= 100 || budget.monthly >= 1000;
    throw new SourceError(quota ? 'quota' : 'rate-limit', retry);
  }
  if (status === 304 && etag && (!headers.has('ETag') || headers.get('ETag') === etag)) {
    return { unchanged: true };
  }
  if (status !== 200) throw new SourceError('upstream', retry);
  const tag = headers.get('ETag');
  return {
    data: await readJSON(response, MAX_BYTES),
    etag: /^"[a-zA-Z\d_.:-]{1,128}"$/.test(tag) && !/grk_/i.test(tag) ? tag : null,
  };
}

export async function request({ path, key, etag, fetchImpl, now, budget }, timeout = 5_000) {
  const controller = new AbortController();
  const headers = { Authorization: 'Bearer ' + key, Accept: 'application/json' };
  if (etag) headers['If-None-Match'] = etag;
  let timer;
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new SourceError('timeout'));
    }, timeout);
  });
  async function fetchOnce() {
    const response = await fetchImpl(ORIGIN + path, {
      method: 'GET', headers, redirect: 'error', signal: controller.signal,
    });
    try {
      return await handle(response, budget, now(), etag);
    } finally {
      if (response.body && !response.body.locked && !response.bodyUsed) {
        void response.body.cancel().catch(() => {});
      }
    }
  }
  try {
    return await Promise.race([fetchOnce(), deadline]);
  } catch (error) {
    if (controller.signal.aborted) throw new SourceError('timeout');
    if (error instanceof SourceError) throw error;
    throw new SourceError('network');
  } finally {
    clearTimeout(timer);
  }
}
