// Helpers for Compare markets on Portfolio: one item's lowest listing on many
// marketplaces (CSMarketAPI via /api/items?marketPrices=1, see
// api/_lib/market-prices.js), with the after-fee price and profit where we
// know the market's fee.
import { SHOP_IDS } from "../shared/marketShops.js";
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

// Where Buy leads in the demo's Snipes: the skin on the deal's market, else on CSFloat.
export const demoBuyLink = (deal) => ownMarketLink(deal.market, deal.name) || LINKS.csfloat(deal.name);

// Adds net (after the seller fee) and profit against `cost` to each row, and
// picks the market that pays the most after fees. Rows without a known fee
// show their price but are left out of "best", since 0 % would flatter them, and
// so is Steam, whose funds can't be cashed out.
export function compareRows(rows, cost, name) {
  const out = (rows || []).map((r) => {
    const priced = r.available !== false && r.askUsd != null;
    const known = hasKnownFee(r.market) && !SHOP_IDS.has(r.market);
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
  return { rows: out, best: bestMarket(out) };
}

// The market that pays the most, or null when some prices are for this Doppler
// phase and others for any phase: those can't be compared.
function bestMarket(rows) {
  const usable = rows.filter((r) => r.net != null && r.market !== "steam");
  if (usable.some((r) => !r.anyPhase !== !usable[0].anyPhase)) return null;
  return usable.reduce((a, b) => (!a || b.net > a.net ? b : a), null)?.market ?? null;
}

// Our own YouPin / CSFloat rows (sellPricesFor) with CSMarketAPI's price where
// that says more: ours can be 50 h old (CSFloat), or for any phase of a
// Doppler (YouPin). `compared` are rows from compareRows.
export function freshestOwnRows(own, compared, now = Date.now()) {
  return own.map((r) => {
    const c = (compared || []).find((x) => x.market === r.id && x.priced && x.net != null);
    if (!c) return r;
    const mine = r.state === "ok";
    if (mine && !r.anyPhase && c.anyPhase) return r;
    const exacter = mine && r.anyPhase && !c.anyPhase;
    if (mine && !exacter && !(c.at && now - c.at < r.age)) return r;
    return { id: r.id, label: r.label, state: "ok", priceUsd: c.askUsd, net: c.net, age: c.at ? now - c.at : null, anyPhase: !!c.anyPhase };
  });
}

// The list in the sell prices card: every market with a price, best after fees
// first, and which one is best. `own` as from freshestOwnRows.
export function mergeMarketRows(own, compared, cost, name, now = Date.now()) {
  const mine = own.filter((r) => r.state === "ok").map((r) => ({
    market: r.id, label: r.label, askUsd: r.priceUsd, net: r.net, profit: r.net - cost,
    anyPhase: r.anyPhase, age: r.age, link: ownMarketLink(r.id, name),
  }));
  const have = new Set(mine.map((r) => r.market));
  const links = new Map(compared.map((r) => [r.market, r.link]));
  const more = compared
    .filter((r) => r.priced && !have.has(r.market))
    .map((r) => ({ ...r, age: r.at ? now - r.at : null }));
  // Steam last: its funds can't be cashed out, so it is never "best".
  const rows = [...mine.map((r) => ({ ...r, link: r.link || links.get(r.market) || null })), ...more].sort((x, y) => (
    (x.market === "steam") - (y.market === "steam")
    || (x.net == null) - (y.net == null) || (y.net ?? y.askUsd) - (x.net ?? x.askUsd)
  ));
  return { rows, best: bestMarket(rows) };
}
