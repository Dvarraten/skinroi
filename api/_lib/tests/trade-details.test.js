// A received trade gets its float, pattern and stickers from the inventory the
// extension pushes, also while the item is on trade hold.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { freshEnv, req, res } from './helpers.js';
import { savePairing, claimPairing } from '../extension-store.js';
import trades from '../../extension/trades.js';

// The extension's config reads its manifest when it loads.
global.chrome = { runtime: { getManifest: () => ({ version: '0', host_permissions: [] }) } };
const { inventoryFingerprint, slimInventoryPage, tradedFromIds } = await import('../../../extension/src/lib/steam.js');

const STEAM = '76561198000000001';
const AK = 'AK-47 | Crane Flight (Minimal Wear)';
const AGENT = 'Little Kev | The Professionals';

let headers;
let redis;
beforeEach(async () => {
  redis = freshEnv();
  await savePairing('ABCD2345', STEAM);
  const { secret } = await claimPairing('ABCD2345');
  headers = { authorization: `Bearer ${secret}` };
});

async function push(body) {
  const r = res();
  await trades(req({ method: 'POST', headers, body }), r);
  assert.equal(r.statusCode, 200);
  return r.body;
}

const description = (classid, name, html = '') => ({
  classid, instanceid: '0', market_hash_name: name, icon_url: 'abc', marketable: 0, tradable: 0,
  descriptions: html ? [{ value: html }] : [],
});
const properties = (assetid, float, seed) => ({
  assetid, asset_properties: [{ propertyid: 2, float_value: String(float) }, { propertyid: 1, int_value: String(seed) }],
});

// Two copies of one skin, which Steam gave new ids (51, 52) in our inventory.
const held = slimInventoryPage({
  assets: ['51', '52'].map((assetid) => ({ assetid, classid: '1', instanceid: '0' })),
  descriptions: [description('1', AK, '<div id="sticker_info"><img src="https://x/s.png"><br>Sticker: Crown (Foil)</div>')],
  asset_properties: [properties('51', 0.08, 11), properties('52', 0.12, 22)],
});
const empty = slimInventoryPage({ total_inventory_count: 0 });
const history = [{ assets_received: [
  { appid: 730, assetid: '1', new_assetid: '51' },
  { appid: 730, assetid: '2', new_assetid: '52' },
  { appid: 730, assetid: '3', new_assetid: '99' },
  { appid: 440, assetid: '4', new_assetid: '51' },
] }, { assets_given: [] }, null];

const inventory = { pages: [empty], complete: true, protected: [held] };
const offer = {
  tradeofferid: '700',
  acceptedAt: new Date(Date.now() + 1000).toISOString(),
  items: [
    { type: 'incoming', assetid: '2', marketHashName: AK },
    { type: 'incoming', assetid: '1', marketHashName: AK },
    { type: 'incoming', assetid: '3', marketHashName: AGENT },
  ],
};

test('the extension pairs our asset ids with the senders\'', () => {
  const tradedFrom = tradedFromIds(inventory, history);
  assert.deepEqual(tradedFrom, { 51: '1', 52: '2' });
  assert.notEqual(inventoryFingerprint({ ...inventory, tradedFrom }), inventoryFingerprint(inventory));
});

test('a new trade gets the details of exactly its own copies', async () => {
  await push({ inventory: { ...inventory, tradedFrom: tradedFromIds(inventory, history) } });
  const { pending, newItems } = await push({ offers: [offer] });
  assert.deepEqual(pending.map((p) => [p.assetid, p.floatValue, p.paintSeed]), [['2', 0.12, 22], ['1', 0.08, 11], ['3', undefined, undefined]]);
  assert.equal(pending[0].stickers[0].name, 'Crown (Foil)');
  assert.equal(newItems[0].floatValue, 0.12);
});

test('a trade seen before its items get them on a later push', async () => {
  assert.equal((await push({ offers: [offer] })).pending[0].floatValue, undefined);
  await push({ inventory: { ...inventory, tradedFrom: tradedFromIds(inventory, history) } });
  assert.equal((await push({ offers: [offer] })).pending[0].floatValue, 0.12);
});

test('without the senders\' ids nothing is guessed', async () => {
  await push({ inventory: { ...inventory, tradedFrom: { 51: { a: 1 }, 52: 'x' } } });
  assert.equal((await push({ offers: [offer] })).pending[0].floatValue, undefined);
});

test('the inventory is only read when a skin lacks its float', async () => {
  const reads = [];
  const get = redis.get.bind(redis);
  redis.get = (key) => { reads.push(key); return get(key); };
  await push({ offers: [{ ...offer, items: [offer.items[2], { ...offer.items[0], floatValue: 0.1 }] }] });
  assert.equal(reads.filter((k) => k.includes('steaminv')).length, 0);
});
