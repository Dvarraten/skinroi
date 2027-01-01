// Snipes from the whole catalogue: which prices make a deal, on which markets.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { freshEnv } from './helpers.js';
import { hasKnownFee } from '../../../src/utils/platformFees.js';
import { liquidityScore } from '../../../src/shared/liquidity.js';
import { SNIPE_BUY_IDS, SNIPE_SELL_IDS } from '../../../src/shared/csmMarkets.js';
import { SHOP_IDS } from '../../../src/shared/marketShops.js';
import { PLAN_KEY } from '../csm/store.js';
import { demoDeals, demoSource } from '../snipes/demo.js';
import { ensureFresh, loadSnipes } from '../snipes/scan.js';
import { loadCatalogueDeals, pickDeals, recordDeals, resetCatalogueForTests, saveCatalogueDeals } from '../snipes/catalogue.js';

const NAME = 'AK-47 | Redline (Field-Tested)';
const now = Date.now();
const LINKS = { SKINVAULT: 'https://skinvault.gg/{name}' };
const row = (ask, more) => ({ ask, listings: 300, at: now - 60_000, bid: null, bids: null, sold: null, ...more });
const book = (ask) => row(ask, { bid: Math.round(ask * 0.95), listings: 900 });
const record = (rows) => ({ main: now, full: now, rows: { YOUPIN: book(2500), BUFF163: book(2500), CSFLOAT: row(2500), ...rows } });
const deals = (rows, key = NAME) => recordDeals(key, record(rows), { links: LINKS, now }).map((r) => r.deal);

let redis;
beforeEach(() => { redis = freshEnv(); });

test('every market can be bought on but Steam, and sold on only with a known fee', () => {
  assert.equal(SNIPE_BUY_IDS.length, 35);
  assert.ok(!SNIPE_BUY_IDS.includes('steam'));
  for (const id of SNIPE_SELL_IDS) assert.ok(hasKnownFee(id) && !SHOP_IDS.has(id), id);
});

test('an ask under what others pay is a deal', () => {
  const [d, ...more] = deals({ SKINVAULT: row(2200) });
  assert.equal(more.length, 0);
  assert.equal(d.market, 'skinvault');
  assert.equal(d.priceUsd, 22);
  assert.equal(d.refs.youpin.priceUsd, 25);
  assert.ok(liquidityScore(d.refs) >= 75, 'the page gets the same score');
});

test('broken, old and hopeful prices make no deal', () => {
  assert.deepEqual(deals({}), []);
  assert.deepEqual(deals({ SKINVAULT: row(900) }), [], 'far under the others');
  assert.deepEqual(deals({ SKINVAULT: row(2200, { at: now - 6 * 3600_000 }) }), [], 'read long ago');
  assert.deepEqual(deals({ SKINPORT: row(3100, { listings: 2 }) }), [], 'two sellers asking more');
  assert.deepEqual(deals({ CSDEALS: row(9000) }), [], 'far over the others');
  assert.deepEqual(deals({ TRADEIT: row(3000) }), [], 'a shop is nowhere to sell');
  assert.deepEqual(deals({ SKINVAULT: row(2200) }, 'Souvenir AK-47 | Redline (Field-Tested)'), []);
});

test('a Doppler only counts with its phase', () => {
  const doppler = '★ Karambit | Doppler (Factory New)';
  assert.deepEqual(deals({ SKINVAULT: row(2200) }, doppler), []);
  const [d] = deals({ SKINVAULT: row(2200) }, `${doppler}|Phase 2`);
  assert.equal(d.phase, 'Phase 2');
  assert.equal(d.name, doppler);
});

test('every buy market keeps a place among the best', () => {
  const rows = [...Array(400)].map((_, i) => ({ core: 0.5, roi: 0.5, deal: { id: `a${i}`, market: 'csfloat' } }));
  rows.push({ core: 0.03, roi: 0.03, deal: { id: 'b', market: 'skinout' } });
  const kept = pickDeals(rows);
  assert.equal(kept.length, 300);
  assert.ok(kept.some((r) => r.deal.market === 'skinout'));
});

test('deals are kept between sweeps, dated from the first, and gone when the item is read without one', async () => {
  const opts = { links: LINKS, now };
  await saveCatalogueDeals(redis, new Map([[NAME, record({ SKINVAULT: row(2200) })]]), opts);
  await saveCatalogueDeals(redis, new Map([[NAME, record({ SKINVAULT: row(2210) })]]), { links: LINKS, now: now + 1000 });
  let [d] = await loadCatalogueDeals(now);
  assert.equal(d.seenAt, now);
  assert.equal(d.priceUsd, 22.1);
  await saveCatalogueDeals(redis, new Map([[NAME, record({})]]), opts);
  resetCatalogueForTests();
  [d] = await loadCatalogueDeals(now);
  assert.equal(d, undefined);
});

test('the scan shows them beside its own', async (t) => {
  t.mock.method(global, 'fetch', async () => new Response('{}', { status: 500 }));
  t.mock.method(console, 'warn', () => {});
  await redis.set(PLAN_KEY, { pro: true, daily: 1, links: {} });
  await saveCatalogueDeals(redis, new Map([[NAME, record({ SKINVAULT: row(2200) })]]), { links: LINKS, now });
  await ensureFresh();
  assert.equal(typeof redis.data.get('skinroi:snipes:deals'), 'string');
  const { deals: list } = await loadSnipes();
  assert.deepEqual(list.map((d) => d.market), ['skinvault']);
});

test('the preview reads them itself when nobody has scanned, and only shows what its filters let through', async () => {
  const HOUR = 3600_000;
  const at = now - HOUR;
  const fresh = record({ SKINVAULT: row(2200) });
  await saveCatalogueDeals(redis, new Map([[NAME, fresh]]), { links: LINKS, now: at });
  assert.deepEqual(await demoSource({ deals: [], meta: { updatedAt: now } }, now), [], 'a new list is enough');
  const source = await demoSource({ deals: [], meta: null }, now);
  const [d, ...more] = demoDeals(source, now);
  assert.equal(more.length, 0);
  assert.equal(d.market, 'skinvault');
  assert.equal(d.url, undefined);
  assert.deepEqual(demoDeals(source, at + 60_000), [], 'too new');
  assert.deepEqual(demoDeals(source, now + 5 * HOUR), [], 'prices too old');
});
