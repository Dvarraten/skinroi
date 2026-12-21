import { hasImportedInventory } from './steamImport';

test('knows an imported portfolio', () => {
  expect(hasImportedInventory([])).toBe(false);
  expect(hasImportedInventory([{ itemName: 'A' }])).toBe(false); // manual add
  expect(hasImportedInventory([{ itemName: 'A', addedVia: 'trades', assetid: '1', acquiredAt: 5 }])).toBe(false);
  expect(hasImportedInventory([{ itemName: 'A', assetid: '1', acquiredAt: 5 }])).toBe(false); // older trade add
  expect(hasImportedInventory([{ itemName: 'A', addedVia: 'steam-import', assetid: '1' }])).toBe(true);
  expect(hasImportedInventory([{ itemName: 'A', assetid: '1' }])).toBe(true); // older import
});
