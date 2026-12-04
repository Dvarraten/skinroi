// Sell prices for the items a user currently owns: lowest YouPin and CSFloat
// listing per item, shown on Home so the user can compare where to sell.
//
// - YouPin comes from SteamDT's open API (STEAMDT_API_KEY, same source as
//   the Snipes reference prices). Each item's YouPin price is kept 24 h per
//   user (skinroi:sellprices-yp:{steamId}) and only items with no price or a
//   price older than that are asked for again. Needs no extension and never
//   touches the user's YouPin account.
// - Which items to price comes from skinroi:selltargets:{steamId}, a short
//   list written when the portfolio is saved, so a price request never reads
//   the whole portfolio (that read was the biggest Redis cost here).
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
//   POST — Bearer secret only. Body: { results: [{ name, market, priceUsd?,
//          priceCny?, count?, error? }], status?: { [market]: errorText|null } }

import { createHash } from 'crypto';
import { getRedis } from './redis.js';
import { getSessionSteamId } from './auth.js';
import { extractBearer, resolveSecret } from './extension-store.js';
import { getCnyPerUsd } from './snipes/fx.js';
import { loadSteamDtRows } from './snipes/reference.js';
import { sellPriceTarget, needsPhase } from './doppler-phase.js';

// Markets the extension pushes. YouPin is added server-side on GET.
export const MARKETS = ['csfloat'];
const MAX_RESULTS = 1000;

const key = (steamId) => `skinroi:sellprices:${steamId}`;
const SELL_PRICES_TTL_S = 30 * 24 * 60 * 60;
const itemsKey = (steamId) => `skinroi:items:${steamId}`;
const youpinKey = (steamId) => `skinroi:sellprices-yp:${steamId}`;
export const targetsKey = (steamId) => `skinroi:selltargets:${steamId}`;
export const targetsHashKey = (steamId) => `skinroi:selltargets-h:${steamId}`;
const TARGETS_TTL_S = 30 * 24 * 60 * 60;

// A YouPin price is asked for again once it is this old (the site shows it up
// to 25 h, see src/utils/sellPrices.js).
export const YOUPIN_REFRESH_MS = 24 * 60 * 60 * 1000;
// Items SteamDT couldn't answer for yet (shared one-call-a-minute gate busy,
// more than one batch) are tried again after this.
const YOUPIN_RETRY_MS = 10 * 60 * 1000;
const YOUPIN_TTL_S = 7 * 24 * 60 * 60;

// One price target per distinct item+phase the user still owns (unsold, not
// cash transactions), sorted by key.
export function ownedTargets(items) {
  const byKey = new Map();
  for (const it of Array.isArray(items) ? items : []) {
    if (!it || it.sold || it.isTransaction) continue;
    const t = sellPriceTarget(it);
    if (!t.name) continue;
    const prev = byKey.get(t.key);
    if (!prev || (prev.paintIndex == null && t.paintIndex != null)) byKey.set(t.key, t);
  }
  return [...byKey.values()].sort((a, b) => a.key.localeCompare(b.key));
}

// Short hash of the owned targets, so a portfolio save only rewrites the
// targets key when the set of owned items actually changed.
export function targetsHash(targets) {
  return createHash('sha1').update(JSON.stringify(targets)).digest('base64').slice(0, 16);
}

// Called from POST /api/items with the hash read alongside the version:
// returns pipeline steps that store the owned targets, or none when unchanged.
export function targetsWrites(steamId, items, oldHash) {
  const targets = ownedTargets(items);
  const hash = targetsHash(targets);
  if (oldHash != null && hash === String(oldHash)) return [];
  return [
    [targetsKey(steamId), targets, { ex: TARGETS_TTL_S }],
    [targetsHashKey(steamId), hash, { ex: TARGETS_TTL_S }],
  ];
}

// The stored targets, or (first time, or after the key expired) worked out
// from the portfolio once and stored.
async function loadTargets(redis, steamId, stored) {
  if (Array.isArray(stored)) return stored;
  const items = await redis.get(itemsKey(steamId));
  const targets = ownedTargets(items);
  await redis.pipeline()
    .set(targetsKey(steamId), targets, { ex: TARGETS_TTL_S })
    .set(targetsHashKey(steamId), targetsHash(targets), { ex: TARGETS_TTL_S })
    .exec();
  return targets;
}

// Targets whose YouPin price is missing or older than YOUPIN_REFRESH_MS.
export function dueYoupin(targets, prices, now) {
  return targets.filter((t) => {
    const p = prices?.[t.key];
    return !p || !p.at || now - p.at >= YOUPIN_REFRESH_MS;
  });
}

// YouPin prices for the owned targets from the per-user 24 h cache; only due
// items go to SteamDT, and the cache is written only when something was asked.
export async function cachedYoupinPrices(redis, steamId, targets, cached, now = Date.now()) {
  const prev = cached && typeof cached === 'object' ? cached : {};
  const owned = new Set(targets.map((t) => t.key));
  const prices = {};
  for (const [name, entry] of Object.entries(prev.prices || {})) {
    if (owned.has(name)) prices[name] = entry;
  }
  let status = prev.status || { ok: true, at: now };
  const due = dueYoupin(targets, prices, now);
  const waiting = prev.triedAt && now - prev.triedAt < YOUPIN_RETRY_MS;
  if (due.length && !waiting) {
    const fresh = await youpinPrices(redis, due);
    Object.assign(prices, fresh.prices);
    status = fresh.status;
    const stillDue = dueYoupin(due, prices, now).length > 0;
    await redis.set(youpinKey(steamId), { prices, status, triedAt: stillDue ? now : null }, { ex: YOUPIN_TTL_S });
  }
  return { prices, status };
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
export async function youpinPrices(redis, targets) {
  const now = Date.now();
  let raw = new Map();
  let warning = null;
  try {
    ({ raw, warning } = await loadSteamDtRows(redis, [...new Set(targets.map((t) => t.name))]));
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

function toPrice(v) {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export async function handleSellPrices(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const bearer = extractBearer(req);
  const steamId = bearer ? await resolveSecret(bearer) : await getSessionSteamId(req);
  if (!steamId) return res.status(401).json({ error: 'not authenticated' });

  const redis = getRedis();
  // The extension only needs names + its own markets; skip YouPin for it.
  const withYoupin = req.method === 'GET' && !bearer;
  const [storedTargets, stored, storedYoupin] = await redis.mget(
    targetsKey(steamId), key(steamId), ...(withYoupin ? [youpinKey(steamId)] : []),
  );
  const targets = await loadTargets(redis, steamId, storedTargets);
  const names = targets.map((t) => t.key);

  if (req.method === 'GET') {
    const prices = { ...(stored?.prices || {}) };
    const status = { ...(stored?.status || {}) };
    if (withYoupin) {
      const youpin = await cachedYoupinPrices(redis, steamId, targets, storedYoupin);
      for (const [name, entry] of Object.entries(youpin.prices)) {
        prices[name] = { ...(prices[name] || {}), youpin: entry };
      }
      status.youpin = youpin.status;
    }
    return res.json({ names, targets, prices, status });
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
