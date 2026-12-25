// CSFloat trade history → buy/sell prices for pending items.
//
// Uses CSFloat's undocumented GET /api/v1/me/trades (the same endpoint
// CSFloat's own browser extension uses), authenticated with the API key the
// user linked on the Connections page (_lib/connections.js), else the
// server's CSFLOAT_API_KEY (only returns trades for the key's own account). Each trade carries the Steam trade offer id it was
// settled through (steam_offer.id), which is the same value the extension
// stores as `tradeid` on every pending item — so prices can be joined
// directly onto Handle Items.
//
// Results are cached in Redis for CACHE_TTL_S so the frontend's pending-list
// poll doesn't hit CSFloat on every request.

import { getRedis } from './redis.js';
import { csfloatInfoKey, getCredentials, isEnvCsfloatOwner, markConnectionError } from './connections.js';

const API_BASE = 'https://csfloat.com/api/v1/me/trades';
const PAGE_LIMIT = 100;
const MAX_PAGES = 3;
// Accepted trades sit in `pending` while Steam's trade protection window runs,
// and move to `verified` once CSFloat confirms them.
const STATES = ['pending', 'verified'];
const CACHE_TTL_S = 300;
const CACHE_KEY = (steamId) => `skinroi:csfloat:trades:${steamId}`;
// After a failed fetch nothing is cached, so without this every open tab's
// 30 s poll of /api/inventory/state would call CSFloat again. 429 waits longer.
const FAIL_KEY = (steamId) => `skinroi:csfloat:trades-fail:${steamId}`;
// When the last fetch worked and how many trades it gave (Connections page).
const INFO_TTL_S = 30 * 24 * 60 * 60;
const FAIL_TTL_S = 5 * 60;
const RATE_LIMITED_TTL_S = 15 * 60;

async function fetchTradesPage(apiKey, state, page) {
  const url = `${API_BASE}?state=${state}&limit=${PAGE_LIMIT}&page=${page}`;
  const resp = await fetch(url, {
    headers: { Authorization: apiKey, Accept: 'application/json' },
  });
  if (!resp.ok) {
    const err = new Error(`CSFloat /me/trades ${state} p${page}: HTTP ${resp.status}`);
    err.status = resp.status;
    throw err;
  }
  const json = await resp.json();
  return Array.isArray(json?.trades) ? json.trades : [];
}

// Reduce a raw CSFloat trade to what Handle Items needs, from the point of view
// of `steamId`. Returns null for trades that don't involve that account.
function slimTrade(t, steamId) {
  const offerId = t?.steam_offer?.id != null ? String(t.steam_offer.id) : '';
  const cents = Number(t?.contract?.price);
  if (!offerId || !Number.isFinite(cents) || cents <= 0) return null;

  let side = null;
  if (String(t.buyer_id) === steamId) side = 'incoming';
  else if (String(t.seller_id) === steamId) side = 'outgoing';
  if (!side) return null;

  const item = t.contract.item || {};
  const at = Date.parse(t.accepted_at || t.created_at || '');
  return {
    offerId,
    side,
    priceUsd: Math.round(cents) / 100,
    assetId: item.asset_id != null ? String(item.asset_id) : '',
    marketHashName: typeof item.market_hash_name === 'string' ? item.market_hash_name : '',
    csfloatTradeId: String(t.id),
    ...(t.contract_id != null ? { listingId: String(t.contract_id) } : {}),
    ...(Number.isFinite(at) ? { at } : {}),
    ...itemDetails(item),
  };
}

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

// CSFloat's listing item carries the same float, seed and stickers the
// extension's inspect call would find. Kept so a trade's item has them even
// when the inspect hasn't run yet (at most 5 a poll, and it often fails),
// which is what left auto-added CSFloat buys without float and pattern.
function slimStickers(raw, charms) {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((s) => {
      const stickerId = Number(s?.stickerId ?? s?.sticker_id);
      if (!Number.isFinite(stickerId)) return null;
      const out = { slot: Number.isFinite(Number(s.slot)) ? Number(s.slot) : null, stickerId };
      if (charms) out.pattern = Number.isFinite(Number(s.pattern)) ? Number(s.pattern) : null;
      else {
        out.name = typeof s.name === 'string' ? s.name.slice(0, 200) : null;
        out.wear = num(s.wear);
      }
      return out;
    })
    .filter(Boolean)
    .slice(0, 6);
}

export function itemDetails(item) {
  const out = {};
  const floatValue = num(item?.float_value);
  if (floatValue != null) out.floatValue = floatValue;
  const paintSeed = num(item?.paint_seed);
  if (paintSeed != null) out.paintSeed = paintSeed;
  const paintIndex = num(item?.paint_index);
  if (paintIndex != null && paintIndex > 0) out.paintIndex = paintIndex;
  const defIndex = num(item?.def_index);
  if (defIndex != null) out.defIndex = defIndex;
  const stickers = slimStickers(item?.stickers, false);
  if (stickers.length) out.stickers = stickers;
  const keychains = slimStickers(item?.keychains, true);
  if (keychains.length) out.keychains = keychains;
  return out;
}

const DETAIL_KEYS = ['floatValue', 'paintSeed', 'paintIndex', 'defIndex'];

// Fields the pending entry is missing, taken from the matched CSFloat trade.
function detailsFor(entry, trade) {
  const patch = {};
  for (const k of DETAIL_KEYS) {
    if (entry[k] == null && trade[k] != null) patch[k] = trade[k];
  }
  for (const k of ['stickers', 'keychains']) {
    if (!entry[k]?.length && trade[k]?.length) patch[k] = trade[k];
  }
  return patch;
}

async function fetchAllTrades(apiKey, steamId) {
  const out = [];
  for (const state of STATES) {
    for (let page = 0; page < MAX_PAGES; page++) {
      const trades = await fetchTradesPage(apiKey, state, page);
      for (const t of trades) {
        const slim = slimTrade(t, steamId);
        if (slim) out.push(slim);
      }
      if (trades.length < PAGE_LIMIT) break;
    }
  }
  return out;
}

// Returns the slim CSFloat trades for `steamId`, from cache when fresh.
// Never throws: a missing key or a CSFloat outage just yields [].
export async function loadCsfloatTrades(steamId) {
  if (!steamId) return [];

  const redis = getRedis();
  try {
    const cached = await redis.get(CACHE_KEY(steamId));
    if (cached) return typeof cached === 'string' ? JSON.parse(cached) : cached;
  } catch (err) {
    console.warn('[csfloat-trades] cache read failed:', err.message || err);
  }

  try {
    if (await redis.get(FAIL_KEY(steamId))) return [];
  } catch {
    // Treat as no recent failure.
  }

  // The server's CSFLOAT_API_KEY belongs to one person; it is only used for
  // that account, so other users never spend its CSFloat rate limit.
  const userKey = (await getCredentials(steamId, 'csfloat'))?.apiKey;
  const apiKey = userKey || ((await isEnvCsfloatOwner(steamId)) ? process.env.CSFLOAT_API_KEY : null);
  if (!apiKey) return [];

  try {
    const trades = await fetchAllTrades(apiKey, steamId);
    await redis.pipeline()
      .set(CACHE_KEY(steamId), trades, { ex: CACHE_TTL_S })
      .set(csfloatInfoKey(steamId), { at: Date.now(), count: trades.length }, { ex: INFO_TTL_S })
      .exec();
    return trades;
  } catch (err) {
    console.warn('[csfloat-trades] fetch failed:', err.message || err);
    if (userKey && (err.status === 401 || err.status === 403)) {
      await markConnectionError(steamId, 'csfloat', 'CSFloat stopped accepting this key. Connect again with a new one.');
    }
    try {
      await redis.set(FAIL_KEY(steamId), 1, {
        ex: err.status === 429 ? RATE_LIMITED_TTL_S : FAIL_TTL_S,
      });
    } catch {
      // Best effort.
    }
    return [];
  }
}

// Adds `csfloatPrice` (USD) to each pending item whose Steam trade offer was
// a CSFloat trade on the matching side, plus the float, paint seed, phase and
// stickers CSFloat knows when the entry doesn't have them yet. Returns a new
// array; the stored state is left untouched.
//
// One Steam offer can settle several CSFloat trades (bulk buys/sells), so
// within an offer we match on assetid first — stable for outgoing items — and
// fall back to market_hash_name, since incoming items get a new assetid once
// they land in the inventory. Each CSFloat trade is used at most once.
export function attachCsfloatPrices(pending, trades) {
  if (!Array.isArray(pending) || pending.length === 0 || trades.length === 0) return pending;

  const byOffer = new Map();
  for (const t of trades) {
    const key = `${t.side}:${t.offerId}`;
    if (!byOffer.has(key)) byOffer.set(key, []);
    byOffer.get(key).push(t);
  }

  // Two passes so an exact assetid match always wins over a name match that
  // an earlier pending item could otherwise have claimed.
  const used = new Set();
  const hits = new Array(pending.length).fill(null);
  const matchPass = (predicate) => {
    pending.forEach((p, i) => {
      if (hits[i] != null || !p?.tradeid) return;
      const candidates = byOffer.get(`${p.type}:${p.tradeid}`);
      const hit = candidates?.find((t) => !used.has(t.csfloatTradeId) && predicate(t, p));
      if (!hit) return;
      used.add(hit.csfloatTradeId);
      hits[i] = hit;
    });
  };
  matchPass((t, p) => t.assetId && t.assetId === String(p.assetid));
  matchPass((t, p) => t.marketHashName && t.marketHashName === p.marketHashName);

  return pending.map((p, i) => {
    const hit = hits[i];
    return hit ? { ...p, ...detailsFor(p, hit), csfloatPrice: hit.priceUsd } : p;
  });
}

// Incoming CSFloat buys with their item details, for filling in portfolio
// items that were added before the details were known (see
// src/utils/csfloatDetails.js). Only trades that have a float are listed.
export function boughtItemDetails(trades) {
  if (!Array.isArray(trades)) return [];
  return trades
    .filter((t) => t.side === 'incoming' && t.floatValue != null && t.marketHashName)
    .map((t) => ({
      offerId: t.offerId,
      name: t.marketHashName,
      price: t.priceUsd,
      ...(t.at ? { at: t.at } : {}),
      ...detailsFor({}, t),
    }));
}
