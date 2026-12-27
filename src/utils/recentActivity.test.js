import { mergeRecent, portfolioRecentRows } from './recentActivity';

const H = 60 * 60 * 1000;
const NOW = Date.UTC(2026, 11, 21, 0, 0, 0);

const autoAdded = (over = {}) => ({
  id: NOW - 26 * H, itemName: 'AK-47 | Redline (Field-Tested)', purchasePrice: 12,
  platform: 'csfloat', acquiredAt: NOW - 27 * H, assetid: '111', sold: false, ...over,
});

test('items auto-added before the log existed still show', () => {
  const rows = mergeRecent([], [autoAdded()], NOW);
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ kind: 'added', at: NOW - 26 * H, price: 12, platform: 'csfloat' });
});

test('newer portfolio rows come before an older log row', () => {
  const old = { key: 'in-9-1', kind: 'added', name: 'Old', at: NOW - 4 * 24 * H, count: 1 };
  const rows = mergeRecent([old], [autoAdded()], NOW);
  expect(rows.map((r) => r.name)).toEqual(['AK-47 | Redline (Field-Tested)', 'Old']);
});

test('a logged add is not shown twice', () => {
  const item = autoAdded({ addedVia: 'csfloat-auto' });
  const logged = { key: 'auto-in-111', kind: 'added', auto: true, name: item.itemName, at: item.id + 50 };
  expect(mergeRecent([logged], [item], NOW)).toEqual([logged]);
  const byName = { key: 'in-222-5', kind: 'added', name: item.itemName, at: item.id - 1000, count: 2 };
  expect(mergeRecent([byName], [item, { ...item, id: item.id + 1, assetid: '333' }], NOW)).toEqual([byName]);
});

test('Steam import, Add page and old items are left out', () => {
  const items = [
    autoAdded({ acquiredAt: undefined }), // Steam import: assetid, no trade time
    { id: NOW - H, itemName: 'Manual', purchasePrice: 5 }, // Add page
    autoAdded({ id: NOW - 9 * 24 * H, acquiredAt: NOW - 9 * 24 * H }),
  ];
  expect(portfolioRecentRows(items, NOW)).toEqual([]);
});

test('both sides of a swap say so', () => {
  const rows = portfolioRecentRows([
    autoAdded({ addedVia: 'swap' }),
    { id: 7, itemName: 'Given', purchasePrice: 10, sold: true, swap: true, salePrice: 10, profit: 0, soldAt: NOW - H, soldVia: 'trades', soldPlatform: 'other' },
  ], NOW);
  expect(rows.map((r) => [r.kind, r.swap])).toEqual([['added', true], ['sold', true]]);
});

test('auto mark and sales from Trades or auto-sync', () => {
  const rows = portfolioRecentRows([
    autoAdded({ addedVia: 'csfloat-auto' }),
    { id: 5, itemName: 'Sold one', purchasePrice: 10, sold: true, salePrice: 14, soldAt: NOW - H, soldVia: 'csfloat-auto', soldPlatform: 'csfloat' },
    { id: 6, itemName: 'Sold on Portfolio', purchasePrice: 10, sold: true, salePrice: 14, soldAt: NOW - H },
  ], NOW);
  expect(rows).toHaveLength(2);
  expect(rows[0].auto).toBe(true);
  expect(rows[1]).toMatchObject({ kind: 'sold', itemId: 5, auto: true, price: 14 });
});
