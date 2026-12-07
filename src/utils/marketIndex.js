// Chart rows and change figures for the CS2 market index (Analytics).
// Rows come from api/_lib/market-index.js: { d: "YYYY-MM-DD", v, n, est? }.
// est rows are rough points from Steam's average prices, drawn dashed.

const DAY_MS = 24 * 60 * 60 * 1000;
const dayMs = (d) => Date.parse(`${d}T00:00:00Z`);

// Rows for the chart, from `days` days back (null = all). Estimated values
// go in `est`, measured ones in `v`; the first measured row carries both so
// the dashed and solid lines meet.
export function marketRows(rows = [], days = null, now = Date.now()) {
  const from = days == null ? -Infinity : now - days * DAY_MS - DAY_MS;
  const inRange = rows.filter((r) => dayMs(r.d) >= from);
  const firstReal = inRange.findIndex((r) => !r.est);
  return inRange.map((r, i) => ({
    d: r.d,
    v: r.est ? null : r.v,
    est: r.est || (i === firstReal && i > 0) ? r.v : null,
  }));
}

// Percent change over `days`, from measured rows when they reach that far
// back, else from the Steam-average figure the server sent (approx: true).
export function marketChange(data, days) {
  const rows = (data?.rows || []).filter((r) => !r.est);
  const last = rows[rows.length - 1];
  if (last) {
    const target = dayMs(last.d) - days * DAY_MS;
    const base = [...rows].reverse().find((r) => dayMs(r.d) <= target);
    if (base && base.v > 0) return { pct: (last.v / base.v - 1) * 100, approx: false };
  }
  const steam = data?.change?.[`d${days}`];
  return Number.isFinite(steam) ? { pct: steam, approx: true } : null;
}

// $2,285,344 → "$2.29M"
export function compactUsd(v) {
  if (!Number.isFinite(v)) return "—";
  if (v >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `$${(v / 1e6).toFixed(2)}M`;
  if (v >= 1e3) return `$${(v / 1e3).toFixed(1)}K`;
  return `$${v.toFixed(0)}`;
}
