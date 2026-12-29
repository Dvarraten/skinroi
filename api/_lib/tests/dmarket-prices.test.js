// DMarket's prices on the public pages: fetched in parts, checked against the other
// markets before anyone sees them.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { freshEnv, req, res } from './helpers.js';
import items from '../../items/index.js';
import { scaleOf } from '../skin-pages/dmarket-prices.js';
import { resetSkinPricesForTests } from '../skin-pages/prices.js';
import { SKINS, marketName } from '../skin-pages/skins.js';

const NAMES = SKINS.filter((s) => s.minFloat != null && !/Doppler/.test(s.name)).slice(0, 250)
  .map((s) => marketName(s.name, 'Normal', s.variants[0].wears[0]));
const SLUG = SKINS.find((s) => marketName(s.name, 'Normal', s.variants[0].wears[0]) === NAMES[0]).slug;

const realFetch = global.fetch;
const realError = console.error;
let calls;
let factor;
let status;

const call = async (query) => {
  const r = res();
  await items(req({ query, method: 'GET' }), r);
  return r;
};

beforeEach(() => {
  freshEnv();
  resetSkinPricesForTests();
  const { privateKey } = crypto.generateKeyPairSync('ed25519');
  const seed = privateKey.export({ format: 'der', type: 'pkcs8' }).subarray(-32).toString('hex');
  const pub = crypto.createPublicKey(privateKey).export({ format: 'der', type: 'spki' }).subarray(-32).toString('hex');
  process.env.DMARKET_PUBLIC_KEY = pub;
  process.env.DMARKET_SECRET_KEY = seed + pub;
  calls = [];
  factor = 1;
  status = 200;
  console.error = () => {};
  global.fetch = async (url, options) => {
    const { host, searchParams } = new URL(url);
    if (host === 'www.skinroi.com') {
      const r = await call({ skinPrices: searchParams.get('skinPrices') });
      return new Response(JSON.stringify(r.body), { status: r.statusCode });
    }
    if (host === 'api.skinport.com') return Response.json(NAMES.map((name) => ({ market_hash_name: name, min_price: 10, quantity: 1 })));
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
