// The portfolio page and the price list behind the values in Import Inventory.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { freshEnv, req, res } from './helpers.js';
import items from '../../items/index.js';
import { sourceOf } from '../stats.js';

let redis;
beforeEach(() => { redis = freshEnv(); });

const call = async (query) => {
  const r = res();
  await items(req({ query, method: 'GET' }), r);
  return r;
};

test('the price list for inventories has items that no page has', async () => {
  const realFetch = global.fetch;
  global.fetch = async (url) => {
    const body = String(url).includes('skinport')
      ? JSON.stringify([{ market_hash_name: 'Fracture Case', min_price: 1.5, quantity: 3 }])
      : '{"market_hash_name":"Sticker | Nobody","price":"0.20","market_product_count":1}';
    return { ok: true, status: 200, text: async () => body };
  };
  const all = await call({ skinPrices: 'all' });
  assert.equal(all.statusCode, 200);
  assert.deepEqual(all.body.prices, { 'Fracture Case': [150, 0, 0], 'Sticker | Nobody': [0, 20, 0] });
  assert.match(all.getHeader('Cache-Control'), /s-maxage=/);
  assert.ok(redis.data.has('skinroi:skinprices:all:1') && !redis.data.has('skinroi:skinprices:2'));
  global.fetch = realFetch;
});

test('the portfolio page is finished HTML that signs in to Import and costs no Redis', async () => {
  const r = await call({ skinPage: 'portfolio-tracker' });
  assert.equal(r.statusCode, 200);
  assert.ok(r.body.includes('<link rel="canonical" href="https://www.skinroi.com/portfolio-tracker">'));
  assert.ok(r.body.includes('href="/api/auth/steam?next=/import&amp;src=portfolio-tracker"'));
  assert.ok(r.body.match(/<title>(.*)<\/title>/)[1].length <= 60);
  assert.equal(redis.calls.length, 0);
});

test('visitors from the portfolio page are counted as that page', () => {
  assert.equal(sourceOf('', 'portfolio-tracker', 'www.skinroi.com'), 'portfolio-tracker');
});
