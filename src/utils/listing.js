// "Listed for sale": the user's own note that a held item is up for sale,
// saved on the item as `listed: { platform, price, at }` (USD, before the fee).
import { SELL_PRICE_MARKETS, sellPricesFor } from './sellPrices';

export function withListing(item, listing, now = Date.now()) {
  const { listed, ...rest } = item;
  return listing ? { ...rest, listed: { platform: listing.platform, price: listing.price, at: now } } : rest;
}

// Is someone else cheaper on the market the item is listed on? Only for the
// markets we have fresh prices from, and only when the price is for the same
// thing (not "any Doppler phase"). The lowest price can be the user's own
// listing, so it has to be below theirs.
export function undercutBy(item, prices, now = Date.now()) {
  if (!item?.listed || !SELL_PRICE_MARKETS.some((m) => m.id === item.listed.platform)) return null;
  const row = sellPricesFor(prices, item, now).rows.find((r) => r.id === item.listed.platform);
  return row?.state === 'ok' && !row.anyPhase && row.priceUsd < item.listed.price - 0.005 ? row.priceUsd : null;
}

// A held item without the notes that only make sense while it is held.
export function withoutHeldNotes({ listed, inStorage, syncDismissed, ...rest }) {
  return rest;
}
