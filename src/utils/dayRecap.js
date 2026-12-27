// One day's trading in numbers, for the Daily Recap picture. Only skins count:
// deposit and withdrawal fees are left out, so the profit is the sum of the
// sales in the picture (as on CSFloat Watch's Daily tab).
import { isPlainSwap } from './swaps';
import { localDay } from './portfolioValue';
import { parseItemName } from '../components/itemCardParts';
import { percent, usd } from './recapImage';

export const TREND_DAYS = 14;

const dayOf = (date) => String(date || '').slice(0, 10);
const isDay = (day) => /^\d{4}-\d{2}-\d{2}$/.test(day);
const isSale = (i) => i.sold && !i.isTransaction && !isPlainSwap(i);
const saleDay = (i) => dayOf(i.dateSold || i.datePurchased);
const sum = (list, key) => list.reduce((s, i) => s + (Number(i[key]) || 0), 0);
const dateOf = (day) => { const [y, m, d] = day.split('-').map(Number); return new Date(y, m - 1, d); };
const shift = (day, n) => { const d = dateOf(day); d.setDate(d.getDate() + n); return localDay(d.getTime()); };

// Days with a sale or a purchase, newest first.
export function recapDays(items) {
  const days = new Set();
  for (const i of items) {
    if (i.isTransaction) continue;
    if (isSale(i)) days.add(saleDay(i));
    days.add(dayOf(i.datePurchased));
  }
  return [...days].filter(isDay).sort().reverse();
}

export function dayLabel(day, today = localDay()) {
  const name = day === today ? 'Today' : day === shift(today, -1) ? 'Yesterday' : null;
  const date = dateOf(day).toLocaleDateString('en-US', name
    ? { month: 'short', day: 'numeric' }
    : { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  return name ? `${name}, ${date}` : date;
}
export const longDate = (day) => dateOf(day).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

export function dayRecap(items, day) {
  const allSales = items.filter(isSale);
  const sales = allSales.filter((i) => saleDay(i) === day).sort((a, b) => (b.profit || 0) - (a.profit || 0));
  const bought = items.filter((i) => !i.isTransaction && dayOf(i.datePurchased) === day)
    .sort((a, b) => (b.purchasePrice || 0) - (a.purchasePrice || 0));
  const profit = sum(sales, 'profit');
  const cost = sum(sales, 'purchasePrice');

  const perDay = new Map();
  for (const i of allSales) perDay.set(saleDay(i), (perDay.get(saleDay(i)) || 0) + (Number(i.profit) || 0));

  return {
    day,
    sales,
    bought,
    profit,
    roi: cost > 0 ? (profit / cost) * 100 : 0,
    spent: sum(bought, 'purchasePrice'),
    // Profit per day, the picked day last.
    trend: Array.from({ length: TREND_DAYS }, (_, n) => perDay.get(shift(day, n + 1 - TREND_DAYS)) || 0),
  };
}

const skins = (n) => `${n} ${n === 1 ? 'skin' : 'skins'}`;

// The words that go with the picture. Same rule for amounts as the picture.
export function recapPostText(recap, { showAmounts = true, showBought = true } = {}) {
  const { sales, bought, profit, roi, spent } = recap;
  const lines = [`CS2 trading recap, ${longDate(recap.day)}`, ''];
  if (sales.length) {
    lines.push(showAmounts ? `${usd(profit)} profit (${percent(roi)} ROI)` : `${percent(roi)} ROI`);
    lines.push(`Sold ${skins(sales.length)}${showBought && bought.length ? `, bought ${bought.length}` : ''}`);
    const best = sales[0];
    if (best.profit > 0 && sales.length > 1) {
      lines.push(`Best trade: ${parseItemName(best.itemName).baseName} ${showAmounts ? usd(best.profit) : percent(best.profitPercent || 0)}`);
    }
  } else {
    lines.push(`Bought ${skins(bought.length)}${showAmounts ? ` for ${usd(spent).slice(1)}` : ''}`);
  }
  return [...lines, '', 'Tracked with skinroi.com'].join('\n');
}
