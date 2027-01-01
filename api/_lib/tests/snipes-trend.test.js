// The price trend of a Snipes deal: what a point means, and that lookups stay inside their limits.
/* global globalThis */
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { freshEnv, req, res } from './helpers.js';
import { signSession } from '../auth.js';
import { loadTrend, pointTimes, seriesFrom, TREND_DAILY_CREDITS } from '../snipes/trend.js';
import snipes from '../../snipes/index.js';

const NAME = 'AK-47 | Redline (Field-Tested)';
const HOUR = 3600_000;
const NOW = Date.UTC(2027, 0, 1, 19, 20);
const DAY_KEY = '2027-01-01';
const cookie = `cs2-session=${signSession('76561198000000001')}`;
const row = (at, ask_price, more = {}) => ({ fetched_at: new Date(at).toISOString(), ask_price, listings: 5, ...more });

const realFetch = globalThis.fetch;
let redis;
let calls;
let reply;
beforeEach(() => {
  redis = freshEnv();
  process.env.CSMARKETAPI_KEY = 'k';
  redis.data.set('skinroi:csm:plan', { pro: true });
  calls = [];
  reply = () => new Response(JSON.stringify({ markets: {}, series: { CSFLOAT: [row(NOW - HOUR, 30), row(NOW - 40 * 24 * HOUR, 33)], YOUPIN: [row(NOW - 2 * HOUR, 35)] } }));
  globalThis.fetch = async (url) => { calls.push(new URL(url)); return reply(); };
});
afterEach(() => { globalThis.fetch = realFetch; delete process.env.CSMARKETAPI_KEY; });

const ask = async (query, headers = { cookie }) => {
  const r = res();
  await snipes(req({ query: { trend: '1', ...query }, headers }), r);
  return r;
};

test('a price stands until the next change, a short dip makes no spike, nothing for sale is a gap', () => {
  const t = (h) => NOW + h * HOUR;
  const times = [t(6), t(12), t(18), t(24), t(25)];
  const rows = [
    row(t(24.5), 12), row(t(19), 11), row(t(12), 9, { available: false }),
    row(t(7.25), 10), row(t(7), 2), row(t(-3), 10),
  ];
  assert.deepEqual(seriesFrom(rows, times, 6 * HOUR), [1000, 1000, null, 1100, 1200]);
  assert.deepEqual(seriesFrom([], times, 6 * HOUR), [null, null, null, null, null]);
});

test('another Doppler phase is never mixed in', () => {
  const rows = [row(NOW - HOUR, 500, { phase: 'Phase 1' }), row(NOW - 8 * HOUR, 900, { phase: 'Ruby' }), row(NOW - 9 * HOUR, 1)];
  assert.deepEqual(seriesFrom(rows, [NOW - 6 * HOUR, NOW], 6 * HOUR, 'Ruby'), [90000, 90000]);
});

test('points end at now', () => {
  const times = pointTimes(30, NOW);
  assert.equal(times.at(-1), NOW);
  assert.ok(times.length >= 120 && times.length <= 121);
  assert.ok(pointTimes(90, NOW).length <= 91);
});

test('asks for both markets once, then uses the saved answer whichever way round', async () => {
  const a = await loadTrend(redis, { name: NAME, markets: ['youpin', 'csfloat'], days: 30 }, { now: NOW });
  assert.deepEqual(calls[0].searchParams.getAll('markets'), ['CSFLOAT', 'YOUPIN']);
  assert.ok(NOW - Date.parse(calls[0].searchParams.get('since')) < 30 * 24 * HOUR);
  assert.equal(a.series.csfloat[0], 3300);
  assert.equal(a.series.csfloat.at(-1), 3000);
  assert.equal(a.series.youpin[0], null);
  assert.equal(redis.data.get(`skinroi:csm:credits:${DAY_KEY}`), 8);
  await loadTrend(redis, { name: NAME, markets: ['csfloat', 'youpin'], days: 30 }, { now: NOW });
  assert.equal(calls.length, 1);
});

test('a failed answer costs nothing, and its own daily limit holds', async () => {
  reply = () => new Response('{"detail":"Query timeout"}', { status: 503 });
  await assert.rejects(loadTrend(redis, { name: NAME, markets: ['csfloat', 'youpin'], days: 90 }, { now: NOW }), /503/);
  assert.equal(redis.data.get(`skinroi:csm:credits:${DAY_KEY}`), 0);
  assert.equal(redis.data.get(`skinroi:snipes:trend-credits:${DAY_KEY}`), 0);

  redis.data.set(`skinroi:snipes:trend-credits:${DAY_KEY}`, TREND_DAILY_CREDITS);
  await assert.rejects(loadTrend(redis, { name: NAME, markets: ['csfloat', 'youpin'], days: 30 }, { now: NOW }), /No more/);
  assert.equal(calls.length, 1);
});

test('an item nobody sells has an empty trend', async () => {
  reply = () => new Response('{"detail":"none"}', { status: 404 });
  const r = await loadTrend(redis, { name: NAME, markets: ['csfloat', 'youpin'], days: 30 }, { now: NOW });
  assert.ok(r.series.youpin.every((v) => v === null));
});

test('the route needs a sign-in and known values', async () => {
  const good = { name: NAME, markets: 'csfloat,youpin', days: '30' };
  assert.equal((await ask(good, {})).statusCode, 401);
  assert.equal((await ask({ ...good, markets: 'csfloat,nope' })).statusCode, 400);
  assert.equal((await ask({ ...good, markets: 'csfloat,youpin,steam' })).statusCode, 400);
  assert.equal((await ask({ ...good, days: '400' })).statusCode, 400);
  assert.equal((await ask({ ...good, name: '★ Karambit | Doppler (Factory New)' })).statusCode, 400);
  assert.equal(calls.length, 0);
  assert.equal((await ask(good)).statusCode, 200);
});
