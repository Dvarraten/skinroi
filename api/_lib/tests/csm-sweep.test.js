// CSMarketAPI Pro: every item read in turn, the liquid ones most often, within the
// plan's credits; and what the rest of the site does with the saved prices.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { freshEnv, req, res } from './helpers.js';
import items from '../../items/index.js';
import { CODES, MAIN_CODES } from '../csm/markets.js';
import { cheapest } from '../skin-pages/render.js';
import { EVERY_H, catalog, dailyCredits, noteHeld, packIndex, pickDue, scaleFor, sweep, sweepKey, unpackIndex } from '../csm/sweep.js';
import { PLAN_KEY, loadRecords, packRecord, resetCsmForTests, rowsFromAnswer, shardKey, shardOf, toMinutes, unpackRecord } from '../csm/store.js';
import { addCsmParts, publicRows } from '../csm/public.js';
import { loadMarketPrices } from '../market-prices.js';
import { withSavedPrices } from '../sell-prices.js';
import { loadCsmarketRefs } from '../snipes/csmarket.js';

const NOW = Date.parse('2026-12-30T23:30:00Z');
const HOUR = 3600_000;
const LIQUID = 'AK-47 | Redline (Field-Tested)';
const SLOW = 'P90 | Asiimov (Factory New)';
const NOBODY = 'Souvenir P250 | Sand Dune (Factory New)';
const DOPPLER = '★ Karambit | Doppler (Factory New)';
const env = { CSMARKET_API_KEY: 'k' };

let redis;
let calls;
let usage;
let status;
beforeEach(() => {
  redis = freshEnv();
  calls = [];
  usage = { used: 0, limit: 20_000_000, remaining: 20_000_000, resets_in_days: 30 };
  status = 200;
});

const listing = (market, more) => ({ market, ask_price: 40, listings: 300, timestamp: new Date(NOW - 5 * 60000).toISOString(), ...more });
const fetchImpl = async (url) => {
  const { pathname, searchParams } = new URL(url);
  if (pathname === '/v2/account') return Response.json({ usage });
  if (pathname === '/v2/markets/') return Response.json([{ market: 'CSFLOAT', url: 'https://csfloat.com/search?market_hash_name={name}' }]);
  const name = searchParams.get('market_hash_name');
  const markets = searchParams.getAll('markets');
  calls.push({ name, markets, phase: searchParams.get('phase') });
  if (status !== 200) return Response.json({ detail: 'Quota limit reached' }, { status });
  if (name === NOBODY) return Response.json({ detail: 'No listings' }, { status: 404 });
  const book = name === LIQUID ? { bid_price: 38, volume_24h: 200 } : { listings: 3 };
  return Response.json({ listings: markets.map((m) => listing(m, book)) });
};
const run = (keys, now = NOW) => sweep({ env, fetchImpl, now, keys, db: redis, workMs: 5000 });

test('a record survives being packed, and is small', () => {
  const rows = rowsFromAnswer({ listings: [
    listing('CSFLOAT', { bid_price: 38.5, bid_volume: 4, volume_24h: 0 }),
    listing('TASTYROCK'),
    listing('YOUPIN', { available: false }),
    listing('GAMERPAY'),
  ] }, null, NOW);
  assert.deepEqual(Object.keys(rows), ['CSFLOAT', 'TASTYROCK']);
  const text = packRecord({ main: NOW, full: NOW, rows });
  assert.ok(text.length < 100);
  const back = unpackRecord(text);
  assert.equal(back.main, NOW);
  assert.deepEqual(back.rows.CSFLOAT, { ...rows.CSFLOAT, sold: 0 });
  assert.equal(back.rows.TASTYROCK.ask, 4000);
  assert.equal(back.rows.TASTYROCK.sold, null);
});

test('one phase only takes prices for that phase', () => {
  const rows = rowsFromAnswer({ listings: [listing('CSFLOAT', { phase: 'Ruby' }), listing('STEAMCOMMUNITY')] }, 'Ruby', NOW);
  assert.deepEqual(Object.keys(rows), ['CSFLOAT']);
});

test('the catalogue has skins, items and every Doppler phase, in known parts', async () => {
  const keys = await catalog();
  assert.equal(new Set(keys).size, keys.length);
  for (const key of [LIQUID, `${DOPPLER}|Ruby`, `${DOPPLER}|Phase 2`]) assert.ok(keys.includes(key), key);
  assert.ok(!keys.some((k) => /Gamma Doppler.*\|Ruby/.test(k)));
  assert.equal(shardOf(DOPPLER), shardOf(`${DOPPLER}|Ruby`));
  assert.match(shardOf('Kilowatt Case'), /^i[01]$/);
  assert.match(shardOf(LIQUID), /^s[0-3]$/);
});

test('the index survives being packed and is dropped when the catalogue changes', () => {
  const keys = ['A', 'B'];
  const entries = [{ key: 'A', main: 40_000, full: 0, tier: 'hot' }, { key: 'B', main: 0, full: 0, tier: 'new' }];
  const text = packIndex(keys, entries);
  assert.deepEqual(unpackIndex(keys, text), entries);
  assert.equal(unpackIndex(['A', 'C'], text), null);
  assert.equal(unpackIndex(keys, null), null);
});

test('a whole day of reads costs no more than the day has, and liquid items come far more often', () => {
  const tiers = [...Array(2500).fill('hot'), ...Array(6000).fill('mid'), ...Array(20000).fill('cold'), ...Array(5000).fill('empty')];
  const credits = 600_000;
  const scale = scaleFor(tiers, credits);
  assert.ok(scale > 1);
  // As after a week of running: read at any time within their interval.
  const spread = (hours, i) => Math.max(1, toMinutes(NOW) - Math.floor(((i * 7919) % 1000) / 1000 * hours * 60));
  let entries = tiers.map((tier, i) => ({ key: String(i), tier, main: spread(EVERY_H[tier] * scale, i), full: spread((tier === 'hot' ? 4 : 168) * scale, i + 1) }));
  const reads = { hot: 0, mid: 0, cold: 0, empty: 0 };
  let used = 0;
  for (let step = 0; step < 72; step += 1) {
    const now = NOW + 30 * 60000 + step * 20 * 60000;
    const released = Math.floor(credits * Math.min(1, (step / 3 + 1) / 24));
    const due = pickDue(entries, { scale, credits: released - used, now });
    const picked = new Map(due.map((d) => [d.key, d]));
    for (const d of due) { reads[d.entry.tier] += 1; if (d.entry.tier !== 'empty') used += d.codes.length; }
    entries = entries.map((e) => (picked.has(e.key) ? { ...e, main: toMinutes(now), full: picked.get(e.key).codes === CODES ? toMinutes(now) : e.full } : e));
  }
  assert.ok(used <= credits, `${used}`);
  assert.ok(used > credits * 0.7, `${used} of ${credits}`);
  assert.ok(reads.hot / 2500 > 10 * (reads.cold / 20000), JSON.stringify(reads));
});

test('the day\'s credits follow what is left of the month', () => {
  assert.equal(dailyCredits({ remaining: 20_000_000, resets_in_days: 30 }, 0), 640_000);
  assert.equal(dailyCredits({ remaining: 1_000_000, resets_in_days: 9 }, 0), 100_000);
  assert.equal(dailyCredits({ remaining: 0, resets_in_days: 5 }, 0), 0);
});

test('a run saves prices, sorts items by liquidity and counts only what was charged', async () => {
  const result = await run([LIQUID, SLOW, NOBODY]);
  assert.equal(result.read, 3);
  assert.deepEqual(result.tiers, { new: 0, hot: 1, mid: 0, cold: 1, empty: 1 });
  assert.equal(Number(redis.data.get(sweepKey(NOW))), 2 * MAIN_CODES.length);
  assert.deepEqual(calls[0].markets, MAIN_CODES);
  assert.ok(redis.data.get(shardKey(shardOf(LIQUID)))[LIQUID]);
  assert.equal(redis.data.get(shardKey(shardOf(NOBODY)))?.[NOBODY], undefined);

  // 70 minutes on only the liquid one is due, now on every market.
  calls = [];
  await run([LIQUID, SLOW, NOBODY], NOW + 70 * 60000);
  assert.deepEqual(calls.map((c) => c.name), [LIQUID]);
  assert.equal(calls[0].markets.length, CODES.length);
});

test('a read of the main markets keeps the others\' last prices', async () => {
  await run([LIQUID]);
  await run([LIQUID], NOW + 2 * HOUR);
  calls = [];
  await run([LIQUID], NOW + 3 * HOUR);
  assert.equal(calls[0].markets.length, MAIN_CODES.length);
  const record = unpackRecord(redis.data.get(shardKey(shardOf(LIQUID)))[LIQUID]);
  assert.equal(Object.keys(record.rows).length, CODES.length);
  assert.ok(record.main - record.full >= HOUR);
});

test('something held in Portfolio is read as often as something liquid', async () => {
  await run([SLOW]);
  await noteHeld(redis, 'someone', [SLOW], { now: NOW });
  calls = [];
  await run([SLOW], NOW + 2 * HOUR);
  assert.equal(calls.length, 1);
  assert.ok(!JSON.stringify([...redis.data.get('skinroi:csm:held') ? Object.keys(redis.data.get('skinroi:csm:held')) : []]).includes('someone'));
});

test('nothing is read on the free plan, without a key or when the month is spent', async () => {
  usage = { limit: 20_000, remaining: 20_000, resets_in_days: 30 };
  assert.equal((await run([LIQUID])).skipped, 'free plan');
  assert.equal((await sweep({ env: {}, fetchImpl, now: NOW, keys: [LIQUID], db: redis })).skipped, 'no key');
  usage = { limit: 20_000_000, remaining: 0, resets_in_days: 30, usage_billing_enabled: true };
  await run([LIQUID]);
  assert.equal(calls.length, 0);
});

test('a limit answer stops the run, gives the credits back and pauses', async () => {
  status = 429;
  const result = await run([LIQUID, SLOW]);
  assert.equal(result.ok, false);
  assert.equal(Number(redis.data.get(sweepKey(NOW))), 0);
  assert.match((await run([LIQUID])).skipped, /paused/);
});

test('sweepPrices needs the cron secret', async () => {
  const r = res();
  await items(req({ query: { sweepPrices: '1' } }), r);
  assert.equal(r.statusCode, 401);
});

test('Compare markets, Portfolio and Snipes use the saved prices without a call', async () => {
  const now = Date.now();
  const rows = rowsFromAnswer({ listings: [
    listing('YOUPIN', { ask_price: 41, timestamp: new Date(now - 60000).toISOString() }),
    listing('CSFLOAT', { ask_price: 42, timestamp: new Date(now - 60000).toISOString() }),
    listing('SKINPORT', { ask_price: 45, timestamp: new Date(now - 60000).toISOString() }),
  ] }, null, now);
  await redis.set(PLAN_KEY, { pro: true, daily: 640_000, links: { CSFLOAT: 'https://csfloat.com/search?market_hash_name={name}' } });
  await redis.hset(shardKey(shardOf(LIQUID)), { [LIQUID]: packRecord({ main: now, full: now, rows }) });

  const answer = await loadMarketPrices(redis, { name: LIQUID }, { env, fetchImpl });
  assert.deepEqual(answer.rows.map((r) => r.market), ['youpin', 'csfloat', 'skinport']);
  assert.match(answer.rows[1].link, /AK-47%20%7C%20Redline/);

  const records = await loadRecords([LIQUID]);
  const ours = { [LIQUID]: { csfloat: { priceUsd: 50, at: now - 40 * HOUR }, youpin: { priceUsd: 39, at: now } } };
  const prices = withSavedPrices(ours, [{ key: LIQUID, name: LIQUID, phase: null }], records);
  assert.equal(prices[LIQUID].csfloat.priceUsd, 42, 'newer than ours');
  assert.equal(prices[LIQUID].youpin.priceUsd, 39, 'ours is newer');

  const { refs } = await loadCsmarketRefs(redis, [{ name: LIQUID, priority: 1 }], { env, fetchImpl });
  assert.equal(refs.get(LIQUID).skinport.priceUsd, 45);
  assert.equal(refs.get(LIQUID).waxpeer, null);
  assert.equal(calls.length, 0);
});

test('public pages: broken rows are left out and a market\'s own price wins', () => {
  const at = NOW - HOUR;
  const row = (ask) => ({ ask, listings: 2, at });
  const rows = publicRows({ rows: { CSFLOAT: row(1000), YOUPIN: row(950), SKINPORT: row(1100), WAXPEER: row(3) } }, NOW);
  assert.deepEqual(Object.keys(rows).sort(), ['csfloat', 'skinport', 'youpin']);
  const data = addCsmParts({ at: { skinport: NOW }, prices: { X: { skinport: [1200, 1] } } }, [{ at: NOW, links: {}, prices: { X: rows } }, null]);
  assert.deepEqual(data.prices.X.skinport, [1200, 1]);
  assert.equal(data.prices.X.csfloat[0], 1000);
  assert.equal(data.oldest, at);
});

test('a shop or trade site is never the lowest while a market has the item', () => {
  assert.equal(cheapest([{ market: 'tradeit', cents: 1 }, { market: 'csfloat', cents: 5 }]).market, 'csfloat');
  assert.equal(cheapest([{ market: 'tradeit', cents: 1 }]).market, 'tradeit');
});

test('the public parts: 404 until there are prices, then rows and addresses', async () => {
  const shard = shardOf(LIQUID);
  let r = res();
  await items(req({ query: { skinPrices: `csm-${shard}` } }), r);
  assert.equal(r.statusCode, 404);
  resetCsmForTests();
  await run([LIQUID], Date.now());
  r = res();
  await items(req({ query: { skinPrices: `csm-${shard}` } }), r);
  assert.equal(r.statusCode, 200);
  assert.match(r.getHeader('Cache-Control'), /s-maxage=14400/);
  assert.equal(r.body.prices[LIQUID].csfloat[0], 4000);
  assert.equal(r.body.prices[LIQUID].csfloat.length, 3, 'no bids');
  assert.match(r.body.links.csfloat, /^https:/);
});
