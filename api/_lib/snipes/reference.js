// Reference prices (what an item realistically sells for on YouPin / Buff163).
//
// Provider 1 — CSPriceAPI (needs CSPRICEAPI_KEY, paid or a 2-day test key):
//   YouPin, Buff163 and CSFloat lowest ask, 7d average and listing count from
//   the whole-catalogue call in cspriceapi.js, refreshed ~every 5 min.
// Provider 2 — SteamDT open platform (needs STEAMDT_API_KEY, free for any
//   SteamDT user): YouPin + Buff163 lowest ask, buy order and listing count.
//   The batch endpoint takes 100 names and allows one call a minute, so each
//   name is cached in Redis for STEAMDT_TTL_S and names it can't cover yet
//   (and Dopplers, which SteamDT doesn't split by phase) use csgotrader.
//   Prices are CNY.
// Provider 3 — csgotrader.app (free fallback, Buff163 only): one big JSON with
//   lowest ask + highest buy order per item. No listing counts, so liquidity
//   is approximated by the buy-order/ask ratio. Prices are USD.

import { fetchJson, needsPhase, toNumber } from './normalize.js';
import { getCnyPerUsd } from './fx.js';
import { catalogRefs, hasCsPriceKey } from './cspriceapi.js';

const CSGOTRADER_BUFF_URL = 'https://prices.csgotrader.app/latest/buff163.json';
const STEAMDT_BATCH_URL = 'https://open.steamdt.com/open/cs2/v1/price/batch';
const STEAMDT_TTL_S = 30 * 60;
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
const STEAMDT_PLATFORMS = { YOUPIN: 'youpin', BUFF: 'buff163' };
const CSGOTRADER_TTL_MS = 30 * 60 * 1000;
const BATCH = 100;

const steamDtCacheKey = (name) => `skinroi:snipes:sdt:${name}`;

export function referenceProvider() {
  if (hasCsPriceKey()) return 'cspriceapi';
  if (process.env.STEAMDT_API_KEY) return 'steamdt';
  return 'csgotrader';
}

// items: [{ name, phase }] → Map(itemKey → { youpin, buff163 }, plus csfloat
// with CSPriceAPI). A provider
// that partly failed but still has prices sets `warning` on the map.
export async function getReferencePrices(redis, items) {
  const provider = referenceProvider();
  if (provider === 'cspriceapi') return fromCsPriceApi(items);
  if (provider === 'steamdt') return fromSteamDt(redis, items);
  return fromCsgoTrader(items);
}

// ── CSPriceAPI ─────────────────────────────────────────────────────────────

// YouPin, Buff163 and CSFloat lowest asks from the catalogue the scan already
// holds in memory (cspriceapi.js): no extra call and nothing stored in Redis.
async function fromCsPriceApi(items) {
  return catalogRefs(items);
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
    });
  }
  if (warning) out.warning = warning;
  return out;
}

// Raw SteamDT rows for names: Map(name → { youpin, buff163, at }) with CNY
// prices, from the 30 min Redis cache, plus one batch call for missing names
// when the shared one-call-a-minute gate is free. Also used by Home's sell
// prices (_lib/sell-prices.js). Returns { raw, warning }.
export async function loadSteamDtRows(redis, names) {
  const raw = new Map();
  if (!process.env.STEAMDT_API_KEY) return { raw, warning: 'STEAMDT_API_KEY is not set' };
  const cached = names.length ? await redis.mget(...names.map(steamDtCacheKey)) : [];
  const missing = [];
  names.forEach((name, i) => {
    if (cached[i]) raw.set(name, cached[i]);
    else missing.push(name);
  });

  let warning = null;
  // One batch call per STEAMDT_GAP_S across all scans and extension pushes. A
  // failure is kept on the gate key so scans in between keep showing it; a
  // rate-limit answer keeps the gate shut for a growing pause.
  const gotGate = missing.length && (await redis.set(STEAMDT_GATE_KEY, { at: Date.now() }, { nx: true, ex: STEAMDT_GAP_S }));
  if (missing.length && !gotGate) warning = (await redis.get(STEAMDT_GATE_KEY))?.error || null;
  if (gotGate) {
    try {
      const fetched = await fetchSteamDtBatch(missing.slice(0, BATCH));
      const pipe = redis.pipeline();
      for (const [name, entry] of fetched) {
        raw.set(name, entry);
        const empty = !entry.youpin && !entry.buff163;
        pipe.set(steamDtCacheKey(name), entry, { ex: empty ? STEAMDT_EMPTY_TTL_S : STEAMDT_TTL_S });
      }
      pipe.del(STEAMDT_STRIKES_KEY);
      await pipe.exec();
    } catch (e) {
      console.warn('[snipes] SteamDT failed:', e.message);
      let pause = STEAMDT_GAP_S;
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

// → Map(name → { youpin, buff163, at }) with raw CNY rows. Names SteamDT
// doesn't know get empty entries so they aren't asked for again right away.
async function fetchSteamDtBatch(names) {
  const json = await fetchJson(STEAMDT_BATCH_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.STEAMDT_API_KEY.trim()}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ marketHashNames: names }),
  }, 20000).catch((e) => {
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
  const out = new Map(names.map((n) => [n, { youpin: null, buff163: null, at }]));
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
