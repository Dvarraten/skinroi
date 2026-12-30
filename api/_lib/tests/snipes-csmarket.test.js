// Extra Snipes markets from CSMarketAPI: few lookups per round, cached,
// within the day's credit cap.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { freshEnv } from './helpers.js';
import { loadCsmarketRefs, pacedCap, rowToRef, snipeMarketIds, snipeMarkets } from '../snipes/csmarket.js';

let redis;
let calls;
const env = { CSMARKET_API_KEY: 'k' };
const EVENING = Date.parse('2026-12-21T23:30:00Z'); // the whole day's credits are released
const fetchImpl = async (url) => {
  calls.push(new URL(url));
  const name = new URL(url).searchParams.get('market_hash_name');
  return new Response(JSON.stringify({
    market_hash_name: name,
    listings: [
      { market: 'SKINPORT', ask_price: 10.5, listings: 12, market_link: 'https://skinport.com/item/x', timestamp: '2026-12-21T00:00:00Z' },
      { market: 'CSFLOAT', ask_price: 9.8, listings: 200, timestamp: '2026-12-21T00:00:00Z' },
      { market: 'WAXPEER', ask_price: 11, bid_price: 9, listings: 30, timestamp: '2026-12-21T00:00:00Z' },
      { market: 'MARKETCSGO', listings: 0, available: false, timestamp: '2026-12-21T00:00:00Z' },
    ],
  }), { status: 200 });
};

beforeEach(() => { redis = freshEnv(); calls = []; });

test('markets: default four, env list, off without a key', () => {
  assert.deepEqual(snipeMarkets({}).map((m) => m.id), ['skinport', 'marketcsgo', 'waxpeer', 'whitemarket']);
  assert.deepEqual(snipeMarketIds({}), []);
  assert.deepEqual(snipeMarketIds({ CSMARKETAPI_KEY: 'k', CSMARKETAPI_SNIPES_MARKETS: 'skinport,lisskins' }), ['skinport', 'lisskins']);
  assert.ok(!snipeMarketIds({ CSMARKETAPI_KEY: 'k', CSMARKETAPI_SNIPES_MARKETS: 'csfloat,skinport' }).includes('csfloat'), 'a price to sell at, not item deals');
});

test('rowToRef: unavailable or unpriced rows are no sell price', () => {
  assert.equal(rowToRef({ askUsd: null }, 1), null);
  assert.equal(rowToRef({ askUsd: 5, available: false }, 1), null);
  assert.deepEqual(rowToRef({ askUsd: 5, listings: 3, link: 'https://a.b/' }, 1),
    { priceUsd: 5, askUsd: 5, bidUsd: null, count: 3, bidCount: null, volume24h: null, url: 'https://a.b/', updatedAt: 1 });
});

test('looks up the highest-priority items only, then serves them from cache', async () => {
  const items = ['A', 'B', 'C', 'D', 'E', 'F'].map((name, i) => ({ name, priority: i }));
  const { refs } = await loadCsmarketRefs(redis, items, { env, fetchImpl, now: EVENING });
  assert.equal(calls.length, 4);
  assert.deepEqual([...refs.keys()].sort(), ['C', 'D', 'E', 'F']);
  assert.equal(refs.get('F').skinport.priceUsd, 10.5);
  assert.equal(refs.get('F').skinport.url, 'https://skinport.com/item/x');
  assert.equal(refs.get('F').marketcsgo, null);
  assert.equal(calls[0].searchParams.getAll('markets').length, 5);
  assert.equal(refs.get('F').csfloat.askUsd, 9.8);

  calls = [];
  const again = await loadCsmarketRefs(redis, items.slice(2), { env, fetchImpl, now: EVENING });
  assert.equal(calls.length, 0);
  assert.equal(again.refs.size, 4);
});

test('stops at the Snipes daily credit cap', async () => {
  const items = ['A', 'B', 'C'].map((name) => ({ name, priority: 1 }));
  await loadCsmarketRefs(redis, items, { env: { ...env, CSMARKETAPI_SNIPES_DAILY_CREDITS: '10' }, fetchImpl, now: EVENING });
  assert.equal(calls.length, 2);
});

test('the day\'s credits are released hour by hour', async () => {
  const midnight = Date.parse('2026-12-21T00:10:00Z');
  assert.equal(pacedCap(480, midnight), 20);
  assert.equal(pacedCap(480, EVENING), 480);
  const round = (names, now) => loadCsmarketRefs(redis, names.map((name) => ({ name, priority: 1 })), { env, fetchImpl, now });
  await round(['A', 'B', 'C', 'D'], midnight);
  await round(['E', 'F'], midnight + 60000);
  assert.equal(calls.length, 4);
  await round(['E', 'F'], midnight + 60 * 60000);
  assert.equal(calls.length, 6);
});

test('a price is as old as CSMarketAPI\'s reading of the market', async () => {
  const { refs } = await loadCsmarketRefs(redis, [{ name: 'A', priority: 1 }], { env, fetchImpl, now: EVENING });
  assert.equal(refs.get('A').skinport.updatedAt, Date.parse('2026-12-21T00:00:00Z'));
});

test('an answer CSMarketAPI does not charge for gives the credits back', async () => {
  const none = async () => new Response('{"detail":"No listings"}', { status: 404 });
  await loadCsmarketRefs(redis, [{ name: 'A', priority: 1 }], { env, fetchImpl: none, now: EVENING });
  assert.equal(Number(await redis.get('skinroi:csm:credits:2026-12-21')), 0);
});

test('does nothing without a key', async () => {
  const { refs } = await loadCsmarketRefs(redis, [{ name: 'A', priority: 1 }], { env: {}, fetchImpl });
  assert.equal(refs.size, 0);
  assert.equal(calls.length, 0);
});
