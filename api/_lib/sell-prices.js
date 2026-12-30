// Sell prices for the items a user currently owns: lowest YouPin and CSFloat
// listing per item, shown on Home so the user can compare where to sell.
//
// - YouPin comes from SteamDT's open API (STEAMDT_API_KEY, same source and
//   30 min cache as the Snipes reference prices). It is read on every GET, so
//   it needs no extension and never touches the user's YouPin account.
// - CSFloat rate-limits Vercel's many IPs, so the SkinROI extension fetches
//   those from the user's own browser and pushes them here.
//
// Served from /api/items?sellPrices=1 (the Vercel Hobby plan allows only 12
// functions, so this can't be its own route):
//   GET  — session cookie (site) or Bearer secret (extension):
//          { names, targets, prices, status }. Prices are keyed by target
//          key: the market_hash_name, plus "|Phase 2" etc. for Dopplers (see
//          doppler-phase.js). The extension uses it to see which keys are
//          due for a refresh; the site uses it to render prices
//          (prices[key].youpin is filled in from SteamDT on the fly).
//          SteamDT has no per-phase prices, so a Doppler's YouPin price is
//          the lowest of any phase, flagged anyPhase so the site says so.
//   GET &ref={name} — { usd }: YouPin's lowest listing for any skin, only if
//          SteamDT's row is in the cache (null otherwise, never a fetch). The
//          site asks when a price is added, to catch typing mistakes.
//   GET &refs={JSON list of names} — { usd: { [name]: price or null } }: rough
//          prices (csgotrader's free Buff163 file, no Redis) to tell which
//          trades are under the user's limit. Dopplers get null.
//   POST — Bearer secret only. Body: { results: [{ name, market, priceUsd?,
//          priceCny?, count?, error? }], status?: { [market]: errorText|null } }

import { countData, dataLeft, hit } from './rate-limit.js';
import { getRedis } from './redis.js';
import { getSessionSteamId } from './auth.js';
import { extractBearer, resolveSecret } from './extension-store.js';
import { getCnyPerUsd } from './snipes/fx.js';
import { csgoTraderAsks, loadSteamDtRows, steamDtCacheKey } from './snipes/reference.js';
import { isAdmin } from './stats.js';
import { sellPriceTarget, needsPhase } from './doppler-phase.js';
import { csmarketKey } from './market-prices.js';
import { loadRecords, recordRef } from './csm/store.js';
import { noteHeld } from './csm/sweep.js';

// Markets the extension pushes. YouPin is added server-side on GET.
export const MARKETS = ['csfloat'];
const MAX_RESULTS = 1000;
// Far more different skins than anyone holds; made-up names stop here.
const MAX_TARGETS = 2000;
const MAX_NAME = 200;
// Names in one ?refs= question, so the address stays short enough.
const MAX_REFS = 40;
// SteamDT takes one batch call a minute for the whole site. One account may use
// about half of an hour's, so the others still get theirs.
const STEAMDT_CALLS_PER_HOUR = 24;
const HOUR_MS = 60 * 60 * 1000;

const key = (steamId) => `skinroi:sellprices:${steamId}`;
const SELL_PRICES_TTL_S = 30 * 24 * 60 * 60;
const itemsKey = (steamId) => `skinroi:items:${steamId}`;

// One price target per distinct item+phase the user still owns (unsold, not
// cash transactions), sorted by key.
export function ownedTargets(items) {
  const byKey = new Map();
  for (const it of Array.isArray(items) ? items : []) {
    if (!it || it.sold || it.isTransaction) continue;
    const t = sellPriceTarget(it);
    if (typeof t.name !== 'string' || !t.name || t.name.length > MAX_NAME) continue;
    const prev = byKey.get(t.key);
    if (!prev || (prev.paintIndex == null && t.paintIndex != null)) byKey.set(t.key, t);
  }
  return [...byKey.values()].sort((a, b) => a.key.localeCompare(b.key)).slice(0, MAX_TARGETS);
}

// Merges pushed results into the stored price map. Pure, so it can be tested.
// A failed lookup keeps the last good price (its age still shows) and records
// the error; names the user no longer owns are dropped.
export function mergeResults(stored, results, names, cnyPerUsd, now) {
  const owned = new Set(names);
  const prices = {};
  for (const [name, entry] of Object.entries(stored?.prices || {})) {
    if (owned.has(name)) prices[name] = entry;
  }
  for (const r of results) {
    if (!r || !owned.has(r.name) || !MARKETS.includes(r.market)) continue;
    const prev = prices[r.name]?.[r.market] || {};
    let next;
    if (r.error) {
      next = { ...prev, error: String(r.error).slice(0, 120), checkedAt: now };
    } else {
      const usd = toPrice(r.priceUsd) ?? (toPrice(r.priceCny) != null ? r.priceCny / cnyPerUsd : null);
      next = {
        priceUsd: usd != null ? Math.round(usd * 100) / 100 : null, // null = no listings
        count: Number.isFinite(Number(r.count)) ? Number(r.count) : null,
        ...(r.anyPhase ? { anyPhase: true } : {}),
        at: now,
        checkedAt: now,
      };
    }
    prices[r.name] = { ...(prices[r.name] || {}), [r.market]: next };
  }
  return prices;
}

// YouPin lowest listing per target from SteamDT rows (CNY → USD). Keyed by
// target key. SteamDT doesn't split Dopplers by phase, so theirs is the
// lowest listing of any phase and is flagged anyPhase.
export async function youpinPrices(redis, targets, steamId = null) {
  const now = Date.now();
  const calls = steamId && {
    left: () => hit(`steamdt:${steamId}`, STEAMDT_CALLS_PER_HOUR - 1, HOUR_MS, now, 0),
    count: () => hit(`steamdt:${steamId}`, STEAMDT_CALLS_PER_HOUR, HOUR_MS, now),
  };
  let raw = new Map();
  let warning = null;
  try {
    ({ raw, warning } = await loadSteamDtRows(redis, [...new Set(targets.map((t) => t.name))], now, calls));
  } catch (e) {
    warning = e.message;
  }
  const cnyPerUsd = raw.size ? await getCnyPerUsd() : 1;
  const prices = {};
  for (const t of targets) {
    const entry = raw.get(t.name);
    if (!entry) continue;
    const name = t.key;
    const row = entry.youpin;
    prices[name] = {
      priceUsd: row?.sell ? Math.round((row.sell / cnyPerUsd) * 100) / 100 : null,
      count: row ? row.sellCount ?? null : 0,
      ...(needsPhase(t.name) ? { anyPhase: true } : {}),
      at: entry.at,
      checkedAt: entry.at,
    };
  }
  return { prices, status: warning ? { ok: false, error: warning, at: now } : { ok: true, at: now } };
}

// With CSMarketAPI Pro: its YouPin and CSFloat prices where they are newer than ours, or
// for the exact Doppler phase where ours is for any.
export function withSavedPrices(prices, targets, records) {
  const out = { ...prices };
  for (const t of targets) {
    const record = records.get(t.key);
    if (!record || (needsPhase(t.name) && !t.phase)) continue;
    for (const [market, code] of [['youpin', 'YOUPIN'], ['csfloat', 'CSFLOAT']]) {
      const ref = recordRef(record, code);
      const ours = out[t.key]?.[market];
      const better = ref && (!(ours?.priceUsd > 0) || !ours.at || ours.anyPhase || ref.updatedAt > ours.at);
      if (better) out[t.key] = { ...out[t.key], [market]: { priceUsd: ref.priceUsd, count: ref.count, at: ref.updatedAt, checkedAt: ref.updatedAt } };
    }
  }
  return out;
}

function toPrice(v) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
}

async function cachedYoupinUsd(redis, name) {
  // SteamDT mixes the phases of a Doppler, which differ by thousands.
  if (name.length > 200 || needsPhase(name)) return null;
  const row = await redis.get(steamDtCacheKey(name));
  if (!row?.youpin?.sell) return null;
  return Math.round((row.youpin.sell / (await getCnyPerUsd())) * 100) / 100;
}

async function roughPrices(res, refs) {
  let names = null;
  try { names = JSON.parse(refs); } catch { /* answered below */ }
  if (!Array.isArray(names) || names.length > MAX_REFS || names.some((n) => typeof n !== 'string')) {
    return res.status(400).json({ error: 'refs must be a short list of names' });
  }
  try {
    return res.json({ usd: await csgoTraderAsks(names) });
  } catch (err) {
    console.warn('[sell-prices] csgotrader failed:', err.message);
    return res.status(503).json({ error: 'no prices right now' });
  }
}

export async function handleSellPrices(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const bearer = extractBearer(req);
  const steamId = bearer ? await resolveSecret(bearer, { fresh: req.method === 'POST' }) : await getSessionSteamId(req);
  if (!steamId) return res.status(401).json({ error: 'not authenticated' });

  const redis = getRedis();
  if (req.method === 'GET' && req.query?.ref) return res.json({ usd: await cachedYoupinUsd(redis, String(req.query.ref)) });
  if (req.method === 'GET' && req.query?.refs) return roughPrices(res, String(req.query.refs));
  if (!isAdmin(steamId) && !dataLeft(res, steamId)) return undefined;
  const [items, stored] = await redis.mget(itemsKey(steamId), key(steamId));
  countData(steamId, items);
  const targets = ownedTargets(items);
  const names = targets.map((t) => t.key);

  if (req.method === 'GET') {
    let prices = { ...(stored?.prices || {}) };
    const status = { ...(stored?.status || {}) };
    // The extension only needs names + its own markets; skip SteamDT for it.
    if (!bearer) {
      const youpin = await youpinPrices(redis, targets, steamId);
      for (const [name, entry] of Object.entries(youpin.prices)) {
        prices[name] = { ...(prices[name] || {}), youpin: entry };
      }
      status.youpin = youpin.status;
      prices = withSavedPrices(prices, targets, await loadRecords(names));
      if (csmarketKey()) await noteHeld(redis, steamId, names, { all: isAdmin(steamId) });
    }
    // compareMarkets tells the site to offer Compare markets (market-prices.js).
    return res.json({ names, targets, prices, status, compareMarkets: !!csmarketKey() });
  }

  if (req.method === 'POST') {
    if (!bearer) return res.status(401).json({ error: 'extension only' });
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const results = Array.isArray(body.results) ? body.results.slice(0, MAX_RESULTS) : [];
    const now = Date.now();
    const cnyPerUsd = results.some((r) => r?.priceCny != null) ? await getCnyPerUsd() : 1;

    const status = { ...(stored?.status || {}) };
    for (const m of MARKETS) {
      if (body.status && m in body.status) {
        const err = body.status[m];
        status[m] = err ? { ok: false, error: String(err).slice(0, 160), at: now } : { ok: true, at: now };
      }
    }

    const prices = mergeResults(stored, results, names, cnyPerUsd, now);
    // Refreshed on every extension push; expires if the extension stops for good.
    await redis.set(key(steamId), { prices, status }, { ex: SELL_PRICES_TTL_S });
    return res.json({ ok: true, saved: results.length });
  }

  res.setHeader('Allow', 'GET, POST');
  return res.status(405).json({ error: 'method not allowed' });
}
