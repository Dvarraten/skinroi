/* global globalThis */
// The owner's CSFloat listing watch: who may use it and what is stored.
import test from 'node:test';
import assert from 'node:assert/strict';
import { freshEnv, req, res, cookieFrom } from './helpers.js';
import { setSessionCookie } from '../auth.js';
import handler from '../../snipes/index.js';

const OWNER = '76561198000000001';
const OTHER = '76561198000000002';
process.env.ADMIN_STEAM_IDS = OWNER;

function session(steamId) {
  const r = res();
  setSessionCookie(r, steamId);
  return { cookie: `cs2-session=${cookieFrom(r, 'cs2-session')}` };
}
async function call(options) {
  const r = res();
  await handler(req({ url: '/api/snipes', ...options, query: { watch: '1', ...options.query } }), r);
  return r;
}
const alert = { id: '123', name: 'AK-47 | Redline (Field-Tested)', priceUsd: 150, foundAt: 5, reasons: [{ type: 'buff', pct: 7, refUsd: 161 }, { type: 'x', pct: 1 }] };

test('only the owner sees the watch', async () => {
  freshEnv();
  assert.equal((await call({})).statusCode, 404);
  assert.equal((await call({ headers: session(OTHER) })).statusCode, 404);
  assert.equal((await call({ method: 'POST', body: { settings: {} }, headers: session(OTHER) })).statusCode, 404);
  const ok = await call({ headers: session(OWNER) });
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.body.settings.minPrice, 100.67);
});

test('a secret must be valid and belong to the owner', async () => {
  const redis = freshEnv();
  redis.data.set(`skinroi:ext-secret:${'b'.repeat(64)}`, OTHER);
  const headers = (s) => ({ authorization: `Bearer ${s}` });
  assert.equal((await call({ method: 'POST', body: {}, headers: headers('nope-secret') })).statusCode, 401);
  assert.equal((await call({ method: 'POST', body: { alerts: [alert] }, headers: headers('b'.repeat(64)) })).statusCode, 404);
  assert.equal(redis.writes().length, 0);
});

test('alerts are cleaned, merged by id and shown on the page; settings reach the program', async () => {
  const redis = freshEnv();
  redis.data.set(`skinroi:ext-secret:${'a'.repeat(64)}`, OWNER);
  const push = (body) => call({ method: 'POST', body, headers: { authorization: `Bearer ${'a'.repeat(64)}` } });

  await call({ method: 'POST', body: { settings: { buffPct: 8, maxFloat: 9, junk: 1 } }, headers: session(OWNER) });
  const first = await push({ alerts: [alert, { id: '12;x', name: 'x', priceUsd: 1 }], status: { checked: 3 } });
  assert.equal(first.body.settings.buffPct, 8);
  assert.equal(first.body.settings.maxFloat, 1);
  assert.equal(first.body.settings.junk, undefined);
  await push({ alerts: [{ ...alert, liquidity: 80, image: 'https://evil.example/x.png' }] });

  const page = await call({ headers: session(OWNER) });
  assert.equal(page.body.alerts.length, 1);
  assert.equal(page.body.alerts[0].liquidity, 80);
  assert.equal(page.body.alerts[0].image, null);
  assert.deepEqual(page.body.alerts[0].reasons.map((r) => r.type), ['buff']);
  assert.equal(page.body.status.checked, 3, 'a push without status keeps the last one');

  const again = await call({ headers: session(OWNER), query: { since: String(page.body.updatedAt) } });
  assert.equal(again.body.unchanged, true);
});

test('rate limits are cleaned, counted once and served on their own', async () => {
  const redis = freshEnv();
  redis.data.set(`skinroi:ext-secret:${'a'.repeat(64)}`, OWNER);
  const push = (limits) => call({ method: 'POST', body: { limits }, headers: { authorization: `Bearer ${'a'.repeat(64)}` } });
  await push([{ at: 10, until: 20, kind: '429', call: 'orders', calls10m: 40, x: 1 }, { at: 11, kind: 'nope' }]);
  await push([{ at: 10, until: 20, kind: '429', call: 'orders', calls10m: 40 }, { at: 30, until: 40, kind: 'quota', call: '<b>' }]);
  const r = await call({ headers: session(OWNER), query: { limits: '1' } });
  assert.deepEqual(r.body, { limits: [
    { at: 30, until: 40, kind: 'quota', call: null, calls10m: null, limit: null, left: null },
    { at: 10, until: 20, kind: '429', call: 'orders', calls10m: 40, limit: null, left: null },
  ] });
  assert.equal((await call({ headers: session(OWNER) })).body.limits.length, 2);
  assert.equal((await call({ headers: session(OTHER), query: { limits: '1' } })).statusCode, 404);
});

test('results are kept per day and changed one by one; a buy in the CSFloat trades on the server is found by listing id', async () => {
  const redis = freshEnv();
  redis.data.set(`skinroi:ext-secret:${'a'.repeat(64)}`, OWNER);
  const push = (body) => call({ method: 'POST', body, headers: { authorization: `Bearer ${'a'.repeat(64)}` } });
  const now = Date.now();
  const today = { ...alert, foundAt: now - 1000, score: 71, trendPct: 1.5 };
  await push({ results: [today, { ...today, id: '124' }, { ...today, id: '125', foundAt: now - 3 * 86400000 }, { ...today, id: '126', foundAt: 5 }] });
  await push({ results: [{ ...today, state: 'sold', soldAt: now, soldUsd: 149, evil: 1 }] });
  redis.data.set(`skinroi:csfloat:trades:${OWNER}`, [{ side: 'incoming', listingId: '124', priceUsd: 148 }, { side: 'outgoing', listingId: '123', priceUsd: 1 }]);

  const { results } = (await call({ headers: session(OWNER), query: { results: '1' } })).body;
  const by = Object.fromEntries(results.map((r) => [r.id, r]));
  assert.deepEqual(Object.keys(by), ['123', '124']);
  assert.equal(by['123'].soldUsd, 149);
  assert.equal(by['123'].score, 71);
  assert.equal(by['123'].evil, undefined);
  assert.equal(by['123'].boughtUsd, undefined);
  assert.equal(by['124'].boughtUsd, 148);
  assert.equal((await call({ headers: session(OWNER), query: { results: '7' } })).body.results.length, 3);
  assert.equal((await call({ headers: session(OTHER), query: { results: '7' } })).statusCode, 404);
});

test('the program can ask for the alerts stored here', async () => {
  const redis = freshEnv();
  redis.data.set(`skinroi:ext-secret:${'a'.repeat(64)}`, OWNER);
  const push = (body) => call({ method: 'POST', body, headers: { authorization: `Bearer ${'a'.repeat(64)}` } });
  await push({ alerts: [alert] });
  assert.equal((await push({ history: true })).body.history[0].id, '123');
  assert.equal((await push({})).body.history, undefined);
});

test('a price question writes no alert log', async () => {
  const redis = freshEnv();
  redis.data.set(`skinroi:ext-secret:${'a'.repeat(64)}`, OWNER);
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error('offline in tests'); };
  try {
    const r = await call({ method: 'POST', body: { items: [{ name: alert.name }] }, headers: { authorization: `Bearer ${'a'.repeat(64)}` } });
    assert.equal(r.statusCode, 200);
    assert.ok(![...redis.data.keys()].some((k) => k.startsWith('skinroi:watch:log')));
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('the on / off switch reaches the program, and asking for it writes nothing', async () => {
  const redis = freshEnv();
  redis.data.set(`skinroi:ext-secret:${'a'.repeat(64)}`, OWNER);
  const push = (body) => call({ method: 'POST', body, headers: { authorization: `Bearer ${'a'.repeat(64)}` } });
  assert.equal((await push({})).body.settings.on, true);
  await call({ method: 'POST', body: { settings: { on: false } }, headers: session(OWNER) });
  const before = redis.writes().length;
  assert.equal((await push({})).body.settings.on, false);
  assert.equal(redis.writes().length, before);
  await push({ status: { off: true } });
  assert.equal((await call({ headers: session(OWNER) })).body.status.off, true);
});

test('undercut picks reach the program, and its listings reach the page', async () => {
  const redis = freshEnv();
  redis.data.set(`skinroi:ext-secret:${'a'.repeat(64)}`, OWNER);
  const push = (body) => call({ method: 'POST', body, headers: { authorization: `Bearer ${'a'.repeat(64)}` } });
  assert.equal((await call({ method: 'POST', body: { undercut: ['x'] }, headers: session(OTHER) })).statusCode, 404);
  await call({ method: 'POST', body: { undercut: ['AK', 'AK', 5] }, headers: session(OWNER) });
  const answer = (await push({ stall: { items: [
    { name: 'K | Doppler (Factory New)', phase: 'phase2', priceUsd: 10, lowUsd: 9, lowId: '7', cheaper: 1, image: 'https://evil.example/x' }, { name: 'free', priceUsd: 0 },
  ] } })).body;
  assert.deepEqual([answer.undercut, answer.steamId, answer.settings.on], [['AK'], OWNER, true]);
  const page = (await call({ headers: session(OWNER), query: { undercut: '1' } })).body;
  assert.deepEqual(page.picks, ['AK']);
  assert.deepEqual(page.stall.items.map((i) => [i.key, i.lowUsd, i.image]), [['K | Doppler (Factory New)|Phase 2', 9, null]]);
});
