// Numbers for the Results and Daily tabs on the CSFloat watch page, from the
// alerts with their outcome (api/_lib/snipes/watch.js, loadWatchResults).
import { localDay } from "./portfolioValue";
import { scoreOf, watchProfits } from "./watchProfit";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

const median = (list) => {
  if (!list.length) return null;
  const s = [...list].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};

// What an alert would have earned after fees on the market that paid most.
export const estimate = (r) => watchProfits(r)[0] || null;

const sameFloat = (r, item) => {
  if (typeof r.float !== "number" || typeof item.floatValue !== "number") return false;
  if (Math.abs(r.float - item.floatValue) < 1e-6) return true;
  // Typed in by hand with 4 decimals: the seed has to agree as well.
  return Math.abs(r.float - item.floatValue) < 1e-4 && r.paintSeed != null && r.paintSeed === item.paintSeed;
};

// Adds `item`, the portfolio item an alert became, by name and float. It covers
// buys with either account, and says what the item really earned.
export function matchPurchases(results, items) {
  const byName = new Map();
  for (const i of items || []) {
    if (i.isTransaction || !i.itemName || typeof i.floatValue !== "number") continue;
    byName.set(i.itemName, [...(byName.get(i.itemName) || []), i]);
  }
  return results.map((r) => {
    const item = (byName.get(r.name) || []).find((i) =>
      sameFloat(r, i) && (!i.datePurchased || i.datePurchased.slice(0, 10) >= localDay(r.foundAt - DAY)));
    if (!item) return r;
    return {
      ...r, item, state: "sold",
      boughtUsd: r.boughtUsd ?? (Number(item.purchasePrice) || r.priceUsd),
      boughtAt: r.boughtAt ?? r.soldAt ?? r.foundAt,
    };
  });
}

// How long a listing lasted, from when it was put up (or found). null while
// it is up, or when only the portfolio says it was bought.
export const lastedMs = (r) => (r.state === "sold" && r.soldAt ? Math.max(0, r.soldAt - (r.listedAt || r.foundAt)) : null);

export function summary(results, now = Date.now()) {
  const sold = results.filter((r) => r.state === "sold");
  // An alert from the last hour can still sell within it.
  const old = results.filter((r) => now - (r.listedAt || r.foundAt) >= HOUR);
  const fast = old.filter((r) => lastedMs(r) != null && lastedMs(r) <= HOUR);
  const rois = results.map((r) => estimate(r)?.roi).filter((v) => v != null);
  return {
    alerts: results.length,
    sold: sold.length,
    bought: results.filter((r) => r.boughtUsd).length,
    withinHour: old.length ? fast.length / old.length : null,
    medianMs: median(sold.map(lastedMs).filter((v) => v != null)),
    roi: median(rois),
  };
}

const reasonPct = (type) => (r) => r.reasons?.find((x) => x.type === type)?.pct ?? null;
const steps = (value, list) => list.map(([label, from, to]) => ({
  label, test: (r) => { const v = value(r); return v != null && v >= from && v < to; },
}));

export const GROUPINGS = [
  { value: "score", label: "Score", rows: steps(scoreOf, [["80-100", 80, 101], ["60-79", 60, 80], ["40-59", 40, 60], ["Under 40", 0, 40]]) },
  { value: "buff", label: "Buff163", rows: steps(reasonPct("buff"), [["15% or more under", 15, 101], ["10-15% under", 10, 15], ["7-10% under", 7, 10], ["Up to 7% under", 0, 7]]) },
  { value: "next", label: "Next lowest", rows: steps(reasonPct("next"), [["15% or more under", 15, 101], ["10-15% under", 10, 15], ["7-10% under", 7, 10], ["Up to 7% under", 0, 7]]) },
  { value: "order", label: "Buy order", rows: steps(reasonPct("order"), [["At or under it", -1000, 0.05], ["Up to 1.5% over", 0.05, 1.5], ["1.5-3% over", 1.5, 3], ["3% or more over", 3, 1000]]) },
];

export function groupRows(results, grouping, now = Date.now()) {
  const { rows } = GROUPINGS.find((g) => g.value === grouping);
  return rows.map(({ label, test }) => ({ label, ...summary(results.filter(test), now) }));
}

// Sold to someone else and would have made money, best first.
export const missedFinds = (results) => results
  .filter((r) => r.state === "sold" && !r.boughtUsd && estimate(r)?.profitUsd > 0)
  .sort((a, b) => estimate(b).profitUsd - estimate(a).profitUsd);

// One day in the owner's time zone ("YYYY-MM-DD").
export function daySummary({ day, results, items, valueHistory }) {
  const on = (date) => typeof date === "string" && date.slice(0, 10) === day;
  const real = (items || []).filter((i) => !i.isTransaction);
  const sold = real.filter((i) => i.sold && on(i.dateSold));
  const bought = real.filter((i) => on(i.datePurchased));
  const cost = sold.reduce((sum, i) => sum + i.purchasePrice, 0);
  const profit = sold.reduce((sum, i) => sum + i.profit, 0);
  const rows = valueHistory || [];
  const value = rows.find((r) => r.d === day) || null;
  const before = rows.filter((r) => r.d < day).at(-1) || null;
  return {
    profit,
    roi: cost > 0 ? profit / cost : null,
    sold,
    bought,
    spent: bought.reduce((sum, i) => sum + i.purchasePrice, 0),
    value: value?.market ?? null,
    valueChange: value && before ? value.market - before.market : null,
    valueSince: before?.d ?? null,
    alerts: (results || []).filter((r) => localDay(r.foundAt) === day),
  };
}
