import { portfolioStats, periodStats, periodOverview, dailyProfit } from './portfolioStats';

const DAY = 24 * 60 * 60 * 1000;
const iso = (msAgo) => new Date(Date.now() - msAgo).toISOString();

const items = [
  { purchasePrice: 100, profit: 20, sold: true, datePurchased: iso(60 * DAY), dateSold: iso(3 * DAY) },
  { purchasePrice: 50, profit: -10, sold: true, datePurchased: iso(80 * DAY), dateSold: iso(40 * DAY) },
  { purchasePrice: 30, profit: 0, sold: false, datePurchased: iso(2 * DAY) },
  { purchasePrice: 70, profit: 0, sold: false, datePurchased: iso(200 * DAY) },
];

test('all time matches portfolioStats', () => {
  const all = periodStats(items, null);
  const s = portfolioStats(items);
  expect(all.profit).toBe(s.totalProfit);
  expect(all.soldFor).toBe(s.totalSold);
  expect(all.soldCount).toBe(s.totalSoldCount);
  expect(all.invested).toBe(s.totalInvested);
});

test('30 days counts sales and purchases inside the window only', () => {
  const p = periodStats(items, Date.now() - 30 * DAY);
  expect(p.profit).toBe(20);
  expect(p.soldFor).toBe(120);
  expect(p.soldCount).toBe(1);
  expect(p.invested).toBe(30);
  expect(p.boughtCount).toBe(1);
  expect(p.roi).toBeCloseTo(20);
});

test('empty period gives zeros', () => {
  const p = periodStats(items, Date.now() + DAY);
  expect(p).toEqual({ profit: 0, soldFor: 0, soldCount: 0, invested: 0, boughtCount: 0, roi: 0 });
});

describe('periodOverview', () => {
  const now = new Date(2026, 11, 22, 12).getTime();
  const sale = (dateSold, profit, purchasePrice = 100) => ({ sold: true, datePurchased: '2026-01-01', dateSold, profit, purchasePrice });
  const sum = (steps, key) => steps.reduce((t, s) => t + s[key], 0);

  test('30 days is one step per day, today last', () => {
    const o = periodOverview([sale('2026-12-22', 10), sale('2026-11-23', -4), sale('2026-11-22', 99)], 30, now);
    expect(o.steps).toHaveLength(30);
    expect(o.steps[29]).toMatchObject({ from: '2026-12-22', to: '2026-12-22', profit: 10, sales: 1 });
    expect(o.steps[0]).toMatchObject({ from: '2026-11-23', profit: -4 });
    expect(o.profit).toBe(6);
  });

  test('longer periods are grouped and still add up to the totals', () => {
    const list = [sale('2026-12-20', 10), sale('2026-10-01', 5), sale('2025-02-03', -7, 40), sale('2026-12-23', 1)];
    for (const days of [90, null]) {
      const o = periodOverview(list, days, now);
      expect(o.steps.length).toBeLessThanOrEqual(30);
      expect(sum(o.steps, 'profit')).toBeCloseTo(o.profit);
      expect(sum(o.steps, 'sales')).toBe(o.soldCount);
      expect(o.steps[o.steps.length - 1].runningRoi).toBeCloseTo(o.roi);
    }
    expect(periodOverview(list, null, now).steps[0].from).toBe('2025-02-03');
  });

  test('no sales: flat steps without an ROI', () => {
    const o = periodOverview([], null, now);
    expect(o.steps).toHaveLength(7);
    expect(o.steps.every((s) => s.profit === 0 && s.runningRoi === null)).toBe(true);
  });
});

describe('dailyProfit', () => {
  const now = new Date(2026, 10, 20, 12).getTime();
  const sale = (dateSold, profit) => ({ sold: true, dateSold, profit, purchasePrice: 1 });

  test('has a row for every day, also those without a sale', () => {
    const rows = dailyProfit([sale('2026-11-15', 5), sale('2026-11-18', -2), sale('2026-11-18', 1), sale('2026-10-01', 9)], 7, now);
    expect(rows.map((r) => r.date)).toEqual(['14', '15', '16', '17', '18', '19', '20'].map((d) => `2026-11-${d}`));
    expect(rows.map((r) => r.profit)).toEqual([0, 5, 0, 0, -1, 0, 0]);
    expect(rows[4].count).toBe(2);
  });
  test('all time starts at the first sale; no sales gives no rows', () => {
    const rows = dailyProfit([sale('2026-10-01', 9)], null, now);
    expect(rows[0]).toEqual({ date: '2026-10-01', profit: 9, count: 1 });
    expect(rows).toHaveLength(51);
    expect(dailyProfit([sale('2026-10-01', 9)], 7, now)).toEqual([]);
  });
});
