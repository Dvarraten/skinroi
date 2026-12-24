// Everything the user has done with one skin: every copy held or sold, newest
// purchase first, and what the sold ones made on average.
import { sellPriceKey } from './sellPrices';

const DAY_MS = 24 * 60 * 60 * 1000;

// Whole days from purchase to sale (or to now while held); null without a date.
export function daysHeld(item, now = Date.now()) {
  const from = Date.parse(item.datePurchased);
  const to = item.sold ? Date.parse(item.dateSold) : now;
  if (!Number.isFinite(from) || !Number.isFinite(to)) return null;
  return Math.max(0, Math.floor((to - from) / DAY_MS));
}

export function itemHistory(items, item) {
  const key = sellPriceKey(item);
  const copies = items
    .filter((i) => !i.isTransaction && sellPriceKey(i) === key)
    .sort((a, b) => String(b.datePurchased || '').localeCompare(String(a.datePurchased || '')));
  const sold = copies.filter((i) => i.sold);
  const profit = sold.reduce((sum, i) => sum + (i.profit || 0), 0);
  return {
    copies,
    soldCount: sold.length,
    profit,
    avgProfit: sold.length ? profit / sold.length : null,
  };
}
