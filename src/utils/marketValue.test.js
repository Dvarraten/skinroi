import { cheapestListing, demoFeed, inventoryValue } from './marketValue';

const feed = {
  markets: ['skinport', 'whitemarket'],
  fees: { skinport: 0.08, whitemarket: 0.05 },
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
