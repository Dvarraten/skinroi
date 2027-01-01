// What the price trend in Snipes shows of an answer from /api/snipes?trend=1.

const DAY_MS = 24 * 60 * 60 * 1000;

// The last `days` as [{ t, buy, sell }] in the display currency. Points before either
// market has a price are left out.
export function trendRows(trend, { buy, sell, days, rate = 1 }) {
  if (!trend?.times?.length) return [];
  const at = (id, i) => {
    const cents = trend.series?.[id]?.[i];
    return cents == null ? null : (cents / 100) * rate;
  };
  const from = trend.times[trend.times.length - 1] - days * DAY_MS;
  const rows = trend.times.map((t, i) => ({ t, buy: at(buy, i), sell: at(sell, i) })).filter((r) => r.t >= from);
  const first = rows.findIndex((r) => r.buy != null || r.sell != null);
  return first < 0 ? [] : rows.slice(first);
}

// Where the time axis has its dates: local midnights, so no date comes twice.
export function dayTicks(rows, days) {
  if (!rows.length) return [];
  const every = days <= 7 ? 1 : days <= 30 ? 5 : 15;
  const ticks = [];
  const day = new Date(rows[rows.length - 1].t);
  day.setHours(0, 0, 0, 0);
  for (; day.getTime() >= rows[0].t; day.setDate(day.getDate() - every)) ticks.unshift(day.getTime());
  return ticks;
}

// First to last price of one line: { last, change } (0.05 = up 5 %), null without two prices.
export function trendChange(rows, key) {
  const priced = rows.filter((r) => r[key] != null);
  if (priced.length < 2) return null;
  const last = priced[priced.length - 1][key];
  return { last, change: last / priced[0][key] - 1 };
}
