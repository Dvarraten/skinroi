import { daysHeld, itemHistory } from './itemHistory';

const copy = (id, datePurchased, more = {}) => ({ id, itemName: 'AK-47 | Redline (Field-Tested)', datePurchased, purchasePrice: 10, ...more });

test('every copy of the same skin, newest first, with the average of the sold ones', () => {
  const items = [
    copy(1, '2026-10-01', { sold: true, dateSold: '2026-10-15', profit: 4 }),
    copy(2, '2026-12-01'),
    copy(3, '2026-11-01', { sold: true, dateSold: '2026-11-02', profit: -1 }),
    { ...copy(4, '2026-12-05'), itemName: 'AK-47 | Redline (Minimal Wear)' },
  ];
  const h = itemHistory(items, items[1]);
  expect(h.copies.map((c) => c.id)).toEqual([2, 3, 1]);
  expect(h).toMatchObject({ soldCount: 2, profit: 3, avgProfit: 1.5 });
  expect(itemHistory(items, items[3]).avgProfit).toBeNull();
});

test('phases are different skins', () => {
  const knife = (id, itemName, paintIndex) => ({ ...copy(id, '2026-12-01'), itemName, paintIndex });
  const items = [
    knife(1, '★ Karambit | Doppler Phase 2 (Factory New)'),
    knife(2, '★ Karambit | Doppler (Factory New)', 419),
    knife(3, '★ Karambit | Doppler (Factory New)', 415),
  ];
  expect(itemHistory(items, items[0]).copies.map((c) => c.id)).toEqual([1, 2]);
});

test('days held stop at the sale', () => {
  expect(daysHeld(copy(1, '2026-10-01', { sold: true, dateSold: '2026-10-15' }))).toBe(14);
  expect(daysHeld(copy(1, '2026-12-01'), Date.parse('2026-12-04T12:00:00Z'))).toBe(3);
  expect(daysHeld(copy(1, ''))).toBeNull();
});
