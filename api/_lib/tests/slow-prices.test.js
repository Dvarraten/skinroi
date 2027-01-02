// DMarket's and Skins.com's prices on the public pages: fetched in parts, checked
// against the other markets before anyone sees them.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { freshEnv, req, res } from './helpers.js';
import items from '../../items/index.js';
import { readSkinsCom, scaleOf, startSlowParts } from '../skin-pages/slow-prices.js';
import { resetSkinPricesForTests } from '../skin-pages/prices.js';
import { SKINS, marketName } from '../skin-pages/skins.js';

const NAMES = SKINS.filter((s) => s.minFloat != null && !/Doppler/.test(s.name)).slice(0, 250)
  .map((s) => marketName(s.name, 'Normal', s.variants[0].wears[0]));
const SLUG = SKINS.find((s) => marketName(s.name, 'Normal', s.variants[0].wears[0]) === NAMES[0]).slug;

const realFetch = global.fetch;
const realError = console.error;
let calls;
let redis;
let factor;
let status;
let listings; // Skins.com's
let pages;

const call = async (query) => {
  const r = res();
  await items(req({ query, method: 'GET' }), r);
  return r;
};

beforeEach(() => {
  redis = freshEnv();
  resetSkinPricesForTests();
  const { privateKey } = crypto.generateKeyPairSync('ed25519');
  const seed = privateKey.export({ format: 'der', type: 'pkcs8' }).subarray(-32).toString('hex');
  const pub = crypto.createPublicKey(privateKey).export({ format: 'der', type: 'spki' }).subarray(-32).toString('hex');
  process.env.DMARKET_PUBLIC_KEY = pub;
  process.env.DMARKET_SECRET_KEY = seed + pub;
  calls = [];
  factor = 1;
  status = 200;
  listings = [];
  pages = [];
  console.error = () => {};
  global.fetch = async (url, options) => {
    const { host, searchParams } = new URL(url);
    if (host === 'www.skinroi.com') {
      const r = await call({ skinPrices: searchParams.get('skinPrices') });
      return new Response(JSON.stringify(r.body), { status: r.statusCode });
    }
    if (host === 'api.skinport.com') return Response.json(NAMES.map((name) => ({ market_hash_name: name, min_price: 10, quantity: 1 })));
    if (host === 'trading-api.skins.com') {
      const from = Number(searchParams.get('cursor') || 0);
      pages.push(from);
      const data = listings.slice(from, from + 200);
      if (from && status !== 200) return new Response('no', { status });
      return Response.json({ data, next_cursor: from + 200 < listings.length ? String(from + 200) : null });
    }
    if (host !== 'api.dmarket.com') return new Response('no', { status: 500 });
    const { titles } = JSON.parse(options.body).filter;
    calls.push(titles.length);
    return Response.json({ aggregatedPrices: titles.map((title) => ({ title, offerBestPrice: 9 * factor, offerCount: 3 })) }, { status });
  };
});
afterEach(() => {
  global.fetch = realFetch;
  console.error = realError;
  delete process.env.DMARKET_PUBLIC_KEY;
  delete process.env.DMARKET_SECRET_KEY;
});

test('100 names a call, and the price is on the pages', async () => {
  const r = await call({ skinPrices: 'dmarket' });
  assert.deepEqual(calls, [100, 100, 50]);
  assert.deepEqual(r.body.prices[NAMES[0]], [900, 3]);
  const { body } = await call({ skinPage: SLUG });
  assert.ok(body.includes('on DMarket'));
  assert.equal(calls.length, 3, 'the saved round is used');
});

test('cents read as dollars are put right, other odd prices are not shown', async () => {
  factor = 100;
  assert.deepEqual((await call({ skinPrices: 'dmarket' })).body.prices[NAMES[0]], [900, 3]);
  const others = Object.fromEntries(NAMES.map((n) => [n, { skinport: [1000, 1] }]));
  assert.equal(scaleOf(Object.fromEntries(NAMES.map((n) => [n, [10000, 1]])), others), null);
  assert.equal(scaleOf({ [NAMES[0]]: [1000, 1] }, others), null, 'too few to tell');
});

test('an error: the pages go on without DMarket and it is left alone for a while', async () => {
  status = 429;
  assert.equal((await call({ skinPrices: 'dmarket' })).statusCode, 404);
  const { body } = await call({ skinPage: SLUG });
  assert.ok(body.includes('$10.00') && !body.includes('DMarket</th>'));
  assert.equal(calls.length, 1);
});

test('Skins.com: the lowest price per name, the number of listings and the phases', () => {
  const next = {};
  readSkinsCom([
    { market_name: NAMES[0], purchase_price: 800 },
    { market_name: '★ Karambit | Doppler (Factory New) - Phase 2', purchase_price: 120000 },
    { market_name: NAMES[0], purchase_price: 850 },
    { market_name: '★ Karambit | Doppler (Factory New) - Ruby', purchase_price: 700000 },
    { market_name: 'Not | A Skin (Factory New)', purchase_price: 5 },
  ], next);
  assert.deepEqual(next, {
    [NAMES[0]]: [800, 2],
    '★ Karambit | Doppler (Factory New)': [120000, 2],
    '★ Karambit | Doppler (Factory New)|Phase 2': [120000, 1],
    '★ Karambit | Doppler (Factory New)|Ruby': [700000, 1],
  });
});

test('Skins.com: read page by page, and a round that was cut off goes on where it was', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  listings = NAMES.map((name) => ({ market_name: name, purchase_price: 950 }));
  status = 429;
  assert.equal((await call({ skinPrices: 'skins' })).statusCode, 404);
  status = 200;
  await call({ skinPrices: 'skins' });
  assert.deepEqual(pages, [0, 200], 'left alone for an hour');
  t.mock.timers.tick(61 * 60_000);
  assert.deepEqual((await call({ skinPrices: 'skins' })).body.prices[NAMES[0]], [950, 1]);
  assert.deepEqual(pages, [0, 200, 200]);
  assert.match((await call({ skinPage: SLUG })).body, /https:\/\/skins\.com\/item\/[a-z0-9-]+"/);
});

test('a preview reads its own prices, under its own keys, and says how far it got', async (t) => {
  process.env.VERCEL_ENV = 'preview';
  t.after(() => { delete process.env.VERCEL_ENV; });
  listings = NAMES.map((name) => ({ market_name: name, purchase_price: 950 }));
  assert.ok(!(await call({ skinPage: SLUG })).body.includes('skins.com/item'));
  assert.deepEqual(pages, [], 'a page only reads what is saved');
  assert.deepEqual((await call({ skinPrices: 'skins' })).body.prices[NAMES[0]], [950, 1]);
  assert.match((await call({ skinPage: SLUG })).body, /https:\/\/skins\.com\/item\//);
  assert.ok([...redis.data.keys()].every((k) => k.startsWith('skinroi:preview:')));
  status = 500;
  const r = await call({ skinPrices: 'dmarket' });
  assert.equal(r.statusCode, 404);
  assert.ok(r.body.failed);
});

test('the sweep starts a part without anyone visiting a page', async () => {
  listings = NAMES.map((name) => ({ market_name: name, purchase_price: 950 }));
  await startSlowParts();
  assert.deepEqual(pages, [0, 200]);
  assert.deepEqual(calls, [100, 100, 50]);
  assert.ok(redis.data.has('skinroi:skinprices:2') && redis.data.has('skinroi:itemprices:1'), 'and has the other prices ready');
});
