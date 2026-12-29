import { groupInventory, countUnhandled } from './inventoryImport';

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

test('an item added while on trade hold is not offered again under its new assetid', () => {
  const rows = [
    { assetid: 'new-1', name: 'AK-47 | Slate (Field-Tested)', floatValue: 0.25 },
    { assetid: 'new-2', name: 'AK-47 | Slate (Field-Tested)', floatValue: 0.31 },
    { assetid: 'new-3', name: 'Fracture Case' },
  ];
  const held = (itemName, floatValue) => ({ itemName, floatValue, assetid: 'gone', sold: false, datePurchased: new Date().toISOString().slice(0, 10) });
  const left = groupInventory(rows, [held('AK-47 | Slate (Field-Tested)', 0.25), held('Fracture Case')]);
  expect(left.flatMap((g) => g.copies.map((c) => c.assetid))).toEqual(['new-2']);
  const old = groupInventory(rows, [{ ...held('Fracture Case'), datePurchased: '2026-01-01' }]);
  expect(old).toHaveLength(3);
});
