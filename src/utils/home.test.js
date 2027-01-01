import { anyPriced, bestToSell, latestSales, tradeableToday } from './home';

const DAY = 24 * 60 * 60 * 1000;
const now = new Date(2027, 0, 10, 12).getTime();
const price = (usd) => ({ youpin: { priceUsd: usd, at: now - 1000 } });
const item = (over) => ({ id: 1, itemName: 'AK-47 | Redline (Field-Tested)', purchasePrice: 30, ...over });
const prices = { 'AK-47 | Redline (Field-Tested)': price(50), 'AWP | Asiimov (Field-Tested)': price(200) };

test('the most profitable skins first, copies of one skin on one row', () => {
  const rows = bestToSell([
    item({ id: 1 }), item({ id: 2, purchasePrice: 20 }), item({ id: 3, purchasePrice: 500 }),
    item({ id: 4, itemName: 'AWP | Asiimov (Field-Tested)', purchasePrice: 100 }),
  ], prices, { now });
  expect(rows.map((r) => [r.item.id, r.count])).toEqual([[4, 1], [2, 2]]);
  expect(rows[0].market).toBe('youpin');
  expect(rows[0].roi).toBeCloseTo(rows[0].profit / 100);
});

test('only what can be sold now: no hold, listing, sale, missing cost or old price', () => {
  const out = [
    { pending: true }, { listed: { platform: 'csfloat' } }, { sold: true }, { purchasePrice: 0 }, { acquiredAt: now - 2 * DAY },
  ].map(item);
  expect(bestToSell(out, prices, { now })).toEqual([]);
  expect(bestToSell([item()], prices, { now: now + 2 * DAY })).toEqual([]);
  expect(bestToSell([item({ acquiredAt: now - 8 * DAY })], prices, { now })).toHaveLength(1);
});

test('no price is not the same as no profit', () => {
  expect(anyPriced([item({ purchasePrice: 900 })], prices, now)).toBe(true);
  expect(anyPriced([item()], {}, now)).toBe(false);
});

test('skins whose trade hold ends today', () => {
  const list = [
    item({ id: 1, acquiredAt: now - 7 * DAY }), item({ id: 2, acquiredAt: now - 6 * DAY }), item({ id: 3 }),
    item({ id: 4, pending: true, expectedDelivery: now + 60000 }), item({ id: 5, acquiredAt: now - 7 * DAY, sold: true }),
  ];
  expect(tradeableToday(list, now).map((i) => i.id)).toEqual([1, 4]);
});

test('the latest sales first, without deposits', () => {
  const list = [
    item({ id: 1, sold: true, dateSold: '2027-01-02' }), item({ id: 2, sold: true, soldAt: now }),
    item({ id: 3, sold: true, soldAt: now + 1, isTransaction: true }), item({ id: 4, sold: true, dateSold: '2027-01-05' }), item({ id: 5 }),
  ];
  expect(latestSales(list).map((i) => i.id)).toEqual([2, 4]);
});
