// CSMarketAPI (csmarketapi.com, spec at csmarketapi.com/openapi.json): one
// item's lowest listing on many marketplaces per call. Used by "Compare
// markets" on Portfolio (this file) and as extra Snipes markets
// (snipes/csmarket.js). Off unless CSMARKETAPI_KEY (or CSMARKET_API_KEY) is set.
//
// Served from /api/items?marketPrices=1 (the Hobby plan allows 12 functions):
//   GET ?marketPrices=1&name=<market_hash_name>[&phase=Phase 2]
//     → { name, phase, rows: [{ market, label, askUsd, bidUsd, listings,
//          bidVolume, volume24h, link, at, available }], fetchedAt, cached }
//   GET ?marketPrices=1 (no name) → { enabled, markets, budget }
//
// Cost: CSMarketAPI charges 1 credit per marketplace on each latest-listings
// call and only for successful answers. The free plan has 20,000 credits a
// month, needs no card and answers 429 when they run out, so it can never
// bill anyone. To stay inside it we:
//   - only look up when the user opens Compare markets (never in the background),
//   - ask for CSMARKETAPI_MARKETS only (12 by default = 12 credits a lookup),
//   - cache each item 30 min (their prices refresh every 4 to 15 min),
//   - stop for the day at CSMARKETAPI_DAILY_CREDITS (default 640, about
//     19,000 a month; Snipes may use up to CSMARKETAPI_SNIPES_DAILY_CREDITS
//     of it, default 480) and pause after a 429 from them: 1 h when the
//     month's credits are gone, 1 min for their per-minute limit.
// Answers that aren't successful are free, so their credits go back.
// With Pro (csm/sweep.js sees that by itself) every market is asked for, a saved price
// under 30 min old is used instead, and the limits are PRO_DAILY_CREDITS.

import { hit } from './rate-limit.js';
import { getRedis } from './redis.js';
import { getSessionSteamId } from './auth.js';
import { isAdmin } from './stats.js';
import { needsPhase } from './doppler-phase.js';
import { CODES, MAIN_CODES, MARKET_INFO } from './csm/markets.js';
import { isPro, loadPlan, loadRecords, recordRows } from './csm/store.js';

export { MARKET_INFO };

const API = 'https://api.csmarketapi.com/v2/listings/latest/aggregate';
const CACHE_TTL_S = 30 * 60;
const PAUSE_S = 60 * 60;
const RATE_PAUSE_S = 60;
const DEFAULT_DAILY_CREDITS = 640;
// With Pro: lookups here and in Snipes, beside what csm/sweep.js reads by itself. Must
// stay within ON_DEMAND there, or the month's credits could run out.
const PRO_DAILY_CREDITS = 38_000;
// A saved price this young is as good as asking again.
const SAVED_FRESH_MS = 30 * 60 * 1000;
export const MAX_NAME = 200;
// New lookups one account gets a day, so nobody can use up the budget everyone
// shares. The owner, whose key it is, has no limit here.
const LOOKUPS_PER_ACCOUNT = 20;
const LOOKUPS_PER_ACCOUNT_PRO = 60;
const DAY_MS = 24 * 60 * 60 * 1000;

export const PHASES = ['Phase 1', 'Phase 2', 'Phase 3', 'Phase 4', 'Ruby', 'Sapphire', 'Black Pearl', 'Emerald'];

// The key may be saved under either name.
export function csmarketKey(env = process.env) {
  return env.CSMARKETAPI_KEY || env.CSMARKET_API_KEY || null;
}

// Every market with Pro, else the 12 main ones (12 credits a lookup).
export function configuredMarkets(env = process.env, pro = false) {
  const list = String(env.CSMARKETAPI_MARKETS || '')
    .split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
  const picked = (list.length ? list : pro ? CODES : MAIN_CODES).filter((m) => /^[A-Z0-9]{2,20}$/.test(m));
  return [...new Set(picked)];
}

export function dailyBudget(env = process.env, pro = false) {
  if (pro) return PRO_DAILY_CREDITS;
  const n = Number(env.CSMARKETAPI_DAILY_CREDITS);
  return Number.isFinite(n) && n >= 0 ? n : DEFAULT_DAILY_CREDITS;
}

const day = (now) => new Date(now).toISOString().slice(0, 10);
const cacheKey = (name, phase) => `skinroi:csm:${name}${phase ? `|${phase}` : ''}`;
const creditsKey = (now) => `skinroi:csm:credits:${day(now)}`;
export const PAUSE_KEY = 'skinroi:csm:pause';

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
};
const count = (v) => (Number.isFinite(Number(v)) && Number(v) >= 0 ? Math.round(Number(v)) : null);

// Only https links to the market itself; anything else is dropped.
function safeLink(v) {
  try {
    const u = new URL(String(v));
    return u.protocol === 'https:' ? u.toString() : null;
  } catch {
    return null;
  }
}

// Their answer → our rows, cheapest first, markets with nothing listed last.
// A Doppler's row for another or an unknown phase than the one asked for is
// flagged anyPhase, like YouPin's in sell-prices.js: without `phase` they answer
// with the cheapest phase. Pure, so it can be tested.
export function normalizeListings(body, { name = body?.market_hash_name, phase = null } = {}) {
  const phased = needsPhase(name);
  const rows = [];
  for (const l of Array.isArray(body?.listings) ? body.listings : []) {
    const code = String(l?.market || '').toUpperCase();
    if (!code) continue;
    const info = MARKET_INFO[code] || { id: code.toLowerCase(), label: code };
    const at = Date.parse(l.timestamp);
    rows.push({
      market: info.id,
      label: info.label,
      askUsd: num(l.ask_price ?? l.min_price),
      bidUsd: num(l.bid_price),
      listings: count(l.listings),
      bidVolume: count(l.bid_volume),
      volume24h: count(l.volume_24h),
      link: safeLink(l.market_link),
      at: Number.isFinite(at) ? at : null,
      available: l.available !== false,
      ...(phased && (!phase || l.phase !== phase) ? { anyPhase: true } : {}),
    });
  }
  const rank = (r) => (r.available && r.askUsd != null ? r.askUsd : Infinity);
  return rows.sort((a, b) => rank(a) - rank(b) || a.label.localeCompare(b.label));
}

export function fail(status, message) {
  const err = new Error(message);
  err.status = status;
  err.expose = true;
  return err;
}

// Reserves `credits` from today's budget. False (and nothing spent) when
// that would go over `cap` or CSMarketAPI is paused after a 429.
export async function spendCredits(redis, credits, cap, now = Date.now()) {
  if (await redis.get(PAUSE_KEY)) return false;
  const k = creditsKey(now);
  const used = await redis.incrby(k, credits);
  if (used === credits) await redis.expire(k, 2 * 24 * 60 * 60);
  if (used > cap) {
    await redis.incrby(k, -credits);
    return false;
  }
  return true;
}

// The call itself: { status, body }. Throws when there is no answer.
export async function requestListings({ name, phase, markets }, { env = process.env, fetchImpl = fetch } = {}) {
  const url = new URL(API);
  url.searchParams.set('market_hash_name', name);
  for (const m of markets) url.searchParams.append('markets', m);
  url.searchParams.set('currency', 'USD');
  if (phase) url.searchParams.set('phase', phase);
  url.searchParams.set('key', csmarketKey(env));
  const r = await fetchImpl(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
  return { status: r.status, body: await r.json().catch(() => null) };
}

// What an answer means: true when it has data, false for 404 (nobody sells it), else an
// exposed error with a status; a 429 also pauses every CSMarketAPI call. The caller has
// reserved `credits`; an answer they don't charge for gives them back.
export async function checkAnswer(redis, { status, body, credits, now = Date.now() }) {
  const ok = status >= 200 && status < 300;
  if (!ok) await redis.incrby(creditsKey(now), -credits);
  if (status === 429) {
    const perMinute = /rate limit/i.test(String(body?.detail || ''));
    await redis.set(PAUSE_KEY, 1, { ex: perMinute ? RATE_PAUSE_S : PAUSE_S });
    throw fail(429, perMinute
      ? 'CSMarketAPI is busy; try again in a minute'
      : "CSMarketAPI limit reached (this month's credits are used up); paused for an hour");
  }
  if (status === 401 || status === 403) throw fail(502, 'CSMarketAPI rejected the API key');
  if (status === 404) return false;
  if (!ok) throw fail(502, `CSMarketAPI answered ${status}`);
  return true;
}

// One latest-listings call as our rows; 404 = no rows. The caller has reserved the
// credits. A timeout gives none back, since it may have been charged.
export async function fetchLatest(redis, { name, phase, markets }, { env = process.env, fetchImpl = fetch, now = Date.now() } = {}) {
  let answer;
  try {
    answer = await requestListings({ name, phase, markets }, { env, fetchImpl });
  } catch {
    throw fail(502, 'CSMarketAPI did not answer');
  }
  if (!(await checkAnswer(redis, { ...answer, credits: markets.length, now }))) return [];
  return normalizeListings(answer.body, { name, phase });
}

// One Compare markets lookup: cache, then the daily budget, then CSMarketAPI.
export async function loadMarketPrices(redis, { name, phase, steamId = null }, { env = process.env, fetchImpl = fetch, now = Date.now() } = {}) {
  // With Pro most items are read often enough by themselves (csm/sweep.js).
  const pro = await isPro(redis, now);
  const key = phase ? `${name}|${phase}` : name;
  const record = pro ? (await loadRecords([key], now)).get(key) : null;
  if (record && now - record.main < SAVED_FRESH_MS) {
    const { links } = await loadPlan(redis, now);
    return { name, phase: phase || null, rows: recordRows(record, name, phase, links, now), fetchedAt: record.main, cached: true };
  }

  const ck = cacheKey(name, phase);
  const cached = await redis.get(ck);
  if (cached && Array.isArray(cached.rows)) return { ...cached, cached: true };

  if (await redis.get(PAUSE_KEY)) throw fail(429, 'CSMarketAPI is paused after a limit answer; try again later');
  const perAccount = pro ? LOOKUPS_PER_ACCOUNT_PRO : LOOKUPS_PER_ACCOUNT;
  if (steamId && !isAdmin(steamId) && !hit(`compare:${steamId}`, perAccount, DAY_MS, now)) {
    throw fail(429, `You have compared ${perAccount} items today. Try again tomorrow.`);
  }
  const markets = configuredMarkets(env, pro);
  const budget = dailyBudget(env, pro);
  if (!(await spendCredits(redis, markets.length, budget, now))) {
    throw fail(429, `Today's CSMarketAPI budget (${budget} credits) is used up; it resets at midnight UTC`);
  }

  const rows = await fetchLatest(redis, { name, phase, markets }, { env, fetchImpl, now });
  const result = { name, phase: phase || null, rows, fetchedAt: now };
  await redis.set(ck, result, { ex: CACHE_TTL_S });
  return { ...result, cached: false };
}

export async function handleMarketPrices(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'method not allowed' });
  }
  const steamId = await getSessionSteamId(req);
  if (!steamId) return res.status(401).json({ error: 'not authenticated' });

  const enabled = !!csmarketKey();
  const name = typeof req.query?.name === 'string' ? req.query.name.trim() : '';
  if (!name) return res.json({ enabled, markets: enabled ? configuredMarkets().length : 0, budget: dailyBudget() });
  if (!enabled) return res.status(404).json({ error: 'Compare markets is off (no CSMARKETAPI_KEY)' });
  if (name.length > MAX_NAME) return res.status(400).json({ error: 'name too long' });
  const phase = typeof req.query?.phase === 'string' && req.query.phase ? req.query.phase : null;
  if (phase && !PHASES.includes(phase)) return res.status(400).json({ error: 'unknown phase' });

  try {
    return res.json(await loadMarketPrices(getRedis(), { name, phase, steamId }));
  } catch (e) {
    if (e.expose) return res.status(e.status || 500).json({ error: e.message });
    throw e;
  }
}
