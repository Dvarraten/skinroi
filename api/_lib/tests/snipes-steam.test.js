// Steam Market prices on Snipes: read from CSFloat's feed (item.scm), kept on
// the cached CSFloat lookup, SteamDT as the fallback; never a deal by itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FakeRedis } from './helpers.js';
import { normalizeCsfloatListings } from '../snipes/csfloat.js';
import { mergeFeedListings, storeLookups } from '../snipes/csfloat-lowest.js';
import { steamRef } from '../snipes/scan.js';
import { demoDeals } from '../snipes/demo.js';

const NAME = 'AK-47 | Redline (Field-Tested)';
const row = (id, price, scm) => ({ id, price, item: { market_hash_name: NAME, scm }, reference: { quantity: 40 } });

test('the CSFloat feed carries the Steam price in dollars', () => {
  const [l] = normalizeCsfloatListings([row('1', 3100, { price: 4250, volume: 120 })]);
  assert.equal(l.marketInfo.steamPriceUsd, 42.5);
  assert.equal(l.marketInfo.steamVolume, 120);
  const [none] = normalizeCsfloatListings([row('2', 3100, undefined)]);
  assert.equal(none.marketInfo.steamPriceUsd, null);
});

test('a CSFloat lookup keeps the Steam price for 24 h', async () => {
  const redis = new FakeRedis();
  await storeLookups(redis, [{ name: NAME, rows: [row('1', 3300, { price: 4300, volume: 90 })] }], 1000);
  const stored = redis.data.get(`skinroi:snipes:csfl:${NAME}`);
  assert.equal(stored.steamPriceUsd, 43);
});

test('a cheaper feed listing refreshes the Steam price on the cached entry', async () => {
  const redis = new FakeRedis();
  const lowest = new Map([[NAME, { listings: [{ id: 'a', priceUsd: 35 }], steamPriceUsd: 40, at: 1 }]]);
  const [l] = normalizeCsfloatListings([row('b', 3000, { price: 4400, volume: 90 })]);
  await mergeFeedListings(redis, lowest, [l]);
  assert.equal(lowest.get(NAME).steamPriceUsd, 44);
});

test('steamRef: feed first, then the cached lookup, then SteamDT', () => {
  const now = 5000;
  const feed = { marketInfo: { steamPriceUsd: 42.5, steamVolume: 120 } };
  assert.deepEqual(steamRef(feed, null, null, now), { priceUsd: 42.5, askUsd: 42.5, volume: 120, updatedAt: now });

  const lookup = { steamPriceUsd: 41, steamVolume: 80, at: 1234 };
  assert.deepEqual(steamRef({ marketInfo: {} }, lookup, null, now), { priceUsd: 41, askUsd: 41, volume: 80, updatedAt: 1234 });

  const sdt = { priceUsd: 39.9, askUsd: 39.9, count: 500, updatedAt: 99 };
  assert.equal(steamRef({ marketInfo: {} }, null, sdt, now).priceUsd, 39.9);
  assert.equal(steamRef({ marketInfo: {} }, null, null, now), null);
});

test('the demo ranks deals without the Steam price', () => {
  const old = 0;
  const deals = demoDeals([
    { id: 'a', seenAt: old, priceUsd: 10, refs: { youpin: { priceUsd: 11 }, steam: { priceUsd: 30 } } },
    { id: 'b', seenAt: old, priceUsd: 10, refs: { youpin: { priceUsd: 12 } } },
  ], 60 * 60 * 1000);
  assert.deepEqual(deals.map((d) => d.id), ['b', 'a']);
});
