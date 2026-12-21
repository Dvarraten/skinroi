import { groupInventory } from './inventoryImport';

const row = (assetid, name, extra = {}) => ({ assetid, name, ...extra });

test('dismissed asset ids are left out of the import list', () => {
  const rows = [row('1', 'A', { floatValue: 0.1 }), row('2', 'B', { floatValue: 0.2 }), row('3', 'Case'), row('4', 'Case')];
  const groups = groupInventory(rows, [], { dismissed: new Set(['2', '3']) });
  expect(groups.map((g) => [g.name, g.copies.length])).toEqual([['A', 1], ['Case', 1]]);
});
