import { undercutBy, withListing } from './listing';

const now = 1767000000000;
const item = { id: 1, itemName: 'AK-47 | Slate (Field-Tested)', purchasePrice: 4 };
const prices = { [item.itemName]: { csfloat: { priceUsd: 4.5, at: now }, youpin: { priceUsd: 4.2, at: now } } };

test('sets and clears a listing', () => {
  const listed = withListing(item, { platform: 'csfloat', price: 5 }, now);
  expect(listed.listed).toEqual({ platform: 'csfloat', price: 5, at: now });
  expect(withListing(listed, null)).toEqual(item);
});

test('undercut only by a lower price on the same market', () => {
  const at = (platform, price) => undercutBy(withListing(item, { platform, price }, now), prices, now);
  expect(at('csfloat', 5)).toBe(4.5);
  expect(at('csfloat', 4.5)).toBeNull();
  expect(at('youpin', 4.5)).toBe(4.2);
  expect(at('buff163', 5)).toBeNull();
  expect(undercutBy(item, prices, now)).toBeNull();
});
