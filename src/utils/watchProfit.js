// What a watched CSFloat listing would earn when sold at another market's
// lowest listing, after that market's seller fee. Used by the CSFloat watch
// page and by the home program's Discord messages (worker/src/discord.js), so
// the import below keeps its .js ending for Node.
import { getPlatformFee } from './platformFees.js';

const MARKETS = [
  ['buff163', 'Buff163', 'buffUsd'],
  ['youpin', 'YouPin', 'youpinUsd'],
  ['csfloat', 'CSFloat', 'nextUsd'],
];

// alert → [{ market, label, priceUsd, profitUsd, roi }], best first. Markets
// without a known price are left out.
export function watchProfits(alert) {
  return MARKETS
    .filter(([, , key]) => alert[key] > 0)
    .map(([market, label, key]) => {
      const priceUsd = alert[key];
      const profitUsd = priceUsd * (1 - getPlatformFee(market, null, priceUsd)) - alert.priceUsd;
      return { market, label, priceUsd, profitUsd, roi: profitUsd / alert.priceUsd };
    })
    .sort((a, b) => b.profitUsd - a.profitUsd);
}

// How good an alert is, 0-100, so the best stand out:
//   ROI after fees, 50: full at 12 %. The average of the two best markets,
//     since one odd price would otherwise make a poor deal look great
//   liquidity, 30: the 0-100 score from src/shared/liquidity.js
//   price trend, 20: full at +10 % in a week, none at -10 %. Half while unknown
// → { score, roi, liquidity, trend } (points), or null without a price to sell at.
export function alertScore(alert) {
  const best = watchProfits(alert).slice(0, 2);
  if (!best.length) return null;
  const share = (v) => Math.min(1, Math.max(0, v));
  const meanRoi = best.reduce((sum, p) => sum + p.roi, 0) / best.length;
  const roi = Math.round(50 * share(meanRoi / 0.12));
  const liquidity = Math.round(30 * share((alert.liquidity || 0) / 100));
  const trend = Math.round(20 * share(((alert.trendPct ?? 0) + 10) / 20));
  return { score: roi + liquidity + trend, roi, liquidity, trend };
}

// The score the program gave it (what the message says), else worked out here.
export const scoreOf = (alert) => alert.score ?? alertScore(alert)?.score ?? null;

const DAY_MS = 24 * 60 * 60 * 1000;
const median = (list) => {
  const s = [...list].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};

// CSFloat's price graph [{ day, count, avg_price }] → the last 7 days against
// the 3 weeks before, in percent. Medians, since one rare copy can double a
// day's average. null with too few days with sales to tell.
export function priceTrend(graph, now = Date.now()) {
  const recent = [];
  const before = [];
  for (const d of Array.isArray(graph) ? graph : []) {
    const age = (now - Date.parse(d?.day)) / DAY_MS;
    if (!(d?.avg_price > 0) || !(age >= -1 && age < 29)) continue;
    (age < 8 ? recent : before).push(d.avg_price);
  }
  if (recent.length < 3 || before.length < 5) return null;
  return Math.round((median(recent) / median(before) - 1) * 1000) / 10;
}

export const WATCH_SORTS = [
  { value: 'newest', label: 'Newest' },
  { value: 'score', label: 'Best score' },
  { value: 'roi', label: 'Highest ROI' },
  { value: 'profit', label: 'Highest profit' },
  { value: 'liquidity', label: 'Most liquid' },
  { value: 'price', label: 'Lowest price' },
];

const SORT_VALUE = {
  score: scoreOf,
  roi: (a) => watchProfits(a)[0]?.roi,
  profit: (a) => watchProfits(a)[0]?.profitUsd,
  liquidity: (a) => a.liquidity,
  price: (a) => -a.priceUsd,
};

// A sorted copy. Alerts without the value go last, ties newest first.
export function sortAlerts(alerts, by) {
  const value = SORT_VALUE[by] || (() => 0);
  return alerts
    .map((a) => [a, value(a) ?? -Infinity])
    .sort(([a, x], [b, y]) => (x === y ? b.foundAt - a.foundAt : y > x ? 1 : -1))
    .map(([a]) => a);
}
