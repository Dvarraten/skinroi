// The portfolio page, the inventory value page and the code it runs in the browser.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { freshEnv, req, res } from './helpers.js';
import items from '../../items/index.js';
import { inventoryUrl, parseInventory, steamIdIn, valueInventory } from '../../../src/shared/inventoryValue.js';

let redis;
beforeEach(() => { redis = freshEnv(); });

const call = async (query) => {
  const r = res();
  await items(req({ query, method: 'GET' }), r);
  return r;
};

const page = (extra = {}) => JSON.stringify({
  assets: [
    { assetid: '1', classid: 'a', instanceid: '0' },
    { assetid: '2', classid: 'a', instanceid: '0' },
    { assetid: '3', classid: 'm', instanceid: '0' },
    { assetid: '4', classid: 'x', instanceid: '0' },
  ],
  descriptions: [
    { classid: 'a', instanceid: '0', market_hash_name: 'Fracture Case', icon_url: 'abc-_1', marketable: 1 },
    { classid: 'm', instanceid: '0', market_hash_name: 'Service Medal', icon_url: '"><script>', marketable: 0 },
    { classid: 'x', instanceid: '0', market_hash_name: 'Sticker | Nobody', marketable: 1 },
  ],
  success: 1,
  ...extra,
});

test('a copied inventory is read, and the next part asked for', () => {
  const read = parseInventory(page({ more_items: 1, last_assetid: '4' }));
  assert.equal(read.items.length, 4);
  assert.equal(read.items[2].icon, null);
  assert.equal(read.next, '4');
  assert.equal(parseInventory(page()).next, null);
});

test('text that is no inventory says why', () => {
  assert.equal(parseInventory('  ').problem, 'empty');
  assert.equal(parseInventory(page().slice(0, 40)).problem, 'broken');
  assert.equal(parseInventory('null').problem, 'private');
  assert.equal(parseInventory('{"total_inventory_count":0,"success":1}').problem, 'none');
  assert.equal(parseInventory('{"hello":1}').problem, 'other');
});

test('the Steam ID is found in a number or a /profiles/ link only', () => {
  assert.equal(steamIdIn('https://steamcommunity.com/profiles/76561198000000000/inventory'), '76561198000000000');
  assert.equal(steamIdIn('https://steamcommunity.com/id/somebody'), null);
  assert.match(inventoryUrl('76561198000000000', '9'), /730\/2\?l=english&count=2000&start_assetid=9$/);
});

test('copies add up at the cheapest market, after that market\'s fee', () => {
  const feed = { markets: ['skinport', 'whitemarket'], fees: { skinport: 0.08, whitemarket: 0.05 }, prices: { 'Fracture Case': [100, 80] } };
  const value = valueInventory(parseInventory(page()).items, feed);
  assert.deepEqual([value.total, value.net, value.priced, value.unpriced, value.skipped], [160, 152, 2, 1, 1]);
  assert.equal(value.rows[0].market, 'whitemarket');
  assert.equal(value.rows.at(-1).cents, null);
});

test('a Doppler is priced by the phase its picture shows', () => {
  const name = '★ Karambit | Doppler (Factory New)';
  const feed = { markets: ['skinport'], fees: {}, prices: { [name]: [100], [`${name}|Ruby`]: [900] } };
  assert.equal(valueInventory([{ assetid: '1', name, icon: 'r', marketable: true }], feed, { r: 415 }).total, 900);
});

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
  assert.deepEqual(all.body.prices, { 'Fracture Case': [150, 0], 'Sticker | Nobody': [0, 20] });
  assert.equal(all.body.fees.skinport, 0.08);
  assert.match(all.getHeader('Cache-Control'), /s-maxage=/);
  assert.ok(redis.data.has('skinroi:skinprices:all:1') && !redis.data.has('skinroi:skinprices:2'));
  global.fetch = realFetch;
});

test('both pages are finished HTML that costs no Redis', async () => {
  for (const [slug, path] of [['portfolio-tracker', '/portfolio-tracker'], ['inventory-value', '/tools/inventory-value']]) {
    const r = await call({ skinPage: slug });
    assert.equal(r.statusCode, 200);
    assert.ok(r.body.includes(`<link rel="canonical" href="https://www.skinroi.com${path}">`));
    assert.ok(r.body.match(/<title>(.*)<\/title>/)[1].length <= 60);
  }
  assert.equal(redis.calls.length, 0);
});
