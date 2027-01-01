// Steam Market prices on Snipes: read from CSFloat's feed (item.scm), kept on
// the item's feed entry, SteamDT as the fallback; never a deal by itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FakeRedis } from './helpers.js';
import { normalizeCsfloatListings } from '../snipes/csfloat.js';
import { csfloatRef, mergeFeed } from '../snipes/csfloat-lowest.js';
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

test('the feed keeps Steam numbers per item, and is not written again on every push', async () => {
  const redis = new FakeRedis();
  const infos = new Map();
  const [l] = normalizeCsfloatListings([row('1', 3300, { price: 4300, volume: 90 })]);
  await mergeFeed(redis, infos, [l], () => null, 1000);
  const stored = redis.data.get(`skinroi:snipes:csfl:${NAME}`);
  assert.deepEqual([stored.steamPriceUsd, stored.steamVolume, stored.listings], [43, 90, []]);
  const writes = redis.writes().length;
  await mergeFeed(redis, infos, [l], () => null, 2000);
  assert.equal(redis.writes().length, writes);
});

test('the CSFloat price: CSMarketAPI, or a cheaper listing seen after it, never the listing itself', async () => {
  const price = { priceUsd: 35, askUsd: 35, updatedAt: 1000 };
  const infos = new Map();
  const [cheap, dear] = normalizeCsfloatListings([row('b', 3000, null), row('c', 4000, null)]);
  await mergeFeed(new FakeRedis(), infos, [cheap, dear], () => price, 2000);
  const info = infos.get(NAME);
  assert.deepEqual(info.listings.map((x) => x.id), ['b']);
  assert.equal(csfloatRef(price, info).askUsd, 30);
  assert.equal(csfloatRef(price, info, 'b').askUsd, 35);
  assert.equal(csfloatRef({ ...price, updatedAt: 3000 }, info).askUsd, 35, 'the newer price wins');
  assert.equal(csfloatRef(null, info), null, 'one listing alone does not say what the cheapest is');
});

test('steamRef: feed first, then the last known one, then SteamDT', () => {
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
  const busy = { bidUsd: 11, askUsd: 11, count: 900 };
  const deals = demoDeals([
    { id: 'a', market: 'csfloat', seenAt: old, priceUsd: 10, refs: { youpin: { ...busy, priceUsd: 11 }, steam: { priceUsd: 30 } } },
    { id: 'b', market: 'csfloat', seenAt: old, priceUsd: 10, refs: { youpin: { ...busy, priceUsd: 12 } } },
  ], 60 * 60 * 1000);
  assert.deepEqual(deals.map((d) => d.id), ['b', 'a']);
});
