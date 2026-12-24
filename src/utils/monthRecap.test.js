import { monthLabel, monthRecap, recapMonths } from './monthRecap';

const sale = (id, dateSold, purchasePrice, profit, more = {}) => ({
  id, itemName: `Item ${id}`, sold: true, datePurchased: '2026-11-20', dateSold, purchasePrice, profit, ...more,
});
const items = [
  sale(1, '2026-12-03', 100, 20),
  sale(2, '2026-12-10', 100, -5),
  sale(3, '2026-11-30', 50, 10),
  sale(4, '2026-12-10', 0, -2, { isTransaction: true }),
  { id: 5, itemName: 'Held', sold: false, datePurchased: '2026-12-04', purchasePrice: 10 },
];

test('months with sales, newest first; a transaction alone makes no month', () => {
  expect(recapMonths(items)).toEqual(['2026-12', '2026-11']);
  expect(recapMonths([sale(9, '2026-10-01', 0, -1, { isTransaction: true })])).toEqual([]);
  expect(monthLabel('2026-12')).toBe('December 2026');
});

test('a month counts its own sales, with fees in the profit but not as sales', () => {
  const r = monthRecap(items, '2026-12');
  expect(r.profit).toBe(13);
  expect(r.roi).toBeCloseTo(6.5);
  expect(r).toMatchObject({ salesCount: 2, winRate: 50, boughtCount: 1, daysInMonth: 31 });
  expect(r.best.id).toBe(1);
});

test('the curve starts at zero and stops at the last sale', () => {
  const { curve } = monthRecap(items, '2026-12');
  expect(curve).toHaveLength(11);
  expect([curve[0], curve[2], curve[3], curve[10]]).toEqual([0, 0, 20, 13]);
});
