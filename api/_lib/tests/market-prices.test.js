/* global globalThis */
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { freshEnv, req, res } from './helpers.js';
import { signSession } from '../auth.js';
import { configuredMarkets, loadMarketPrices, normalizeListings } from '../market-prices.js';
import items from '../../items/index.js';

const USER = '76561198000000001';
const session = { cookie: `cs2-session=${signSession(USER)}` };
const NAME = 'AK-47 | Redline (Field-Tested)';

const answer = {
  market_hash_name: NAME,
  listings: [
    { market: 'SKINPORT', market_link: 'https://skinport.com/market?search=x', ask_price: 41.2, listings: 30, timestamp: '2026-12-21T00:00:00Z' },
    { market: 'CSFLOAT', market_link: 'https://csfloat.com/search?market_hash_name=x', ask_price: 39.5, bid_price: 37, bid_volume: 4, listings: 120, volume_24h: 18, timestamp: '2026-12-21T00:00:00Z' },
    { market: 'WAXPEER', market_link: 'http://waxpeer.com/plain-http', listings: 0, timestamp: '2026-12-21T00:00:00Z' },
    { market: 'YOUPIN', market_link: 'https://youpin898.com/x', ask_price: 38, listings: 500, available: false, timestamp: '2026-12-20T00:00:00Z' },
  ],
};

let redis;
let realFetch;
let calls;
beforeEach(() => {
  redis = freshEnv();
  realFetch = globalThis.fetch;
  calls = [];
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    return new Response(JSON.stringify(answer), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  process.env.CSMARKETAPI_KEY = 'csmarketapi_key_test';
  delete process.env.CSMARKETAPI_MARKETS;
  delete process.env.CSMARKETAPI_DAILY_CREDITS;
});
afterEach(() => {
  globalThis.fetch = realFetch;
  delete process.env.CSMARKETAPI_KEY;
});

test('normalizeListings: cheapest available first, unsafe links dropped, stale rows last', () => {
  const rows = normalizeListings(answer);
  assert.deepEqual(rows.map((r) => r.market), ['csfloat', 'skinport', 'waxpeer', 'youpin']);
  assert.equal(rows[0].askUsd, 39.5);
  assert.equal(rows[0].bidUsd, 37);
  assert.equal(rows[0].volume24h, 18);
  assert.equal(rows[2].link, null);
  assert.equal(rows[2].askUsd, null);
  assert.equal(rows[3].available, false);
});

test('normalizeListings: a Doppler price for another or unknown phase is flagged', () => {
  const name = '★ Karambit | Doppler (Factory New)';
  const body = { market_hash_name: name, listings: [
    { market: 'CSFLOAT', ask_price: 900, phase: 'Phase 2', listings: 3 },
    { market: 'STEAMCOMMUNITY', ask_price: 1000, listings: 3 },
  ] };
  assert.deepEqual(normalizeListings(body, { name, phase: 'Phase 2' }).map((r) => !!r.anyPhase), [false, true]);
  assert.deepEqual(normalizeListings(body, { name }).map((r) => !!r.anyPhase), [true, true]);
  assert.ok(normalizeListings(answer).every((r) => !r.anyPhase));
});

test('a per-minute 429 pauses for a minute, not an hour', async () => {
  globalThis.fetch = async () => new Response('{"detail":"Rate limit reached"}', { status: 429 });
  const pauses = [];
  const set = redis.set.bind(redis);
  redis.set = (k, v, opts) => { if (k === 'skinroi:csm:pause') pauses.push(opts.ex); return set(k, v, opts); };
  await assert.rejects(loadMarketPrices(redis, { name: 'A' }), /minute/);
  assert.deepEqual(pauses, [60]);
});

test('configuredMarkets: env list wins, junk ignored', () => {
  assert.equal(configuredMarkets({}).length, 12);
  assert.deepEqual(configuredMarkets({ CSMARKETAPI_MARKETS: 'csfloat, skinport,,bad code!' }), ['CSFLOAT', 'SKINPORT']);
});

test('items?marketPrices: needs a session, then fetches once and caches', async () => {
  let r = res();
  await items(req({ query: { marketPrices: '1', name: NAME } }), r);
  assert.equal(r.statusCode, 401);

  r = res();
  await items(req({ query: { marketPrices: '1', name: NAME }, headers: session }), r);
  assert.equal(r.statusCode, 200);
  assert.equal(r.body.rows[0].market, 'csfloat');
  assert.equal(r.body.cached, false);
  assert.equal(calls.length, 1);
  const url = new URL(calls[0]);
  assert.equal(url.searchParams.get('market_hash_name'), NAME);
  assert.equal(url.searchParams.getAll('markets').length, 12);
  assert.equal(url.searchParams.get('currency'), 'USD');

  r = res();
  await items(req({ query: { marketPrices: '1', name: NAME }, headers: session }), r);
  assert.equal(r.body.cached, true);
  assert.equal(calls.length, 1);
});

test('items?marketPrices: off without a key, status call says so', async () => {
  delete process.env.CSMARKETAPI_KEY;
  let r = res();
  await items(req({ query: { marketPrices: '1' }, headers: session }), r);
  assert.equal(r.body.enabled, false);
  r = res();
  await items(req({ query: { marketPrices: '1', name: NAME }, headers: session }), r);
  assert.equal(r.statusCode, 404);
  assert.equal(calls.length, 0);
});

test('items?marketPrices: rejects an unknown phase', async () => {
  const r = res();
  await items(req({ query: { marketPrices: '1', name: NAME, phase: 'Phase 9' }, headers: session }), r);
  assert.equal(r.statusCode, 400);
});

test('daily credit budget stops lookups before CSMarketAPI is called', async () => {
  process.env.CSMARKETAPI_DAILY_CREDITS = '20';
  await loadMarketPrices(redis, { name: 'A' });
  await assert.rejects(loadMarketPrices(redis, { name: 'B' }), /budget/);
  assert.equal(calls.length, 1);
});

test('a 429 from CSMarketAPI pauses further lookups', async () => {
  globalThis.fetch = async (url) => { calls.push(String(url)); return new Response('{}', { status: 429 }); };
  await assert.rejects(loadMarketPrices(redis, { name: 'A' }), /limit/);
  await assert.rejects(loadMarketPrices(redis, { name: 'B' }), /paused/);
  assert.equal(calls.length, 1);
});
