// "Compare markets" on Portfolio: the lowest listing of one item on many
// marketplaces at once, from CSMarketAPI (csmarketapi.com, spec at
// csmarketapi.com/openapi.json). Off unless CSMARKETAPI_KEY is set.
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
//   - stop for the day at CSMARKETAPI_DAILY_CREDITS (default 600, about
//     18,000 a month) and pause 1 h after a 429 from them.

import { getRedis } from './redis.js';
import { getSessionSteamId } from './auth.js';

const API = 'https://api.csmarketapi.com/v2/listings/latest/aggregate';
const CACHE_TTL_S = 30 * 60;
const PAUSE_S = 60 * 60;
const DEFAULT_DAILY_CREDITS = 600;
const MAX_NAME = 200;

// CSMarketAPI code → our id (matches platformFees.js / PLATFORM_CONFIG where
// we have one) and label.
export const MARKET_INFO = {
  CSFLOAT: { id: 'csfloat', label: 'CSFloat' },
  YOUPIN: { id: 'youpin', label: 'Youpin' },
  BUFF163: { id: 'buff163', label: 'Buff163' },
  BUFFMARKET: { id: 'buffmarket', label: 'Buff.market' },
  STEAMCOMMUNITY: { id: 'steam', label: 'Steam' },
  SKINPORT: { id: 'skinport', label: 'Skinport' },
  MARKETCSGO: { id: 'marketcsgo', label: 'Market.CSGO' },
  WAXPEER: { id: 'waxpeer', label: 'Waxpeer' },
  DMARKET: { id: 'dmarket', label: 'DMarket' },
  CSMONEY: { id: 'csmoney', label: 'CS.MONEY' },
  WHITEMARKET: { id: 'whitemarket', label: 'White.market' },
  LISSKINS: { id: 'lisskins', label: 'LIS-SKINS' },
  SKINBARON: { id: 'skinbaron', label: 'SkinBaron' },
  GAMERPAY: { id: 'gamerpay', label: 'GamerPay' },
  CSDEALS: { id: 'csdeals', label: 'CS.Deals' },
  TRADEIT: { id: 'tradeit', label: 'Tradeit' },
  SKINSWAP: { id: 'skinswap', label: 'SkinSwap' },
  SKINS: { id: 'skins', label: 'Skins.com' },
};

// Markets where you can list an item and wait for a buyer, the ones worth
// comparing for a sale. 12 credits per lookup.
const DEFAULT_MARKETS = [
  'CSFLOAT', 'YOUPIN', 'BUFF163', 'STEAMCOMMUNITY', 'SKINPORT', 'MARKETCSGO',
  'WAXPEER', 'DMARKET', 'CSMONEY', 'WHITEMARKET', 'LISSKINS', 'BUFFMARKET',
];

const PHASES = ['Phase 1', 'Phase 2', 'Phase 3', 'Phase 4', 'Ruby', 'Sapphire', 'Black Pearl', 'Emerald'];

export function configuredMarkets(env = process.env) {
  const list = String(env.CSMARKETAPI_MARKETS || '')
    .split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);
  const picked = (list.length ? list : DEFAULT_MARKETS).filter((m) => /^[A-Z0-9]{2,20}$/.test(m));
  return [...new Set(picked)];
}

function dailyBudget(env = process.env) {
  const n = Number(env.CSMARKETAPI_DAILY_CREDITS);
  return Number.isFinite(n) && n >= 0 ? n : DEFAULT_DAILY_CREDITS;
}

const day = (now) => new Date(now).toISOString().slice(0, 10);
const cacheKey = (name, phase) => `skinroi:csm:${name}${phase ? `|${phase}` : ''}`;
const creditsKey = (now) => `skinroi:csm:credits:${day(now)}`;
const PAUSE_KEY = 'skinroi:csm:pause';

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
// Pure, so it can be tested.
export function normalizeListings(body) {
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
    });
  }
  const rank = (r) => (r.available && r.askUsd != null ? r.askUsd : Infinity);
  return rows.sort((a, b) => rank(a) - rank(b) || a.label.localeCompare(b.label));
}

function fail(status, message) {
  const err = new Error(message);
  err.status = status;
  err.expose = true;
  return err;
}

// One lookup: cache, then the daily budget, then CSMarketAPI.
export async function loadMarketPrices(redis, { name, phase }, { env = process.env, fetchImpl = fetch, now = Date.now() } = {}) {
  const ck = cacheKey(name, phase);
  const cached = await redis.get(ck);
  if (cached && Array.isArray(cached.rows)) return { ...cached, cached: true };

  if (await redis.get(PAUSE_KEY)) throw fail(429, 'CSMarketAPI is paused for an hour after a limit answer');

  const markets = configuredMarkets(env);
  const budget = dailyBudget(env);
  const used = await redis.incrby(creditsKey(now), markets.length);
  if (used === markets.length) await redis.expire(creditsKey(now), 2 * 24 * 60 * 60);
  if (used > budget) throw fail(429, `Today's CSMarketAPI budget (${budget} credits) is used up; it resets at midnight UTC`);

  const url = new URL(API);
  url.searchParams.set('market_hash_name', name);
  for (const m of markets) url.searchParams.append('markets', m);
  url.searchParams.set('currency', 'USD');
  if (phase) url.searchParams.set('phase', phase);
  url.searchParams.set('key', env.CSMARKETAPI_KEY);

  let r;
  try {
    r = await fetchImpl(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
  } catch {
    throw fail(502, 'CSMarketAPI did not answer');
  }
  if (r.status === 429) {
    await redis.set(PAUSE_KEY, 1, { ex: PAUSE_S });
    throw fail(429, 'CSMarketAPI limit reached (free plan: 20,000 credits a month); paused for an hour');
  }
  if (r.status === 401 || r.status === 403) throw fail(502, 'CSMarketAPI rejected the API key');
  if (r.status === 404) {
    const empty = { name, phase: phase || null, rows: [], fetchedAt: now };
    await redis.set(ck, empty, { ex: CACHE_TTL_S });
    return { ...empty, cached: false };
  }
  if (!r.ok) throw fail(502, `CSMarketAPI answered ${r.status}`);

  const body = await r.json().catch(() => null);
  const result = { name, phase: phase || null, rows: normalizeListings(body), fetchedAt: now };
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

  const enabled = !!process.env.CSMARKETAPI_KEY;
  const name = typeof req.query?.name === 'string' ? req.query.name.trim() : '';
  if (!name) return res.json({ enabled, markets: enabled ? configuredMarkets().length : 0, budget: dailyBudget() });
  if (!enabled) return res.status(404).json({ error: 'Compare markets is off (no CSMARKETAPI_KEY)' });
  if (name.length > MAX_NAME) return res.status(400).json({ error: 'name too long' });
  const phase = typeof req.query?.phase === 'string' && req.query.phase ? req.query.phase : null;
  if (phase && !PHASES.includes(phase)) return res.status(400).json({ error: 'unknown phase' });

  try {
    return res.json(await loadMarketPrices(getRedis(), { name, phase }));
  } catch (e) {
    if (e.expose) return res.status(e.status || 500).json({ error: e.message });
    throw e;
  }
}
