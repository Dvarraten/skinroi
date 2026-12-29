// What an inventory is worth, for Import Inventory: each copy at the cheapest
// listing among the markets in `feed` (GET /api/items?skinPrices=all:
// { markets, fees, prices: { name or name|phase: [cents per market, 0 = none] } }).
import { sellPriceTarget } from '../shared/dopplerPhase';

// { cents, market } of one copy ({ name, paintIndex }), or null.
export function cheapestListing(copy, feed) {
  const { key } = sellPriceTarget({ itemName: copy.name, paintIndex: copy.paintIndex });
  let best = null;
  (Object.hasOwn(feed.prices, key) ? feed.prices[key] : []).forEach((cents, i) => {
    if (cents > 0 && (!best || cents < best.cents)) best = { cents, market: feed.markets[i] };
  });
  return best;
}

// { total, net (after each market's seller fee), priced, count } in cents and items.
export function inventoryValue(copies, feed) {
  const value = { total: 0, net: 0, priced: 0, count: copies.length };
  for (const copy of copies) {
    const best = cheapestListing(copy, feed);
    if (!best) continue;
    value.priced += 1;
    value.total += best.cents;
    value.net += Math.round(best.cents * (1 - (feed.fees[best.market] || 0)));
  }
  return value;
}

// The demo never calls the API: its rows carry a made-up price.
export function demoFeed(rows) {
  return {
    markets: ['skinport'],
    fees: { skinport: 0.08 },
    prices: Object.fromEntries(rows.filter((r) => r.demoPrice)
      .map((r) => [sellPriceTarget({ itemName: r.name, paintIndex: r.paintIndex }).key, [Math.round(r.demoPrice * 107)]])),
  };
}
