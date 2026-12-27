import { dayLabel, dayRecap, recapDays, recapPostText } from './dayRecap';

const sale = (id, dateSold, purchasePrice, profit, more = {}) => ({
  id, itemName: `AK-47 | Skin ${id} (Field-Tested)`, sold: true, datePurchased: '2026-12-01', dateSold,
  purchasePrice, profit, profitPercent: purchasePrice ? (profit / purchasePrice) * 100 : 0, ...more,
});
const items = [
  sale(1, '2026-12-27', 100, -5),
  sale(2, '2026-12-27', 100, 25),
  sale(3, '2026-12-26', 50, 10),
  sale(4, '2026-12-27', 0, -2, { isTransaction: true }),
  sale(5, '2026-12-27', 80, 0, { swap: true }),
  { id: 6, itemName: 'AWP | Held (Factory New)', sold: false, datePurchased: '2026-12-27', purchasePrice: 40 },
];

test('days with a sale or a purchase, newest first', () => {
  expect(recapDays(items)).toEqual(['2026-12-27', '2026-12-26', '2026-12-01']);
  expect(recapDays([items[3]])).toEqual([]);
});

test('a day counts its skins only: no fees, no plain swaps', () => {
  const r = dayRecap(items, '2026-12-27');
  expect(r.sales.map((i) => i.id)).toEqual([2, 1]);
  expect(r.bought.map((i) => i.id)).toEqual([6]);
  expect(r).toMatchObject({ profit: 20, roi: 10, spent: 40 });
  expect(r.trend).toHaveLength(14);
  expect(r.trend.slice(-3)).toEqual([0, 10, 20]);
});

test('the post text follows what the picture shows', () => {
  const r = dayRecap(items, '2026-12-27');
  const text = recapPostText(r);
  expect(text).toContain('+$20.00 profit (+10.0% ROI)');
  expect(text).toContain('Sold 2 skins, bought 1');
  expect(text).toContain('Best trade: AK-47 | Skin 2 +$25.00');
  expect(recapPostText(r, { showAmounts: false, showBought: false })).not.toMatch(/\$|bought/);
  expect(recapPostText(dayRecap(items, '2026-12-01'))).toContain('Bought 4 skins for $330.00');
});

test('day names', () => {
  expect(dayLabel('2026-12-27', '2026-12-27')).toBe('Today, Dec 27');
  expect(dayLabel('2026-12-26', '2026-12-27')).toBe('Yesterday, Dec 26');
  expect(dayLabel('2026-12-20', '2026-12-27')).toBe('Sun, Dec 20, 2026');
});
