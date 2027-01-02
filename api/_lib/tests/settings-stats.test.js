// Settings that follow the account, the owner's notes and list of accounts.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { freshEnv, req, res } from './helpers.js';
import { signSession } from '../auth.js';
import { trackActive, trackLogin } from '../stats.js';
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
  const settings = { fees: { youpin: '0.5', csfloat: 400, 'bad key!': 1 }, currency: 'SEK', csfloatAutoSync: false, hideAmounts: true, balanceAdjust: -120.5, minTradeUsd: 1, minTradeBy: 'trade', evil: 1 };
  const saved = await call(items, { method: 'POST', query: { settings: '1' }, headers: headers(OTHER), body: { settings } });
  const clean = { fees: { youpin: 0.5 }, currency: 'SEK', csfloatAutoSync: false, balanceAdjust: -120.5, minTradeUsd: 1, minTradeBy: 'trade' };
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

test('rough prices for trades: signed in, a few names at a time, null when unknown', async () => {
  const ask = (names, h = headers(OTHER)) => call(items, { query: { sellPrices: '1', refs: JSON.stringify(names) }, headers: h });
  let calls = 0;
  global.fetch = async () => { calls += 1; return { ok: false, status: 500, text: async () => '' }; };
  assert.equal((await ask(['Case'], {})).statusCode, 401);
  assert.equal((await ask('Case')).statusCode, 400);
  assert.equal((await ask(Array(41).fill('Case'))).statusCode, 400);
  assert.equal(calls, 0);
  assert.equal((await ask(['Case'])).statusCode, 503);
  const dump = { Case: { starting_at: { price: 0.42 }, highest_order: { price: 0.4 } } };
  global.fetch = async () => ({ ok: true, status: 200, json: async () => dump, text: async () => JSON.stringify(dump) });
  assert.deepEqual((await ask(['Case', 'New'])).body, { usd: { Case: 0.42, New: null } });
  assert.equal(redis.writes().length, 0);
});

test('notes: only the owner adds and removes them', async () => {
  const add = (id, body) => call(me, { method: 'POST', query: { stats: '1' }, headers: headers(id), body });
  assert.equal((await add(OTHER, { day: '2026-12-20', text: 'x' })).statusCode, 404);
  assert.equal((await add(OWNER, { day: 'soon', text: 'x' })).statusCode, 400);
  const { notes } = (await add(OWNER, { day: '2026-12-20', text: '  Posted on   Reddit ' })).body;
  assert.equal(notes[0].text, 'Posted on Reddit');
  assert.deepEqual((await add(OWNER, { remove: notes[0].id })).body.notes, []);
});

const stats = (id, options = {}) => call(me, { query: { stats: '1' }, headers: headers(id), ...options });
const dayAgo = (n) => new Date(Date.now() - n * DAY).toISOString().slice(0, 10);

test('predicted growth: made once from the weeks before its start, without the owner', async () => {
  const ids = Array.from({ length: 6 }, (_, i) => `7656119800000010${i}`);
  redis.data.set('skinroi:stats:users', new Set(['0', OWNER, ...ids]));
  redis.data.set(`skinroi:stats:d:${dayAgo(20)}`, { signups: 4 });
  redis.data.set(`skinroi:stats:d:${dayAgo(3)}`, { signups: 1 });
  redis.data.set(`skinroi:ext-info:${ids[0]}`, { secret: 'hush', pairedAt: Date.now() - 20 * DAY });
  redis.data.set(`skinroi:ext-info:${ids[1]}`, { secret: 'hush', pairedAt: Date.now() - DAY });
  redis.data.set(`skinroi:ext-info:${OWNER}`, { secret: 'hush', pairedAt: Date.now() - 20 * DAY });
  const first = { day: dayAgo(14), accounts: { base: 5, perWeek: 2 }, extension: { base: 1, perWeek: 0.5 } };
  assert.deepEqual((await stats(OWNER)).body.forecast, first);
  // What happens later doesn't move it.
  redis.data.set(`skinroi:stats:d:${dayAgo(16)}`, { signups: 9 });
  assert.deepEqual((await stats(OWNER, { query: { stats: '1', refresh: '1' } })).body.forecast, first);

  const change = (id, forecast) => stats(id, { method: 'POST', body: { forecast } });
  assert.equal((await change(OTHER, { accounts: 5, extension: 2 })).statusCode, 404);
  assert.equal((await change(OWNER, { accounts: -1, extension: 2 })).statusCode, 400);
  assert.equal((await change(OWNER, { accounts: 5 })).statusCode, 400);
  const own = { day: dayAgo(0), accounts: { base: 6, perWeek: 5 }, extension: { base: 2, perWeek: 2 } };
  assert.deepEqual((await change(OWNER, { accounts: 5, extension: 2 })).body.forecast, own);
  assert.deepEqual((await stats(OWNER)).body.forecast, own);
});

test('predicted growth: outside production it is shown but not saved', async () => {
  delete process.env.STATS_ENABLED;
  assert.equal((await stats(OWNER)).body.forecast.day, dayAgo(14));
  assert.equal(redis.data.has('skinroi:stats:forecast'), false);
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
  assert.deepEqual(a.extension, { version: '0.9.0', lastSeen: 5, pairedAt: null });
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

test('the list of accounts: join and last visit dates, forgotten after 60 days', async () => {
  redis.data.set('skinroi:stats:users', new Set(['0']));
  await trackLogin(OTHER);
  await trackActive(OTHER);
  await trackActive('76561198000000008'); // an older account gets no dates
  assert.equal(redis.data.get('skinroi:stats:seen').size, 1);
  const joined = redis.data.get('skinroi:stats:joined');
  joined.set(OTHER, Date.now() - 9 * DAY);
  const [a] = (await list(OWNER)).body.accounts;
  assert.ok(a.seenAt - a.joinedAt >= 7 * DAY);
  joined.set(OTHER, Date.now() - 61 * DAY);
  assert.equal((await list(OWNER, { refresh: '1' })).body.accounts[0].joinedAt, null);
  assert.equal(redis.data.get('skinroi:stats:seen').has(OTHER), false);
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
