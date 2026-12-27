// Settings that follow the account, the owner's notes, and how far new accounts get.
import { test, beforeEach, afterEach } from 'node:test';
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

const realFetch = global.fetch;
afterEach(() => { global.fetch = realFetch; });

let redis;
beforeEach(() => {
  redis = freshEnv();
  global.fetch = async () => ({ ok: false }); // never asks Steam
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
  const settings = { fees: { youpin: '0.5', csfloat: 400, 'bad key!': 1 }, currency: 'SEK', csfloatAutoSync: false, hideAmounts: true, balanceAdjust: -120.5, evil: 1 };
  const saved = await call(items, { method: 'POST', query: { settings: '1' }, headers: headers(OTHER), body: { settings } });
  const clean = { fees: { youpin: 0.5 }, currency: 'SEK', csfloatAutoSync: false, balanceAdjust: -120.5 };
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

const page = (id, name, origin = 'https://www.skinroi.com') =>
  call(me, { method: 'POST', query: { opened: '1' }, headers: { ...(id ? headers(id) : {}), origin }, body: { page: name } });
const list = (id, q = {}) => call(me, { query: { stats: '1', accounts: '1', ...q }, headers: id ? headers(id) : {} });

test('the list of accounts: owner only', async () => {
  assert.equal((await list(null)).statusCode, 404);
  assert.equal((await list(OTHER)).statusCode, 404);
  assert.deepEqual((await list(OWNER)).body.accounts, []);
});

test('the list of accounts: visits, pages, extension and counts, no secrets', async () => {
  const OLD = '76561198000000009';
  redis.data.set('skinroi:stats:users', new Set(['0', OLD]));
  await trackLogin(OTHER);
  redis.data.set(`skinroi:profile:${OTHER}`, { personaName: 'Ann', avatarUrl: 'https://a/b.jpg', at: Date.now() });
  redis.data.set(`skinroi:ext-info:${OTHER}`, { secret: 'hush', extVersion: '0.9.0', lastSeen: 5 });
  redis.data.set(`skinroi:items:${OTHER}`, [
    { itemName: 'AK', addedVia: 'steam-import' }, { itemName: 'AWP', sold: true, addedVia: 'trades' }, { isTransaction: true },
  ]);
  await call(me, { headers: headers(OTHER) });
  await call(me, { headers: headers(OTHER) }); // a reload: the same visit
  await call(me, { headers: headers(OWNER) }); // never counted
  await page(OTHER, 'snipes');
  await page(OTHER, 'snipes');
  await page(OTHER, 'evil');
  await page(OTHER, 'analytics', 'https://evil.com');
  await page(OWNER, 'snipes');
  await page(null, 'snipes');

  const { accounts } = (await list(OWNER)).body;
  assert.deepEqual(accounts.map((a) => a.steamId), [OTHER, OLD]);
  const [a, old] = accounts;
  assert.equal(a.visits, 1);
  assert.deepEqual(a.pages, { snipes: 2 });
  assert.deepEqual(a.extension, { version: '0.9.0', lastSeen: 5 });
  assert.deepEqual([a.held, a.sold, a.imported, a.cash], [1, 1, 1, 1]);
  assert.ok(a.name === 'Ann' && a.joinedAt && a.seenAt);
  assert.ok(old.visits === 0 && !old.extension && !old.seenAt);
  assert.doesNotMatch(JSON.stringify(accounts), /hush|AK|AWP/);
  assert.equal(redis.data.has(`skinroi:stats:acct:${OWNER}`), false);

  // Cached; a refresh reads only portfolios that were saved since.
  await list(OWNER);
  redis.calls = [];
  await list(OWNER, { refresh: '1' });
  assert.equal(redis.calls.some(([c, k]) => c === 'mget' && k.startsWith('skinroi:items:')), false);
  redis.data.set(`skinroi:items-ver:${OTHER}`, 1);
  redis.data.set(`skinroi:items:${OTHER}`, []);
  assert.equal((await list(OWNER, { refresh: '1' })).body.accounts[0].held, 0);
});

test('the list of accounts: a missing name and avatar is read from Steam, and is no visit', async () => {
  const OLD = '76561198000000009';
  redis.data.set('skinroi:stats:users', new Set(['0', OLD]));
  assert.equal((await list(OWNER)).body.accounts[0].name, null); // Steam doesn't answer
  let asked = 0;
  global.fetch = async () => {
    asked += 1;
    return { ok: true, text: async () => '<steamID><![CDATA[Bo]]></steamID><avatarFull><![CDATA[https://a/bo.jpg]]></avatarFull>' };
  };
  const [a] = (await list(OWNER, { refresh: '1' })).body.accounts;
  assert.deepEqual([a.name, a.avatarUrl, a.seenAt], ['Bo', 'https://a/bo.jpg', null]);
  const [again] = (await list(OWNER, { refresh: '1' })).body.accounts;
  assert.deepEqual([again.name, again.seenAt, asked], ['Bo', null, 1]);
});
