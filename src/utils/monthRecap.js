import { isPlainSwap } from './swaps';

// One month's trading in numbers, for the shareable recap image. Counted like
// Portfolio's Overview (sales by their date, deposit / withdrawal fees in the
// profit), so the two never disagree.
const monthOf = (date) => String(date || '').slice(0, 7);
const isSale = (i) => i.sold && !i.isTransaction && !isPlainSwap(i);
const saleMonth = (item) => monthOf(item.dateSold || item.datePurchased);

// Months with at least one sale, newest first: ["2026-12", "2026-11"].
export function recapMonths(items) {
  const months = items.filter(isSale).map(saleMonth);
  return [...new Set(months)].filter((m) => /^\d{4}-\d{2}$/.test(m)).sort().reverse();
}

export function monthLabel(month) {
  const [y, m] = month.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

export function monthRecap(items, month) {
  const closed = items.filter((i) => i.sold && !isPlainSwap(i) && saleMonth(i) === month);
  const sales = closed.filter((i) => !i.isTransaction);
  const sum = (list, key) => list.reduce((s, i) => s + (Number(i[key]) || 0), 0);
  const profit = sum(closed, 'profit');
  const cost = sum(closed, 'purchasePrice');

  // Running profit at the end of each day up to the last sale.
  const [y, m] = month.split('-').map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const perDay = Array(daysInMonth).fill(0);
  for (const i of closed) {
    const day = Number(String(i.dateSold || i.datePurchased).slice(8, 10));
    if (day >= 1 && day <= daysInMonth) perDay[day - 1] += Number(i.profit) || 0;
  }
  let running = 0;
  const curve = perDay.map((p) => (running += p));
  const lastSale = perDay.reduce((last, p, i) => (p !== 0 ? i : last), 0);

  return {
    month,
    profit,
    roi: cost > 0 ? (profit / cost) * 100 : 0,
    salesCount: sales.length,
    winRate: sales.length ? (sales.filter((i) => i.profit > 0).length / sales.length) * 100 : 0,
    boughtCount: items.filter((i) => !i.isTransaction && monthOf(i.datePurchased) === month).length,
    best: sales.reduce((a, b) => (!a || b.profit > a.profit ? b : a), null),
    // Starts at zero, so the line shows the climb from the month's first day.
    curve: [0, ...curve.slice(0, lastSale + 1)],
    daysInMonth,
  };
}
