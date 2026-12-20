import { portfolioStats, periodStats } from './portfolioStats';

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
