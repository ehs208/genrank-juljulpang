import test from 'node:test';
import { productionFeed } from '../server/service.mjs';
import { check } from '../server/check.mjs';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, rename, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createSource } from '../server/genrank.mjs';
import { digest } from '../server/source/store.mjs';
import {
  DAY, HOUR, SLUGS, completedWeek, parsePart, startKST, sunday, checkEdition, assemble,
} from '../server/source/edition.mjs';
import { emptyBudget, request, reserve } from '../server/source/transport.mjs';

const key = ['grk', 'unit', 'only'].join('_');
const expectedSlugs = [
  'entertainment-videostreaming-best-general-4',
  'food-instant-best-spicy-ramen',
  'cities-visit-travelers-ko',
  'cafes-transactional-general',
  'restaurant-brands-best-general-2',
  'entertainment-musicstreaming-best-general-2',
  'islands-visit-ko',
  'online-best-general-2',
];
const batch = 1 + expectedSlugs.length;
const week = '2026-12-13';
const next = '2026-12-20';
const old = '2026-12-06';
const sundayStart = startKST(next);
const uuid = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const meta = date => ({
  api_version: 'v2', language: 'ko', scope: 'national', region_id: null, week_start: date,
  methodology_version: '7.1', measured_at: null, generated_at: new Date(startKST(date)).toISOString(),
});

function run(date, status = 'completed', extra = {}) {
  return {
    id: uuid(98), week_start: date, scope: 'national', language: 'ko', trigger_type: 'schedule',
    status, questions_total: null, questions_completed: null, started_at: meta(date).generated_at,
    completed_at: null, routes: { batch: 0, direct: 1, openrouter: 0 }, ...extra,
  };
}

function runs(...rows) {
  return { meta: { ...meta(week), week_start: null, methodology_version: null }, runs: rows };
}

const citation = domain => ({
  domain, url: 'https://' + domain + '/private-source?email=never@store.test', title: 'not-for-disk', type: null,
});

function question(slug, date, count = 4) {
  const entities = Array.from({ length: 8 }, (_, i) => ({
    id: uuid(i + 1), slug: null, name: '항목 ' + (i + 1),
  }));
  const models = Array.from({ length: count }, (_, i) => ({
    model_id: 'unit/model-' + i, name: '모형 ' + i, provider: 'test', weight: null,
    web_search: true, collection: 'api',
  }));
  const responses = models.map(({ model_id }, i) => ({
    model_id, measured_at: meta(date).generated_at, week_start: date, route: 'direct',
    search_location: null, status: 'ok', response_text: 'RAW-NEVER-STORE ' + key,
    entities: entities.map((entity, j) => ({ ...entity, rank: j + 1, name: '표기 예시', role: 'answer' })).reverse(),
    citations: i === 0 ? [citation('ALPHA.test'), citation('alpha.test')] : [],
  }));
  return {
    meta: meta(date), week_start: date, methodology_version: '7.1', models, entities, responses,
    cells_4w: { from_week: null, to_week: null, cells: [] },
    question: {
      id: uuid(90 + SLUGS.indexOf(slug)), slug, text: '질문 ' + SLUGS.indexOf(slug) + '에 무엇을 추천하나요?',
      status: 'active', replaced_by: null, region_id: null, intent: null, topic: null,
      categories: ['example'],
    },
  };
}

async function setup(t, start = startKST(week) + DAY) {
  const dir = await mkdtemp(join(tmpdir(), 'genrank-unit-'));
  t.after(() => rm(dir, { force: true, recursive: true }));
  const env = {
    time: start, dir, file: join(dir, 'genrank.json'), calls: [],
    fetchImpl: async (url, options) => {
      const parsed = new URL(url);
      const slug = parsed.pathname.split('/')[4];
      const record = {
        url, slug, date: parsed.searchParams.get('week'), headers: options.headers,
        method: options.method, redirect: options.redirect,
      };
      env.calls.push(record);
      const basic = () => slug ? question(slug, record.date) : runs(run(sunday(env.time)));
      return env.respond ? env.respond(record, basic) : Response.json(basic());
    },
    source: options => createSource({
      key, cacheDir: dir, now: () => env.time, fetchImpl: env.fetchImpl, ...options,
    }),
  };
  return env;
}

test('missing and malformed keys cannot touch the network or load an earlier edition', async t => {
  const env = await setup(t);
  for (const candidate of [undefined, '', 'wrong', 'grk_test\ninject']) {
    const state = await env.source({ key: candidate }).read();
    assert.equal(state.state, 'unavailable');
    assert.equal(state.reason, candidate ? 'invalid-key' : 'missing-key');
    assert.equal(state.edition, null);
    assert.ok(!Object.hasOwn(state, 'retryAt'));
  }
  assert.deepEqual(await readdir(env.dir), []);
  assert.equal(env.calls.length, 0);
  assert.equal((await env.source().read()).state, 'live');
  assert.equal((await env.source({ key: undefined }).read()).edition, null);
  assert.equal(env.calls.length, batch);
});

test('one weekly batch for simultaneous readers, durable reuse, fixed requests and reduced data', async t => {
  const env = await setup(t);
  const source = env.source();
  assert.deepEqual(SLUGS, expectedSlugs);
  assert.equal(batch, 9);
  const readings = await Promise.all(Array.from({ length: 150 }, () => source.read('ignored')));
  assert.equal(readings[0].state, 'live');
  assert.equal(readings[0].checkedAt, new Date(env.time).toISOString());
  assert.equal(readings[0].edition.week, week);
  assert.equal(readings[0].edition.version, '7.1');
  assert.deepEqual(readings[0].edition.questions.map(q => q.slug), SLUGS);
  const line = readings[0].edition.questions[0].lines[0];
  assert.deepEqual(line.stops.map(stop => stop.rank), [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(line.stops[0], { id: uuid(1), rank: 1, name: '항목 1' });
  assert.deepEqual(line.domains, ['alpha.test']);
  assert.deepEqual(readings[0].edition.questions[0].lines[1].domains, []);
  line.stops[0].name = '변조';
  assert.equal(readings[1].edition.questions[0].lines[0].stops[0].name, '항목 1');
  assert.deepEqual(env.calls.map(r => r.url), [
    'https://www.genrank.com/api/v2/runs?language=ko&scope=national&weeks=4',
    ...expectedSlugs.map(slug => 'https://www.genrank.com/api/v2/questions/' + slug + '/results?language=ko&week=' + week),
  ]);
  for (const call of env.calls) {
    assert.equal(call.headers.Authorization, 'Bearer ' + key);
    assert.equal(call.method, 'GET');
    assert.equal(call.redirect, 'error');
  }
  for (const fresh of [source, env.source()]) {
    env.time = sundayStart - 1;
    const result = await fresh.read();
    assert.equal(result.state, 'cached');
    assert.equal(result.edition.questions[0].lines[0].stops[0].name, '항목 1');
  }
  assert.equal(env.calls.length, batch);
  assert.deepEqual(await readdir(env.dir), ['genrank.json']);
  assert.equal((await stat(env.file)).mode & 0o777, 0o600);
  const disk = await readFile(env.file, 'utf8');
  for (const text of [disk, JSON.stringify(readings[1])]) {
    for (const forbidden of [key, 'RAW-NEVER-STORE', 'response_text', 'not-for-disk', 'https://',
      'never@store.test', 'cells_4w', '표기 예시', '항목 7']) assert.equal(text.includes(forbidden), false);
  }
});

test('new Sunday checks only runs while pending and accepts the new batch atomically', async t => {
  const env = await setup(t, sundayStart - 1);
  const source = env.source();
  assert.equal((await source.read()).state, 'live');
  let phase = 'pending';
  env.respond = (call, basic) => {
    if (call.slug) return Response.json(basic());
    if (phase === 'pending') {
      return Response.json(runs(run(next, 'running'), run(week)), { headers: { ETag: '"first"' } });
    }
    if (phase === '304') return new Response(null, { status: 304 });
    return Response.json(runs(run(old), run(week), run(next)));
  };
  env.time = sundayStart;
  const pending = await source.read();
  assert.equal(pending.state, 'stale');
  assert.equal(pending.reason, 'pending');
  assert.equal(pending.edition.week, week);
  env.time += HOUR - 1;
  await Promise.all(Array.from({ length: 20 }, () => source.read()));
  assert.equal(env.calls.length, batch + 1);
  env.time += 1;
  phase = '304';
  assert.equal((await source.read()).reason, 'pending');
  assert.equal(env.calls.at(-1).headers['If-None-Match'], '"first"');
  assert.equal(env.calls.length, batch + 2);
  phase = 'complete';
  env.time += HOUR;
  const updated = await source.read();
  assert.equal(updated.edition.week, next);
  assert.equal(updated.state, 'live');
  assert.equal(env.calls.length, 2 * batch + 2);
  assert.ok(env.calls.slice(-SLUGS.length).every(call => call.date === next));
  assert.equal((await env.source().read()).state, 'cached');
});

test('filters regional, incomplete, future, failed, malformed and conflicting runs', async t => {
  const rows = [
    run('2026-12-27'), run(next, 'running'), run(next), run(next, 'failed'), run('2026-12-18'),
    run(next, 'completed', { language: 'en' }), run(next, 'completed', { language: null }),
    run(next, 'completed', { scope: 'regional' }), run('2026-11-22'),
  ];
  assert.equal(completedWeek(runs(...rows), sundayStart), null);
  const env = await setup(t, sundayStart);
  env.respond = () => Response.json(runs(...rows));
  const first = await env.source().read();
  assert.equal(first.reason, 'pending');
  assert.equal(first.edition, null);
  assert.equal(env.calls.length, 1);
  env.time += HOUR;
  env.respond = (call, basic) => Response.json(call.slug ? basic() : runs(run(old), run(week), ...rows));
  const fallback = await env.source().read();
  assert.equal(fallback.state, 'stale');
  assert.equal(fallback.reason, 'pending');
  assert.equal(fallback.edition.week, week);
  assert.ok(env.calls.slice(-SLUGS.length).every(call => call.date === week));
});

test('a failed correction keeps the old edition available and resumes only the missing questions', async t => {
  const env = await setup(t);
  const initial = await env.source().read();
  env.time += 2 * HOUR;
  const marker = 'private-correction-v1';
  const corrected = env.source({ updateTag: marker });
  let release;
  let started;
  const waiting = new Promise(resolve => { started = resolve; });
  env.respond = async (call, basic) => {
    if (!call.slug) return Response.json(basic());
    if (call.slug === SLUGS[1]) {
      started();
      await new Promise(resolve => { release = resolve; });
      return new Response(null, { status: 503, headers: { 'Retry-After': '7200' } });
    }
    const data = basic();
    data.question.text = '정정된 질문입니다.';
    return Response.json(data);
  };
  const task = corrected.read();
  await waiting;
  const during = await corrected.read();
  assert.equal(during.state, 'stale');
  assert.equal(during.reason, 'refreshing');
  assert.deepEqual(during.edition, initial.edition);
  release();
  const failed = await task;
  assert.equal(failed.state, 'stale');
  assert.equal(failed.reason, 'upstream');
  assert.deepEqual(failed.edition, initial.edition);
  assert.equal(env.calls.length, batch + 3);
  const resumed = env.source({ updateTag: marker });
  env.time += 2 * HOUR - 1;
  assert.equal((await resumed.read()).reason, 'upstream');
  assert.equal(env.calls.length, batch + 3);
  env.respond = null;
  env.time++;
  const fresh = await resumed.read();
  assert.equal(fresh.state, 'live');
  assert.equal(fresh.edition.questions[0].text, '정정된 질문입니다.');
  assert.deepEqual(env.calls.slice(batch + 3).map(c => c.slug), [undefined, ...SLUGS.slice(1)]);
  assert.equal((await env.source({ updateTag: marker }).read()).state, 'cached');
  assert.equal((await env.source().read()).state, 'cached');
  assert.equal(env.calls.length, 2 * batch + 2);
  assert.equal((await readFile(env.file, 'utf8')).includes(marker), false);
});

test('a gap, a tied rank or a repeated entity always ends a prefix before that position', () => {
  const source = question(SLUGS[0], week);
  const edit = source.responses.map(r => r.entities.reverse());
  edit[0].splice(2, 1);
  edit[1][3].rank = 3;
  edit[2][4].id = edit[2][0].id;
  edit[3][1].role = 'unknown';
  const { question: parsed } = parsePart(source, SLUGS[0], week);
  assert.deepEqual(parsed.lines.map(line => line.stops.map(stop => stop.rank)), [[1, 2], [1, 2], [1, 2, 3, 4]]);
  edit[1][0].rank = 0;
  assert.equal(parsePart(source, SLUGS[0], week), null);
});

test('rank alone orders a pair, even when prose, the array and the four-week summary disagree', () => {
  const data = question(SLUGS[0], week);
  const answer = data.responses[0];
  answer.entities = [2, 1, 3].map(rank => ({ id: uuid(rank), rank, role: 'answer' }));
  answer.response_text = '항목 3, 항목 2, 항목 1';
  data.cells_4w.cells = [
    { model_id: answer.model_id, entity_id: uuid(3), mean_rank: 1, trials: 4, mentions: 4, cited: null },
  ];
  const parsed = parsePart(data, SLUGS[0], week);
  const model = parsed.question.lines.find(item => item.id === answer.model_id);
  assert.deepEqual(model.stops.map(item => [item.rank, item.name]),
    [[1, '항목 1'], [2, '항목 2'], [3, '항목 3']]);
});

test('ambiguous, unrelated and unsuccessful answers are excluded', () => {
  const source = question(SLUGS[0], week, 9);
  source.responses[0].status = 'failed';
  source.responses[1].week_start = old;
  source.responses[2].status = 'empty';
  source.responses[3].model_id = 'unlisted-model';
  source.responses[4].search_location = 'unexpected';
  source.responses.push(structuredClone(source.responses[5]));
  source.responses.reverse();
  const parsed = parsePart(source, SLUGS[0], week);
  assert.deepEqual(parsed.question.lines.map(r => r.id), ['unit/model-6', 'unit/model-7', 'unit/model-8']);
  source.question.status = 'retired';
  source.question.replaced_by = 'not-a-fixed-slug';
  assert.equal(parsePart(source, SLUGS[0], week), null);
});

test('only validated citation hostnames survive and there is no fabricated fallback', () => {
  const source = question(SLUGS[0], week);
  source.responses[0].citations = [
    citation('MiXed.test'), citation('mixed.test'), citation('127.0.0.1'), citation('localhost'),
    citation('something.local'), citation('underscore_test.test'), citation('bad@one.test'),
    { url: 'javascript:alert(1)', domain: 'script.test' }, { url: 'https://host.test/path', domain: 'evil.test' },
    { url: 'https://other.test/path', domain: null }, { url: 'https://www.some.test/path', domain: 'some.test' },
    citation('four.test'), citation('five.test'), citation('extra.test'),
  ];
  const parsed = parsePart(source, SLUGS[0], week);
  assert.deepEqual(parsed.question.lines[0].domains, ['extra.test', 'five.test', 'four.test', 'mixed.test', 'other.test', 'some.test']);
  assert.deepEqual(parsed.question.lines[1].domains, []);
  source.responses[0].citations.reverse();
  assert.deepEqual(parsePart(source, SLUGS[0], week), parsed);
  source.responses[0].citations = Array.from({length:30},(_,i)=>citation('source'+i+'.test'));
  const capped=parsePart(source, SLUGS[0], week);
  assert.equal(capped.question.lines[0].domains.length,20);
  source.responses[0].citations.reverse();
  assert.deepEqual(parsePart(source, SLUGS[0], week), capped);
});

test('the national language, week, methodology, slug and question identity must agree', () => {
  const parse = data => parsePart(data, SLUGS[0], week);
  for (const mutate of [
    d => { d.meta.language = 'en'; },
    d => { d.meta.scope = 'regional'; },
    d => { d.meta.region_id = 'seoul'; },
    d => { d.question.region_id = 'seoul'; },
    d => { d.meta.week_start = old; },
    d => { d.question.status = 'retired'; d.week_start = old; },
    d => { d.week_start = 'not-a-week'; },
    d => { d.meta.methodology_version = '7.0'; },
    d => { d.methodology_version = undefined; },
    d => { d.question.slug = SLUGS[1]; },
    d => { d.question.text = 'unsafe@test.invalid'; },
    d => { d.question.text = key; },
    d => { d.question.text = '010-1234-5678'; },
    d => { d.entities[1].id = d.entities[0].id; },
  ]) {
    const data = question(SLUGS[0], week);
    mutate(data);
    assert.throws(() => parse(data), { reason: 'invalid-data' });
  }
  const data = question(SLUGS[0], week);
  data.meta.week_start = data.meta.methodology_version = null;
  assert.equal(parse(data).version, '7.1');
});

test('nullable edition fields make only that question unusable, never an inferred week', () => {
  for (const field of ['week_start', 'methodology_version']) {
    const data = question(SLUGS[0], week);
    data[field] = null;
    assert.equal(parsePart(data, SLUGS[0], week), null);
    data.meta.week_start = old;
    assert.throws(() => parsePart(data, SLUGS[0], week), { reason: 'invalid-data' });
  }
});

test('one incompatible methodology or entity identity blocks the whole candidate', async t => {
  for (const kind of ['methodology', 'identity']) {
    const env = await setup(t);
    env.respond = (call, basic) => {
      const data = basic();
      if (call.slug === SLUGS[1]) {
        if (kind === 'methodology') data.methodology_version = data.meta.methodology_version = '7.2';
        else data.entities[0].name = '다른 이름';
      }
      return Response.json(data);
    };
    const state = await env.source().read();
    assert.equal(state.reason, 'invalid-data');
    assert.equal(state.edition, null);
    assert.equal(env.calls.length, batch);
  }
});

test('unsupported questions are excluded without querying a successor or filling in data', async t => {
  const env = await setup(t);
  env.respond = (call, basic) => {
    if (call.slug === SLUGS[0]) return Response.json({ code: 'NOT_FOUND', error: 'test' }, { status: 404 });
    if (call.slug === SLUGS[3]) return Response.json({ code: 'WEEK_NOT_MEASURED' }, { status: 404 });
    const data = basic();
    if (call.slug === SLUGS[1]) data.question.status = 'retired';
    if (call.slug === SLUGS[2]) data.responses = [];
    if (call.slug === SLUGS[4]) data.responses.length = 2;
    return Response.json(data);
  };
  const result = await env.source().read();
  assert.deepEqual(result.edition.questions.map(q => q.slug), SLUGS.slice(5));
  assert.equal(env.calls.length, batch);
});

test('an unusable edition is withheld until an explicit correction or the next Sunday', async t => {
  const env = await setup(t);
  const source = env.source({ accept: () => false });
  const first = await source.read();
  assert.equal(first.reason, 'no-game');
  assert.equal(first.edition, null);
  env.time += 3 * DAY;
  assert.equal((await env.source().read()).reason, 'no-game');
  assert.equal(env.calls.length, batch);
  const fixed = await env.source({ updateTag: 'corrected' }).read();
  assert.equal(fixed.state, 'live');
  assert.equal(env.calls.length, 2 * batch);
  const rejectedAfterRestart = await env.source({ accept: () => { throw Error('private'); } }).read();
  assert.equal(rejectedAfterRestart.edition, null);
  assert.equal(rejectedAfterRestart.reason, 'no-game');
});

test('empty data never reaches the board generator', async t => {
  const env = await setup(t);
  let asks = 0;
  env.respond = (call, basic) => {
    const data = basic();
    if (call.slug) data.responses = [];
    return Response.json(data);
  };
  const state = await env.source({ accept: () => { asks++; return true; } }).read();
  assert.equal(asks, 0);
  assert.equal(state.state, 'unavailable');
  assert.equal(state.reason, 'no-game');
  assert.equal(state.edition, null);
});

test('authentication, stale responses, malformed data and HTTP errors fail closed without leaking bodies', async t => {
  const options = [
    ['denied', () => new Response(key, { status: 401 }), 6],
    ['denied', () => new Response(key, { status: 403 }), 6],
    ['upstream-stale', (_, basic) => Response.json(basic(), { headers: { 'X-GenRank-Stale': '2026-12-12T00:00:00Z' } }), 1],
    ['rate-limit', () => new Response(key, { status: 429, headers: { 'Retry-After': '10800' } }), 3],
    ['quota', () => Response.json({ error: key, code: 'QUOTA_EXCEEDED' }, { status: 429, headers: { 'Retry-After': '14400' } }), 4],
    ['upstream', () => new Response(null, { status: 304 }), 1],
    ['upstream', () => Response.json({ code: 'UNRECOGNIZED' }, { status: 404 }), 1],
    ['upstream', () => new Response(key, { status: 503, headers: { 'Retry-After': '7200' } }), 2],
    ['network', () => { throw new Error('network includes ' + key); }, 1],
    ['invalid-data', () => new Response('invalid-json ' + key), 1],
    ['invalid-data', () => new Response('x'.repeat(2 * 1024 * 1024 + 1)), 1],
    ['invalid-data', () => Response.json({ runs: [] }), 1],
  ];
  for (const [reason, respond, cooldown] of options) {
    const env = await setup(t);
    env.respond = respond;
    const initial = await env.source().read();
    assert.equal(initial.state, 'unavailable');
    assert.equal(initial.reason, reason);
    assert.equal(initial.edition, null);
    const retryAt = env.time + cooldown * HOUR;
    if (reason === 'denied') assert.ok(!Object.hasOwn(initial, 'retryAt'));
    else assert.equal(initial.retryAt, retryAt);
    assert.equal(JSON.stringify(initial).includes(key), false);
    assert.equal((await readFile(env.file, 'utf8')).includes(key), false);
    env.time += cooldown * HOUR - 1;
    const restored = await env.source().read();
    assert.equal(restored.reason, reason);
    assert.equal(restored.retryAt, initial.retryAt);
    assert.equal(env.calls.length, 1);
    env.respond = null;
    env.time++;
    const recovered = await env.source().read();
    assert.equal(recovered.state, 'live');
    assert.ok(!Object.hasOwn(recovered, 'retryAt'));
    assert.equal(env.calls.length, batch + 1);
  }
});

test('a distant Retry-After stays private without changing the saved request limit', async t => {
  const env = await setup(t);
  const wait = 32 * DAY;
  env.respond = () => new Response(null, { status: 429, headers: { 'Retry-After': String(wait / 1000) } });
  for (let attempt = 0; attempt < 2; attempt++) {
    const failed = await env.source().read();
    assert.equal(failed.reason, 'rate-limit');
    assert.ok(!Object.hasOwn(failed, 'retryAt'));
  }
  const stored = JSON.parse(await readFile(env.file, 'utf8')).state;
  assert.equal(stored.retryAt, env.time + wait);
  assert.equal(stored.budget.daily, 1);
  assert.equal(env.calls.length, 1);
});

test('the timeout bounds waiting for headers as well as reading a response body', async () => {
  for (const body of [true, false]) {
    let signal;
    const fetchImpl = (_, options) => {
      signal = options.signal;
      if (!body) return new Promise(() => {});
      return new Response(new ReadableStream({
        start(controller) {
          signal.addEventListener('abort', () => controller.error(Error('cancelled')));
        },
      }));
    };
    await assert.rejects(request({
      key, path: '/runs', fetchImpl, now: Date.now, budget: emptyBudget(Date.now()),
    }, 15), { reason: 'timeout' });
    assert.equal(signal.aborted, true);
  }
});

test('successive failures back off across process restarts', async t => {
  const env = await setup(t);
  env.respond = () => new Response(null, { status: 500 });
  let sent = 0;
  for (const hours of [1, 2, 4, 6, 6]) {
    assert.equal((await env.source().read()).reason, 'upstream');
    sent++;
    env.time += hours * HOUR - 1;
    assert.equal((await env.source().read()).reason, 'upstream');
    assert.equal(env.calls.length, sent);
    env.time++;
  }
});

test('local ceilings use a sliding minute, KST day and KST month, including Sunday', () => {
  const time = startKST('2026-11-01');
  assert.equal(sunday(time), '2026-11-01');
  const budget = emptyBudget(time);
  for (let day = 0; day < 10; day++) {
    const base = time + DAY * day;
    for (let minute = 0; minute < 10; minute++) {
      for (let call = 0; call < 10; call++) reserve(budget, base + 60_000 * minute);
      if (minute < 9) assert.throws(() => reserve(budget, base + 60_000 * minute + 59_999), { reason: 'rate-limit' });
    }
    assert.throws(() => reserve(budget, base + 100 * 60_000), { reason: 'quota' });
    assert.equal(budget.daily, 100);
  }
  assert.equal(budget.monthly, 1000);
  assert.throws(() => reserve(budget, startKST('2026-12-01') - 1), { reason: 'quota' });
  reserve(budget, startKST('2026-12-01'));
  assert.equal(budget.monthly, 1);
  assert.equal(budget.daily, 1);
});

test('remote quota exhaustion cuts off subsequent requests and survives restart', async t => {
  for (const [header, reason, reset] of [
    ['X-RateLimit-Remaining', 'rate-limit', HOUR],
    ['X-Quota-Remaining', 'quota', DAY],
    ['X-Quota-Month-Remaining', 'quota', startKST('2027-01-01') - startKST('2026-12-14')],
  ]) {
    const env = await setup(t);
    env.respond = (_, basic) => Response.json(basic(), { headers: { [header]: '0' } });
    const initial = await env.source().read();
    assert.equal(initial.reason, reason);
    assert.equal(initial.retryAt, env.time + reset);
    env.time += reset - 1;
    const restored = await env.source().read();
    assert.equal(restored.reason, reason);
    assert.equal(restored.retryAt, initial.retryAt);
    assert.equal(env.calls.length, 1);
    env.time++;
    env.respond = null;
    assert.equal((await env.source().read()).state, 'live');
    assert.equal(env.calls.length, batch + 1);
  }
});

test('crashing after reservation preserves the counter and recovery delay', async t => {
  const env = await setup(t);
  let checkpoint;
  env.respond = async () => {
    checkpoint = await readFile(env.file, 'utf8');
    throw new Error('disconnected');
  };
  await env.source().read();
  assert.equal(JSON.parse(checkpoint).state.budget.daily, 1);
  await writeFile(env.file, checkpoint, { mode: 0o600 });
  assert.equal((await env.source().read()).reason, 'interrupted');
  assert.equal(env.calls.length, 1);
});

test('corrupted state and symlink substitution never reset usage or expose a fabricated edition', async t => {
  const env = await setup(t);
  await env.source().read();
  const text = await readFile(env.file, 'utf8');
  const modified = text.replace('항목 1', '새 이름');
  assert.notEqual(text, modified);
  await writeFile(env.file, modified);
  for (const content of [modified, '{']) {
    await writeFile(env.file, content);
    const status = await env.source().read();
    assert.equal(status.reason, 'storage');
    assert.equal(status.edition, null);
  }
  const target = join(env.dir, 'reserved.json');
  await writeFile(target, text, { mode: 0o600 });
  await rm(env.file);
  await symlink(target, env.file);
  assert.equal((await env.source().read()).reason, 'storage');
  assert.equal(env.calls.length, batch);
  assert.equal(await readFile(target, 'utf8'), text);
});

test('unplayable older data cannot suppress the current Sunday check or trigger repeated downloads', async t => {
  const env = await setup(t, sundayStart);
  env.respond = (call, basic) => Response.json(call.slug ? basic() : runs(run(next, 'running'), run(week)));
  const accept = edition => edition.week === next;
  const source = env.source({ accept });
  const first = await source.read();
  assert.equal(first.reason, 'pending');
  assert.equal(first.edition, null);
  assert.equal(env.calls.length, batch);
  env.time += HOUR;
  const afterRestart = env.source({ accept });
  assert.equal((await afterRestart.read()).reason, 'pending');
  assert.equal(env.calls.length, batch + 1);
  env.time += HOUR;
  env.respond = null;
  assert.equal((await afterRestart.read()).edition.week, next);
  assert.equal(env.calls.length, 2 * batch + 1);
});

test('a correction records its intention before checking the run, including when that check fails', async t => {
  const env = await setup(t);
  const initial = await env.source().read();
  env.time += HOUR;
  env.respond = () => { throw Error('temporary'); };
  const failed = await env.source({ updateTag: 'correction-2' }).read();
  assert.equal(failed.reason, 'network');
  assert.deepEqual(failed.edition, initial.edition);
  env.time += HOUR;
  env.respond = null;
  const corrected = await env.source().read();
  assert.equal(corrected.state, 'live');
  assert.equal(env.calls.length, 2 * batch + 1);
});

test('a final-second call crossing KST month end cannot discard the new quota header', async () => {
  const boundary = startKST('2027-01-01');
  const budget = emptyBudget(boundary - 1);
  reserve(budget, boundary - 1);
  await request({
    key, path: '/runs', now: () => boundary, budget,
    fetchImpl: async () => Response.json(runs(), { headers: { 'X-Quota-Month-Remaining': '0' } }),
  });
  assert.throws(() => reserve(budget, boundary), { reason: 'quota' });
  assert.equal(budget.monthly, 1000);
});

function offerPairs(env) {
  const orders = [[1, 2, 4], [1, 5, 6], [5, 6, 3, 4], [4, 7, 1]];
  env.respond = (call, basic) => {
    const data = basic();
    if (call.slug) {
      data.responses.forEach((response, i) => {
        response.entities = orders[i].map((n, index) => ({
          ...data.entities[n - 1], role: 'answer', rank: index + 1,
        })).reverse();
        response.citations = i === 1 ? [citation('sun.test')] : i === 2 ? [citation('sea.test')] : [];
      });
    }
    return Response.json(data);
  };
  return orders;
}

test('accept sees each pair only within one measured answer, with that answer’s ranks and domains', async t => {
  const env = await setup(t);
  const orders = offerPairs(env);
  const pair = (question, a, b) => question.lines.filter(answer =>
    [a, b].every(n => answer.stops.some(item => item.id === uuid(n))));
  const source = env.source({ accept: edition => edition.questions.every(q =>
    pair(q, 1, 4).length === 2 && !pair(q, 2, 3).length) });
  const result = await source.read();
  assert.equal(result.state, 'live');
  assert.equal(result.edition.questions.length, 8);
  for (const q of result.edition.questions) {
    assert.deepEqual(pair(q, 5, 6).map(answer => answer.domains), [['sun.test'], ['sea.test']]);
    assert.deepEqual(pair(q, 1, 4).map(answer =>
      answer.stops.filter(item => [uuid(1), uuid(4)].includes(item.id)).map(item => item.id)),
      [[uuid(1), uuid(4)], [uuid(4), uuid(1)]]);
    for (const answer of q.lines) {
      const order = orders[Number(answer.id.split('-').at(-1))];
      for (const item of answer.stops) assert.equal(item.id, uuid(order[item.rank - 1]));
    }
  }
  assert.equal(env.calls.length, batch);
});

test('a low remaining minute allowance survives missing headers on the next response', async t => {
  const env = await setup(t);
  env.respond = (call, basic) => Response.json(basic(), {
    headers: call.slug ? {} : { 'X-RateLimit-Remaining': '1' },
  });
  const initial = await env.source().read();
  assert.equal(initial.reason, 'rate-limit');
  assert.equal(env.calls.length, 2);
  env.time += HOUR;
  env.respond = null;
  assert.equal((await env.source().read()).state, 'live');
  assert.deepEqual(env.calls.map(call => call.slug), [undefined, SLUGS[0], undefined, ...SLUGS.slice(1)]);
});

test('an explicit replacement tag rechecks rejected auth once without relaxing rate or retry limits', async t => {
  for (const [status, seconds] of [[401, 0], [403, 180], [429, 3600], [503, 3600]]) {
    const env = await setup(t);
    env.respond = () => new Response(null, { status, headers: { 'Retry-After': String(seconds) } });
    await env.source().read();
    const options = { updateTag: 'operator-2', key: ['grk', 'unit', 'different'].join('_') };
    if (seconds) {
      await env.source(options).read();
      assert.equal(env.calls.length, 1);
      env.time += seconds * 1000;
    }
    await env.source(options).read();
    await env.source(options).read();
    assert.equal(env.calls.length, 2);
    assert.equal(env.calls[1].headers.Authorization, 'Bearer ' + options.key);
    assert.equal((await readFile(env.file, 'utf8')).includes(options.key), false);
  }
});

test('the exact prior week is available after restart only until the next KST Sunday', async t => {
  const env = await setup(t);
  offerPairs(env);
  const initial = await env.source().read();
  assert.equal(initial.state, 'live');
  env.time = sundayStart;
  const source = env.source();
  const updated = await source.read();
  assert.equal(updated.edition.week, next);
  for (const reader of [source, env.source()]) {
    assert.equal((await reader.read()).state, 'cached');
    const copy = reader.previous();
    assert.deepEqual(copy, initial.edition);
    copy.questions.length = 0;
    assert.deepEqual(reader.previous(), initial.edition);
  }
  const anonymous = env.source({ key: undefined });
  assert.equal((await anonymous.read()).state, 'unavailable');
  assert.equal(anonymous.previous(), null);
  assert.equal(env.calls.length, 2 * batch);
  env.time += 7 * DAY - 1;
  assert.deepEqual(source.previous(), initial.edition);
  env.time++;
  assert.equal(source.previous(), null);
  assert.equal((await source.read()).state, 'live');
  assert.deepEqual(source.previous(), updated.edition);
  assert.equal(env.calls.length, 3 * batch);
});

test('a same-week correction replaces the measured answers without becoming the prior week', async t => {
  const env = await setup(t);
  const initial = await env.source().read();
  env.time += 2 * HOUR;
  env.respond = (call, basic) => {
    const body = basic();
    if (call.slug) body.question.text += ' 변경';
    return Response.json(body);
  };
  const source = env.source({ updateTag: 'changed' });
  const revised = await source.read();
  assert.equal(revised.edition.week, initial.edition.week);
  assert.notDeepEqual(revised.edition.questions, initial.edition.questions);
  assert.equal(revised.state, 'live');
  assert.equal(source.previous(), null);
  assert.deepEqual((await env.source().read()).edition, revised.edition);
  assert.equal(env.calls.length, 2 * batch);
});

test('a correction failing accept revokes the old edition across restart and rollover', async t => {
  const env = await setup(t);
  offerPairs(env);
  const accept = edition => edition.questions.some(q => q.lines.some(answer => answer.domains.length));
  const issued = await env.source({ accept }).read();
  assert.equal(issued.state, 'live');
  env.time += 2 * HOUR;
  const normal = env.respond;
  env.respond = async (call, basic) => {
    const data = await (await normal(call, basic)).json();
    if (call.slug) for (const answer of data.responses) answer.citations = [];
    return Response.json(data);
  };
  const correction = env.source({ accept, updateTag: 'official-revision' });
  const results = [await correction.read(), await correction.read(), await env.source({ accept }).read(),
    await env.source({ accept, updateTag: 'official-revision' }).read()];
  assert.equal(env.calls.length, 2 * batch);
  const { state } = JSON.parse(await readFile(env.file, 'utf8'));
  env.time = sundayStart;
  env.respond = normal;
  const nextIssue = env.source({ accept });
  const recovered = await nextIssue.read();
  const reopened = await env.source({ accept }).read();
  assert.deepEqual([...results, recovered, reopened].map(item => [item.state, item.reason, item.edition?.week]), [
    ...Array.from({ length: 4 }, () => ['unavailable', 'no-game', undefined]),
    ['live', '', next], ['cached', '', next],
  ]);
  assert.equal(nextIssue.previous(), null);
  assert.equal(state.edition, null);
  assert.equal(state.previous, null);
  assert.equal(state.rejected, week);
  assert.equal(env.calls.length, 3 * batch);
});

test('a rejected correction can fall back to the actual prior week and a new tag can restore service', async t => {
  const env = await setup(t, startKST(old));
  const prior = await env.source().read();
  env.time = startKST(week);
  const source = env.source();
  assert.equal((await source.read()).edition.week, week);
  assert.deepEqual(source.previous(), prior.edition);
  env.time += HOUR;
  env.respond = (call, basic) => {
    const data = basic();
    if (call.slug) data.responses = [];
    return Response.json(data);
  };
  const corrected = env.source({ updateTag: 'empty' });
  for (const version of [corrected, env.source()]) {
    const status = await version.read();
    assert.deepEqual([status.state, status.reason, status.edition?.week], ['stale', 'no-game', old]);
    assert.equal(version.previous(), null);
  }
  assert.equal(env.calls.length, 3 * batch);
  env.time += HOUR;
  env.respond = null;
  const restored = env.source({ updateTag: 'recovered' });
  assert.equal((await restored.read()).state, 'live');
  assert.deepEqual(restored.previous(), prior.edition);
  assert.equal(env.calls.length, 4 * batch);
});

test('a pre-fix cache cannot reopen an edition already marked rejected or lose its counters', async t => {
  const env = await setup(t);
  await env.source().read();
  const { state } = JSON.parse(await readFile(env.file, 'utf8'));
  state.rejected = week;
  state.reason = 'no-game';
  state.retryAt = sundayStart;
  await writeFile(env.file, JSON.stringify({ state, checksum: digest(JSON.stringify(state)) }));
  const restarted = env.source();
  const blocked = await restarted.read();
  assert.deepEqual([blocked.state, blocked.reason], ['unavailable', 'no-game']);
  assert.equal(env.calls.length, batch);
  assert.equal(JSON.parse(await readFile(env.file, 'utf8')).state.edition?.week, undefined);
  env.time = sundayStart;
  assert.equal((await restarted.read()).state, 'live');
  assert.equal(restarted.previous(), null);
  assert.equal(JSON.parse(await readFile(env.file, 'utf8')).state.budget.monthly, 2 * batch);
});

test('a new unplayable week leaves the prior issue available only until the next KST Sunday', async t => {
  const env = await setup(t);
  const source = env.source({ accept: issue => issue.week === week });
  await source.read();
  env.time = sundayStart;
  const stale = await source.read();
  assert.deepEqual([stale.state, stale.reason, stale.edition.week], ['stale', 'no-game', week]);
  env.time += 7 * DAY - 1;
  assert.equal((await env.source().read()).edition.week, week);
  assert.equal(env.calls.length, 2 * batch);
  env.respond = () => { throw Error('disconnected'); };
  env.time++;
  for (const reader of [source, env.source()]) {
    const expired = await reader.read();
    assert.deepEqual([expired.state, expired.reason], ['unavailable', 'network']);
    assert.equal(reader.previous(), null);
  }
  assert.equal(env.calls.length, 2 * batch + 1);
  const cold = await setup(t, env.time);
  cold.respond = (call, basic) => Response.json(call.slug ? basic() : runs(run(week)));
  const expired = await cold.source().read();
  assert.deepEqual([expired.state, expired.reason], ['unavailable', 'pending']);
  assert.equal(cold.calls.length, 1);
});

test('a stale upstream 404 cannot retire a verified week, and the interrupted correction resumes', async t => {
  const env = await setup(t);
  await env.source({ updateTag: 'installed' }).read();
  env.time += HOUR;
  env.respond = (call, basic) => {
    if (call.slug === SLUGS.at(-1)) {
      return Response.json({ code: 'NOT_FOUND' }, { status: 404, headers: { 'X-GenRank-Stale': '1' } });
    }
    const data = basic();
    if (call.slug) data.responses = [];
    return Response.json(data);
  };
  const status = await env.source({ updateTag: 'in-progress' }).read();
  assert.deepEqual([status.state, status.reason, status.edition?.week], ['stale', 'upstream-stale', week]);
  env.time += HOUR;
  env.respond = null;
  const recovered = await env.source({ updateTag: 'installed' }).read();
  assert.equal(recovered.state, 'live');
  assert.deepEqual(recovered.edition.questions.map(q => q.slug), [SLUGS.at(-1)]);
  assert.deepEqual(env.calls.slice(2 * batch).map(c => c.slug), [undefined, SLUGS.at(-1)]);
});

test('a failed final write cannot resurrect a rejected issue from memory or the last checkpoint', async t => {
  const env = await setup(t);
  await env.source().read();
  env.time += HOUR;
  const checkpoint = join(env.dir, 'checkpoint.json');
  env.respond = async (call, basic) => {
    const data = basic();
    if (call.slug) data.responses = [];
    if (call.slug === SLUGS.at(-1)) {
      // The last reservation succeeds, then the final atomic replacement fails.
      await rename(env.file, checkpoint);
      await mkdir(env.file);
    }
    return Response.json(data);
  };
  const failed = await env.source({ updateTag: 'retire' }).read();
  assert.deepEqual([failed.state, failed.reason], ['unavailable', 'storage']);
  await rm(env.file, { recursive: true });
  await rename(checkpoint, env.file);
  const restarted = env.source();
  const pending = await restarted.read();
  assert.deepEqual([pending.state, pending.reason], ['unavailable', 'interrupted']);
  assert.equal(env.calls.length, 2 * batch);
  env.time += HOUR;
  env.respond = (call, basic) => {
    const data = basic();
    if (call.slug) data.responses = [];
    return Response.json(data);
  };
  const resumed = await restarted.read();
  assert.deepEqual([resumed.state, resumed.reason], ['unavailable', 'no-game']);
  assert.deepEqual(env.calls.slice(2 * batch).map(c => c.slug), [undefined, SLUGS.at(-1)]);
  assert.equal(JSON.parse(await readFile(env.file, 'utf8')).state.budget.daily, 2 * batch + 2);
});

test('a replacement credential after 401 or 403 must respect both Retry-After and the daily budget', async t => {
  for (const status of [401, 403]) {
    const env = await setup(t);
    await env.source().read();
    env.time = sundayStart;
    env.respond = () => new Response(key, {
      status, headers: { 'Retry-After': '120', 'X-Quota-Remaining': '0' },
    });
    const denied = await env.source().read();
    assert.deepEqual([denied.state, denied.reason, denied.edition.week], ['stale', 'denied', week]);
    const replacement = { key: ['grk', 'unit', 'new'].join('_'), updateTag: 'replace' };
    env.respond = null;
    env.time += 119_999;
    assert.equal((await env.source(replacement).read()).reason, 'denied');
    env.time++;
    assert.equal((await env.source(replacement).read()).reason, 'quota');
    assert.equal((await env.source({ ...replacement, updateTag: 'again' }).read()).reason, 'quota');
    assert.equal(env.calls.length, batch + 1);
    env.time = sundayStart + DAY;
    const restored = env.source(replacement);
    assert.equal((await restored.read()).state, 'live');
    assert.equal(restored.previous().week, week);
    assert.equal(env.calls.length, 2 * batch + 1);
    const text = await readFile(env.file, 'utf8');
    assert.equal(text.includes(key) || text.includes(replacement.key), false);
  }
});

test('a correction crossing KST Sunday revokes its measured week without postponing the new week', async t => {
  const env = await setup(t, sundayStart - HOUR);
  await env.source().read();
  env.time = sundayStart - 1;
  env.respond = (call, basic) => {
    const data = basic();
    if (call.slug) data.responses = [];
    if (call.slug === SLUGS.at(-1)) env.time = sundayStart;
    return Response.json(data);
  };
  const status = await env.source({ updateTag: 'late-correction' }).read();
  assert.deepEqual([status.state, status.reason], ['unavailable', 'pending']);
  env.respond = null;
  env.time += HOUR;
  const resumed = env.source();
  assert.equal((await resumed.read()).edition.week, next);
  assert.equal(resumed.previous(), null);
  assert.equal(env.calls.length, 3 * batch);
});

test('the last good week expires during server backoff without spending a request', async t => {
  const env = await setup(t);
  const source = env.source();
  await source.read();
  env.time = sundayStart + 7 * DAY - 1;
  env.respond = () => new Response(null, { status: 503, headers: { 'Retry-After': '7200' } });
  const stale = await source.read();
  assert.equal(stale.edition.week, week);
  assert.ok(!Object.hasOwn(stale, 'retryAt'));
  const retryAt = env.time + 2 * HOUR;
  env.time++;
  for (const reader of [source, env.source()]) {
    const expired = await reader.read();
    assert.deepEqual([expired.state, expired.reason], ['unavailable', 'upstream']);
    assert.equal(expired.retryAt, retryAt);
  }
  assert.equal(env.calls.length, batch + 1);
});

test('check:key verifies once and an immediate npm start reuses all eight questions with or without a tag', async t => {
  for (const updateTag of [undefined, 'published-correction']) {
    const env = await setup(t);
    const options = { updateTag };
    const check = env.source({ ...options, fresh: true });
    const first = await check.read();
    assert.equal(first.state, 'live');
    assert.equal(env.calls.length, 9);
    assert.equal((await check.read()).state, 'cached');
    for (const reader of [env.source(options), env.source()]) {
      const started = await reader.read();
      assert.equal(started.state, 'cached');
      assert.deepEqual(started.edition, first.edition);
    }
    assert.equal(env.calls.length, 9);
    env.time += 60_000;
    const installed = await env.source({ ...options, fresh: true }).read();
    assert.equal(installed.state, 'live');
    const server = env.source(options);
    assert.equal((await server.read()).state, 'cached');
    assert.equal(server.previous(), null);
    assert.equal(env.calls.length, 18);
    const { state } = JSON.parse(await readFile(env.file, 'utf8'));
    assert.equal(state.tag, updateTag ? digest(updateTag) : '');
    assert.equal(state.progress, null);
    assert.equal(state.budget.daily, 18);
  }
});

test('a one-time verification resumes after restart without issuing the old result as a cache hit', async t => {
  const env = await setup(t);
  const options = { updateTag: 'scheduled' };
  const initial = await env.source(options).read();
  env.time += HOUR;
  const failingSlug = SLUGS[6];
  env.respond = (call, basic) => {
    if (call.slug === failingSlug) return new Response(null, { status: 503 });
    const data = basic();
    if (call.slug) data.question.text += ' 정정';
    return Response.json(data);
  };
  const failed = await env.source({ ...options, fresh: true }).read();
  assert.deepEqual(failed.edition, initial.edition);
  assert.equal(failed.reason, 'upstream');
  assert.equal(env.calls.length, batch + 8);
  env.time += HOUR - 1;
  const resumed = env.source(options);
  assert.equal((await resumed.read()).reason, 'upstream');
  assert.equal(env.calls.length, batch + 8);
  env.time++;
  env.respond = null;
  const corrected = await resumed.read();
  assert.equal(corrected.state, 'live');
  assert.equal(corrected.edition.questions[0].text, initial.edition.questions[0].text + ' 정정');
  assert.deepEqual(env.calls.slice(batch + 8).map(call => call.slug), [undefined, ...SLUGS.slice(6)]);
  assert.equal((await env.source(options).read()).state, 'cached');
  assert.equal(env.calls.length, 2 * batch + 2);
});

test('a key check respects pending runs and server delays even with a new correction tag', async t => {
  for (const reason of ['pending', 'rate-limit', 'upstream']) {
    const env = await setup(t);
    const delay = reason === 'pending' ? HOUR : 36 * HOUR;
    env.respond = () => {
      if (reason === 'pending') return Response.json(runs(run(week, 'running')));
      const retry = new Date(env.time + delay).toUTCString();
      return new Response(null, { status: reason === 'rate-limit' ? 429 : 503, headers: { 'Retry-After': retry } });
    };
    assert.equal((await env.source().read()).reason, reason);
    env.respond = null;
    env.time += delay - 1;
    const check = env.source({ fresh: true, updateTag: 'retry' });
    assert.equal((await check.read()).reason, reason);
    assert.equal(env.calls.length, 1);
    env.time++;
    assert.equal((await check.read()).state, 'live');
    assert.equal((await env.source({ updateTag: 'retry' }).read()).state, 'cached');
    assert.equal(env.calls.length, batch + 1);
  }
});

test('a key check can revalidate a blocked edition and cannot evade a depleted minute budget', async t => {
  const env = await setup(t);
  const rejected = await env.source({ accept: () => false }).read();
  assert.equal(rejected.reason, 'no-game');
  const attempt = await env.source({ fresh: true }).read();
  assert.equal(attempt.reason, 'rate-limit');
  assert.equal(env.calls.length, 10);
  await env.source({ fresh: true, updateTag: 'other' }).read();
  assert.equal(env.calls.length, 10);
  env.time += HOUR;
  assert.equal((await env.source().read()).state, 'live');
  assert.equal((await env.source().read()).state, 'cached');
  assert.equal(env.calls.length, 10 + batch);
});

test('a one-time check honors Retry-After and revalidates a replacement credential after denial', async t => {
  const env = await setup(t);
  const options = { updateTag: 'stable' };
  env.respond = () => new Response(null, { status: 401, headers: { 'Retry-After': '120' } });
  assert.equal((await env.source(options).read()).reason, 'denied');
  const replacement = { ...options, key: ['grk', 'unit', 'second'].join('_') };
  env.respond = null;
  env.time += 119_999;
  assert.equal((await env.source({ ...replacement, fresh: true }).read()).reason, 'denied');
  assert.equal(env.calls.length, 1);
  env.time++;
  assert.equal((await env.source({ ...replacement, fresh: true }).read()).state, 'live');
  assert.equal((await env.source(replacement).read()).state, 'cached');
  assert.equal(env.calls.length, 1 + batch);
  assert.ok(env.calls.slice(1).every(call => call.headers.Authorization === 'Bearer ' + replacement.key));
});

test('a failed final write during check:key cannot restore a revoked edition with the same tag', async t => {
  const env = await setup(t);
  const options = { updateTag: 'fixed' };
  await env.source(options).read();
  env.time += HOUR;
  const checkpoint = join(env.dir, 'checkpoint.json');
  env.respond = async (call, basic) => {
    const data = basic();
    if (call.slug) data.responses = [];
    if (call.slug === SLUGS.at(-1)) {
      await rename(env.file, checkpoint);
      await mkdir(env.file);
    }
    return Response.json(data);
  };
  const failed = await env.source({ ...options, fresh: true }).read();
  assert.deepEqual([failed.state, failed.reason], ['unavailable', 'storage']);
  await rm(env.file, { recursive: true });
  await rename(checkpoint, env.file);
  const restarted = env.source(options);
  assert.equal((await restarted.read()).edition, null);
  assert.equal(env.calls.length, 2 * batch);
  env.respond = null;
  env.time += HOUR;
  const recovered = await restarted.read();
  assert.equal(recovered.state, 'live');
  assert.deepEqual(recovered.edition.questions.map(q => q.slug), SLUGS.slice(-1));
  assert.deepEqual(env.calls.slice(2 * batch).map(call => call.slug), [undefined, SLUGS.at(-1)]);
});

test('a backward clock neither charges the key nor makes a future week available', async t => {
  const env = await setup(t);
  const source = env.source();
  const installed = await source.read();
  const checkpoint = await readFile(env.file, 'utf8');
  env.time--;
  const previousInstant = await source.read();
  assert.deepEqual([previousInstant.state, previousInstant.reason], ['stale', 'clock']);
  assert.deepEqual(previousInstant.edition, installed.edition);
  env.time = startKST(week) - 1;
  for (const reader of [source, env.source({ fresh: true })]) {
    const future = await reader.read();
    assert.deepEqual([future.state, future.reason, future.edition], ['unavailable', 'clock', null]);
    assert.equal(reader.previous(), null);
  }
  assert.equal(env.calls.length, batch);
  assert.equal(await readFile(env.file, 'utf8'), checkpoint);
});

test('a nonadjacent archive is rejected even with an intact cache checksum', async t => {
  const env = await setup(t);
  await env.source().read();
  env.time = sundayStart;
  await env.source().read();
  const { state } = JSON.parse(await readFile(env.file, 'utf8'));
  state.previous.week = old;
  const inconsistent = JSON.stringify({ state, checksum: digest(JSON.stringify(state)) });
  await writeFile(env.file, inconsistent);
  const restarted = env.source();
  const result = await restarted.read();
  assert.deepEqual([result.state, result.reason], ['unavailable', 'storage']);
  assert.equal(restarted.previous(), null);
  assert.equal(await readFile(env.file, 'utf8'), inconsistent);
  assert.equal(env.calls.length, 2 * batch);
});

test('the week changes at 15:00 UTC on Saturday, including across a year boundary', () => {
  const midnight = Date.parse('2027-01-02T15:00:00Z');
  assert.equal(sunday(midnight - 1), '2026-12-27');
  assert.equal(sunday(midnight), '2027-01-03');
  assert.equal(sunday(midnight + 7 * DAY - 1), '2027-01-03');
  assert.equal(sunday(midnight + 7 * DAY), '2027-01-10');
});

function productionOptions(env) {
  return [
    { GENRANK_API_KEY: key, GENRANK_CACHE_DIR: env.dir },
    { fetchImpl: env.fetchImpl, now: () => env.time },
  ];
}

test('one refresh supplies the full queues, persistent cache and only the adjacent archive', async t => {
  const env = await setup(t);
  const orders = ['123456', '214356', '512346', '215436', '125436', '236541'];
  env.respond = ({ slug, date }, basic) => {
    if (!slug) return Response.json(basic());
    const data = question(slug, date, orders.length);
    for (const [i, r] of data.responses.entries()) {
      r.citations = [citation('site' + (i % 3) + '.test'), citation('common.test')];
      r.entities = Array.from(orders[i], (item, j) => ({
        ...data.entities[Number(item) - 1], rank: j + 1, role: 'answer',
      })).reverse();
    }
    return Response.json(data);
  };
  const feed = productionFeed(...productionOptions(env));
  const main = await feed();
  assert.equal(main.state, 'live');
  assert.equal(main.questions.length, 8);
  assert.equal(main.services.length, 6);
  assert.match(main.reference, /^[0-9a-f]{20}$/);
  assert.equal(env.calls.length, batch);
  for (const q of main.questions) {
    assert.deepEqual(q.lines.map(l => l.lane), [0, 1, 2, 3, 4, 5]);
    for (const { lane, domains, stops } of q.lines) {
      assert.deepEqual(domains, ['common.test', 'site' + (lane % 3) + '.test']);
      assert.deepEqual(stops.map(s => s.name), Array.from(orders[lane], n => '항목 ' + n));
      assert.deepEqual(stops.map(s => s.rank), [1, 2, 3, 4, 5, 6]);
      assert.ok(stops.every(s => /^[0-9a-f]{12}$/.test(s.id)));
    }
  }
  const body = JSON.stringify(main);
  for (const text of [key, 'RAW-NEVER-STORE', 'private-source', 'never@store', 'response_text',
    'model_id', 'unit/model-', uuid(1), 'https://']) assert.ok(!body.includes(text));
  await feed.close();
  const restarted = productionFeed(...productionOptions(env));
  t.after(()=>restarted.close());
  assert.deepEqual(await restarted(main.reference), { ...main, state: 'cached' });
  assert.equal(env.calls.length, batch);
  env.time = sundayStart + DAY;
  const updated = await restarted();
  assert.equal(updated.state, 'live');
  assert.equal(updated.week, next);
  assert.notEqual(updated.reference, main.reference);
  assert.deepEqual(await restarted(main.reference), { ...main, state: 'archive', reason: 'previous' });
  assert.equal((await restarted('f'.repeat(20))).reason, 'edition-changed');
  const missing = productionFeed({ GENRANK_CACHE_DIR: env.dir }, productionOptions(env)[1]);
  assert.deepEqual(await missing(), { state: 'unavailable', reason: 'missing-key' });
  assert.equal(env.calls.length, 2 * batch);
});

test('the production gate receives only public queues and rejects an unsolvable week once', async t => {
  const env = await setup(t);
  const [settings, options] = productionOptions(env);
  let candidate;
  const feed = productionFeed(settings, { ...options, accept: board => {
    candidate = board;
    return false;
  } });
  t.after(()=>feed.close());
  assert.deepEqual(await feed(), { state: 'unavailable', reason: 'no-game' });
  assert.deepEqual(Object.keys(candidate).sort(), ['questions', 'reference', 'services', 'version', 'week']);
  assert.equal(candidate.questions.length, 8);
  assert.equal((await feed()).reason, 'no-game');
  assert.equal(env.calls.length, batch);
});

test('the CLI reuses the current issue by default and --fresh checks it once with no private output', async t => {
  const env = await setup(t);
  const [settings, options] = productionOptions(env);
  const orders = ['123456', '214356', '512346', '215436'];
  env.respond = ({ slug }, basic) => {
    const data = basic();
    if (slug) {
      for (const [i, line] of data.responses.entries()) {
        line.entities = Array.from(orders[i], (n, j) => ({
          ...data.entities[Number(n) - 1], rank: j + 1, role: 'answer',
        }));
      }
    }
    return Response.json(data);
  };
  const denied = await check({}, options);
  assert.equal(denied.ok, false);
  assert.equal(denied.report.reason, 'missing-key');
  assert.equal(env.calls.length, 0);
  const initial = await check(settings, options);
  assert.equal(initial.ok, true);
  assert.equal(initial.report.state, 'live');
  assert.equal(initial.report.questions, 8);
  assert.equal(initial.report.lines, 32);
  assert.equal(initial.report.stops, 192);
  assert.equal(initial.report.citations, 8);
  const cached = await check(settings, options);
  assert.equal(cached.ok, true);
  assert.equal(cached.report.state, 'cached');
  assert.equal(env.calls.length, batch);
  env.time += HOUR;
  const verified = await check(settings, { ...options, fresh: true });
  assert.equal(verified.ok, true);
  assert.equal(verified.report.state, 'live');
  assert.equal(env.calls.length, batch * 2);
  const text = JSON.stringify([denied, initial, cached, verified]);
  for (const hidden of [key, env.dir, 'RAW-NEVER-STORE', 'alpha.test', '항목', '질문', 'https://']) {
    assert.ok(!text.includes(hidden));
  }
});

test('the default web and CLI gate blocks a week with no playable run, even if all queues match', async t => {
  const env = await setup(t);
  const [settings, options] = productionOptions(env);
  const owner = productionFeed(settings, options);
  const result = await owner();
  await owner.close();
  assert.deepEqual(result, { state: 'unavailable', reason: 'no-game' });
  const verification = await check(settings, options);
  assert.equal(verification.ok, false);
  assert.equal(verification.report.reason, 'no-game');
  assert.equal(env.calls.length, batch);
});

test('a new acceptance gate verifies a saved archive once, retaining only a playable fallback', async t => {
  const env = await setup(t);
  const source = env.source();
  const first = await source.read();
  env.time = sundayStart + DAY;
  await source.read();
  const checked = [];
  const onlyNew = env.source({ accept: candidate => {
    checked.push(candidate.week);
    return candidate.week === next;
  } });
  assert.equal((await onlyNew.read()).edition.week, next);
  assert.equal(onlyNew.previous(), null);
  assert.equal(onlyNew.previous(), null);
  assert.deepEqual(checked, [week, next]);
  const onlyOld = env.source({ accept: candidate => candidate.week === week });
  const fallback = await onlyOld.read();
  assert.equal(fallback.state, 'stale');
  assert.equal(fallback.reason, 'no-game');
  assert.deepEqual(fallback.edition, first.edition);
  assert.equal(env.calls.length, 2 * batch);
});

test('a new key check after partial denial reads every question again', async t => {
  const env = await setup(t)
  env.respond = (call,basic) => call.slug === SLUGS.at(-1)
    ? new Response(null,{ status:401 }) : Response.json(basic())
  assert.equal((await env.source({fresh:true}).read()).reason,'denied')
  env.time += HOUR
  env.respond = (call,basic) => {
    const value = basic()
    if (call.slug) value.responses = []
    return Response.json(value)
  }
  const replacement = env.source({key:['grk','unit','second'].join('_'),fresh:true,
    accept:data=>data.questions.length>=3})
  assert.equal((await replacement.read()).reason,'no-game')
  assert.deepEqual(env.calls.slice(batch).map(c=>c.slug),[undefined,...SLUGS])
})

test('an expired fallback is withheld when the last cache write passes KST midnight', async t => {
  const env = await setup(t)
  const source=env.source()
  await source.read()
  const midnight=startKST(next)+7*DAY
  env.time=midnight-1
  let afterResponse=false, reads=0
  env.respond=()=>{
    afterResponse=true
    return new Response(null,{status:503})
  }
  const rolling=env.source({now:()=>afterResponse && ++reads>3 ? midnight : env.time})
  const result=await rolling.read()
  assert.equal(result.edition,null)
  assert.equal(result.state,'unavailable')
})

test('only one service or CLI can own the budget until the first process closes', async t => {
  const env = await setup(t)
  const [settings, options] = productionOptions(env)
  const owner = productionFeed(settings,options)
  const other = productionFeed(settings,options)
  t.after(()=>other.close())
  const results = await Promise.all([owner(),owner(),owner()])
  assert.ok(results.every(r=>r.state==='unavailable' && r.reason==='no-game'))
  assert.equal(env.calls.length,batch)
  const checkWhileServing = await check(settings,{ ...options, fresh:true })
  assert.equal(checkWhileServing.report.reason,'cache-busy')
  assert.equal((await other()).reason,'cache-busy')
  assert.equal(env.calls.length,batch)
  await owner.close()
  assert.equal((await other()).reason,'no-game')
  assert.equal(env.calls.length,batch)
  assert.equal((await owner()).reason,'storage')
})

test('weekly cache keeps verified ranks beyond gaps separate from contiguous game rows',()=>{
  const data=question(SLUGS[0],week,5);
  const keep=(i,ranks)=>{ data.responses[i].entities=data.responses[i].entities.filter(a=>ranks.includes(a.rank)); };
  keep(0,[1,2,5,6]);
  keep(1,[1,5]);
  keep(2,[1,3]);
  const part=parsePart(data,SLUGS[0],week);
  const ranks=line=>line.stops.map(s=>s.rank);
  assert.deepEqual(part.question.lines.map(ranks),[[1,2],[1,2,3,4,5,6],[1,2,3,4,5,6]]);
  assert.deepEqual(part.question.extra.map(ranks),[[1,2,5,6],[1,5],[1,3]]);
  const checked=assemble(week,[part]);
  assert.ok(!JSON.stringify(checked).includes('RAW-NEVER-STORE'));
  for(const tamper of [
    row=>{row.stops[2].rank=2;}, row=>{row.stops[2].rank=4.5;},row=>{row.stops[3].rank=7;},
    row=>{row.stops[1].id=uuid(7);},row=>{row.domains=[];},row=>{row.raw='not allowed';}
  ]){
    const copy=JSON.parse(JSON.stringify(checked));
    tamper(copy.questions[0].extra[0]);
    assert.throws(()=>checkEdition(copy),{reason:'invalid-data'});
  }
});

test('ambiguous positions, duplicates and non-answer mentions cannot fill a gap',()=>{
  const data=question(SLUGS[0],week,4);
  const entries=data.responses[0].entities;
  entries.find(x=>x.rank===3).role='other';
  entries.find(x=>x.rank===4).id=uuid(1);
  entries.find(x=>x.rank===7).rank=5;
  const {question:q}=parsePart(data,SLUGS[0],week);
  assert.deepEqual(q.lines[0].stops.map(x=>x.rank),[1,2]);
  assert.deepEqual(q.extra[0].stops.map(x=>x.rank),[1,2,6]);
});
