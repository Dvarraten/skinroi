/* global globalThis */
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { FakeRedis, cookieFrom, freshEnv, req, res } from './helpers.js';
import { signSession } from '../auth.js';
import { TO_FORGET, forgetBackups, runBackup } from '../backup.js';
import { accountKeys } from '../delete-account.js';
import { claimPairing, savePairing } from '../extension-store.js';
import trades from '../../extension/trades.js';
import items from '../../items/index.js';
import me from '../../auth/me.js';

const ID = '76561198000000001';
const OTHER = '76561198000000002';
const ORIGIN = 'https://www.skinroi.com';
const cookieOf = (id, at) => ({ cookie: `cs2-session=${signSession(id, at)}` });

let redis;
beforeEach(() => {
  redis = freshEnv();
  delete process.env.ADMIN_STEAM_IDS;
  delete process.env.BACKUP_REDIS_REST_URL;
  process.env.STATS_ENABLED = '1';
  globalThis.fetch = async () => ({ ok: false, status: 503, text: async () => '', json: async () => ({}) });
});

const remove = async (headers, origin = ORIGIN) => {
  const r = res();
  await me(req({ method: 'DELETE', headers: { ...headers, origin } }), r);
  return r;
};

// Fills every kind of key for one account and returns the extension's secret.
async function fill(id, name) {
  for (const key of accountKeys(id)) redis.data.set(key, `saved for ${id}`);
  await savePairing(`AAAA-${name}`, id);
  redis.data.delete(`skinroi:ext-info:${id}`);
  const { secret } = await claimPairing(`AAAA-${name}`, '0.9.1');
  redis.data.set(`skinroi:pub:${id}`, { name: name.toLowerCase(), picks: ['1'], enabled: true });
  redis.data.set(`skinroi:pub-name:${name.toLowerCase()}`, id);
  redis.data.set(`skinroi:pub-page:${name.toLowerCase()}`, { name });
  await redis.sadd('skinroi:stats:users', id);
  await redis.zadd('skinroi:stats:joined', { score: 1, member: id });
  await redis.zadd('skinroi:stats:seen', { score: 1, member: id });
  await redis.hset('skinroi:stats:portfolios', { [id]: { v: 1, held: 2 } });
  return secret;
}

// Everything stored that mentions the account, in a key or a value.
const traces = (id) => [...redis.data].filter(([k, v]) => {
  const flat = v instanceof Map ? [...v] : v instanceof Set ? [...v] : v;
  return k.includes(id) || JSON.stringify(flat).includes(id);
}).map(([k]) => k);

test('nothing about the account is left, and other accounts are untouched', async () => {
  await fill(ID, 'MINE');
  await fill(OTHER, 'YOUR');
  redis.data.set('skinroi:stats:accounts-cache', [{ steamId: ID }]);
  const others = traces(OTHER).filter((k) => k !== 'skinroi:stats:accounts-cache');

  const r = await remove(cookieOf(ID));
  assert.equal(r.statusCode, 200);
  assert.equal(cookieFrom(r, 'cs2-session'), '');
  // The pairing code runs out within 10 minutes and no longer works (below).
  assert.deepEqual(traces(ID), ['skinroi:ext-pair:AAAA-MINE', `skinroi:sess-before:${ID}`]);
  assert.equal(redis.data.has('skinroi:pub-name:mine'), false);
  assert.equal(redis.data.has('skinroi:pub-page:mine'), false);
  assert.deepEqual(traces(OTHER), others);
});

test('only the account itself, from the site itself, can delete', async () => {
  await fill(ID, 'MINE');
  assert.equal((await remove({})).statusCode, 401);
  assert.equal((await remove(cookieOf(ID), 'https://evil.example')).statusCode, 403);
  assert.equal((await remove(cookieOf(ID), undefined)).statusCode, 200); // default origin
  assert.equal((await remove(cookieOf(ID, Date.now() - 1000))).statusCode, 401);
});

test('a browser that is still open elsewhere cannot save the old portfolio again', async () => {
  const elsewhere = cookieOf(ID, Date.now() - 1000);
  // This server has just seen the session and remembers it as fine.
  await items(req({ headers: elsewhere, query: { v: '1' } }), res());
  await remove(cookieOf(ID));

  const save = res();
  await items(req({ method: 'POST', headers: elsewhere, body: { items: [{ id: 1 }] } }), save);
  assert.equal(save.statusCode, 401);
  const load = res();
  await me(req({ headers: elsewhere }), load);
  assert.equal(load.body.user, null);
  assert.deepEqual(traces(ID), [`skinroi:sess-before:${ID}`]);
});

test('signing in again starts an empty account', async () => {
  await fill(ID, 'MINE');
  await remove(cookieOf(ID));
  const r = res();
  await items(req({ headers: cookieOf(ID, Date.now() + 5) }), r);
  assert.deepEqual(r.body.items, []);
  assert.equal(r.body.firstLogin, true);
});

test('the extension and unused pairing codes stop working', async () => {
  const secret = await fill(ID, 'MINE');
  await savePairing('BBBB-CCCC', ID);
  await new Promise((r) => { setTimeout(r, 2); });
  await remove(cookieOf(ID));
  for (const body of [{ offers: [] }, { inventory: { pages: [], complete: true } }]) {
    const r = res();
    await trades(req({ method: 'POST', headers: { authorization: `Bearer ${secret}` }, body }), r);
    assert.equal(r.statusCode, 401);
  }
  assert.equal((await claimPairing('BBBB-CCCC', '0.9.1')).reason, 'invalid_or_expired');
});

test('when the database fails the user is told and stays signed in', async () => {
  await fill(ID, 'MINE');
  redis.multi = () => { throw new Error('boom'); };
  const r = await remove(cookieOf(ID));
  assert.equal(r.statusCode, 503);
  assert.equal(cookieFrom(r, 'cs2-session'), null);
  assert.equal(redis.data.has(`skinroi:items:${ID}`), true);
});

test('the undated backup goes at once, or with the next daily run', async () => {
  const backup = new FakeRedis();
  const latest = `backup:latest:skinroi:items:${ID}`;
  backup.data.set(latest, [{ id: 1 }]);
  backup.data.set(`backup:latest:skinroi:items:${OTHER}`, [{ id: 2 }]);
  await forgetBackups(ID, backup);
  assert.equal(backup.data.has(latest), false);

  backup.data.set(latest, [{ id: 1 }]);
  redis.data.set(TO_FORGET, new Set([ID]));
  await forgetBackups(ID, { del: async () => { throw new Error('down'); } });
  await runBackup(new Date(), backup);
  assert.equal(backup.data.has(latest), false);
  assert.equal(backup.data.has(`backup:latest:skinroi:items:${OTHER}`), true);
  assert.deepEqual(await redis.smembers(TO_FORGET), []);
});

// A key named by a Steam ID that delete-account.js doesn't know would stay behind.
test('every per-account key in the code is deleted', () => {
  const api = fileURLToPath(new URL('../../', import.meta.url));
  const known = accountKeys('ID', Date.now()).map((k) => k.replace(/\d{4}-\d\d-\d\d$/, 'DAY'));
  const kept = ['skinroi:sess-before:ID'];
  const found = new Set();
  for (const file of readdirSync(api, { recursive: true }).map(String)) {
    if (!file.endsWith('.js') || file.includes('tests')) continue;
    for (const [, key] of readFileSync(api + file, 'utf8').matchAll(/`((?:skinroi|cs2-tracker):[^`]*)`/g)) {
      if (/\$\{(steamId|id|a\.id)\}/.test(key)) found.add(key.replace(/\$\{(steamId|id|a\.id)\}/g, 'ID').replace(/\$\{day\}/, 'DAY'));
    }
  }
  assert.ok(found.size > 15);
  assert.deepEqual([...found].filter((k) => !known.includes(k) && !kept.includes(k)), []);
});
