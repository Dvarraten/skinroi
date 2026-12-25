import { knownPrice, priceQuestion } from './priceCheck';

const now = 1767000000000;
const item = { itemName: 'AK-47 | Slate (Field-Tested)' };

test('knows the market price first, then what was paid before', () => {
  const prices = { [item.itemName]: { youpin: { priceUsd: 5, at: now }, csfloat: { priceUsd: 4.5, at: now } } };
  const items = [3, 4, 40].map((purchasePrice) => ({ ...item, purchasePrice }));
  expect(knownPrice(item, { prices, items, now })).toEqual({ usd: 4.5, from: 'market' });
  expect(knownPrice(item, { items, now })).toEqual({ usd: 4, from: 'history' });
  expect(knownPrice(item, { now })).toBeNull();
});

test('asks only when the price is far off', () => {
  const ref = { usd: 62, from: 'market' };
  expect(priceQuestion(620, ref)).toBe('Is $620 right? The lowest listing is about $62.00.');
  expect(priceQuestion(6.2, ref)).toContain('$6.20');
  expect(priceQuestion(90, ref)).toBeNull();
  expect(priceQuestion(0.03, { usd: 0.4, from: 'market' })).toBeNull();
  expect(priceQuestion(620, null)).toBeNull();
});
