import { planMissing } from './inventorySync';

const NOW = Date.parse('2026-12-21T12:00:00Z');
const OLD = '2026-11-01';
const item = (id, itemName, extra = {}) => ({ id, itemName, purchasePrice: 10, sold: false, datePurchased: OLD, ...extra });
const row = (assetid, name, extra = {}) => ({ assetid, name, ...extra });
const ids = (r) => r.missing.map((i) => i.id);

test('items whose assetid is in the inventory are found', () => {
  const r = planMissing([item(1, 'A', { assetid: '11' }), item(2, 'B', { assetid: '22' })], [row('11', 'A')], { now: NOW });
  expect(ids(r)).toEqual([2]);
});

test('sold items, transactions and pending items are never listed', () => {
  const items = [
    item(1, 'A', { sold: true }),
    item(2, 'Deposit', { isTransaction: true }),
    item(3, 'C', { pending: true }),
  ];
  const r = planMissing(items, [], { now: NOW });
  expect(ids(r)).toEqual([]);
  expect(r.skipped).toBe(1);
});

test('items bought in the last 8 days are skipped, not missing', () => {
  const items = [
    item(1, 'A', { acquiredAt: NOW - 3 * 86400000, assetid: '1' }),
    item(2, 'B', { datePurchased: '2026-12-18' }),
    item(3, 'C', { acquiredAt: NOW - 20 * 86400000 }),
  ];
  const r = planMissing(items, [], { now: NOW });
  expect(ids(r)).toEqual([3]);
  expect(r.skipped).toBe(2);
});

test('a lost assetid with the same name and float counts as found', () => {
  const items = [item(1, 'A', { assetid: 'old', floatValue: 0.123456789 })];
  const r = planMissing(items, [row('new', 'A', { floatValue: 0.123456789 })], { now: NOW });
  expect(ids(r)).toEqual([]);
});

test('a lost assetid with a slightly different float still counts as found', () => {
  // e.g. a Talon Knife whose assetid changed after trade protection and whose
  // float was typed with 4 decimals
  const items = [item(1, '★ Talon Knife | Boreal Forest (Field-Tested)', { assetid: 'old', floatValue: 0.2345 })];
  const r = planMissing(items, [row('new', '★ Talon Knife | Boreal Forest (Field-Tested)', { floatValue: 0.234519 })], { now: NOW });
  expect(ids(r)).toEqual([]);
});

test('with fewer copies in Steam, the one whose float is gone is missing', () => {
  const items = [item(1, 'A', { floatValue: 0.2 }), item(2, 'A', { floatValue: 0.31 })];
  const r = planMissing(items, [row('x', 'A', { floatValue: 0.3101 })], { now: NOW });
  expect(ids(r)).toEqual([1]);
});

test('items without a float are counted against copies by name', () => {
  const items = [item(1, 'Case'), item(2, 'Case'), item(3, 'Case')];
  const r = planMissing(items, [row('a', 'Case'), row('b', 'Case')], { now: NOW });
  expect(r.missing).toHaveLength(1);
});

test('a copy claimed by assetid is not used again for a name match', () => {
  const items = [item(1, 'Case', { assetid: 'a' }), item(2, 'Case')];
  const r = planMissing(items, [row('a', 'Case')], { now: NOW });
  expect(ids(r)).toEqual([2]);
});

test('float matches win over name-only guesses', () => {
  const items = [item(1, 'A'), item(2, 'A', { floatValue: 0.5 })];
  const r = planMissing(items, [row('x', 'A', { floatValue: 0.5 })], { now: NOW });
  expect(ids(r)).toEqual([1]);
});

test('items in a storage unit are kept apart from missing ones', () => {
  const items = [item(1, 'A', { assetid: '11', inStorage: true }), item(2, 'B', { assetid: '22' })];
  const r = planMissing(items, [], { now: NOW });
  expect(r.missing.map((it) => it.id)).toEqual([2]);
  expect(r.stored.map((it) => it.id)).toEqual([1]);
});

test('with an older inventory copy, items it could not have shown are skipped', () => {
  // Read 3 days ago: an item bought 9 days ago was still protected then.
  const items = [
    item(1, 'A', { acquiredAt: NOW - 9 * 86400000 }),
    item(2, 'B', { acquiredAt: NOW - 1 * 86400000 }),
    item(3, 'C', { acquiredAt: NOW - 20 * 86400000 }),
  ];
  const r = planMissing(items, [], { now: NOW - 3 * 86400000 });
  expect(ids(r)).toEqual([3]);
  expect(r.skipped).toBe(2);
});

test('an item still on trade hold is skipped, however long ago it was bought', () => {
  const item = (id, itemName, extra) => ({ id, itemName, sold: false, datePurchased: '2026-01-01', ...extra });
  const held = [
    { assetid: '900', name: 'AK', floatValue: 0.25 },
    { assetid: '901', name: 'Case' },
    { assetid: '902', name: 'Gloves' },
  ];
  const items = [
    item(1, 'AK', { assetid: '1', floatValue: 0.25 }),
    item(2, 'Case', { assetid: '2', tradeid: 't' }),
    item(3, 'Gloves', { assetid: '902' }),
    // Another float, and a case that never was locked: both really gone.
    item(4, 'AK', { assetid: '3', floatValue: 0.5 }),
    item(5, 'Case', { assetid: '4' }),
  ];
  const plan = planMissing(items, [], { held });
  expect(plan.missing.map((i) => i.id)).toEqual([4, 5]);
  expect(plan.skipped).toBe(3);
});
