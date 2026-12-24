import { localDay } from "./portfolioValue";
import { isPlainSwap, spentOn } from "./swaps";

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_BUCKETS = 30;

// Headline figures for Portfolio and Analytics, from the item list. Swaps
// move a cost from one skin to another, so they are neither bought nor sold.
export function portfolioStats(items) {
  const held = items.filter((i) => !i.sold);
  const sold = items.filter((i) => i.sold && !isPlainSwap(i));
  return {
    totalActive: held.reduce((sum, i) => sum + i.purchasePrice, 0),
    totalActiveCount: held.length,
    totalPending: held.filter((i) => i.pending).length,
    totalSold: sold.reduce((sum, i) => sum + i.purchasePrice + i.profit, 0),
    totalSoldCount: sold.length,
    totalProfit: sold.reduce((sum, i) => sum + i.profit, 0),
    totalInvested: items.reduce((sum, i) => sum + spentOn(i), 0),
  };
}

// The flow figures for one period (Overview on Portfolio): what was sold in
// it (by sale date) and what was bought in it (by purchase date). `sinceMs`
// null means all time, which gives the same numbers as portfolioStats.
// Return is the profit over what the items sold in the period cost.
export function periodStats(items, sinceMs = null) {
  const inPeriod = (date) => sinceMs == null || (date != null && new Date(date).getTime() >= sinceMs);
  const sold = items.filter((i) => i.sold && !isPlainSwap(i) && inPeriod(i.dateSold || i.datePurchased));
  const bought = items.filter((i) => inPeriod(i.datePurchased));
  const profit = sold.reduce((sum, i) => sum + i.profit, 0);
  const soldCost = sold.reduce((sum, i) => sum + i.purchasePrice, 0);
  return {
    profit,
    soldFor: soldCost + profit,
    soldCount: sold.length,
    invested: bought.reduce((sum, i) => sum + spentOn(i), 0),
    boughtCount: bought.length,
    roi: soldCost > 0 ? (profit / soldCost) * 100 : 0,
  };
}

// A date's calendar day as UTC midnight in ms (item dates are "YYYY-MM-DD",
// older ones full ISO strings); null when there is no readable date.
function dayMs(date) {
  const ms = date == null || date === "" ? NaN : new Date(date).getTime();
  return Number.isNaN(ms) ? null : Math.floor(ms / DAY_MS) * DAY_MS;
}

// The Overview on Portfolio: periodStats for the last `days` calendar days,
// today included (null = everything), plus the same sales split into at most
// 30 equal steps for its small charts. Each step has its first and last day,
// what was sold in it (profit, cost, roi) and the running ROI of the period so
// far (null before the first sale), so the last step's running ROI is the
// period's ROI.
export function periodOverview(items, days = null, now = Date.now()) {
  const today = dayMs(localDay(now));
  const since = days == null ? null : today - (days - 1) * DAY_MS;
  const totals = periodStats(items, since);

  const sales = [];
  for (const i of items) {
    if (!i.sold || isPlainSwap(i)) continue;
    const day = dayMs(i.dateSold || i.datePurchased);
    if (day != null && (since == null || day >= since)) sales.push({ day, profit: i.profit, cost: i.purchasePrice });
  }
  // All time starts at the first sale, but never shows less than a week.
  const start = since ?? sales.reduce((min, s) => Math.min(min, s.day), today - 6 * DAY_MS);
  const span = Math.round((today - start) / DAY_MS) + 1;
  const step = Math.ceil(span / MAX_BUCKETS);
  const count = Math.ceil(span / step);
  // Steps end today, so the first one can be shorter than the others.
  const steps = Array.from({ length: count }, (_, n) => {
    const to = today - (count - 1 - n) * step * DAY_MS;
    return {
      from: new Date(Math.max(start, to - (step - 1) * DAY_MS)).toISOString().slice(0, 10),
      to: new Date(to).toISOString().slice(0, 10),
      profit: 0, cost: 0, sales: 0,
    };
  });
  for (const s of sales) {
    // A sale dated tomorrow (time zones) counts in the last step.
    const back = Math.max(0, Math.floor((today - s.day) / DAY_MS / step));
    const b = steps[count - 1 - back];
    b.profit += s.profit;
    b.cost += s.cost;
    b.sales += 1;
  }
  let profit = 0;
  let cost = 0;
  for (const b of steps) {
    profit += b.profit;
    cost += b.cost;
    b.runningRoi = cost > 0 ? (profit / cost) * 100 : null;
  }
  return { ...totals, steps };
}

// Profit per calendar day for the last `days` days, today included (null =
// since the first sale, at least a week), one row a day: { date: 'YYYY-MM-DD',
// profit, count }. Empty when nothing was sold in the period.
export function dailyProfit(items, days = null, now = Date.now()) {
  const today = localDay(now);
  const byDay = new Map();
  let first = null;
  for (const i of items) {
    if (!i.sold || isPlainSwap(i)) continue;
    let day = String(i.dateSold || i.datePurchased || "").slice(0, 10);
    if (!day) continue;
    if (day > today) day = today; // dates are saved in UTC, so late evenings can be a day ahead
    const row = byDay.get(day) || { profit: 0, count: 0 };
    row.profit += Number(i.profit) || 0;
    row.count += 1;
    byDay.set(day, row);
    if (!first || day < first) first = day;
  }
  if (!first) return [];
  const end = dayMs(today);
  const start = days == null ? Math.min(dayMs(first), end - 6 * DAY_MS) : end - (days - 1) * DAY_MS;
  const rows = [];
  let sales = 0;
  for (let ms = start; ms <= end; ms += DAY_MS) {
    const date = new Date(ms).toISOString().slice(0, 10);
    const row = byDay.get(date);
    if (row) sales += row.count;
    rows.push({ date, profit: row ? Math.round(row.profit * 100) / 100 : 0, count: row?.count ?? 0 });
  }
  return sales ? rows : [];
}
