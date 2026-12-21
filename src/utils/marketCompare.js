// Helpers for Compare markets on Portfolio: one item's lowest listing on many
// marketplaces (CSMarketAPI via /api/items?marketPrices=1, see
// api/_lib/market-prices.js), with the after-fee price and profit where we
// know the market's fee.
import { getPlatformFee, hasKnownFee } from "./platformFees";

// Our own item links, used when CSMarketAPI sends none (and in the demo).
const LINKS = {
  steam: (n) => `https://steamcommunity.com/market/listings/730/${encodeURIComponent(n)}`,
  csfloat: (n) => `https://csfloat.com/search?market_hash_name=${encodeURIComponent(n)}&sort_by=lowest_price`,
  skinport: (n) => `https://skinport.com/market?search=${encodeURIComponent(n)}`,
  dmarket: (n) => `https://dmarket.com/ingame-items/item-list/csgo-skins?title=${encodeURIComponent(n)}`,
  waxpeer: (n) => `https://waxpeer.com/?game=csgo&search=${encodeURIComponent(n)}`,
  marketcsgo: (n) => `https://market.csgo.com/en/?search=${encodeURIComponent(n)}`,
};

export function ownMarketLink(market, name) {
  return LINKS[market] ? LINKS[market](name) : null;
}

// Adds net (after the seller fee) and profit against `cost` to each row, and
// picks the market that pays the most after fees. Rows without a known fee
// show their price but are left out of "best", since 0 % would flatter them.
export function compareRows(rows, cost, name) {
  const out = (rows || []).map((r) => {
    const priced = r.available !== false && r.askUsd != null;
    const known = hasKnownFee(r.market);
    const fee = priced && known ? getPlatformFee(r.market, undefined, r.askUsd) : null;
    const net = fee != null ? Math.round(r.askUsd * (1 - fee) * 100) / 100 : null;
    return {
      ...r,
      link: r.link || ownMarketLink(r.market, name),
      priced,
      fee,
      net,
      profit: net != null && cost > 0 ? Math.round((net - cost) * 100) / 100 : null,
    };
  });
  const best = out.filter((r) => r.net != null).reduce((a, b) => (!a || b.net > a.net ? b : a), null);
  return { rows: out, best: best ? best.market : null };
}
