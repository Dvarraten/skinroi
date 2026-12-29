import { cheapestListing, demoFeed, inventoryValue, priceSource } from './marketValue';
import { setFeeOverrides } from './platformFees';

const feed = {
  markets: ['skinport', 'whitemarket'],
  at: { skinport: 1 },
  prices: { 'Fracture Case': [100, 80], '★ Karambit | Doppler (Factory New)': [100, 0], '★ Karambit | Doppler (Factory New)|Ruby': [900, 0] },
};
const fractureCase = { name: 'Fracture Case' };
const ruby = { name: '★ Karambit | Doppler (Factory New)', paintIndex: 415 };

test('each copy counts at its cheapest market, less that market\'s fee', () => {
  expect(inventoryValue([fractureCase, fractureCase, { name: 'Nobody sells this' }], feed))
    .toEqual({ total: 160, net: 152, priced: 2, count: 3 });
  expect(cheapestListing({ name: 'constructor' }, feed)).toBeNull();
});

test('a Doppler is priced by its phase', () => {
  expect(cheapestListing(ruby, feed).cents).toBe(900);
  expect(cheapestListing({ ...ruby, paintIndex: 416 }, feed)).toBeNull();
});

test('the demo has prices of its own', () => {
  expect(cheapestListing(fractureCase, demoFeed([{ ...fractureCase, demoPrice: 1 }])).cents).toBe(107);
});

test('the user\'s own fee counts, and a Doppler without a phase has no price', () => {
  setFeeOverrides({ whitemarket: 0 });
  expect(inventoryValue([fractureCase], feed).net).toBe(80);
  setFeeOverrides({});
  expect(cheapestListing({ name: ruby.name }, feed)).toBeNull();
  expect(priceSource(feed)).toBe('lowest listing on Skinport');
});
