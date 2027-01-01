// Snipes math + filtering. The server sends every listing (and every YouPin /
// Buff163 lowest ask) it found under what some other market pays; this picks
// the best market to sell on after fees and checks the item will sell again.
import { getPlatformFee } from "./platformFees.js";
import { matchesItem } from "./itemSearch.js";
import { liquidityParts, liquidityScore } from "../shared/liquidity.js";
import { SNIPE_BUY_IDS, SNIPE_SELL_IDS } from "../shared/csmMarkets.js";

// Sources the scanner reads listings from (shown in the scan status).
export const SNIPE_MARKETS = ["csfloat", "dmarket"];
// Markets with prices from CSMarketAPI (api/_lib/snipes/catalogue.js), added in filter
// version 6 and 7.
const ADDED_V6 = ["skinport", "marketcsgo", "waxpeer", "whitemarket"];
const ADDED_V7 = SNIPE_BUY_IDS.filter((m) => !["csfloat", "dmarket", "youpin", "buff163", ...ADDED_V6].includes(m));
export const CSMARKET_MARKETS = [...ADDED_V6, ...ADDED_V7];
// Where a deal can be bought / sold. YouPin, Buff163 and the CSMarketAPI
// markets' buys are the item's lowest ask there, not a specific listing.
export const BUY_MARKETS = ["csfloat", "dmarket", "youpin", "buff163", ...CSMARKET_MARKETS];
// Steam is a sell market only for comparison: every deal carries its Steam
// Market price (refs.steam), but the server never makes a deal from it, and
// it is off by default because Steam funds can't be cashed out.
export const SELL_MARKETS = [...SNIPE_SELL_IDS, "steam"];

export const DEFAULT_SNIPE_FILTERS = {
  version: 8,
  // Every market: most deals can be an item's lowest YouPin / Buff163 ask, so
  // leaving those out could open the page on an empty list.
  buyMarkets: BUY_MARKETS,
  sellMarkets: ["youpin", "buff163"],
  minRoi: 2,                  // %
  minProfit: 0,               // display currency
  minPrice: "",               // display currency, "" = no limit
  maxPrice: "",
  minLiquidity: 40,           // 0–100 item score (Pricempire's steps)
  hideUnknownLiquidity: true,
  hideVolatile: true,
  maxChange7d: 15,            // % price move over 7 days counted as volatile
  hideStatTrak: false,
  hideSouvenir: true,
  hideTradeLocked: false,
  hideStickered: false,
  maxAgeMin: 1440,
  // CSMarketAPI reads the markets about every 2 h and the sweep fetches that after it, so
  // at 2 h most deals came and went with each reading. Same as the server's SELL_MAX_AGE_MS.
  maxRefAgeMin: 240,
  search: "",
  sortBy: "roi",
};

// The demo has no saved filters. It sells on the three markets most people know:
// a small market's higher ask makes a big profit on paper that few would believe.
export const DEMO_SNIPE_FILTERS = {
  ...DEFAULT_SNIPE_FILTERS,
  sellMarkets: ["youpin", "buff163", "csfloat"],
};

// Older saved filters. Version 1 (before buy/sell markets) maps the old
// "markets" to buy markets and drops the old liquidity fields. Version 3
// had an "Extra buy cost" that is gone from the page. Version 5 brought new
// defaults for min ROI, min profit, min liquidity and listing age, which
// replace what was saved. Version 6 added the CSMarketAPI markets, which are
// switched on as buy markets for everyone; version 7 the rest of them. Version 8
// lets prices be up to 4 h old; the earlier defaults (1 h, then 2 h) hid most deals.
const RESET_IN_V5 = ["minRoi", "minProfit", "minLiquidity", "maxAgeMin"];

export function migrateFilters(saved) {
  if (!saved || saved.version === DEFAULT_SNIPE_FILTERS.version) return saved;
  let next = saved;
  if (!(saved.version >= 5)) {
    const { markets, reference, minListings, minBidAsk, buyFee, ...rest } = saved;
    next = {
      ...rest,
      ...(Array.isArray(markets) && markets.length ? { buyMarkets: markets } : {}),
      ...Object.fromEntries(RESET_IN_V5.map((k) => [k, DEFAULT_SNIPE_FILTERS[k]])),
    };
  }
  const buy = Array.isArray(next.buyMarkets) ? next.buyMarkets : DEFAULT_SNIPE_FILTERS.buyMarkets;
  const added = saved.version >= 7 ? [] : saved.version === 6 ? ADDED_V7 : CSMARKET_MARKETS;
  return {
    ...next,
    buyMarkets: [...new Set([...buy, ...added])],
    ...([60, 120].includes(next.maxRefAgeMin) ? { maxRefAgeMin: DEFAULT_SNIPE_FILTERS.maxRefAgeMin } : {}),
    version: DEFAULT_SNIPE_FILTERS.version,
  };
}

// What the user last chose on Snipes, on this browser. Home's best snipes follow it.
export const SNIPE_FILTERS_KEY = "skinroi-snipes-filters";
export const SNIPE_CURRENCY_KEY = "skinroi-snipes-currency";
export function loadSnipeFilters() {
  try {
    const saved = migrateFilters(JSON.parse(localStorage.getItem(SNIPE_FILTERS_KEY) || "null"));
    return saved ? { ...DEFAULT_SNIPE_FILTERS, ...saved } : DEFAULT_SNIPE_FILTERS;
  } catch {
    return DEFAULT_SNIPE_FILTERS;
  }
}
export function snipeCurrency() {
  try { return localStorage.getItem(SNIPE_CURRENCY_KEY) || "USD"; } catch { return "USD"; }
}

// The 0–100 liquidity score is shared with the server prefilter.
export { liquidityParts, liquidityScore };

function sellOption(market, ref, cost, liquidity) {
  const netSell = ref.priceUsd * (1 - getPlatformFee(market, undefined, ref.priceUsd));
  return {
    refMarket: market,
    ref,
    netSellUsd: netSell,
    profitUsd: netSell - cost,
    liquidity,
  };
}

// One liquidity score per item (Pricempire's formula), shown with its inputs.
function itemLiquidity(refs) {
  const parts = liquidityParts(refs);
  return {
    score: parts?.score ?? null,
    points: parts?.points ?? null,
    listings: parts?.listings ?? null,
    bidAsk: parts?.gap ?? null,
    steam30d: parts?.steam30d ?? null,
    override: parts?.override ?? false,
  };
}

const liquidEnough = (o, f) =>
  o.liquidity.score == null ? !f.hideUnknownLiquidity : o.liquidity.score >= f.minLiquidity;

// Adds ref, profit, roi and liquidity for the best market to sell on: the
// highest net price among the chosen sell markets, from a price that is new
// enough if there is one. Liquidity is one score for the item, which the
// liquidity filter then checks.
export function evaluateDeal(deal, filters, { now = Date.now() } = {}) {
  const cost = deal.priceUsd;
  const liquidity = itemLiquidity(deal.refs);
  const options = (filters.sellMarkets || [])
    // Buying an item's lowest ask and selling it on the same market is no deal.
    .filter((m) => deal.refs?.[m]?.priceUsd && !(deal.itemLevel && m === deal.market))
    .map((m) => sellOption(m, deal.refs[m], cost, liquidity));
  if (!options.length) return { ...deal, ref: null };
  const byNet = (a, b) => b.netSellUsd - a.netSellUsd;
  options.sort(byNet);
  const best = options.find((o) => !tooOld(o.ref, filters, now)) || options[0];
  return { ...deal, ...best, roi: cost > 0 ? best.profitUsd / cost : 0 };
}

const tooOld = (ref, f, now) => !!ref.updatedAt && now - ref.updatedAt > f.maxRefAgeMin * 60000;

const num = (v) => (v === "" || v == null ? null : Number(v));

// rate converts USD to the display currency used by the price filters.
export function passesFilters(d, f, { rate = 1, now = Date.now() } = {}) {
  if (!d.ref) return false;
  if (!f.buyMarkets.includes(d.market)) return false;
  if (d.roi * 100 < f.minRoi) return false;
  if (d.profitUsd * rate < (num(f.minProfit) ?? -Infinity)) return false;

  const price = d.priceUsd * rate;
  if (num(f.minPrice) != null && price < num(f.minPrice)) return false;
  if (num(f.maxPrice) != null && price > num(f.maxPrice)) return false;

  if (!liquidEnough(d, f)) return false;

  if (f.hideVolatile && d.ref.change7d != null && Math.abs(d.ref.change7d) > f.maxChange7d) return false;
  if (tooOld(d.ref, f, now)) return false;

  if (f.hideStatTrak && /StatTrak™/.test(d.name)) return false;
  if (f.hideSouvenir && /^Souvenir /.test(d.name)) return false;
  if (f.hideTradeLocked && d.tradeLocked) return false;
  if (f.hideStickered && d.stickers?.length) return false;
  // seenAt is when a deal was first found. A lowest ask that is read again and still pays
  // (readAt) is as good as new, however long ago that was.
  if (now - Math.max(d.seenAt, d.readAt || 0) > f.maxAgeMin * 60000) return false;

  if (f.search && !matchesItem(f.search, d.name, { phase: d.phase, extra: [d.paintSeed] })) return false;
  return true;
}

const SORTERS = {
  roi: (a, b) => b.roi - a.roi,
  profit: (a, b) => b.profitUsd - a.profitUsd,
  newest: (a, b) => (b.listedAt || b.seenAt) - (a.listedAt || a.seenAt),
  price: (a, b) => a.priceUsd - b.priceUsd,
};

export function selectSnipes(deals, filters, opts) {
  return deals
    .map((d) => evaluateDeal(d, filters, opts))
    .filter((d) => passesFilters(d, filters, opts))
    .sort(SORTERS[filters.sortBy] || SORTERS.roi);
}
