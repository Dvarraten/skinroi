import { groupInventory, countUnhandled, notWaiting } from './inventoryImport';

const row = (assetid, name, extra = {}) => ({ assetid, name, ...extra });

test('dismissed asset ids are left out of the import list', () => {
  const rows = [row('1', 'A', { floatValue: 0.1 }), row('2', 'B', { floatValue: 0.2 }), row('3', 'Case'), row('4', 'Case')];
  const groups = groupInventory(rows, [], { dismissed: new Set(['2', '3']) });
  expect(groups.map((g) => [g.name, g.copies.length])).toEqual([['A', 1], ['Case', 1]]);
});

test('countUnhandled: tracked, dismissed and same-name manual items count as handled', () => {
  const rows = [
    { assetid: '1', name: 'AK-47 | Slate (Field-Tested)' },
    { assetid: '2', name: 'AK-47 | Slate (Field-Tested)' },
    { assetid: '3', name: 'AWP | Asiimov (Field-Tested)' },
    { assetid: '4', name: 'Glock-18 | Fade (Factory New)' },
  ];
  expect(countUnhandled(rows, [])).toBe(4);
  const items = [
    { itemName: 'AWP | Asiimov (Field-Tested)', assetid: '3', sold: false },
    { itemName: 'AK-47 | Slate (Field-Tested)', sold: false }, // added by hand, no assetid
    { itemName: 'AK-47 | Slate (Field-Tested)', sold: true },
  ];
  expect(countUnhandled(rows, items)).toBe(2);
  expect(countUnhandled(rows, items, new Set(['4']))).toBe(1);
  expect(countUnhandled(rows, items, new Set(['2', '4']))).toBe(0);
});

test('an item imported while on trade hold is not offered again under its new assetid', () => {
  const rows = [
    row('new-1', 'AK', { floatValue: 0.2500000001 }),
    row('new-2', 'AK', { floatValue: 0.31 }),
    row('new-3', 'Case'),
  ];
  const item = (itemName, floatValue, extra) => ({ itemName, floatValue, assetid: 'gone', sold: false, ...extra });
  const onHold = { importedOnHold: true };
  const left = groupInventory(rows, [item('AK', 0.25, onHold), item('Case', undefined, onHold)]);
  expect(left.flatMap((g) => g.copies.map((c) => c.assetid))).toEqual(['new-2']);
});

test('a tracked copy under another assetid is not offered again', () => {
  const rows = [row('900', 'AK', { floatValue: 0.25, tradeHold: true }), row('901', 'AK', { floatValue: 0.25000001 + 0.1 }), row('902', 'Case', { tradeHold: true })];
  const item = (itemName, extra) => ({ itemName, assetid: '500', sold: false, ...extra });
  const ids = (items) => groupInventory(rows, items).flatMap((g) => g.copies.map((c) => c.assetid));
  // Added from a Trades entry: by float, and without one only a locked copy.
  expect(ids([item('AK', { floatValue: 0.25 })])).toEqual(['901', '902']);
  expect(ids([item('Case', { tradeid: 't1' })])).toEqual(['900', '901']);
  // No float and not from a trade, or sold: nothing is claimed.
  expect(ids([item('Case'), item('AK', { floatValue: 0.25, sold: true })])).toHaveLength(3);
});

test('locked items waiting on Trades are left to Trades', () => {
  const held = [row('1', 'AK', { floatValue: 0.25 }), row('2', 'Case'), row('3', 'Case')];
  const incoming = [{ assetid: 'x', marketHashName: 'AK', floatValue: 0.25 }, { assetid: '3', marketHashName: 'Case' }];
  expect(notWaiting(held, incoming).map((r) => r.assetid)).toEqual(['2']);
});
