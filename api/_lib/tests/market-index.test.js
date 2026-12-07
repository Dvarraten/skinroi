import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { freshEnv, req, res } from './helpers.js';
import {
  KEY, computeIndex, upsertRow, isStale, loadMarketIndex, resetMarketIndexForTests, REFRESH_MS,
} from '../market-index.js';
import snipes from '../../snipes/index.js';

const BUFF = {
  'AK-47 | Redline (Field-Tested)': { starting_at: { price: 20 } },
  '★ Karambit | Fade (Factory New)': { starting_at: { price: 1000 } },
  'Sticker | Crown (Foil)': { starting_at: { price: 900 } },
  'P250 | Sand Dune (Field-Tested)': { starting_at: { price: 0.03 } },
};
const STEAM = {
  'AK-47 | Redline (Field-Tested)': { last_24h: 20, last_7d: 21, last_30d: 22, last_90d: 25 },
  '★ Karambit | Fade (Factory New)': { last_24h: 1000, last_7d: 1000, last_30d: 1050, last_90d: 1100 },
};
const NOW = Date.parse('2026-12-07T12:00:00Z');

let redis;
beforeEach(() => { redis = freshEnv(); resetMarketIndexForTests(); });

test('computeIndex sums one of each skin, skipping stickers and cheap items', () => {
  const idx = computeIndex(BUFF, STEAM);
  assert.equal(idx.v, 1020);
  assert.equal(idx.n, 2);
  assert.ok(Math.abs(idx.ratios.d90 - 1125 / 1020) < 1e-9);
});

test('first row seeds estimated points from Steam averages', () => {
  const out = upsertRow(null, computeIndex(BUFF, STEAM), NOW);
  assert.deepEqual(out.rows.map((r) => [r.d, !!r.est]), [
    ['2026-09-08', true], ['2026-11-07', true], ['2026-11-30', true], ['2026-12-07', false],
  ]);
  assert.equal(out.rows[0].v, 1125);
  assert.equal(out.change.d90, -9.33);
  // Later days add rows without seeding again; the same day is replaced.
  const next = upsertRow(out, { v: 1010, n: 2, ratios: null }, NOW + 24 * 3600e3);
  assert.equal(next.rows.length, 5);
  const again = upsertRow(next, { v: 1005, n: 2, ratios: null }, NOW + 25 * 3600e3);
  assert.equal(again.rows.length, 5);
  assert.equal(again.rows.at(-1).v, 1005);
  assert.equal(again.change.d90, -9.33);
});

test('isStale after 6 h or a new day', () => {
  assert.equal(isStale(null, NOW), true);
  assert.equal(isStale({ updatedAt: NOW }, NOW + 1000), false);
  assert.equal(isStale({ updatedAt: NOW }, NOW + REFRESH_MS), true);
});

test('loadMarketIndex refreshes once and then answers from memory', async () => {
  let calls = 0;
  const fetcher = async (url) => { calls += 1; return url.includes('buff163') ? BUFF : STEAM; };
  const a = await loadMarketIndex({ fetcher, now: NOW });
  assert.equal(a.rows.length, 4);
  assert.equal(calls, 2);
  assert.ok(redis.data.get(KEY));
  const reads = redis.calls.length;
  await loadMarketIndex({ fetcher, now: NOW + 60_000 });
  assert.equal(calls, 2);
  assert.equal(redis.calls.length, reads);
});

test('a failed download keeps the old data and holds the lock', async () => {
  const old = { rows: [{ d: '2026-12-06', v: 900, n: 2 }], change: null, updatedAt: NOW - REFRESH_MS };
  redis.data.set(KEY, old);
  const out = await loadMarketIndex({ fetcher: async () => { throw new Error('down'); }, now: NOW });
  assert.deepEqual(out.rows, old.rows);
  assert.ok(redis.data.has('skinroi:marketidx:lock'));
});

test('GET /api/snipes?market=1 is public and cached; extra params are refused', async () => {
  redis.data.set(KEY, { rows: [{ d: '2026-12-07', v: 1, n: 1 }], change: null, updatedAt: Date.now() });
  const r = res();
  await snipes(req({ query: { market: '1' } }), r);
  assert.equal(r.statusCode, 200);
  assert.equal(r.body.rows.length, 1);
  assert.match(r.headers['cache-control'], /s-maxage=1800/);
  const bad = res();
  await snipes(req({ query: { market: '1', x: '2' } }), bad);
  assert.equal(bad.statusCode, 400);
});
