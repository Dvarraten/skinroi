/* global globalThis */
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { freshEnv, req, res } from './helpers.js';
import { signSession } from '../auth.js';
import { claimPairing, resolveSecret, savePairing } from '../extension-store.js';
import { hit } from '../rate-limit.js';
import { serverErrorText } from '../sentry.js';
import { loadCsfloatTrades } from '../csfloat-trades.js';
import snipes from '../../snipes/index.js';
import claim from '../../extension/claim.js';
import trades from '../../extension/trades.js';
import me from '../../auth/me.js';
import inventoryState from '../../inventory/state.js';
import items from '../../items/index.js';

const OWNER = '76561198000000001';
const OTHER = '76561198000000002';
const session = (id) => ({ cookie: `cs2-session=${signSession(id)}` });

let redis;
beforeEach(() => {
  redis = freshEnv();
  process.env.ADMIN_STEAM_IDS = OWNER;
  delete process.env.SNIPES_FEEDER_STEAM_IDS;
  delete process.env.CSFLOAT_API_KEY;
  delete process.env.STATS_ENABLED;
});

async function pairedSecret(steamId) {
  const code = 'ABCD-EFGH';
  await savePairing(code, steamId);
  return (await claimPairing(code, '0.6.2')).secret;
}

// ── H2: Snipes data only from trusted extensions ────────────────────────────

test('snipes: a non-trusted extension push is skipped and writes nothing', async () => {
  const secret = await pairedSecret(OTHER);
  const before = redis.writes().length;
  const r = res();
  await snipes(req({ method: 'POST', url: '/api/snipes', headers: { authorization: `Bearer ${secret}` },
    body: { market: 'csfloat', listings: [{ id: 'x', price: 100000, item: { market_hash_name: 'AK-47 | Redline (Field-Tested)' } }] } }), r);
  assert.equal(r.statusCode, 200);
  assert.equal(r.body.skipped, true);
  assert.deepEqual(r.body.csfloatLookups, []);
  assert.equal(redis.writes().length, before);
});

test('snipes: the owner\'s extension passes the gate; SNIPES_FEEDER_STEAM_IDS overrides admins', async () => {
  const ownerSecret = await pairedSecret(OWNER);
  const r = res();
  // An unsupported market is rejected only after the feeder gate.
  await snipes(req({ method: 'POST', url: '/api/snipes', headers: { authorization: `Bearer ${ownerSecret}` }, body: { market: 'other' } }), r);
  assert.equal(r.statusCode, 400);

  process.env.SNIPES_FEEDER_STEAM_IDS = OTHER;
  const r2 = res();
  await snipes(req({ method: 'POST', url: '/api/snipes', headers: { authorization: `Bearer ${ownerSecret}` }, body: { market: 'other' } }), r2);
  assert.equal(r2.body.skipped, true);
});

test('trades push tells only a feeder to fetch listings for Snipes', async () => {
  for (const [id, expected] of [[OWNER, true], [OTHER, false]]) {
    freshEnv();
    const secret = await pairedSecret(id);
    const r = res();
    await trades(req({ method: 'POST', headers: { authorization: `Bearer ${secret}` }, body: { offers: [] } }), r);
    assert.equal(r.body.snipesFeeder, expected);
  }
});

test('snipes: no or a made-up Bearer secret gets 401', async () => {
  const r = res();
  await snipes(req({ method: 'POST', url: '/api/snipes', headers: { authorization: 'Bearer nope' }, body: { market: 'csfloat', listings: [] } }), r);
  assert.equal(r.statusCode, 401);
});

// ── H3: rate limits and Redis-free rejections ───────────────────────────────

test('demo feed: extra query params (CDN cache busting) get 400 without touching Redis', async () => {
  const r = res();
  await snipes(req({ url: '/api/snipes', query: { demo: '1', x: '123' } }), r);
  assert.equal(r.statusCode, 400);
  assert.equal(redis.calls.length, 0);
  const ok = res();
  await snipes(req({ url: '/api/snipes', query: { demo: '1' } }), ok);
  assert.equal(ok.statusCode, 200);
  assert.equal(ok.body.demo, true);
});

test('rate limit: the 121st call a minute from one IP to a route gets 429', async () => {
  const ip = '203.0.113.9';
  let last;
  for (let i = 0; i < 121; i += 1) {
    last = res();
    await me(req({ url: '/api/auth/me', ip }), last);
  }
  assert.equal(last.statusCode, 429);
  const other = res();
  await me(req({ url: '/api/auth/me', ip: '203.0.113.10' }), other);
  assert.equal(other.statusCode, 200);
});

test('rate limit helper: fixed window resets', () => {
  for (let i = 0; i < 3; i += 1) assert.equal(hit('k', 3, 1000, 0), true);
  assert.equal(hit('k', 3, 1000, 10), false);
  assert.equal(hit('k', 3, 1000, 1000), true);
});

test('claim: malformed codes cost no Redis read, and the 11th try a minute gets 429', async () => {
  const ip = '198.51.100.7';
  const r = res();
  await claim(req({ method: 'POST', ip, body: { code: 'not-a-code' } }), r);
  assert.equal(r.statusCode, 400);
  assert.equal(redis.calls.length, 0);
  let last;
  for (let i = 0; i < 9; i += 1) { // 10 tries in all, counting the malformed one
    last = res();
    await claim(req({ method: 'POST', ip, body: { code: 'ABCD-EFGH' } }), last);
  }
  assert.notEqual(last.statusCode, 429);
  const blocked = res();
  await claim(req({ method: 'POST', ip, body: { code: 'ABCD-EFGH' } }), blocked);
  assert.equal(blocked.statusCode, 429);
});

test('visit beacon: other origins and floods are not counted', async () => {
  process.env.STATS_ENABLED = '1';
  const ua = { 'user-agent': 'Mozilla/5.0 Test' };
  const foreign = res();
  await me(req({ method: 'POST', url: '/api/auth/me', query: { track: '1' }, headers: { ...ua, origin: 'https://evil.example' }, body: { event: 'view' } }), foreign);
  assert.equal(foreign.statusCode, 204);
  assert.equal(redis.writes().length, 0);

  const ip = '192.0.2.44';
  for (let i = 0; i < 15; i += 1) {
    await me(req({ method: 'POST', ip, url: '/api/auth/me', query: { track: '1' }, headers: { ...ua, origin: 'https://skinroi.com' }, body: { event: 'view' } }), res());
  }
  const views = redis.calls.filter(([c, , f]) => c === 'hincrby' && f === 'views').length;
  assert.equal(views, 10);
});

// ── M1 / L4: extension secrets ──────────────────────────────────────────────

test('pairing again revokes the previous extension secret', async () => {
  const first = await pairedSecret(OWNER);
  assert.equal(await resolveSecret(first), OWNER);
  await savePairing('JKMN-PQRS', OWNER);
  const second = (await claimPairing('JKMN-PQRS', '0.6.2')).secret;
  assert.equal(await resolveSecret(second), OWNER);
  assert.equal(await resolveSecret(first), null);
  const r = res();
  await trades(req({ method: 'POST', headers: { authorization: `Bearer ${first}` }, body: { offers: [] } }), r);
  assert.equal(r.statusCode, 401);
});

test('a pairing code can only be claimed once, even by simultaneous claims', async () => {
  await savePairing('TUVW-XYZ2', OWNER);
  const [a, b] = await Promise.all([claimPairing('TUVW-XYZ2'), claimPairing('TUVW-XYZ2')]);
  assert.equal([a, b].filter((x) => x.ok).length, 1);
});

test('trades push: valid pushes still land, oversized fields are dropped', async () => {
  const secret = await pairedSecret(OWNER);
  const r = res();
  await trades(req({ method: 'POST', headers: { authorization: `Bearer ${secret}` }, body: { offers: [
    { tradeofferid: '111', acceptedAt: new Date().toISOString(), items: [
      { type: 'incoming', assetid: '1', marketHashName: 'AK-47 | Redline (Field-Tested)' },
      { type: 'incoming', assetid: '2', marketHashName: 'x'.repeat(5000) },
    ] },
  ] } }), r);
  assert.equal(r.statusCode, 200);
  assert.equal(r.body.accepted, 1);
});

// ── L1, M3: per-user data ───────────────────────────────────────────────────

test('logged-out inventory state is empty and reads nothing from Redis', async () => {
  redis.data.set('skinroi:state', { pending: [{ assetid: 'leak', type: 'incoming' }] });
  const r = res();
  await inventoryState(req({ url: '/api/inventory/state' }), r);
  assert.equal(r.statusCode, 200);
  assert.deepEqual(r.body.pending, []);
  assert.equal(redis.calls.length, 0);
});

test('items: each user only reaches their own key; bad payloads are refused', async () => {
  redis.data.set(`skinroi:items:${OTHER}`, [{ name: 'secret' }]);
  const get = res();
  await items(req({ url: '/api/items', headers: session(OWNER), query: { steamId: OTHER } }), get);
  assert.deepEqual(get.body.items, []);

  const anon = res();
  await items(req({ method: 'POST', url: '/api/items', body: { items: [] } }), anon);
  assert.equal(anon.statusCode, 401);

  const bad = res();
  await items(req({ method: 'POST', url: '/api/items', headers: session(OWNER), body: { items: ['x', 1] } }), bad);
  assert.equal(bad.statusCode, 400);

  const tooMany = res();
  await items(req({ method: 'POST', url: '/api/items', headers: session(OWNER), body: { items: new Array(50_001).fill({}) } }), tooMany);
  assert.equal(tooMany.statusCode, 413);

  const ok = res();
  await items(req({ method: 'POST', url: '/api/items', headers: session(OWNER), body: { items: [{ name: 'AK' }] } }), ok);
  assert.equal(ok.body.ok, true);
  assert.deepEqual(redis.data.get(`skinroi:items:${OTHER}`), [{ name: 'secret' }]);
});

test('backup cron refuses a wrong secret', async () => {
  process.env.CRON_SECRET = 'cron-secret';
  const r = res();
  await items(req({ url: '/api/items', query: { backup: '1' }, headers: { authorization: 'Bearer wrong' } }), r);
  assert.equal(r.statusCode, 401);
});

// ── M2, L3 ──────────────────────────────────────────────────────────────────

test('the server CSFloat key is not used for other users', async () => {
  process.env.CSFLOAT_API_KEY = 'server-key';
  redis.data.set('skinroi:conn:csfloat-env-owner', OWNER);
  let calls = 0;
  globalThis.fetch = async () => { calls += 1; return { ok: true, status: 200, json: async () => ({ trades: [] }) }; };
  assert.deepEqual(await loadCsfloatTrades(OTHER), []);
  assert.equal(calls, 0);
  await loadCsfloatTrades(OWNER);
  assert.ok(calls > 0);
});

test('error answers never echo raw error text', () => {
  const leak = 'connect ECONNREFUSED https://secret-host.upstash.io token=abc';
  assert.equal(serverErrorText(new Error(leak)), 'SkinROI database unavailable');
  assert.equal(serverErrorText(new Error('ERR max requests limit exceeded')), 'SkinROI database unavailable: usage limit reached');
  assert.equal(serverErrorText(new Error('boom at /var/task/api.js')), 'SkinROI server error');
});
