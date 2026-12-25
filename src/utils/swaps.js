// Swaps: one Steam trade where skins went both ways. Trades shows it as one
// card. No profit is made in a swap: what the given skins cost carries over
// to the received ones, plus cash paid on top, minus cash received.

import { withoutHeldNotes } from './listing';

const cents = (v) => Math.round(v * 100) / 100;

// Splits the waiting entries: { swaps: [{ tradeid, received, given }], incoming,
// outgoing }, the two lists without the entries that belong to a swap. An entry
// with a CSFloat price came from a sale or purchase there, so it is no swap.
export function groupSwaps(incoming = [], outgoing = []) {
  const bySide = (list) => {
    const map = new Map();
    for (const e of list) {
      if (!e.tradeid || e.csfloatPrice != null) continue;
      map.set(e.tradeid, [...(map.get(e.tradeid) || []), e]);
    }
    return map;
  };
  const ins = bySide(incoming);
  const outs = bySide(outgoing);
  const swaps = [...ins]
    .filter(([id]) => outs.has(id))
    .map(([tradeid, received]) => ({ tradeid, received, given: outs.get(tradeid) }));
  if (!swaps.length) return { swaps, incoming, outgoing };
  const taken = new Set(swaps.map((s) => s.tradeid));
  const rest = (list) => list.filter((e) => !(taken.has(e.tradeid) && e.csfloatPrice == null));
  return { swaps, incoming: rest(incoming), outgoing: rest(outgoing) };
}

// What the received skins cost together, and the profit made when more cash
// came in than the given skins cost. `cash` is what the user paid on top
// (negative: got back).
export function swapTotals(givenCosts, cash = 0) {
  const cost = cents(givenCosts.reduce((sum, c) => sum + (Number(c) || 0), 0));
  const total = cents(cost + cash);
  return { cost, total: Math.max(0, total), gain: Math.max(0, -total) };
}

// `total` in `n` equal parts that add up to the cent.
export function splitEven(total, n) {
  if (n < 1) return [];
  const all = Math.round(total * 100);
  const base = Math.floor(all / n);
  return Array.from({ length: n }, (_, i) => (base + (i < all - base * n ? 1 : 0)) / 100);
}

// A held item given away in a swap: closed at its cost, plus its part of the
// cash that exceeded the cost of everything given.
export function swapOutItem(item, gain = 0, now = Date.now()) {
  const cost = Number(item.purchasePrice) || 0;
  return {
    ...withoutHeldNotes(item),
    sold: true,
    swap: true,
    pending: false,
    expectedDelivery: null,
    salePrice: cents(cost + gain),
    soldPlatform: 'other',
    profit: cents(gain),
    profitPercent: cost > 0 ? (gain / cost) * 100 : 0,
    dateSold: new Date(now).toISOString().split('T')[0],
    soldAt: now,
    soldVia: 'trades',
  };
}

// Closed without a sale: left out of sale counts, win rate and ROI.
export const isPlainSwap = (item) => !!(item?.swap && item.sold && !item.profit);

// What was spent on an item: for a swapped-in one only the cash paid on top,
// since its cost was already spent on the skin given for it.
export const spentOn = (item) => (item.swapCash != null ? item.swapCash : Number(item.purchasePrice) || 0);
