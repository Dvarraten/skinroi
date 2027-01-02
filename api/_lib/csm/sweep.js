// Keeps every item's prices from CSMarketAPI fresh, the ones that sell easily most often.
//
//   GET /api/items?sweepPrices=N   Vercel crons (vercel.json), `Bearer $CRON_SECRET`
//
// CSMarketAPI has no bulk call: one call per item, 1 credit per market in it, and only
// answers with prices are charged. Pro has 20 million credits a month, about 645,000 a
// day, so not everything can be read all the time. An item's turn comes by its tier,
// from the liquidity score Snipes uses (src/shared/liquidity.js):
//   hot   score 75 and up, and everything someone holds in Portfolio
//   mid   50 to 74        cold  the rest        empty  nobody sells it
// EVERY_H are the hours between reads if the credits were enough; `scale` stretches or
// shrinks all of them alike until a day's reads cost what a day has, so the credits are
// used but never passed, however the tiers grow. The 12 main markets are read each time,
// the others with a read that comes FULL_H (stretched alike) after the last such one.
//
// Vercel's free plan runs a cron once a day, at any minute of its hour, and allows 100 of
// them: hence three for every hour. A run takes what is most overdue, for WORK_MS.
//
//   skinroi:csm:index        (with the records) when each item was read and its tier, 5 bytes each
//   skinroi:csm:sweep:{day}  credits the sweep has used that UTC day
//   skinroi:csm:sweep:lock   one run at a time
//   skinroi:csm:held         hash: name someone holds → day it was last seen in Portfolio
import { brotliCompressSync, brotliDecompressSync, constants } from 'node:zlib';
import { liquidityScore } from '../../../src/shared/liquidity.js';
import { isCron } from '../backup.js';
import { needsPhase } from '../doppler-phase.js';
import { getRedis } from '../redis.js';
import { reportError } from '../sentry.js';
import { csmarketKey, PAUSE_KEY, requestListings } from '../market-prices.js';
import { saveCatalogueDeals } from '../snipes/catalogue.js';
import { minPriceCents } from '../snipes/min-price.js';
import { CODES, MAIN_CODES } from './markets.js';
import {
  KEEP_S, SHARDS, hash, loadPlan, packRecord, recordRef, rowsFromAnswer, savePlan, shardKey, shardOf, splitKey, storeDb, toMinutes, unpackRecord,
} from './store.js';

const API = 'https://api.csmarketapi.com/v2';
const INDEX_KEY = 'skinroi:csm:index';
const LOCK_KEY = 'skinroi:csm:sweep:lock';
export const HELD_KEY = 'skinroi:csm:held';
export const sweepKey = (now) => `skinroi:csm:sweep:${new Date(now).toISOString().slice(0, 10)}`;

const HOUR = 3600_000;
const TIERS = ['new', 'hot', 'mid', 'cold', 'empty'];
export const EVERY_H = { new: 48, hot: 1, mid: 8, cold: 48, empty: 168 };
const FULL_H = { new: 168, hot: 4, mid: 168, cold: 168, empty: 168 };
const NEW_TURN = 1.5; // an item never read: after hot ones that are this many intervals late
const MIN_PRO_LIMIT = 1_000_000; // the free plan has 20,000: no sweep
// 31 days of this stay under 20 million. The rest of a day's share is for what users
// open and for Snipes (ON_DEMAND_CREDITS in market-prices.js).
const MAX_DAILY = 640_000;
export const ON_DEMAND = 40_000;
const LINKS_FRESH_MS = 7 * 24 * HOUR;
const HELD_DAYS = 7;

const WORK_MS = 18_000; // of the function's 30 s
const GAP_MS = 13; // under 80 calls a second; Pro allows 100
const MAX_OPEN = 60;
const MAX_FAILED = 25; // in a row: CSMarketAPI is down

// ── What to read ────────────────────────────────────────────────────────────

let names = null;
// Every key with a record: the public pages' skins and items, a Doppler also per phase.
export async function catalog() {
  if (!names) {
    const [{ knownMarketNames }, { itemMarketNames }] = await Promise.all([import('../skin-pages/skins.js'), import('../skin-pages/item-index.js')]);
    const all = new Set();
    for (const name of [...knownMarketNames(), ...itemMarketNames()]) {
      all.add(name);
      if (!needsPhase(name)) continue;
      const rare = name.includes('Gamma Doppler') ? ['Emerald'] : ['Ruby', 'Sapphire', 'Black Pearl'];
      for (const phase of ['Phase 1', 'Phase 2', 'Phase 3', 'Phase 4', ...rare]) all.add(`${name}|${phase}`);
    }
    names = [...all];
  }
  return names;
}

export function tierOf(rows) {
  if (!Object.keys(rows).length) return 'empty';
  const ref = (code) => recordRef({ rows }, code);
  const score = liquidityScore({
    youpin: ref('YOUPIN'),
    buff163: ref('BUFF163'),
    csfloat: { priceUsd: ref('CSFLOAT')?.priceUsd ?? null, steamVolume: rows.STEAMCOMMUNITY?.sold ?? null },
  });
  if (score >= 75) return 'hot';
  return score >= 50 ? 'mid' : 'cold';
}

// How much every interval is stretched so that a day's reads cost `credits`.
export function scaleFor(tiers, credits) {
  const rest = CODES.length - MAIN_CODES.length;
  let cost = 0;
  for (const tier of tiers) {
    if (tier === 'empty') continue; // not charged for
    cost += (24 / EVERY_H[tier]) * MAIN_CODES.length + (24 / FULL_H[tier]) * rest;
  }
  return Math.min(10, Math.max(0.5, cost / credits));
}

// entries: [{ key, tier, main, full }] (times in minutes, 0 = never) → what to read now,
// most overdue first, within `credits`: [{ key, codes, entry }].
export function pickDue(entries, { scale, credits, now }) {
  const minutes = toMinutes(now);
  const due = [];
  for (const entry of entries) {
    const turn = entry.main ? (minutes - entry.main) / (EVERY_H[entry.tier] * 60 * scale) : NEW_TURN;
    if (turn >= 1) due.push([turn, entry]);
  }
  due.sort((a, b) => b[0] - a[0]);
  const picked = [];
  let left = credits;
  for (const [, entry] of due) {
    const codes = entry.main && minutes - entry.full >= FULL_H[entry.tier] * 60 * scale ? CODES : MAIN_CODES;
    if (codes.length > left) break;
    left -= codes.length;
    picked.push({ key: entry.key, codes, entry });
  }
  return picked;
}

// ── The index ───────────────────────────────────────────────────────────────

const UNIT_MIN = 10; // times are kept in 2 bytes, as tens of minutes since the store's epoch
const signature = (keys) => `${keys.length}-${hash(keys.join('\n')).toString(36)}`;

export function packIndex(keys, entries) {
  const bytes = Buffer.alloc(keys.length * 5);
  entries.forEach((e, i) => {
    bytes.writeUInt16LE(Math.min(65535, Math.ceil(e.main / UNIT_MIN)), i * 5);
    bytes.writeUInt16LE(Math.min(65535, Math.ceil(e.full / UNIT_MIN)), i * 5 + 2);
    bytes[i * 5 + 4] = TIERS.indexOf(e.tier);
  });
  return `${signature(keys)}:${brotliCompressSync(bytes, { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } }).toString('base64')}`;
}

export function unpackIndex(keys, text) {
  const [sign, body] = String(text || '').split(':');
  if (!body || sign !== signature(keys)) return null;
  const bytes = brotliDecompressSync(Buffer.from(body, 'base64'));
  return keys.map((key, i) => ({
    key,
    main: bytes.readUInt16LE(i * 5) * UNIT_MIN,
    full: bytes.readUInt16LE(i * 5 + 2) * UNIT_MIN,
    tier: TIERS[bytes[i * 5 + 4]] || 'new',
  }));
}

// The list of items has changed (or there is no index yet): made again from the records,
// so only the new items count as never read. Reads all of them, about 10 MB.
async function rebuildIndex(db, keys) {
  const saved = new Map();
  for (const [kind, n] of Object.entries(SHARDS)) {
    for (let i = 0; i < n; i += 1) {
      const all = (await db.hgetall(shardKey(`${kind}${i}`))) || {};
      for (const [key, text] of Object.entries(all)) {
        const record = unpackRecord(text);
        if (record) saved.set(key, { main: toMinutes(record.main), full: toMinutes(record.full), tier: tierOf(record.rows) });
      }
    }
  }
  return keys.map((key) => ({ key, ...(saved.get(key) || { main: 0, full: 0, tier: 'new' }) }));
}

// ── The plan ────────────────────────────────────────────────────────────────

const ask = async (path, { env, fetchImpl }) => {
  const url = new URL(`${API}${path}`);
  url.searchParams.set('key', csmarketKey(env));
  const r = await fetchImpl(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`CSMarketAPI answered ${r.status} for ${path}`);
  return r.json();
};

// What today may cost: what is left of the month spread over its days, so usage billing
// is never reached even if it was switched on.
export function dailyCredits(usage, usedToday) {
  const days = Math.max(0, Number(usage?.resets_in_days) || 0) + 1;
  const left = Math.max(0, Number(usage?.remaining) || 0);
  return Math.min(MAX_DAILY, Math.floor((left + usedToday) / days));
}

async function refreshPlan(redis, usedToday, now, opts) {
  const before = await loadPlan(redis, now);
  const { usage } = await ask('/account', opts); // costs nothing
  const plan = {
    pro: Number(usage?.limit) >= MIN_PRO_LIMIT,
    daily: dailyCredits(usage, usedToday),
    links: before?.links || null,
    linksAt: before?.linksAt || 0,
  };
  if (plan.pro && now - plan.linksAt > LINKS_FRESH_MS) {
    try {
      const rows = await ask('/markets/', opts);
      plan.links = Object.fromEntries(rows.filter((m) => /^https:\/\//.test(m.url) && m.url.includes('{name}')).map((m) => [m.market, m.url]));
      plan.linksAt = now;
    } catch (err) {
      console.warn('[csm] market addresses not read:', err?.message);
    }
  }
  await savePlan(redis, plan, now);
  return plan;
}

// ── A run ───────────────────────────────────────────────────────────────────

const pause = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

// Calls CSMarketAPI for `due` until done, out of time or told to stop.
async function readAll(due, { env, fetchImpl, workMs }) {
  const started = Date.now();
  const open = new Set();
  const run = { done: [], failed: 0, stop: null };
  let failedInRow = 0;
  const read = async (job) => {
    const { name, phase } = splitKey(job.key);
    try {
      const { status, body } = await requestListings({ name, phase, markets: job.codes }, { env, fetchImpl });
      if (status === 429 || status === 401 || status === 403) run.stop ||= { status, detail: body?.detail };
      // 404: nobody sells it. 422: a name CSMarketAPI doesn't know.
      const answered = (status === 200 && Array.isArray(body?.listings)) || status === 404 || status === 422;
      if (!answered) throw new Error(`status ${status}`);
      failedInRow = 0;
      run.done.push({ ...job, phase, charged: status === 200, body: status === 200 ? body : null });
    } catch {
      run.failed += 1;
      failedInRow += 1;
      if (failedInRow >= MAX_FAILED) run.stop ||= { status: 'down' };
    }
  };
  for (const job of due) {
    if (run.stop || Date.now() - started > workMs) break;
    if (open.size >= MAX_OPEN) await Promise.race(open);
    const call = read(job);
    open.add(call);
    call.then(() => open.delete(call));
    await pause(GAP_MS);
  }
  await Promise.all(open);
  return run;
}

export async function sweep({ env = process.env, fetchImpl = fetch, now = Date.now(), db = storeDb(), keys = null, workMs = WORK_MS } = {}) {
  const redis = getRedis();
  if (!csmarketKey(env)) return { ok: true, skipped: 'no key' };
  if (await redis.get(PAUSE_KEY)) return { ok: true, skipped: 'paused after a limit answer' };
  if (!(await redis.set(LOCK_KEY, 1, { nx: true, ex: 40 }))) return { ok: true, skipped: 'another run' };
  try {
    const counter = sweepKey(now);
    const used = Number(await redis.get(counter)) || 0;
    const plan = await refreshPlan(redis, used, now, { env, fetchImpl });
    if (!plan.pro) return { ok: true, skipped: 'free plan' };

    const list = keys || await catalog();
    const [saved, heldDays] = await Promise.all([db.get(INDEX_KEY), redis.hgetall(HELD_KEY)]);
    const entries = unpackIndex(list, saved) || await rebuildIndex(db, list);
    const today = Math.floor(now / (24 * HOUR));
    const held = new Set();
    const forget = [];
    for (const [name, day] of Object.entries(heldDays || {})) (today - Number(day) > HELD_DAYS ? forget.push(name) : held.add(name));
    if (forget.length) await redis.hdel(HELD_KEY, ...forget);

    // Something held is read as often as something liquid, but keeps its own tier.
    const turns = entries.map((e) => (held.has(e.key) && e.tier !== 'hot' ? { ...e, tier: 'hot' } : e));
    const credits = Math.max(0, plan.daily - ON_DEMAND);
    const scale = scaleFor(turns.map((e) => e.tier), credits);
    // Released through the day, an hour ahead: what is due at midnight can't take it all.
    const released = Math.floor(credits * Math.min(1, ((now % (24 * HOUR)) / HOUR + 1) / 24));
    const byKey = new Map(entries.map((e) => [e.key, e]));
    // More than a run has time for would only cost memory.
    const due = pickDue(turns, { scale, credits: released - used, now }).slice(0, Math.ceil(workMs / GAP_MS));
    if (!due.length) return { ok: true, read: 0, scale, used };

    const cost = due.reduce((n, d) => n + d.codes.length, 0);
    const total = await redis.incrby(counter, cost);
    if (total === cost) await redis.expire(counter, 2 * 86400);

    // A read of the main markets keeps what is known about the others.
    const before = new Map();
    const byShard = new Map();
    for (const { key } of due) byShard.set(shardOf(key), [...(byShard.get(shardOf(key)) || []), key]);
    await Promise.all([...byShard].map(async ([shard, group]) => {
      for (const [key, text] of Object.entries((await db.hmget(shardKey(shard), ...group)) || {})) if (text) before.set(key, unpackRecord(text));
    }));

    const { done, failed, stop } = await readAll(due, { env, fetchImpl, workMs });
    const spent = done.reduce((n, d) => n + (d.charged ? d.codes.length : 0), 0);
    if (spent !== cost) await redis.incrby(counter, spent - cost);
    if (stop?.status === 429) await redis.set(PAUSE_KEY, 1, { ex: /rate limit/i.test(String(stop.detail || '')) ? 60 : 3600 });

    const write = new Map();
    const read = new Map(); // key → record, for Snipes
    const remove = new Map();
    for (const { key, codes, phase, body } of done) {
      const entry = byKey.get(key);
      const whole = codes === CODES;
      const old = before.get(key);
      const rows = body ? rowsFromAnswer(body, phase, now) : {};
      if (!whole && old) for (const code of CODES.slice(MAIN_CODES.length)) if (old.rows[code]) rows[code] = old.rows[code];
      entry.main = Math.max(1, toMinutes(now));
      if (whole) entry.full = entry.main;
      entry.tier = tierOf(rows);
      const shard = shardOf(key);
      if (entry.tier === 'empty') remove.set(shard, [...(remove.get(shard) || []), key]);
      else {
        const record = { main: now, full: whole ? now : old?.full || 0, rows };
        read.set(key, record);
        write.set(shard, { ...write.get(shard), [key]: packRecord(record) });
      }
    }
    if (done.length) {
      const pipe = db.pipeline();
      for (const [shard, fields] of write) {
        pipe.hset(shardKey(shard), fields);
        pipe.expire(shardKey(shard), KEEP_S);
      }
      for (const [shard, gone] of remove) pipe.hdel(shardKey(shard), ...gone);
      pipe.set(INDEX_KEY, packIndex(list, entries), { ex: KEEP_S });
      await pipe.exec();
    }
    let deals = null;
    try {
      deals = await saveCatalogueDeals(db, read, { links: plan.links, now, minPriceUsd: minPriceCents() / 100 });
    } catch (err) {
      await reportError(err, { where: 'csm snipes' }); // the prices are saved all the same
    }
    const tiers = Object.fromEntries(TIERS.map((t) => [t, entries.filter((e) => e.tier === t).length]));
    return { ok: !stop, read: done.length, failed, spent, used: used + spent, daily: credits, scale: Math.round(scale * 100) / 100, held: held.size, deals, tiers, ...(stop ? { stop } : {}) };
  } finally {
    await redis.del(LOCK_KEY);
  }
}

export async function handleSweep(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!isCron(req)) return res.status(401).json({ error: 'unauthorized' });
  try {
    const [result] = await Promise.all([sweep(), import('../skin-pages/slow-prices.js').then((m) => m.startSlowParts())]);
    console.log('[csm] sweep', JSON.stringify(result));
    if (result.stop) await reportError(new Error(`CSMarketAPI sweep stopped: ${result.stop.status}`), { where: 'csm sweep' });
    return res.status(result.ok ? 200 : 502).json(result);
  } catch (err) {
    console.error('[csm] sweep failed:', err);
    await reportError(err, { where: 'csm sweep' });
    return res.status(502).json({ ok: false });
  }
}

// ── What people hold ────────────────────────────────────────────────────────

const MAX_HELD = 300; // per account, so one can't take everybody's credits
const HELD_EVERY_MS = 6 * HOUR;
const noted = new Map(); // steamId → { at, names }, per server instance

// Portfolio was opened: its items are read as often as the liquid ones for a week. Only
// names are kept, not whose they are.
export async function noteHeld(redis, steamId, keys, { all = false, now = Date.now() } = {}) {
  const list = all ? keys : keys.slice(0, MAX_HELD);
  const before = noted.get(steamId);
  const same = before && before.count === list.length && now - before.at < HELD_EVERY_MS;
  if (!list.length || same) return;
  noted.set(steamId, { at: now, count: list.length });
  const day = Math.floor(now / (24 * HOUR));
  await redis.hset(HELD_KEY, Object.fromEntries(list.map((key) => [key, day])));
  await redis.expire(HELD_KEY, HELD_DAYS * 2 * 86400);
}
