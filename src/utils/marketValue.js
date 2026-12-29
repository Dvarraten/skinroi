// What an inventory is worth, for Import Inventory: each copy at the cheapest
// listing among the markets in `feed` (GET /api/items?skinPrices=all:
// { markets, at, prices: { name or name|phase: [cents per market, 0 = none] } }).
import { needsPhase, sellPriceTarget } from '../shared/dopplerPhase';
import { getPlatformFee } from './platformFees';

const LABELS = { skinport: 'Skinport', whitemarket: 'White.market', lisskins: 'LIS-SKINS' };

// { cents, market } of one copy ({ name, paintIndex }), or null.
export function cheapestListing(copy, feed) {
  const { key, phase } = sellPriceTarget({ itemName: copy.name, paintIndex: copy.paintIndex });
  // Without its phase a Doppler would get the cheapest phase's price.
  if (needsPhase(copy.name) && !phase && !feed.example) return null;
  let best = null;
  (Object.hasOwn(feed.prices, key) ? feed.prices[key] : []).forEach((cents, i) => {
    if (cents > 0 && (!best || cents < best.cents)) best = { cents, market: feed.markets[i] };
  });
  return best;
}

// { total, net (after each market's seller fee, the user's own from Settings), priced, count }.
export function inventoryValue(copies, feed) {
  const value = { total: 0, net: 0, priced: 0, count: copies.length };
  for (const copy of copies) {
    const best = cheapestListing(copy, feed);
    if (!best) continue;
    value.priced += 1;
    value.total += best.cents;
    value.net += Math.round(best.cents * (1 - getPlatformFee(best.market, undefined, best.cents / 100)));
  }
  return value;
}

// Where the numbers come from: only the markets whose prices are there.
export function priceSource(feed) {
  if (feed.example) return 'example prices';
  return `lowest listing on ${new Intl.ListFormat('en-GB').format(feed.markets.filter((m) => feed.at[m]).map((m) => LABELS[m] || m))}`;
}

// The demo never calls the API: its rows carry a made-up price.
export function demoFeed(rows) {
  return {
    markets: ['skinport'],
    example: true,
    prices: Object.fromEntries(rows.filter((r) => r.demoPrice)
      .map((r) => [sellPriceTarget({ itemName: r.name, paintIndex: r.paintIndex }).key, [Math.round(r.demoPrice * 107)]])),
  };
}
