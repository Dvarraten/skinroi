// Rules for the owner's CSFloat listing watch, shared by the page
// (src/pages/WatchPage.jsx), the API (api/_lib/snipes/watch.js) and the
// program at home that does the watching (worker/src/watch.js).
// Plain JS with no imports: it runs both in the CRA bundle and in Node.

// Prices in USD, percentages as whole numbers. Same filters as the CSFloat
// search the watch was built from (category Normal, Buy Now, newest first).
export const DEFAULT_WATCH_SETTINGS = {
  minPrice: 100.67,
  maxPrice: 2080.54,
  maxFloat: 0.36,
  // Lowest liquidity score (src/shared/liquidity.js) worth an alert, 0 = any.
  minLiquidity: 0,
  // Alert when the listing is at least this far under Buff163's lowest ask.
  buffOn: true,
  buffPct: 5,
  // ... at least this far under the next cheapest CSFloat listing in the same
  // float range (floatRange below).
  nextOn: true,
  nextPct: 5,
  // ... at most this far over the highest CSFloat buy order.
  orderOn: true,
  orderPct: 3,
};

const LIMITS = {
  minPrice: [0, 100000],
  maxPrice: [1, 100000],
  maxFloat: [0.01, 1],
  minLiquidity: [0, 100],
  buffPct: [0, 90],
  nextPct: [0, 90],
  orderPct: [0, 50],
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

// Float ranges that sell for different prices: a listing is compared with the
// next lowest one in its own range. Each ends where the next begins, and every
// wear's border is also a border here.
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
const round1 = (n) => Math.round(n * 10) / 10;

// Why a listing deserves an alert: [{ type, pct, refUsd }], empty when it
// doesn't. A price that isn't known yet (null) never triggers its rule.
// pct = how far under the reference; for 'order' how far over the buy order
// (negative when the listing is cheaper than the order).
export function watchReasons(priceUsd, { buffUsd = null, nextUsd = null, nextRange = null, orderUsd = null }, settings) {
  const out = [];
  if (!(priceUsd > 0)) return out;
  // A hair of tolerance, so exactly 5 % isn't lost to floating point.
  const EPS = 1e-9;
  if (settings.buffOn && buffUsd > 0 && pctUnder(priceUsd, buffUsd) + EPS >= settings.buffPct) {
    out.push({ type: 'buff', pct: round1(pctUnder(priceUsd, buffUsd)), refUsd: buffUsd });
  }
  if (settings.nextOn && nextUsd > 0 && pctUnder(priceUsd, nextUsd) + EPS >= settings.nextPct) {
    out.push({ type: 'next', pct: round1(pctUnder(priceUsd, nextUsd)), refUsd: nextUsd, range: nextRange });
  }
  if (settings.orderOn && orderUsd > 0 && -pctUnder(priceUsd, orderUsd) - EPS <= settings.orderPct) {
    out.push({ type: 'order', pct: round1(-pctUnder(priceUsd, orderUsd)), refUsd: orderUsd });
  }
  return out;
}

// "7.2% under Buff163", for the Discord message and the page.
export function reasonText({ type, pct, range }) {
  if (type === 'buff') return `${pct}% under Buff163`;
  if (type === 'next') return `${pct}% under next lowest${range ? ` in float ${range}` : ''}`;
  if (pct <= 0) return 'At or under the top buy order';
  return `${pct}% over the top buy order`;
}
