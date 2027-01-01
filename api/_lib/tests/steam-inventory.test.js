// Steam inventory for Import / Update inventory: Steam often answers our
// server with 429, so the extension's copy is used first while fresh and as
// the fallback when Steam refuses.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FakeRedis } from './helpers.js';
import { setRedisForTests } from '../redis.js';
import { loadSteamInventory, parseAppliedInfo, saveExtensionInventory } from '../steam-inventory.js';
import { networkError } from '../snipes/normalize.js';

const STEAM_ID = '76561198000000001';

// One page as the extension's slimInventoryPage sends it.
const slimPage = {
  total_inventory_count: 1,
  assets: [{ assetid: '111', classid: '1', instanceid: '0' }],
  descriptions: [{
    classid: '1', instanceid: '0', market_hash_name: 'AK-47 | Slate (Field-Tested)',
    icon_url: 'abc', marketable: 1, tradable: 1, type: 'Rifle', descriptions: [],
  }],
  asset_properties: [{ assetid: '111', asset_properties: [{ propertyid: 2, float_value: '0.25' }] }],
};

function withFetch(fn, impl) {
  const real = global.fetch;
  global.fetch = impl;
  return fn().finally(() => { global.fetch = real; });
}

test('the extension copy is normalized and stored 7 days', async () => {
  const redis = new FakeRedis();
  setRedisForTests(redis);
  assert.equal(await saveExtensionInventory(STEAM_ID, { pages: [slimPage], complete: true }), 1);
  const [, key, value, opts] = redis.writes()[0];
  assert.equal(key, `skinroi:steaminv-ext:${STEAM_ID}`);
  assert.equal(opts.ex, 7 * 24 * 60 * 60);
  assert.equal(value.items[0].name, 'AK-47 | Slate (Field-Tested)');
  assert.equal(value.items[0].floatValue, 0.25);
  assert.equal(value.complete, true);
});

test('a fresh extension copy is served without asking Steam', async () => {
  const redis = new FakeRedis();
  setRedisForTests(redis);
  await saveExtensionInventory(STEAM_ID, { pages: [slimPage], complete: true });
  let calls = 0;
  const out = await withFetch(() => loadSteamInventory(STEAM_ID), async () => { calls += 1; return new Response('', { status: 429 }); });
  assert.equal(calls, 0);
  assert.equal(out.source, 'extension');
  assert.equal(out.items.length, 1);
});

test('Steam 429: an older extension copy answers, whole and with its own time', async () => {
  const redis = new FakeRedis();
  setRedisForTests(redis);
  await saveExtensionInventory(STEAM_ID, { pages: [slimPage], complete: true });
  const stored = redis.data.get(`skinroi:steaminv-ext:${STEAM_ID}`);
  stored.fetchedAt = Date.now() - 3 * 60 * 60 * 1000;
  const out = await withFetch(() => loadSteamInventory(STEAM_ID), async () => new Response('', { status: 429 }));
  assert.equal(out.source, 'extension');
  assert.equal(out.complete, true);
  assert.equal(out.fetchedAt, stored.fetchedAt);
});

test('a read cut short does not replace a whole copy, a too big inventory does', async () => {
  const redis = new FakeRedis();
  setRedisForTests(redis);
  const key = `skinroi:steaminv-ext:${STEAM_ID}`;
  await saveExtensionInventory(STEAM_ID, { pages: [slimPage], complete: true });
  await saveExtensionInventory(STEAM_ID, { pages: [{ ...slimPage, total_inventory_count: 3000 }], complete: false });
  assert.equal(redis.data.get(key).complete, true);
  await saveExtensionInventory(STEAM_ID, { pages: [{ ...slimPage, total_inventory_count: 7000 }], complete: false });
  assert.equal(redis.data.get(key).complete, false);
});

test('Steam 429 without an extension copy says how to get past it', async () => {
  setRedisForTests(new FakeRedis());
  await assert.rejects(
    withFetch(() => loadSteamInventory(STEAM_ID), async () => new Response('', { status: 429 })),
    (err) => err.code === 'rate_limited' && /extension/.test(err.message),
  );
});

test('networkError names the cause behind "fetch failed"', () => {
  const err = new TypeError('fetch failed');
  err.cause = { code: 'ECONNRESET', message: 'socket hang up' };
  const out = networkError(err, 'https://open.steamdt.com/open/cs2/v1/price/batch');
  assert.equal(out.message, 'could not reach open.steamdt.com (ECONNRESET socket hang up)');
  assert.equal(out.network, true);
});

const heldPage = {
  assets: [{ assetid: '222', classid: '2', instanceid: '0' }],
  descriptions: [{ classid: '2', instanceid: '0', market_hash_name: 'Fracture Case', marketable: 0, tradable: 0 }],
};

test('items on trade hold are answered apart, also beside a server read', async () => {
  const redis = new FakeRedis();
  setRedisForTests(redis);
  const key = `skinroi:steaminv-ext:${STEAM_ID}`;
  assert.equal(await saveExtensionInventory(STEAM_ID, { pages: [slimPage], complete: true, protected: [heldPage] }), 1);
  const stored = redis.data.get(key);
  assert.deepEqual(stored.held.map((i) => [i.assetid, i.tradeHold]), [['222', true]]);
  // Steam didn't answer for the held ones: the list stays.
  await saveExtensionInventory(STEAM_ID, { pages: [slimPage], complete: true });
  assert.equal(redis.data.get(key).held.length, 1);
  // 20 minutes old: Steam is asked again, and it never lists held items.
  redis.data.get(key).fetchedAt = Date.now() - 20 * 60 * 1000;
  const server = async () => new Response(JSON.stringify(slimPage), { status: 200 });
  const out = await withFetch(() => loadSteamInventory(STEAM_ID, { fresh: true }), server);
  assert.deepEqual([out.items, out.held].map((list) => list.map((i) => i.assetid)), [['111'], ['222']]);
  redis.data.get(key).heldAt = Date.now() - 2 * 60 * 60 * 1000;
  const later = await withFetch(() => loadSteamInventory(STEAM_ID, { fresh: true }), server);
  assert.equal(later.held, undefined);
});

test('a carried held list keeps its own age and drops what is listed again', async () => {
  const redis = new FakeRedis();
  setRedisForTests(redis);
  const key = `skinroi:steaminv-ext:${STEAM_ID}`;
  const locked = {
    assets: [{ assetid: '999', classid: '1', instanceid: '0' }],
    descriptions: slimPage.descriptions,
    asset_properties: [{ assetid: '999', asset_properties: [{ propertyid: 2, float_value: '0.25' }] }],
  };
  // The same name and float under another id is the released copy.
  await saveExtensionInventory(STEAM_ID, { pages: [slimPage], complete: true, protected: [locked, heldPage] });
  assert.deepEqual(redis.data.get(key).held.map((i) => i.assetid), ['222']);
  redis.data.get(key).heldAt = Date.now() - 60 * 60 * 1000;
  const { heldAt } = redis.data.get(key);
  await saveExtensionInventory(STEAM_ID, { pages: [slimPage], complete: true });
  assert.equal(redis.data.get(key).heldAt, heldAt);
  redis.data.get(key).heldAt = Date.now() - 71 * 60 * 1000;
  const out = await loadSteamInventory(STEAM_ID);
  assert.equal(out.source, 'extension');
  assert.equal(out.held, undefined);
});

test('the inspect data is kept for copies with stickers, also through the extension', async () => {
  global.chrome ||= { runtime: { getManifest: () => ({ host_permissions: [] }) } };
  const { slimInventoryPage } = await import('../../../extension/src/lib/steam.js');
  const inspect = '00180720AE0238AEED8AEF0340C102B3BEB750';
  const page = (value) => slimInventoryPage({
    ...slimPage,
    descriptions: [{ ...slimPage.descriptions[0], descriptions: value ? [{ value }] : [] }],
    asset_properties: [{ assetid: '111', asset_properties: [{ propertyid: 2, float_value: '0.25' }, { propertyid: 5, string_value: 'Name tag' }, { propertyid: 6, string_value: inspect }] }],
  });
  const info = '<div id="sticker_info"><center><img src="https://x/a.png"><br>Sticker: Crown (Foil)</center></div>';
  assert.equal(page(info).asset_properties[0].asset_properties.length, 2);
  const { normalizeInventory } = await import('../steam-inventory.js');
  assert.equal(normalizeInventory([page(info)])[0].inspect, inspect);
  assert.equal('inspect' in normalizeInventory([page(null)])[0], false);
});

const stickerInfo = (names) => [{ value: `<br><div id="sticker_info"><center>${names.map((_, i) => `<img width=64 height=48 src="https://x/${i}.png">`).join('')}<br>Sticker: ${names.join(', ')}</center></div>` }];

test('a comma inside a sticker name does not make it two stickers', () => {
  const four = Array(4).fill('ropz (Gold, Champion) | Austin 2025');
  const mixed = ["Don't Worry, I'm Pro", 'Run CT, Run', 'Run T, Run', 'Rock, Paper, Scissors (Foil)', 'Hi, My Game Is'];
  for (const names of [four, mixed, ['Crown (Foil)', 'Run T, Run', 'Crown (Foil)']]) {
    const out = parseAppliedInfo(stickerInfo(names), 'sticker_info', 'Sticker');
    assert.deepEqual(out, names.map((name, i) => ({ name, image: `https://x/${i}.png` })));
  }
});

test('names that cannot be told apart never add stickers without a picture', () => {
  const html = stickerInfo(['A']);
  html[0].value = html[0].value.replace('Sticker: A', 'Sticker: New, Name');
  assert.deepEqual(parseAppliedInfo(html, 'sticker_info', 'Sticker'), [{ name: 'Sticker', image: 'https://x/0.png' }]);
});
