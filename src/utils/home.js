// What Home shows from the portfolio: what sells best right now, what came off trade hold and the
// latest sales.
import { bestNet, localDay } from './portfolioValue';
import { sellPriceKey, sellPricesFor } from './sellPrices';
import { isPlainSwap } from './swaps';
import { tradeHoldEndsAt, tradeHoldStatus } from './tradeHold';

const held = (i) => !i.sold && !i.isTransaction;

// The held skins that would make the most money sold now, after fees: one row per skin with
// its best copy, and how many copies would make a profit. Left out is what can't be acted on:
// trade hold, already listed, no cost, and a Doppler whose only price is for any phase.
export function bestToSell(items, prices, { limit = 4, now = Date.now() } = {}) {
  const bySkin = new Map();
  for (const item of items || []) {
    const cost = Number(item.purchasePrice) || 0;
    if (!held(item) || item.pending || item.listed || !(cost > 0) || tradeHoldStatus(item.acquiredAt, now).onHold) continue;
    const priced = sellPricesFor(prices, item, now).rows.filter((r) => r.state === 'ok' && !r.anyPhase);
    if (!priced.length) continue;
    const market = priced.reduce((a, b) => (b.net > a.net ? b : a));
    const profit = market.net - cost;
    if (profit < 0.005) continue;
    const key = sellPriceKey(item);
    const row = bySkin.get(key);
    const count = (row?.count || 0) + 1;
    bySkin.set(key, !row || profit > row.profit
      ? { item, count, profit, roi: profit / cost, market: market.id, priceUsd: market.priceUsd }
      : { ...row, count });
  }
  return [...bySkin.values()].sort((a, b) => b.profit - a.profit).slice(0, limit);
}

// Whether any held item has a price, so "no prices yet" isn't shown as "nothing to gain".
export const anyPriced = (items, prices, now = Date.now()) => (
  (items || []).some((i) => held(i) && bestNet(prices, i, now) != null)
);

// Skins whose trade hold ends, or ended, today.
export function tradeableToday(items, now = Date.now()) {
  const today = localDay(now);
  return (items || []).filter((i) => {
    if (!held(i)) return false;
    const typed = i.pending && i.expectedDelivery ? new Date(i.expectedDelivery).getTime() : null;
    const ends = typed || tradeHoldEndsAt(i.acquiredAt);
    return !!ends && localDay(ends) === today;
  });
}

const soldTime = (i) => i.soldAt ?? (i.dateSold ? new Date(i.dateSold).getTime() : 0);

// The latest sales of skins, newest first.
export const latestSales = (items, limit = 2) => (items || [])
  .filter((i) => i.sold && !i.isTransaction && !isPlainSwap(i))
  .sort((a, b) => soldTime(b) - soldTime(a) || b.id - a.id)
  .slice(0, limit);
