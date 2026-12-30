/* global globalThis */
// Deals stay up to 24 h so Snipes never opens empty, and are re-priced from
// the 24 h price caches every round. Stale prices are still used and fetched
// again when the source's gate is free.
import test from 'node:test';
import assert from 'node:assert/strict';
import { unpackDeals } from '../snipes/deal-list.js';
import { freshEnv } from './helpers.js';
import { ingestListings } from '../snipes/scan.js';
import { loadSteamDtRows } from '../snipes/reference.js';

const NAME = 'AK-47 | Redline (Field-Tested)';
const HOUR = 60 * 60 * 1000;

// Refs that score 100 on the liquidity bar: 500+ listings, 90 % bid/ask, busy on Steam.
function liquidRefs(youpinUsd) {
  return {
    youpin: { priceUsd: youpinUsd, askUsd: youpinUsd, bidUsd: youpinUsd * 0.95, count: 900 },
    buff163: { priceUsd: youpinUsd, askUsd: youpinUsd, bidUsd: youpinUsd * 0.95, count: 900 },
    csfloat: { steamVolume: 200 },
  };
}

function deal(id, priceUsd, seenAgoMs) {
  return {
    id, market: 'csfloat', listingId: id, name: NAME, phase: null, priceUsd,
    refs: liquidRefs(20), seenAt: Date.now() - seenAgoMs,
  };
}

async function withEnv(env, fn) {
  const realFetch = globalThis.fetch;
  const saved = {};
  for (const k of Object.keys(env)) { saved[k] = process.env[k]; if (env[k] == null) delete process.env[k]; else process.env[k] = env[k]; }
  globalThis.fetch = async () => { throw new Error('offline in tests'); };
  try {
    return await fn();
  } finally {
    globalThis.fetch = realFetch;
    for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  }
}

test('deals stay for 24 h, not 30 min', async () => {
  const redis = freshEnv();
  redis.data.set('skinroi:snipes:deals', [deal('a', 15, 5 * HOUR), deal('b', 15, 25 * HOUR)]);
  await withEnv({ STEAMDT_API_KEY: null, CSPRICEAPI_KEY: null, SNIPES_DEAL_TTL_HOURS: null }, () => ingestListings('csfloat', []));
  const ids = unpackDeals(redis.data.get('skinroi:snipes:deals')).map((d) => d.id);
  assert.deepEqual(ids, ['a']);
});

test('a kept deal takes the newest cached price and goes when it is no longer a deal', async () => {
  const redis = freshEnv();
  redis.data.set('skinroi:snipes:deals', [deal('cheap', 10, 2 * HOUR), deal('close', 15.5, 2 * HOUR)]);
  // SteamDT now says YouPin/Buff sell at ¥106.56 = $16 (fallback rate 6.66).
  const row = { sell: 106.56, sellCount: 900, bid: 100, bidCount: 50 };
  redis.data.set(`skinroi:snipes:sdt:${NAME}`, { youpin: row, buff163: row, steam: null, at: Date.now() });
  // Default bar: 2 % under, so $15.50 under $16 (3 %) is still a deal.
  await withEnv({ STEAMDT_API_KEY: 'k', CSPRICEAPI_KEY: null, SNIPES_MIN_DISCOUNT_PCT: null }, () => ingestListings('csfloat', []));
  assert.deepEqual(unpackDeals(redis.data.get('skinroi:snipes:deals')).map((d) => d.id).sort(), ['cheap', 'close']);
  await withEnv({ STEAMDT_API_KEY: 'k', CSPRICEAPI_KEY: null, SNIPES_MIN_DISCOUNT_PCT: '5' }, () => ingestListings('csfloat', []));
  const deals = unpackDeals(redis.data.get('skinroi:snipes:deals'));
  assert.deepEqual(deals.map((d) => d.id), ['cheap'], '$15.50 is no longer 5 % under $16 with SNIPES_MIN_DISCOUNT_PCT=5');
  assert.ok(Math.abs(deals[0].refs.youpin.askUsd - 16) < 0.01);
});

test('CSFloat\'s sell price comes from CSMarketAPI, for new and kept deals', async () => {
  const redis = freshEnv();
  const csfloat = { priceUsd: 22, askUsd: 22, count: 300, updatedAt: Date.now() - 1000 };
  redis.data.set('skinroi:snipes:deals', [deal('kept', 15, HOUR)]);
  redis.data.set(`skinroi:snipes:csm:${NAME}`, { skinport: null, csfloat, cachedAt: Date.now() });
  const row = { sell: 106.56, sellCount: 900, bid: 100, bidCount: 50 };
  redis.data.set(`skinroi:snipes:sdt:${NAME}`, { youpin: row, buff163: row, steam: null, at: Date.now() });
  // DMarket's 18 is a deal only because CSFloat pays 22; its Steam volume comes from CSFloat's feed.
  redis.data.set(`skinroi:snipes:csfl:${NAME}`, { listings: [], sales: 40, steamVolume: 200, steamPriceUsd: 25, at: Date.now() });
  const listing = { id: 'dm', market: 'dmarket', listingId: 'dm', name: NAME, phase: null, priceUsd: 18, marketInfo: {}, stickers: [] };
  await withEnv({ STEAMDT_API_KEY: 'k', CSMARKETAPI_KEY: 'k', CSPRICEAPI_KEY: null, SNIPES_MIN_DISCOUNT_PCT: null }, () => ingestListings('csfloat', [listing]));
  const deals = new Map(unpackDeals(redis.data.get('skinroi:snipes:deals')).map((d) => [d.id, d]));
  assert.equal(deals.get('dm').refs.csfloat.askUsd, 22);
  assert.equal(deals.get('dm').refs.csfloat.steamVolume, 200);
  assert.equal(deals.get('kept').refs.csfloat.askUsd, 22);
  assert.ok(!redis.writes().some(([, k]) => String(k).includes('csfwant')));
});

test('a kept deal loses a market\'s price once CSMarketAPI says nothing is for sale there', async () => {
  const redis = freshEnv();
  const d = deal('kept', 15, HOUR);
  d.refs.skinport = { priceUsd: 30, askUsd: 30, updatedAt: Date.now() - 20 * HOUR };
  redis.data.set('skinroi:snipes:deals', [d]);
  redis.data.set(`skinroi:snipes:csm:${NAME}`, { skinport: null, csfloat: null, cachedAt: Date.now() });
  const row = { sell: 133.2, sellCount: 900, bid: 125, bidCount: 50 };
  redis.data.set(`skinroi:snipes:sdt:${NAME}`, { youpin: row, buff163: row, steam: null, at: Date.now() });
  await withEnv({ STEAMDT_API_KEY: 'k', CSMARKETAPI_KEY: 'k', CSPRICEAPI_KEY: null, SNIPES_MIN_DISCOUNT_PCT: null }, () => ingestListings('csfloat', []));
  const [kept] = unpackDeals(redis.data.get('skinroi:snipes:deals'));
  assert.equal(kept.id, 'kept');
  assert.equal(kept.refs.skinport, null);
});

test('stale SteamDT rows are used and fetched again after missing names', async () => {
  const redis = freshEnv();
  const now = Date.now();
  const old = { youpin: { sell: 100 }, buff163: null, steam: null, at: now - 2 * HOUR };
  const fresh = { youpin: { sell: 50 }, buff163: null, steam: null, at: now - 60 * 1000 };
  redis.data.set('skinroi:snipes:sdt:old', old);
  redis.data.set('skinroi:snipes:sdt:fresh', fresh);
  let asked = null;
  await withEnv({ STEAMDT_API_KEY: 'k' }, async () => {
    globalThis.fetch = async (url, opts) => {
      asked = JSON.parse(opts.body).marketHashNames;
      return new Response(JSON.stringify({ success: true, data: [] }), { status: 200 });
    };
    const { raw } = await loadSteamDtRows(redis, ['old', 'fresh', 'new'], now);
    assert.equal(raw.get('old').youpin.sell, 100, 'stale row still used');
    assert.equal(raw.get('fresh').youpin.sell, 50);
  });
  assert.deepEqual(asked, ['new', 'old']);
  assert.equal(redis.data.get('skinroi:snipes:sdt:old').youpin.sell, 100, 'an empty answer keeps the older row');
});
