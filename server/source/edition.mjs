import { isIP } from 'node:net';

import { SLUGS } from '../../public/lib/catalog.mjs'
export { SLUGS }

export const HOUR = 3_600_000;
export const DAY = HOUR * 24;
const KST = 9 * HOUR;
export const localDate = time => new Date(time + KST).toISOString().slice(0, 10);
export const sunday = time => localDate(time - new Date(time + KST).getUTCDay() * DAY);
export const startKST = day => Date.parse(day + 'T00:00:00+09:00');
export const isPreviousWeek = (week, current) => startKST(current) - startKST(week) === 7 * DAY;

export class SourceError extends Error {
  constructor(reason, retryAt = 0) {
    super(reason);
    this.reason = reason;
    this.retryAt = retryAt;
  }
}

function ensure(ok) {
  if (!ok) throw new SourceError('invalid-data');
}

function national(meta) {
  ensure(meta?.api_version === 'v2' && meta.language === 'ko' &&
    meta.scope === 'national' && meta.region_id === null);
}

export function validWeek(week) {
  return typeof week === 'string' && /^\d{4}-\d\d-\d\d$/.test(week) &&
    Number.isFinite(startKST(week)) && sunday(startKST(week)) === week;
}

export function completedWeek(data, time) {
  national(data?.meta);
  ensure(Array.isArray(data.runs));
  const current = sunday(time);
  const oldest = localDate(startKST(current) - 21 * DAY);
  const eligible = data.runs.filter(run => run?.scope === 'national' && run.language === 'ko' &&
    validWeek(run.week_start) && run.week_start >= oldest && run.week_start <= current);
  const running = new Set(eligible.filter(run => run.status === 'running').map(run => run.week_start));
  return eligible.filter(run => run.status === 'completed' && !running.has(run.week_start))
    .map(run => run.week_start).sort().at(-1) ?? null;
}

const uuid = /^(?:[\da-f]{8}-[\da-f]{4}-[1-8][\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)$/i;
export const versionPattern = /^\d{1,4}(?:\.\d{1,4}){1,3}$/;
// Copy only the individual display fields, never the full upstream object.
export function label(value, limit) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= limit &&
    !/[\p{Cc}\p{Cf}<>@]|grk_|https?:|www\.|(?:\+?82[ .()-]?)?0\d{1,2}[ .()-]?\d{3,4}[ .()-]?\d{4}/iu.test(value);
}

export function host(value) {
  if (typeof value !== 'string' || value.length > 253 || isIP(value)) return null;
  const lower = value.toLowerCase();
  if (!/^(?:[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?\.)+[a-z]{2,63}$/.test(lower) ||
      /\.(?:localhost|local|internal|lan|arpa|onion|invalid)$/.test(lower)) return null;
  return lower;
}

function domainsFrom(citations) {
  const domains = new Set();
  for (const item of citations) {
    if (typeof item?.url !== 'string' || !/^https?:\/\//i.test(item.url)) continue;
    if (!URL.canParse(item.url)) continue;
    const parsed = new URL(item.url);
    if (parsed.username || parsed.password) continue;
    const actual = host(parsed.hostname);
    const domain = item.domain === null ? actual : host(item.domain);
    if (actual && domain && (actual === domain || actual.endsWith('.' + domain))) domains.add(domain);
  }
  // API citation order has no semantic meaning. Keep a bounded, stable set.
  return [...domains].sort().slice(0, 20);
}

// No renumbering. The comparison can use a later unique rank after a gap.
// The game takes only the contiguous prefix of this sequence.
function rankedAnswers(mentions, names) {
  if (!Array.isArray(mentions)) return [];
  const ranks = new Map();
  for (const mention of mentions) {
    const rank = mention?.rank;
    if (!Number.isSafeInteger(rank) || rank < 1) return [];
    if (rank <= 6) ranks.set(rank, ranks.has(rank) ? null : mention);
  }
  const stops = [];
  const seen = new Set();
  for (let rank = 1; rank <= 6; rank++) {
    const mention = ranks.get(rank);
    if (mention?.role !== 'answer' || !names.has(mention.id) || seen.has(mention.id)) continue;
    seen.add(mention.id);
    stops.push({ id: mention.id, name: names.get(mention.id), rank });
  }
  return stops;
}

function uniqueNames(items, field) {
  const names = new Map();
  for (const item of items) {
    const id = item?.[field];
    if (!(field === 'id' ? typeof id === 'string' && uuid.test(id) : label(id, 160)) ||
        !label(item.name, 120)) continue;
    ensure(!names.has(id) || names.get(id) === item.name);
    names.set(id, item.name);
  }
  return names;
}

export function parsePart(data, slug, week) {
  national(data?.meta);
  const { question, models, responses, entities, meta, methodology_version: version } = data;
  ensure(question?.slug === slug && question.region_id === null &&
    (data.week_start === null || data.week_start === week) &&
    (meta.week_start === null || meta.week_start === week));
  if (question.status === 'retired') return null;
  ensure(question.status === 'active' && label(question.text, 500) &&
    (version === null || (typeof version === 'string' && versionPattern.test(version))) &&
    (meta.methodology_version === null || version === null || meta.methodology_version === version) &&
    Array.isArray(models) && Array.isArray(entities) && Array.isArray(responses));
  // An empty result cannot establish its week or methodology from a different question.
  if (data.week_start === null || version === null) return null;

  const modelNames = uniqueNames(models, 'model_id');
  const names = uniqueNames(entities, 'id');
  const lines = [], extra = [];
  const answers = new Map();
  for (const answer of responses) {
    const id = answer?.model_id;
    if (!modelNames.has(id) || answer.status !== 'ok' || answer.week_start !== week ||
        answer.search_location !== null) continue;
    // A pair must occur in the same response. Multiple valid answers would be ambiguous.
    answers.set(id, answers.has(id) ? null : answer);
  }
  for (const [id, name] of modelNames) {
    const answer = answers.get(id);
    if (!answer || !Array.isArray(answer.citations)) continue;
    const ranked = rankedAnswers(answer.entities, names);
    if (ranked.length < 2) continue;
    const gap = ranked.findIndex((stop, i) => stop.rank !== i + 1);
    const stops = gap < 0 ? ranked : ranked.slice(0, gap);
    const domains = domainsFrom(answer.citations);
    if (stops.length >= 2) lines.push({ id, name, stops, domains });
    if (gap >= 0) extra.push({ id, name, stops: ranked, domains });
  }
  if (lines.length < 3) return null;
  return { version, question: { slug, text: question.text, lines, ...(extra.length ? { extra } : {}) } };
}

export function assemble(week, parts) {
  const usable = parts.filter(Boolean);
  if (!usable.length) return null;
  const version = usable[0].version;
  ensure(usable.every(part => part.version === version));
  const edition = { week, version, questions: usable.map(part => part.question) };
  checkEdition(edition);
  return edition;
}

// Private state is checked on restart, including the exact set of fields allowed out.
function shape(obj, fields) {
  ensure(obj && typeof obj === 'object' && !Array.isArray(obj) &&
    Object.keys(obj).sort().join(' ') === fields);
}

function checkQuestion(q, slug, byId) {
  shape(q, q?.extra === undefined ? 'lines slug text' : 'extra lines slug text');
  ensure(q.slug === slug && label(q.text, 500) && Array.isArray(q.lines) && q.lines.length >= 3);
  checkLines(q.lines, byId);
  if (q.extra !== undefined) {
    ensure(Array.isArray(q.extra) && q.extra.length > 0);
    checkLines(q.extra, byId, q.lines);
  }
}

function checkLines(lines, byId, playable) {
  const models = new Set();
  for (const line of lines) {
    shape(line, 'domains id name stops');
    ensure(label(line.id, 160) && label(line.name, 120) && !models.has(line.id));
    models.add(line.id);
    ensure(Array.isArray(line.domains) && line.domains.length <= 20 &&
      line.domains.every(value => value !== null && host(value) === value) &&
      new Set(line.domains).size === line.domains.length);
    ensure(Array.isArray(line.stops) && line.stops.length >= 2 && line.stops.length <= 6);
    const seen = new Set();
    for (const [i, stop] of line.stops.entries()) {
      shape(stop, 'id name rank');
      ensure(typeof stop.id === 'string' && uuid.test(stop.id) && !seen.has(stop.id) &&
        Number.isSafeInteger(stop.rank) && stop.rank <= 6 && label(stop.name, 120));
      ensure(playable ? stop.rank > (line.stops[i - 1]?.rank ?? 0) : stop.rank === i + 1);
      ensure(!byId.has(stop.id) || byId.get(stop.id) === stop.name);
      byId.set(stop.id, stop.name);
      seen.add(stop.id);
    }
    if (playable) {
      const prefix = playable.find(row => row.id === line.id);
      const gap = line.stops.findIndex((s, i) => s.rank !== i + 1);
      ensure(gap >= 0 && (prefix ? prefix.stops.length === gap : gap < 2));
      if (prefix) {
        ensure(prefix.name === line.name && JSON.stringify(prefix.domains) === JSON.stringify(line.domains));
        ensure(prefix.stops.every((stop, i) => stop.id === line.stops[i].id));
      }
    }
  }
}

export function checkEdition(edition) {
  shape(edition, 'questions version week');
  ensure(validWeek(edition.week) && typeof edition.version === 'string' &&
    versionPattern.test(edition.version) && Array.isArray(edition.questions) && edition.questions.length);
  const names = new Map();
  let index = -1;
  for (const q of edition.questions) {
    ensure(SLUGS.indexOf(q?.slug) > index);
    index = SLUGS.indexOf(q.slug);
    checkQuestion(q, SLUGS[index], names);
  }
}

export function checkProgress(progress) {
  shape(progress, progress?.fresh === true ? 'fresh parts tag week' : 'parts tag week');
  ensure(validWeek(progress.week) && Array.isArray(progress.parts) && progress.parts.length <= SLUGS.length);
  for (const [index, part] of progress.parts.entries()) {
    if (part === null) continue;
    shape(part, 'question version');
    ensure(typeof part.version === 'string' && versionPattern.test(part.version));
    checkQuestion(part.question, SLUGS[index], new Map());
  }
}
