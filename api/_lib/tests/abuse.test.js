/* global globalThis */
// One account or address must not be able to use up what everyone shares.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { freshEnv, req, res } from './helpers.js';
import { signSession } from '../auth.js';
import { claimPairing, resolveSecret, savePairing } from '../extension-store.js';
import { countData, dataLeft } from '../rate-limit.js';
import { withSentry } from '../sentry.js';
import { ownedTargets } from '../sell-prices.js';
import { trackEvent } from '../stats.js';
import items from '../../items/index.js';
import inventoryState from '../../inventory/state.js';
import pair from '../../extension/pair.js';
import trades from '../../extension/trades.js';

const OWNER = '76561198000000001';
const USER = '76561198000000002';
const OTHER = '76561198000000003';
const session = (id) => ({ cookie: `cs2-session=${signSession(id)}` });

let redis;
let calls;
beforeEach(() => {
  redis = freshEnv();
  calls = [];
  process.env.ADMIN_STEAM_IDS = OWNER;
  for (const k of ['STATS_ENABLED', 'CSFLOAT_API_KEY', 'STEAMDT_API_KEY', 'CSMARKETAPI_KEY']) delete process.env[k];
  globalThis.fetch = async (url) => {
    calls.push(String(url));
    return { ok: false, status: 429, text: async () => '', json: async () => ({ listings: [] }) };
  };
});

const run = async (handler, options) => {
  const r = res();
  await handler(req(options), r);
  return r;
};
const paired = async (id, code = 'ABCD-EFGH') => {
  await savePairing(code, id);
  return (await claimPairing(code, '0.9.2')).secret;
};

test('made-up addresses under /skins share one limit', async () => {
  const handler = withSentry(async (_, r) => r.json({}));
  const statuses = [];
  for (let i = 0; i < 121; i += 1) statuses.push((await run(handler, { url: `/skins/nope-${i}`, ip: '203.0.113.1' })).statusCode);
  assert.equal(statuses[119], 200);
  assert.equal(statuses[120], 429);
});

test('a Bearer token that cannot be a secret costs no Redis read', async () => {
  assert.equal(await resolveSecret('x'.repeat(64)), null);
  assert.equal(await resolveSecret('a'.repeat(63)), null);
  assert.equal(redis.calls.length, 0);
});

test('an account that moves too much data is stopped, others and the owner are not', async () => {
  for (let i = 0; i < 4; i += 1) countData(USER, 'x'.repeat(80 * 1024 * 1024));
  countData(OWNER, 'x'.repeat(310 * 1024 * 1024));
  assert.equal(dataLeft(res(), USER), false);
  const save = { method: 'POST', url: '/api/items', body: { items: [{ id: 1 }] } };
  assert.equal((await run(items, { ...save, headers: session(USER) })).statusCode, 429);
  assert.equal(redis.data.has(`skinroi:items:${USER}`), false);
  assert.equal((await run(items, { ...save, headers: session(OTHER) })).statusCode, 200);
  assert.equal((await run(items, { ...save, headers: session(OWNER) })).statusCode, 200);
});

test('Compare markets: 20 new lookups a day per account, cached ones are free', async () => {
  process.env.CSMARKETAPI_KEY = 'k';
  globalThis.fetch = async () => ({ ok: true, status: 200, json: async () => ({ listings: [] }) });
  const look = (id, name) => run(items, { headers: session(id), query: { marketPrices: '1', name } });
  for (let i = 0; i < 20; i += 1) assert.equal((await look(USER, `A${i}`)).statusCode, 200);
  assert.equal((await look(USER, 'B')).statusCode, 429);
  assert.equal((await look(USER, 'A3')).statusCode, 200);
  assert.equal((await look(OTHER, 'B')).statusCode, 200);
});

test('SteamDT: one account cannot take every batch call', async () => {
  process.env.STEAMDT_API_KEY = 'k';
  redis.data.set(`skinroi:items:${USER}`, [{ itemName: 'AK-47 | Redline (Field-Tested)' }]);
  for (let i = 0; i < 40; i += 1) {
    redis.data.delete('skinroi:snipes:steamdt:gate');
    await run(items, { headers: session(USER), query: { sellPrices: '1' } });
  }
  assert.equal(calls.filter((u) => u.includes('steamdt')).length, 24);
});

test('price targets are capped and skip names no skin can have', () => {
  const made = Array.from({ length: 3000 }, (_, i) => ({ itemName: `J${i}` }));
  assert.equal(ownedTargets([...made, { itemName: 'x'.repeat(300) }]).length, 2000);
  assert.deepEqual(ownedTargets([{ itemName: 'x'.repeat(300) }]), []);
});

test('Steam and the marketplaces are asked only a few times a minute per account', async () => {
  for (let i = 0; i < 20; i += 1) {
    await run(inventoryState, { headers: session(USER), query: { steamInventory: '1', fresh: '1' } });
    await run(items, { method: 'POST', headers: session(USER), query: { connections: '1' }, body: { provider: 'csfloat', fields: { apiKey: `guess${i}` } } });
  }
  assert.equal(calls.filter((u) => u.includes('steamcommunity.com/inventory')).length, 6);
  assert.equal(calls.filter((u) => u.includes('csfloat.com')).length, 8);
});

test('odd input is refused, not a crash', async () => {
  for (const provider of ['constructor', '__proto__', null]) {
    const r = await run(items, { method: 'POST', headers: session(USER), query: { connections: '1' }, body: { provider, fields: {} } });
    assert.equal(r.statusCode, 400);
  }
  const headers = { authorization: `Bearer ${await paired(USER)}` };
  const inventory = { pages: [null, { assets: [null, 1], descriptions: [null], asset_properties: [null, { assetid: '1', asset_properties: [null] }] }] };
  assert.equal((await run(trades, { method: 'POST', headers, body: { inventory } })).statusCode, 200);
});

test('waiting trades stop at 5000, the newest are kept', async () => {
  const headers = { authorization: `Bearer ${await paired(USER)}` };
  let last;
  for (let k = 0; k < 3; k += 1) {
    const offers = Array.from({ length: 2000 }, (_, i) => ({ tradeofferid: `${k}-${i}`, items: [{ type: 'incoming', assetid: `${k}-${i}`, marketHashName: 'AK' }] }));
    last = await run(trades, { method: 'POST', headers, body: { offers } });
  }
  assert.equal(last.body.pending.length, 5000);
  assert.equal(last.body.pending.at(-1).assetid, '2-1999');
  // Items of one trade say how many they were; a single one doesn't.
  assert.equal(last.body.pending.at(-1).tradeItems, undefined);
  const items = ['a', 'b'].map((assetid) => ({ type: 'incoming', assetid, marketHashName: 'AK' }));
  last = await run(trades, { method: 'POST', headers, body: { offers: [{ tradeofferid: 'two', items }] } });
  assert.deepEqual(last.body.pending.slice(-2).map((p) => p.tradeItems), [2, 2]);
});

test('made-up campaign names stop filling the day', async () => {
  process.env.STATS_ENABLED = '1';
  const day = `skinroi:stats:d:${new Date().toISOString().slice(0, 10)}`;
  for (let i = 0; i < 400; i += 1) await trackEvent(req({ headers: { 'user-agent': 'Mozilla' } }), { event: 'view', campaign: `junk-${i}` });
  assert.ok(Object.keys(redis.data.get(day)).length <= 305);
  assert.equal(redis.data.get(day).views, 400);
});

test('Disconnect in the extension revokes its own secret and nothing else', async () => {
  const old = await paired(USER);
  redis.data.set(`skinroi:ext-secret:${'b'.repeat(64)}`, USER); // left over from an older pairing
  const drop = (secret, method = 'DELETE') => run(pair, { method, headers: { authorization: `Bearer ${secret}` } });
  assert.equal((await drop(old, 'GET')).statusCode, 401);
  assert.equal((await drop(old, 'POST')).statusCode, 401);

  assert.equal((await drop('b'.repeat(64))).body.revoked, true);
  assert.equal(redis.data.has(`skinroi:ext-info:${USER}`), true);
  assert.equal(await resolveSecret(old, { fresh: true }), USER);

  assert.equal((await drop(old)).body.revoked, true);
  assert.equal(redis.data.has(`skinroi:ext-info:${USER}`), false);
  assert.equal(await resolveSecret(old), null);
  assert.equal((await drop('c'.repeat(64))).body.revoked, false);
});
