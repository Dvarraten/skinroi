// Reference prices (what an item realistically sells for on YouPin / Buff163).
//
// Provider 1 — CSPriceAPI (needs CSPRICEAPI_KEY): YouPin + Buff163 lowest ask,
//   7d average, listing count and a liquidity score, refreshed ~every 5 min.
//   We POST only the names we just saw (max 100 per call) and cache each name
//   in Redis for REF_TTL_S so repeated scans don't burn quota.
// Provider 2 — SteamDT open platform (needs STEAMDT_API_KEY, free for any
//   SteamDT user): YouPin + Buff163 lowest ask, buy order and listing count.
//   The batch endpoint takes 100 names and allows one call a minute, so each
//   name is cached 24 h (refreshed after 30 min when the gate allows) and names it can't cover yet
//   (and Dopplers, which SteamDT doesn't split by phase) use csgotrader.
//   Prices are CNY.
// Provider 3 — csgotrader.app (free fallback, Buff163 only): one big JSON with
//   lowest ask + highest buy order per item. No listing counts, so liquidity
//   is approximated by the buy-order/ask ratio. Prices are USD.

import { fetchJson, normalizePhase, needsPhase, toNumber, toMillis } from './normalize.js';
import { getCnyPerUsd } from './fx.js';

const CSPRICEAPI_URL = 'https://api.cspriceapi.com/v1/prices/latest?markets=youpin,buff163';
const CSGOTRADER_BUFF_URL = 'https://prices.csgotrader.app/latest/buff163.json';
const STEAMDT_BATCH_URL = 'https://open.steamdt.com/open/cs2/v1/price/batch';
// A SteamDT row counts as fresh for 30 min. Older rows are kept 24 h and
// still used, so Snipes always has a price to compare with, and are fetched
// again (after names with no row at all) whenever the batch gate is free.
const STEAMDT_FRESH_MS = 30 * 60 * 1000;
const STEAMDT_KEEP_S = 24 * 60 * 60;
// Names SteamDT has no price for on either market: asked again after 6 h.
const STEAMDT_EMPTY_TTL_S = 6 * 60 * 60;
const STEAMDT_GATE_KEY = 'skinroi:snipes:steamdt:gate';
const STEAMDT_STRIKES_KEY = 'skinroi:snipes:steamdt:strikes';
// SteamDT allows one batch call a minute. 75 s leaves room for a slow call
// and clock skew, so two calls never land inside the same minute.
const STEAMDT_GAP_S = 75;
// After "limit reached" / "quota" answers: 5 min, 10, 20, 40, then 60 at most.
const STEAMDT_PAUSE_MIN_S = 5 * 60;
const STEAMDT_PAUSE_MAX_S = 60 * 60;
// When SteamDT can't be reached at all (DNS, refused, timeout): one retry
// after a short wait, then the next try after 5 min.
const STEAMDT_RETRY_MS = 2000;
const STEAMDT_NETWORK_PAUSE_S = 5 * 60;
// SteamDT's batch also lists the Steam Community Market. Snipes shows it as
// a comparison (Steam funds can't be cashed out); YouPin/Buff163 stay the
// reference markets.
const STEAMDT_PLATFORMS = { YOUPIN: 'youpin', BUFF: 'buff163', STEAM: 'steam' };
const REF_TTL_S = 5 * 60;
const CSGOTRADER_TTL_MS = 30 * 60 * 1000;
const BATCH = 100;

const refCacheKey = (name) => `skinroi:snipes:ref:${name}`;
export const steamDtCacheKey = (name) => `skinroi:snipes:sdt:${name}`;

export function referenceProvider() {
  if (process.env.CSPRICEAPI_KEY) return 'cspriceapi';
  if (process.env.STEAMDT_API_KEY) return 'steamdt';
  return 'csgotrader';
}

// items: [{ name, phase }] → Map(itemKey → { youpin, buff163 }). A provider
// that partly failed but still has prices sets `warning` on the map.
export async function getReferencePrices(redis, items) {
  const provider = referenceProvider();
  if (provider === 'cspriceapi') return fromCsPriceApi(redis, items);
  if (provider === 'steamdt') return fromSteamDt(redis, items);
  return fromCsgoTrader(items);
}

// ── CSPriceAPI ─────────────────────────────────────────────────────────────

async function fromCsPriceApi(redis, items) {
  const names = [...new Set(items.map((i) => i.name))];
  const raw = new Map();

  const cached = names.length ? await redis.mget(...names.map(refCacheKey)) : [];
  const missing = [];
  names.forEach((name, i) => {
    if (cached[i]) raw.set(name, cached[i]);
    else missing.push(name);
  });

  for (let i = 0; i < missing.length; i += BATCH) {
    const chunk = missing.slice(i, i + BATCH);
    let data = { items: {} };
    try {
      data = await fetchJson(CSPRICEAPI_URL, {
        method: 'POST',
        headers: { 'x-api-key': process.env.CSPRICEAPI_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: chunk }),
      });
    } catch (e) {
      // 404 = none of the names matched; anything else is a real failure.
      if (e.status !== 404) throw e;
    }
    const pipe = redis.pipeline();
    for (const name of chunk) {
      const entry = data?.items?.[name] || {};
      // A market can come back as one row or one row per Doppler phase.
      const stored = {
        youpin: [].concat(entry.youpin || []),
        buff163: [].concat(entry.buff163 || []),
      };
      raw.set(name, stored);
      pipe.set(refCacheKey(name), stored, { ex: REF_TTL_S });
    }
    if (chunk.length) await pipe.exec();
  }

  const cnyPerUsd = await getCnyPerUsd();
  const out = new Map();
  for (const { name, phase, key } of items) {
    const entry = raw.get(name) || {};
    out.set(key, {
      youpin: pickCsPriceRow(entry.youpin, name, phase, 'price_rmb', cnyPerUsd),
      buff163: pickCsPriceRow(entry.buff163, name, phase, 'price', cnyPerUsd),
    });
  }
  return out;
}

function pickCsPriceRow(rows = [], name, phase, priceField, cnyPerUsd) {
  const wantPhase = needsPhase(name) ? phase : null;
  if (needsPhase(name) && !wantPhase) return null;
  const row = rows.find((r) => (normalizePhase(r.phase) || null) === wantPhase);
  if (!row) return null;
  const ask = toNumber(row[priceField]);
  if (!ask) return null;
  const avg7d = toNumber(row.avg_7d);
  return buildRef({
    askUsd: ask / cnyPerUsd,
    avg7dUsd: avg7d ? avg7d / cnyPerUsd : null,
    count: toNumber(row.count),
    liquidity: toNumber(row.liquidity),
    change7d: toNumber(row.change_7d),
    updatedAt: toMillis(row.updated_at),
  });
}

// ── SteamDT ────────────────────────────────────────────────────────────────

async function fromSteamDt(redis, items) {
  const names = [...new Set(items.filter((i) => !needsPhase(i.name)).map((i) => i.name))];
  let { raw, warning } = await loadSteamDtRows(redis, names);

  // Buff163 from csgotrader for anything SteamDT hasn't covered.
  let fallback = new Map();
  if (items.some((i) => !raw.get(i.name)?.buff163)) {
    try {
      fallback = await fromCsgoTrader(items);
    } catch (e) {
      warning = warning || `csgotrader: ${e.message}`;
    }
  }

  const cnyPerUsd = await getCnyPerUsd();
  const out = new Map();
  for (const { name, key } of items) {
    const entry = needsPhase(name) ? null : raw.get(name);
    out.set(key, {
      youpin: steamDtRef(entry?.youpin, entry?.at, cnyPerUsd),
      buff163: steamDtRef(entry?.buff163, entry?.at, cnyPerUsd) || fallback.get(key)?.buff163 || null,
      steam: steamDtRef(entry?.steam, entry?.at, cnyPerUsd),
    });
  }
  if (warning) out.warning = warning;
  return out;
}

// Raw SteamDT rows for names: Map(name → { youpin, buff163, steam, at }) with CNY
// prices, from the Redis cache (fresh for 30 min, kept 24 h), plus one batch
// call when the shared one-call-a-minute gate is free: names with no row
// first, then the oldest stale rows. Also used by Home's sell prices
// (_lib/sell-prices.js), which hides rows by their age. `calls` ({ left, count })
// limits how many batch calls one account sets off. Returns { raw, warning }.
export async function loadSteamDtRows(redis, names, now = Date.now(), calls = null) {
  const raw = new Map();
  if (!process.env.STEAMDT_API_KEY) return { raw, warning: 'STEAMDT_API_KEY is not set' };
  const cached = names.length ? await redis.mget(...names.map(steamDtCacheKey)) : [];
  const missing = [];
  const stale = [];
  names.forEach((name, i) => {
    const entry = cached[i];
    if (!entry) return missing.push(name);
    raw.set(name, entry);
    const empty = !entry.youpin && !entry.buff163;
    if (!empty && !(now - (entry.at || 0) < STEAMDT_FRESH_MS)) stale.push(name);
  });
  stale.sort((a, b) => (raw.get(a).at || 0) - (raw.get(b).at || 0));
  const due = [...missing, ...stale].slice(0, BATCH);

  let warning = null;
  // One batch call per STEAMDT_GAP_S across all scans and extension pushes. A
  // failure is kept on the gate key so scans in between keep showing it; a
  // rate-limit answer keeps the gate shut for a growing pause.
  const mayCall = due.length && (!calls || calls.left());
  const gotGate = mayCall && (await redis.set(STEAMDT_GATE_KEY, { at: Date.now() }, { nx: true, ex: STEAMDT_GAP_S }));
  if (missing.length && !gotGate) warning = (await redis.get(STEAMDT_GATE_KEY))?.error || null;
  if (gotGate) {
    calls?.count();
    try {
      const fetched = await fetchSteamDtBatch(due);
      const pipe = redis.pipeline();
      for (const [name, entry] of fetched) {
        const empty = !entry.youpin && !entry.buff163;
        // SteamDT left out a name it priced before: keep the older row.
        if (empty && raw.get(name) && (raw.get(name).youpin || raw.get(name).buff163)) continue;
        raw.set(name, entry);
        pipe.set(steamDtCacheKey(name), entry, { ex: empty ? STEAMDT_EMPTY_TTL_S : STEAMDT_KEEP_S });
      }
      pipe.del(STEAMDT_STRIKES_KEY);
      await pipe.exec();
    } catch (e) {
      console.warn('[snipes] SteamDT failed:', e.message);
      let pause = e.network ? STEAMDT_NETWORK_PAUSE_S : STEAMDT_GAP_S;
      if (e.rateLimited) {
        const strikes = (Number(await redis.get(STEAMDT_STRIKES_KEY)) || 0) + 1;
        await redis.set(STEAMDT_STRIKES_KEY, strikes, { ex: 6 * 60 * 60 });
        pause = steamDtPauseS(strikes);
      }
      warning = `SteamDT: ${e.message}${pause > STEAMDT_GAP_S ? `, paused ${Math.round(pause / 60)} min` : ''}`;
      await redis.set(STEAMDT_GATE_KEY, { at: Date.now(), error: warning }, { ex: pause });
    }
  }
  return { raw, warning };
}

// The pause after the n-th rate-limit answer in a row, in seconds.
export function steamDtPauseS(strikes) {
  return Math.min(STEAMDT_PAUSE_MIN_S * 2 ** Math.max(0, strikes - 1), STEAMDT_PAUSE_MAX_S);
}

// True for SteamDT's "too many requests" answers: 当前接口请求已达到上限
// ("this endpoint's request limit is reached"), 配额 (quota), 频繁 (too often).
export function isSteamDtRateLimit(reason) {
  return /上限|配额|频繁|限流/.test(String(reason || ''));
}

// → Map(name → { youpin, buff163, steam, at }) with raw CNY rows. Names SteamDT
// doesn't know get empty entries so they aren't asked for again right away.
async function fetchSteamDtBatch(names) {
  const call = () => fetchJson(STEAMDT_BATCH_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.STEAMDT_API_KEY.trim()}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ marketHashNames: names }),
  }, 20000);
  // A failed connection never reached SteamDT, so one retry doesn't count
  // against its one-call-a-minute limit. A timeout may have, and is slow.
  const json = await call()
    .catch(async (e) => {
      if (!e.network || e.timeout) throw e;
      await new Promise((r) => setTimeout(r, STEAMDT_RETRY_MS));
      return call();
    })
    .catch((e) => {
      if (e.status === 429) e.rateLimited = true;
      throw e;
    });
  if (json?.success === false || !Array.isArray(json?.data)) {
    const reason = String(json?.errorMsg || json?.errorCodeStr || json?.errorCode || '');
    if (reason.includes('凭证')) throw new Error(`key rejected, check STEAMDT_API_KEY (${reason})`);
    if (isSteamDtRateLimit(reason)) {
      const err = new Error(`request limit reached (${reason})`);
      err.rateLimited = true;
      throw err;
    }
    throw new Error(reason || `unexpected answer, keys: ${Object.keys(json || {}).join(',')}`);
  }

  const at = Date.now();
  const out = new Map(names.map((n) => [n, { youpin: null, buff163: null, steam: null, at }]));
  for (const item of json.data) {
    const entry = out.get(item?.marketHashName);
    if (!entry) continue;
    for (const p of item.dataList || []) {
      const market = STEAMDT_PLATFORMS[String(p?.platform || '').toUpperCase()];
      const sell = toNumber(p?.sellPrice);
      if (!market || !sell) continue;
      entry[market] = {
        sell,
        sellCount: toNumber(p.sellCount),
        bid: toNumber(p.biddingPrice),
        bidCount: toNumber(p.biddingCount),
      };
    }
  }
  return out;
}

function steamDtRef(row, at, cnyPerUsd) {
  if (!row) return null;
  return {
    ...buildRef({
      askUsd: row.sell / cnyPerUsd,
      bidUsd: row.bid ? row.bid / cnyPerUsd : null,
      count: row.sellCount,
      updatedAt: at,
    }),
    bidCount: row.bidCount ?? null,
  };
}

// ── csgotrader.app (free Buff163 fallback) ─────────────────────────────────

let csgotraderCache = { data: null, at: 0 };

async function loadCsgoTrader() {
  if (csgotraderCache.data && Date.now() - csgotraderCache.at < CSGOTRADER_TTL_MS) {
    return csgotraderCache;
  }
  const data = await fetchJson(CSGOTRADER_BUFF_URL, {}, 20000);
  csgotraderCache = { data, at: Date.now() };
  return csgotraderCache;
}

async function fromCsgoTrader(items) {
  const { data, at } = await loadCsgoTrader();
  const out = new Map();
  for (const { name, phase, key } of items) {
    const entry = data?.[name];
    let ask = entry?.starting_at?.price;
    let bid = entry?.highest_order?.price;
    if (needsPhase(name)) {
      ask = phase ? entry?.starting_at?.doppler?.[phase] : null;
      bid = phase ? entry?.highest_order?.doppler?.[phase] : null;
    }
    ask = toNumber(ask);
    out.set(key, {
      youpin: null,
      buff163: ask ? buildRef({ askUsd: ask, bidUsd: toNumber(bid), updatedAt: at }) : null,
    });
  }
  return out;
}

// { [name]: lowest Buff163 ask in USD, or null }. Dopplers are null: their price
// depends on the phase.
export async function csgoTraderAsks(names) {
  const refs = await fromCsgoTrader(names.map((name) => ({ name, phase: null, key: name })));
  return Object.fromEntries(names.map((name) => [name, refs.get(name)?.buff163?.askUsd ?? null]));
}

// ── shared ─────────────────────────────────────────────────────────────────

// priceUsd is the number deals are measured against. When the 7-day average
// is lower than the current ask we use that instead, so a temporary spike in
// the lowest listing doesn't make every listing look like a snipe.
function buildRef({ askUsd, avg7dUsd = null, bidUsd = null, count = null, liquidity = null, change7d = null, updatedAt = null }) {
  const priceUsd = avg7dUsd ? Math.min(askUsd, avg7dUsd) : askUsd;
  return {
    priceUsd: round2(priceUsd),
    askUsd: round2(askUsd),
    avg7dUsd: avg7dUsd ? round2(avg7dUsd) : null,
    bidUsd: bidUsd ? round2(bidUsd) : null,
    count,
    liquidity,
    change7d,
    updatedAt,
  };
}

const round2 = (n) => Math.round(n * 100) / 100;
