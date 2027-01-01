import { buildDemoTrend } from "./demoSnipes";
import { dayTicks, trendChange, trendRows } from "./dealTrend";

const DAY = 24 * 60 * 60 * 1000;
const NOW = 1_800_000_000_000;
const trend = {
  times: [NOW - 20 * DAY, NOW - 10 * DAY, NOW - 5 * DAY, NOW],
  series: { csfloat: [null, 1000, 1100, 1200], youpin: [null, null, 2000, 1900] },
};
const markets = { buy: "csfloat", sell: "youpin" };

test("trendRows converts, cuts to the period and drops the empty start", () => {
  expect(trendRows(trend, { ...markets, days: 30, rate: 2 }).map((r) => r.buy)).toEqual([20, 22, 24]);
  expect(trendRows(trend, { ...markets, days: 7 })).toHaveLength(2);
  expect(trendRows(null, { ...markets, days: 7 })).toEqual([]);
});

test("dayTicks are midnights inside the period, each day once", () => {
  const ticks = dayTicks([{ t: NOW - 7 * DAY }, { t: NOW }], 7);
  expect(ticks).toHaveLength(7);
  expect(ticks.every((t) => new Date(t).getHours() === 0)).toBe(true);
  expect(dayTicks([], 7)).toEqual([]);
});

test("trendChange compares the first and last price", () => {
  const rows = trendRows(trend, { ...markets, days: 30 });
  expect(trendChange(rows, "buy")).toEqual({ last: 12, change: expect.closeTo(0.2) });
  expect(trendChange(rows, "sell").change).toBeCloseTo(-0.05);
  expect(trendChange(rows.slice(0, 1), "buy")).toBe(null);
});

test("an example deal's trend ends at the prices on its row and never changes", () => {
  const ask = { name: "AK-47 | Redline (Field-Tested)", markets: ["csfloat", "youpin"], pricesUsd: [31, 35.2], days: 30 };
  const made = buildDemoTrend(ask, NOW);
  expect(made.series.csfloat.at(-1)).toBe(3100);
  expect(made.series.youpin.at(-1)).toBe(3520);
  expect(buildDemoTrend(ask, NOW)).toEqual(made);
});
