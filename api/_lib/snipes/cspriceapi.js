// CSPriceAPI catalogue (optional, needs CSPRICEAPI_KEY): the lowest listing
// of every item on up to 16 marketplaces in one call, refreshed by CSPriceAPI
// about every 5 minutes. Off without a key; Snipes then runs on the free
// sources as before.
//
// With a key it feeds two things:
// - Reference prices (reference.js): YouPin, Buff163 and CSFloat lowest asks
//   come from this catalogue instead of SteamDT / csgotrader.
// - Item deals on every other market (catalogDeals below): an item's lowest
//   ask on Skinport, Waxpeer, LIS-SKINS, ... when YouPin, Buff163 or CSFloat
//   pays enough more. These are "lowest listing" deals like the YouPin /
//   Buff163 ones, not single listings.
//
// The catalogue is large, so it is kept in the warm instance's memory only,
// never in Redis (Upstash bandwidth is the budget that runs out first).
// CSPRICEAPI_MARKETS (comma list of slugs below) narrows what is fetched, for
// plans that don't include every market.

import { fetchJson, needsPhase, normalizePhase, toMillis, toNumber } from './normalize.js';
import { getCnyPerUsd, getUsdPerEur } from './fx.js';
import { illiquidNameReason, isLiquidEnough } from './liquidity.js';

const API_URL = 'https://api.cspriceapi.com/v1/prices/latest';
const CACHE_MS = 4 * 60 * 1000;
// Well inside the scan lock's 25 s, so a slow answer can't outlive the lock.
const FETCH_TIMEOUT_MS = 15000;

// CSPriceAPI slug → our market id, and the currency its `price` is in.
// Our ids are what the page uses for labels, icons and filters.
export const CSPRICE_MARKETS = {
  youpin: { id: 'youpin', currency: 'CNY' },
  buff163: { id: 'buff163', currency: 'CNY' },
  csfloat: { id: 'csfloat', currency: 'USD' },
  c5game: { id: 'c5game', currency: 'CNY' },
  ecosteam: { id: 'ecosteam', currency: 'CNY' },
  skinport: { id: 'skinport', currency: 'EUR' },
  skinbaron: { id: 'skinbaron', currency: 'EUR' },
  lisskins: { id: 'lisskins', currency: 'USD' },
  dmarket: { id: 'dmarket', currency: 'USD' },
  shadowpay: { id: 'shadowpay', currency: 'USD' },
  waxpeer: { id: 'waxpeer', currency: 'USD' },
  csmoney: { id: 'csmoney', currency: 'USD' },
  whitemarket: { id: 'whitemarket', currency: 'USD' },
  tradeit: { id: 'tradeit', currency: 'USD' },
  'market-csgo': { id: 'marketcsgo', currency: 'USD' },
};
// Some answers spell it with an underscore.
const SLUG_ALIASES = { market_csgo: 'market-csgo' };

// Markets an item can be sold on (same as scan.js SELL_MARKETS).
const SELL_IDS = ['youpin', 'buff163', 'csfloat'];
// Catalogue deals kept per scan, best discount first, so they can't push the
// listing deals (CSFloat feed, DMarket) out of the 250-deal list.
export const MAX_CATALOG_DEALS = 120;

// Search pages, used when the row has no link of its own. Best effort: a
// wrong one only means the buy link opens the market's front page.
const SEARCH_URLS = {
  youpin: (n) => `https://youpin898.com/market/csgo?gameId=730&search=${n}`,
  buff163: (n) => `https://buff.163.com/market/csgo#tab=selling&page_num=1&search=${n}`,
  csfloat: (n) => `https://csfloat.com/search?market_hash_name=${n}`,
  c5game: (n) => `https://www.c5game.com/csgo?keyword=${n}`,
  ecosteam: (n) => `https://www.ecosteam.cn/goods/search?keyword=${n}`,
  skinport: (n) => `https://skinport.com/market?search=${n}`,
  skinbaron: (n) => `https://skinbaron.de/en/csgo?str=${n}`,
  lisskins: (n) => `https://lis-skins.com/market/csgo/?query=${n}`,
  dmarket: (n) => `https://dmarket.com/ingame-items/item-list/csgo-skins?title=${n}`,
  shadowpay: (n) => `https://shadowpay.com/csgo-items?search=${n}`,
  waxpeer: (n) => `https://waxpeer.com/?search=${n}`,
  csmoney: (n) => `https://cs.money/market/buy/?search=${n}`,
  whitemarket: (n) => `https://white.market/market?name=${n}`,
  tradeit: (n) => `https://tradeit.gg/csgo/store?search=${n}`,
  marketcsgo: (n) => `https://market.csgo.com/en/?search=${n}`,
};

export function hasCsPriceKey() {
  return Boolean(process.env.CSPRICEAPI_KEY?.trim());
}

// Slugs to fetch: CSPRICEAPI_MARKETS if set, else all of them.
export function catalogSlugs() {
  const raw = process.env.CSPRICEAPI_MARKETS;
  const all = Object.keys(CSPRICE_MARKETS);
  if (!raw) return all;
  const wanted = raw.split(',').map((s) => s.trim().toLowerCase()).filter((s) => all.includes(s));
  return wanted.length ? wanted : all;
}

let cache = { at: 0, catalog: null, promise: null };

// → { at, items: Map(name → { [marketId]: rows[] }) }, rows still in the
// market's own currency. Cached CACHE_MS per warm instance; concurrent
// callers share one request.
export async function loadCatalog() {
  if (cache.catalog && Date.now() - cache.at < CACHE_MS) return cache.catalog;
  if (cache.promise) return cache.promise;
  cache.promise = (async () => {
    const url = `${API_URL}?markets=${catalogSlugs().join(',')}`;
    const json = await fetchJson(url, { headers: { 'x-api-key': process.env.CSPRICEAPI_KEY.trim() } }, FETCH_TIMEOUT_MS);
    const items = parseCatalog(json);
    const catalog = { at: Date.now(), items, csfloatCents: await csfloatInCents(items) };
    if (!catalog.items.size) {
      throw new Error(`CSPriceAPI answered but no price could be read. Keys: ${Object.keys(json || {}).join(',')}`);
    }
    cache = { at: catalog.at, catalog, promise: null };
    return catalog;
  })();
  try {
    return await cache.promise;
  } finally {
    cache.promise = null;
  }
}

// Accepts the documented `{ items: { [name]: { market_hash_name, [slug]: row } } }`
// (Dopplers are separate names with the phase appended, "... (Ruby)") and,
// defensively, arrays per market or a flat list of rows that each name their
// item and market.
export function parseCatalog(json) {
  const items = new Map();
  const add = (name, slug, rows) => {
    const market = CSPRICE_MARKETS[SLUG_ALIASES[slug] || slug]?.id;
    if (!name || !market) return;
    const entry = items.get(name) || {};
    entry[market] = [...(entry[market] || []), ...[].concat(rows || []).filter(Boolean)];
    items.set(name, entry);
  };
  const body = json?.items ?? json?.data ?? json;
  if (Array.isArray(body)) {
    for (const row of body) add(row?.market_hash_name || row?.name, row?.market, row);
  } else if (body && typeof body === 'object') {
    for (const [name, markets] of Object.entries(body)) {
      if (!markets || typeof markets !== 'object') continue;
      for (const [slug, rows] of Object.entries(markets)) add(name, slug, rows);
    }
  }
  return items;
}

// Exchange rates for the currencies the catalogue uses, as "USD per unit".
// csfloat: CSPriceAPI's spec says CSFloat prices are cents, other parts of
// its docs show dollars, so the catalogue decides (csfloatInCents).
export async function usdRates(catalog = {}) {
  const [cnyPerUsd, usdPerEur] = await Promise.all([getCnyPerUsd(), getUsdPerEur()]);
  return { USD: 1, CNY: 1 / cnyPerUsd, EUR: usdPerEur, csfloat: catalog.csfloatCents ? 0.01 : 1 };
}

// True when CSFloat prices look like cents: across items priced on both,
// CSFloat's number is typically ~100x Buff163's price in USD.
export async function csfloatInCents(items) {
  const usdPerCny = 1 / (await getCnyPerUsd());
  const ratios = [];
  for (const entry of items.values()) {
    const cs = toNumber(entry.csfloat?.[0]?.price);
    const buff = toNumber(entry.buff163?.[0]?.price);
    if (cs && buff) ratios.push(cs / (buff * usdPerCny));
    if (ratios.length >= 200) break;
  }
  if (!ratios.length) return false;
  ratios.sort((a, b) => a - b);
  return ratios[Math.floor(ratios.length / 2)] > 20;
}

// The row for this phase (Dopplers need one; others take the phase-less row).
// Rows of an entry looked up by its phased name hold that phase only.
function pickRow(rows, name, phase) {
  if (!rows?.length) return null;
  if (!needsPhase(name)) return rows.find((r) => !normalizePhase(r.phase)) || rows[0];
  if (!phase) return null;
  return rows.find((r) => normalizePhase(r.phase) === phase) || rows.find((r) => !normalizePhase(r.phase)) || null;
}

// The catalogue entry for an item: Dopplers are listed as "<name> (<phase>)".
function entryFor(catalog, name, phase) {
  if (needsPhase(name)) return (phase && catalog.get(`${name} (${phase})`)) || catalog.get(name) || {};
  return catalog.get(name) || {};
}

// A row as a reference price (same shape as reference.js buildRef), or null.
export function catalogRef(market, rows, name, phase, rates) {
  const row = pickRow(rows, name, phase);
  if (!row) return null;
  const currency = Object.values(CSPRICE_MARKETS).find((m) => m.id === market)?.currency || 'USD';
  const rate = (rates[currency] || 1) * (market === 'csfloat' ? rates.csfloat ?? 1 : 1);
  const usd = (v) => (toNumber(v) ? toNumber(v) * rate : null);
  // YouPin rows have carried their CNY price as price_rmb.
  const ask = toNumber(row.price_usd) || usd(row.price ?? row.price_rmb);
  if (!ask) return null;
  const avg7d = usd(row.avg_7d);
  const priceUsd = avg7d ? Math.min(ask, avg7d) : ask;
  return {
    priceUsd: round2(priceUsd),
    askUsd: round2(ask),
    avg7dUsd: avg7d ? round2(avg7d) : null,
    bidUsd: null,
    count: toNumber(row.count),
    liquidity: toNumber(row.liquidity),
    change7d: toNumber(row.change_7d),
    updatedAt: toMillis(row.updated_at),
    url: [row.item_page_url, row.url].find((u) => typeof u === 'string' && /^https:\/\//.test(u)) || null,
  };
}

// YouPin / Buff163 / CSFloat refs of an entry, without the link (it is only
// needed for buy links and would bloat every stored deal).
function sellRefs(entry, name, phase, rates) {
  return Object.fromEntries(SELL_IDS.map((m) => {
    const ref = catalogRef(m, entry[m], name, phase, rates);
    if (!ref) return [m, null];
    const rest = { ...ref };
    delete rest.url;
    return [m, rest];
  }));
}

// Reference prices for listings: Map(itemKey → { youpin, buff163, csfloat }).
export async function catalogRefs(items) {
  const loaded = await loadCatalog();
  const catalog = loaded.items;
  const rates = await usdRates(loaded);
  const out = new Map();
  for (const { name, phase, key } of items) {
    const entry = entryFor(catalog, name, phase);
    out.set(key, sellRefs(entry, name, phase, rates));
  }
  return out;
}

// Item deals across the whole catalogue: for every liquid item, each market
// whose lowest ask is at least minDiscount under the best sell price on
// another market. Returns { deals, checkedIds, count }.
export async function catalogDeals({ now, minDiscount, minPriceUsd }) {
  const loaded = await loadCatalog();
  const catalog = loaded.items;
  const rates = await usdRates(loaded);
  const found = [];
  const checkedIds = [];
  for (const [name, entry] of catalog) {
    // Dopplers: one row per phase would need phase-aware buy links; skipped
    // like the other item deals.
    if (needsPhase(name) || illiquidNameReason(name)) continue;
    const refs = sellRefs(entry, name, null, rates);
    if (!isLiquidEnough(refs)) continue;
    for (const market of Object.keys(entry)) {
      const ref = catalogRef(market, entry[market], name, null, rates);
      const ask = ref?.askUsd;
      if (!ask || ask < minPriceUsd) continue;
      const id = `${market}:${name}`;
      checkedIds.push(id);
      const sell = Math.max(0, ...SELL_IDS.filter((m) => m !== market).map((m) => refs[m]?.priceUsd || 0));
      if (!sell || ask > sell * (1 - minDiscount)) continue;
      found.push({
        deal: {
          id,
          market,
          listingId: null,
          name,
          phase: null,
          priceUsd: ask,
          float: null,
          paintSeed: null,
          stickers: [],
          stickerValueUsd: 0,
          tradeLocked: false,
          image: null,
          url: ref.url || SEARCH_URLS[market]?.(encodeURIComponent(name)) || null,
          listedAt: null,
          marketInfo: { count: ref.count },
          itemLevel: true,
          source: 'cspriceapi',
          refs,
          seenAt: now,
        },
        ratio: sell / ask,
      });
    }
  }
  const deals = found
    .sort((a, b) => b.ratio - a.ratio)
    .slice(0, MAX_CATALOG_DEALS)
    .map((f) => f.deal);
  return { deals, checkedIds, count: catalog.size };
}

const round2 = (n) => Math.round(n * 100) / 100;
