import { daySummary, groupRows, matchPurchases, missedFinds, summary } from "./watchResults";
import { alertScore, priceTrend } from "./watchProfit";

const now = new Date(2026, 11, 23, 20).getTime();
const HOUR = 3600e3;
const alert = (id, extra) => ({ id, name: "AK-47 | Redline (Field-Tested)", priceUsd: 100, buffUsd: 115, float: 0.2 + id / 100, paintSeed: id, state: "listed", foundAt: now - 5 * HOUR, listedAt: now - 5 * HOUR, reasons: [{ type: "buff", pct: 13 }], ...extra });

test("counts what sold, how fast, and leaves the last hour out of the share", () => {
  const s = summary([
    alert(1, { state: "sold", soldAt: now - 4.5 * HOUR }),
    alert(2, { state: "sold", soldAt: now - 2 * HOUR }),
    alert(3),
    alert(4, { foundAt: now - 1000, listedAt: now - 1000 }),
  ], now);
  expect(s).toMatchObject({ alerts: 4, sold: 2, bought: 0, medianMs: 1.75 * HOUR });
  expect(s.withinHour).toBeCloseTo(1 / 3);
});

test("a portfolio item with the same float is the purchase, an older one is not", () => {
  const item = { itemName: "AK-47 | Redline (Field-Tested)", floatValue: 0.21, purchasePrice: 99, datePurchased: "2026-12-23" };
  const [a, b] = matchPurchases([alert(1), alert(2)], [item, { ...item, floatValue: 0.22, datePurchased: "2026-11-01" }]);
  expect(a).toMatchObject({ state: "sold", boughtUsd: 99, item });
  expect(b.boughtUsd).toBeUndefined();
  // Four typed decimals need the same seed.
  const typed = (paintSeed) => matchPurchases([alert(1, { float: 0.21004 })], [{ ...item, paintSeed }])[0].boughtUsd;
  expect(typed(1)).toBe(99);
  expect(typed(7)).toBeUndefined();
});

test("missed finds: sold, not mine, best first", () => {
  const list = [alert(1), alert(2, { state: "sold" }), alert(3, { state: "sold", buffUsd: 140 }), alert(4, { state: "sold", boughtUsd: 100 }), alert(5, { state: "sold", buffUsd: 90 })];
  expect(missedFinds(list).map((r) => r.id)).toEqual([3, 2]);
});

test("groups by how far under Buff163 it was", () => {
  const rows = groupRows([alert(1), alert(2, { reasons: [{ type: "buff", pct: 5 }] }), alert(3, { reasons: [] })], "buff", now);
  expect(rows.map((r) => r.alerts)).toEqual([0, 1, 0, 1]);
});

test("a day: profit, value against the snapshot before, its alerts", () => {
  const items = [
    { purchasePrice: 100, profit: 8, sold: true, dateSold: "2026-12-23", datePurchased: "2026-12-01" },
    { purchasePrice: 50, datePurchased: "2026-12-23" },
    { purchasePrice: 900, isTransaction: true, datePurchased: "2026-12-23" },
  ];
  const d = daySummary({ day: "2026-12-23", items, results: [alert(1), alert(2, { foundAt: now - 30 * HOUR })], valueHistory: [{ d: "2026-12-20", market: 1000 }, { d: "2026-12-23", market: 1040 }] });
  expect(d).toMatchObject({ profit: 8, roi: 0.08, spent: 50, value: 1040, valueChange: 40, valueSince: "2026-12-20" });
  expect(d.alerts).toHaveLength(1);
});

test("score: more profit, liquidity and a rising price give more; one odd price counts half", () => {
  const base = { priceUsd: 100, buffUsd: 110, youpinUsd: 109, liquidity: 80 };
  const s = (extra) => alertScore({ ...base, ...extra }).score;
  expect(s({ buffUsd: 120, youpinUsd: 119 })).toBeGreaterThan(s());
  expect(s({ liquidity: 40 })).toBeLessThan(s());
  expect(s({ trendPct: 8 })).toBeGreaterThan(s());
  expect(s({ trendPct: 0 })).toBe(s());
  expect(alertScore({ priceUsd: 100, buffUsd: 140, youpinUsd: 100, liquidity: 80 }).roi).toBeLessThan(alertScore({ priceUsd: 100, buffUsd: 140, liquidity: 80 }).roi + 1);
  expect(alertScore({ priceUsd: 100, liquidity: 80 })).toBeNull();
});

test("trend: medians, so one rare copy doesn't move it; null with few sales", () => {
  const day = (n, avg_price) => ({ day: new Date(now - n * 86400e3).toISOString(), count: 1, avg_price });
  const graph = [...Array(28)].map((_, i) => day(i, i < 8 ? 95 : 100));
  graph[2].avg_price = 900;
  expect(priceTrend(graph, now)).toBe(-5);
  expect(priceTrend(graph.slice(0, 10), now)).toBeNull();
  expect(priceTrend(null, now)).toBeNull();
});
