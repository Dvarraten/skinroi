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
