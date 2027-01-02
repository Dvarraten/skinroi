// The price chart's data: what becomes a point, which calls are made and what they may cost.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { freshEnv, req, res } from './helpers.js';
import { listingPoints, salesPoints } from '../price-trend.js';
import { PLAN_KEY } from '../csm/store.js';
import items from '../../items/index.js';

const NAME = 'AK-47 | Redline (Field-Tested)';
const DAY = 86400_000;
const day = (ago) => new Date(Date.now() - ago * DAY).toISOString().slice(0, 10);
const sale = (market, price, volume) => ({ id: 1, market, median_price: price, mean_price: price * 2, volume });

const realFetch = global.fetch;
const realError = console.error;
let redis;
let calls;
let answer;
beforeEach(() => {
  redis = freshEnv();
  redis.data.set(PLAN_KEY, { pro: true });
  process.env.CSMARKETAPI_KEY = 'csmarketapi_key_test';
  calls = [];
  console.error = () => {};
  global.fetch = async (url) => {
    calls.push(new URL(url));
    const [status, body] = answer(new URL(url));
    return new Response(JSON.stringify(body), { status });
  };
});
afterEach(() => {
  global.fetch = realFetch;
  console.error = realError;
  delete process.env.CSMARKETAPI_KEY;
});

const call = async (query) => {
  const r = res();
  await items(req({ query, method: 'GET' }), r);
  return r;
};
const spent = () => redis.data.get(`skinroi:csm:trend:${day(0)}`) || 0;

test('sales: a day is the average of its markets by volume, without far off prices', () => {
  const body = [
    { day: '2026-12-02', sales: [sale('SKINPORT', 12, 1), sale('DMARKET', 10, 3)] },
    { day: '2026-12-01', sales: [sale('SKINPORT', 10, 2), sale('CSDEALS', 400, 1), { market: 'X', volume: 3 }] },
    { day: 'nonsense', sales: [sale('SKINPORT', 10, 2)] },
  ];
  assert.deepEqual(salesPoints(body), [['2026-12-01', 1000, 2], ['2026-12-02', 1050, 4]]);
  assert.deepEqual(salesPoints(null), []);
});

test('listings: a price holds until it changes, and the lowest market counts', () => {
  const now = Date.parse('2026-12-31T12:00:00Z');
  const points = listingPoints({ series: {
    SKINPORT: [{ ask_price: 8, fetched_at: '2026-12-29T10:00:00Z' }, { ask_price: 10, fetched_at: '2026-12-27T10:00:00Z' }],
    CSFLOAT: [{ ask_price: 7, available: false, fetched_at: '2026-12-30T10:00:00Z' }, { ask_price: 9, fetched_at: '2026-12-28T10:00:00Z' }],
  } }, now);
  assert.deepEqual(points, [['2026-12-27', 1000, 0], ['2026-12-28', 900, 0], ['2026-12-29', 800, 0], ['2026-12-30', 800, 0], ['2026-12-31', 800, 0]]);
});

test('an item that is sold often costs one credit, and the CDN keeps the answer', async () => {
  answer = () => [200, Array.from({ length: 30 }, (_, i) => ({ day: day(i), sales: [sale('SKINPORT', 20, 2)] }))];
  const r = await call({ priceTrend: NAME });
  assert.equal(r.body.kind, 'sales');
  assert.equal(r.body.points.length, 30);
  assert.equal(r.body.points.at(-1)[0], day(0));
  assert.match(r.headers['cache-control'] || r.headers['Cache-Control'], /s-maxage=86400/);
  assert.equal(calls.length, 1);
  assert.equal(spent(), 1);
});

test('one that is seldom sold gets its listings', async () => {
  answer = (url) => (url.pathname.includes('sales') ? [404, {}] : [200, { series: { CSFLOAT: [{ ask_price: 50, fetched_at: `${day(20)}T00:00:00Z` }] } }]);
  const r = await call({ priceTrend: NAME });
  assert.equal(r.body.kind, 'listings');
  assert.equal(r.body.points.length, 21);
  assert.deepEqual(calls[1].searchParams.getAll('markets'), ['SKINPORT', 'CSFLOAT']);
  // The 404 was free.
  assert.equal(spent(), 16);
});

test('a Doppler phase gets its own listings, never another phase or the sales of all', async () => {
  const at = `${day(20)}T00:00:00Z`;
  answer = () => [200, { series: { CSFLOAT: [{ ask_price: 50, phase: 'Ruby', fetched_at: at }, { ask_price: 5, phase: 'Phase 1', fetched_at: at }], SKINPORT: [{ ask_price: 4, fetched_at: at }] } }];
  const r = await call({ priceTrend: '★ Karambit | Doppler (Factory New)|Ruby' });
  assert.equal(r.body.kind, 'listings');
  assert.ok(r.body.points.length === 21 && r.body.points.every(([, cents]) => cents === 5000));
  assert.equal(calls.length, 1);
  assert.equal(calls[0].searchParams.get('market_hash_name'), '★ Karambit | Doppler (Factory New)');
  assert.equal(calls[0].searchParams.get('phase'), 'Ruby');
  assert.equal(spent(), 16);
  assert.equal((await call({ priceTrend: '★ Karambit | Doppler (Factory New)|Emerald' })).statusCode, 404);
});

test('nothing is asked for an unknown name, without Pro or past the day\'s limit', async () => {
  answer = () => [200, []];
  assert.equal((await call({ priceTrend: 'nope' })).statusCode, 404);
  assert.equal((await call({ priceTrend: NAME, x: '1' })).statusCode, 404);
  redis.data.set(`skinroi:csm:trend:${day(0)}`, 7000);
  assert.equal((await call({ priceTrend: NAME })).statusCode, 503);
  assert.equal(spent(), 7000);
  assert.equal(calls.length, 0);
});

test('a limit answer pauses every CSMarketAPI call', async () => {
  answer = () => [429, { detail: 'Rate limit reached' }];
  assert.equal((await call({ priceTrend: NAME })).statusCode, 503);
  assert.equal(spent(), 0);
  assert.ok(redis.data.get('skinroi:csm:pause'));
});
