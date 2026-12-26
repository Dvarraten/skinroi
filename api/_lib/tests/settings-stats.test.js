// Settings that follow the account, the owner's notes, and how far new accounts get.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { freshEnv, req, res } from './helpers.js';
import { signSession } from '../auth.js';
import { trackActive, trackLogin, readSummary } from '../stats.js';
import items from '../../items/index.js';
import me from '../../auth/me.js';

const OWNER = '76561198000000001';
const OTHER = '76561198000000002';
const DAY = 86400000;
const headers = (id) => ({ cookie: `cs2-session=${signSession(id)}` });

let redis;
beforeEach(() => {
  redis = freshEnv();
  redis.pfcount = async (...keys) => new Set(keys.flatMap((k) => [...(redis.data.get(k) || [])])).size;
  redis.scard = async (k) => (redis.data.get(k) || new Set()).size;
  process.env.ADMIN_STEAM_IDS = OWNER;
  process.env.STATS_ENABLED = '1';
});

async function call(handler, options) {
  const r = res();
  await handler(req(options), r);
  return r;
}

test('settings are cleaned, saved per account and come with the portfolio', async () => {
  const settings = { fees: { youpin: '0.5', csfloat: 400, 'bad key!': 1 }, currency: 'SEK', csfloatAutoSync: false, hideAmounts: true, evil: 1 };
  const saved = await call(items, { method: 'POST', query: { settings: '1' }, headers: headers(OTHER), body: { settings } });
  const clean = { fees: { youpin: 0.5 }, currency: 'SEK', csfloatAutoSync: false };
  assert.deepEqual(saved.body.settings, clean);
  assert.deepEqual((await call(items, { headers: headers(OTHER) })).body.settings, clean);
  assert.equal((await call(items, { headers: headers(OWNER) })).body.settings, null);
});

test('settings need a session', async () => {
  const r = await call(items, { method: 'POST', query: { settings: '1' }, body: { settings: { currency: 'SEK' } } });
  assert.equal(r.statusCode, 401);
  assert.equal(redis.writes().length, 0);
});

test('YouPin reference price: only from the cache', async () => {
  const r = await call(items, { query: { sellPrices: '1', ref: 'AK-47 | Slate (Field-Tested)' }, headers: headers(OTHER) });
  assert.deepEqual(r.body, { usd: null });
});

test('notes: only the owner adds and removes them', async () => {
  const add = (id, body) => call(me, { method: 'POST', query: { stats: '1' }, headers: headers(id), body });
  assert.equal((await add(OTHER, { day: '2026-12-20', text: 'x' })).statusCode, 404);
  assert.equal((await add(OWNER, { day: 'soon', text: 'x' })).statusCode, 400);
  const { notes } = (await add(OWNER, { day: '2026-12-20', text: '  Posted on   Reddit ' })).body;
  assert.equal(notes[0].text, 'Posted on Reddit');
  assert.deepEqual((await add(OWNER, { remove: notes[0].id })).body.notes, []);
});

test('retention counts paired, first item and back after a week', async () => {
  redis.data.set('skinroi:stats:users', new Set(['0']));
  await trackLogin(OTHER);
  await trackLogin('76561198000000003');
  const joined = redis.data.get('skinroi:stats:joined');
  joined.set(OTHER, Date.now() - 9 * DAY);
  redis.data.set(`skinroi:items:${OTHER}`, [{ id: 1 }]);
  redis.data.set('skinroi:items:76561198000000003', []);
  redis.data.set(`skinroi:ext-info:${OTHER}`, {});
  await trackActive(OTHER);
  await trackActive('76561198000000008'); // an older account is not recorded
  assert.equal(redis.data.get('skinroi:stats:seen').size, 2);
  const { retention } = await readSummary({ refresh: true });
  assert.deepEqual(retention, { days: 60, accounts: 2, paired: 1, withItems: 1, weekOld: 1, back: 1 });
  joined.set(OTHER, Date.now() - 61 * DAY);
  assert.equal((await readSummary({ refresh: true })).retention.accounts, 1);
  assert.equal(redis.data.get('skinroi:stats:seen').has(OTHER), false);
});

test('the list of accounts: owner only, newest first, without the marker', async () => {
  const OLD = '76561198000000009';
  redis.data.set('skinroi:stats:users', new Set(['0', OLD]));
  await trackLogin(OTHER);
  redis.data.set(`skinroi:profile:${OTHER}`, { personaName: 'Ann', avatarUrl: 'https://a/b.jpg', at: 1 });
  const list = (id) => call(me, { query: { stats: '1', accounts: '1' }, headers: id ? headers(id) : {} });
  assert.equal((await list(null)).statusCode, 404);
  assert.equal((await list(OTHER)).statusCode, 404);
  const { accounts } = (await list(OWNER)).body;
  assert.deepEqual(accounts.map((a) => a.steamId), [OTHER, OLD]);
  assert.equal(accounts[0].name, 'Ann');
  assert.ok(accounts[0].joinedAt && accounts[0].seenAt);
  assert.deepEqual(accounts[1], { steamId: OLD, name: null, avatarUrl: null, joinedAt: null, seenAt: null });
});
