// Rules for the owner's CSFloat listing watch, shared by the page
// (src/pages/WatchPage.jsx), the API (api/_lib/snipes/watch.js) and the
// program at home that does the watching (worker/src/watch.js).
// Plain JS with no imports: it runs both in the CRA bundle and in Node.

// Prices in USD, percentages as whole numbers. Same filters as the CSFloat
// search the watch was built from (category Normal, Buy Now, newest first).
export const DEFAULT_WATCH_SETTINGS = {
  // The whole watch. Off: no calls to CSFloat and no messages.
  on: true,
  minPrice: 100.67,
  maxPrice: 2080.54,
  maxFloat: 0.36,
  // Lowest liquidity score (src/shared/liquidity.js) worth an alert, 0 = any.
  minLiquidity: 0,
  // Alert when the listing is at least this far under Buff163's lowest ask.
  buffOn: true,
  buffPct: 5,
  // ... this far under YouPin's lowest ask.
  youpinOn: false,
  youpinPct: 7,
  // With both on: only when it is under both, not just one of them.
  bothOn: false,
  // ... at most this far over the highest CSFloat buy order.
  orderOn: true,
  orderPct: 3,
  // No alert for an item whose price rose more than this in a week (priceTrend
  // in src/utils/watchProfit.js): a sudden jump is often manipulation.
  trendOn: true,
  trendMax: 30,
};

const LIMITS = {
  minPrice: [0, 100000],
  maxPrice: [1, 100000],
  maxFloat: [0.01, 1],
  minLiquidity: [0, 100],
  buffPct: [0, 90],
  youpinPct: [0, 90],
  orderPct: [0, 50],
  trendMax: [1, 500],
};

// Any input → complete, in-range settings (bad or missing values fall back).
export function cleanWatchSettings(raw) {
  const out = { ...DEFAULT_WATCH_SETTINGS };
  for (const key of Object.keys(out)) {
    const v = raw?.[key];
    if (typeof out[key] === 'boolean') {
      if (typeof v === 'boolean') out[key] = v;
    } else if (typeof v === 'number' && Number.isFinite(v)) {
      const [lo, hi] = LIMITS[key];
      out[key] = Math.min(hi, Math.max(lo, v));
    }
  }
  if (out.minPrice > out.maxPrice) [out.minPrice, out.maxPrice] = [out.maxPrice, out.minPrice];
  return out;
}

// Float ranges that sell for different prices. A saved buy order is only shown
// for copies in the range it was read for. Prices aren't compared per range:
// too few copies are listed in one, and buy orders per float on Buff163 and
// YouPin need a paid API or the user's own login. Each ends where the next
// begins, and every wear's border is also a border here.
const FLOAT_STEPS = [
  0, 0.01, 0.02, 0.03, 0.04, 0.07, 0.08, 0.09, 0.10, 0.11, 0.15, 0.18, 0.21, 0.24, 0.27, 0.38, 0.45, 1,
];

// 0.163 → { min: 0.15, max: 0.18, label: '0.15-0.18' } (max not included, but
// for 1). null without a float.
export function floatRange(float) {
  if (typeof float !== 'number' || !(float >= 0 && float <= 1)) return null;
  let i = FLOAT_STEPS.length - 2;
  while (float < FLOAT_STEPS[i]) i -= 1;
  const [min, max] = [FLOAT_STEPS[i], FLOAT_STEPS[i + 1]];
  return { min, max, label: `${min.toFixed(2)}-${max.toFixed(2)}` };
}

const pctUnder = (price, ref) => (1 - price / ref) * 100;
// Whether the item's price rose too much to be trusted. An unknown trend (too
// few sales) never counts as too high.
export const risenTooMuch = (trendPct, settings) =>
  settings.trendOn && trendPct != null && trendPct > settings.trendMax;

const round1 = (n) => Math.round(n * 10) / 10;

// Why a listing deserves an alert: [{ type, pct, refUsd }], empty when it
// doesn't. A price that isn't known yet (null) never triggers its rule.
// pct = how far under the reference; for 'order' how far over the buy order
// (negative when the listing is cheaper than the order).
export function watchReasons(priceUsd, { buffUsd = null, youpinUsd = null, orderUsd = null }, settings) {
  const out = [];
  if (!(priceUsd > 0)) return out;
  // A hair of tolerance, so exactly 5 % isn't lost to floating point.
  const EPS = 1e-9;
  const under = (type, on, refUsd, pct) => (on && refUsd > 0 && pctUnder(priceUsd, refUsd) + EPS >= pct
    ? [{ type, pct: round1(pctUnder(priceUsd, refUsd)), refUsd }] : []);
  const markets = [
    ...under('buff', settings.buffOn, buffUsd, settings.buffPct),
    ...under('youpin', settings.youpinOn, youpinUsd, settings.youpinPct),
  ];
  const needsBoth = settings.bothOn && settings.buffOn && settings.youpinOn;
  if (!needsBoth || markets.length === 2) out.push(...markets);
  if (settings.orderOn && orderUsd > 0 && -pctUnder(priceUsd, orderUsd) - EPS <= settings.orderPct) {
    out.push({ type: 'order', pct: round1(-pctUnder(priceUsd, orderUsd)), refUsd: orderUsd });
  }
  return out;
}

// "7.2% under Buff163", for the Discord message and the page.
export function reasonText({ type, pct, range }) {
  if (type === 'buff') return `${pct}% under Buff163`;
  if (type === 'youpin') return `${pct}% under YouPin`;
  // No longer a rule, but alerts from before still have it.
  if (type === 'next') return `${pct}% under next lowest${range ? ` in float ${range}` : ''}`;
  if (pct <= 0) return 'At or under the top buy order';
  return `${pct}% over the top buy order`;
}
