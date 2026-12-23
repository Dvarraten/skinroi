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

export const WATCH_SORTS = [
  { value: 'newest', label: 'Newest' },
  { value: 'roi', label: 'Highest ROI' },
  { value: 'profit', label: 'Highest profit' },
  { value: 'liquidity', label: 'Most liquid' },
  { value: 'price', label: 'Lowest price' },
];

const SORT_VALUE = {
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
