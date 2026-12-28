import { buildDemoPortfolio, buildDemoSellPrices } from './demoPortfolio';
import { buildDemoTrades } from './demoTrades';
import { buildDemoSnipes } from './demoSnipes';
import { DEMO_SNIPE_FILTERS, selectSnipes } from './snipes';
import { sellPriceTarget } from '../shared/dopplerPhase';
import { groupInventory, buildDemoInventory, itemCategory } from './inventoryImport';

test('demo portfolio has active and sold items with consistent profit', () => {
  const items = buildDemoPortfolio(Date.UTC(2026, 10, 6));
  expect(items.some((i) => !i.sold)).toBe(true);
  expect(items.some((i) => i.sold)).toBe(true);
  expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
  for (const i of items.filter((x) => x.sold)) {
    expect(Number.isFinite(i.profit)).toBe(true);
    expect(i.soldAt).toBeGreaterThan(i.acquiredAt);
  }
});

test('groupInventory skips tracked assetids and groups copies without float', () => {
  const rows = [
    { assetid: '1', name: 'Kilowatt Case' },
    { assetid: '2', name: 'Kilowatt Case' },
    { assetid: '3', name: 'AK-47 | Redline (Field-Tested)', floatValue: 0.2 },
    { assetid: '4', name: 'AK-47 | Redline (Field-Tested)', floatValue: 0.3 },
    { assetid: '5', name: 'AWP | Asiimov (Field-Tested)' },
  ];
  const items = [
    { assetid: '5', itemName: 'AWP | Asiimov (Field-Tested)', sold: false },
    { itemName: 'AK-47 | Redline (Field-Tested)', sold: false },
  ];
  const groups = groupInventory(rows, items);
  expect(groups.map((g) => [g.name, g.copies.length, g.maybeTracked])).toEqual([
    ['AK-47 | Redline (Field-Tested)', 1, true],
    ['AK-47 | Redline (Field-Tested)', 1, true],
    ['Kilowatt Case', 2, false],
  ]);
});

test('demo trades: outgoing ones match held demo items, all have images', () => {
  const now = Date.UTC(2026, 10, 15);
  const held = new Set(buildDemoPortfolio(now).filter((i) => !i.sold).map((i) => i.itemName));
  const trades = buildDemoTrades(now);
  expect(trades.some((t) => t.type === 'incoming')).toBe(true);
  const outgoing = trades.filter((t) => t.type === 'outgoing');
  expect(outgoing.length).toBeGreaterThan(0);
  for (const t of outgoing) expect(held.has(t.marketHashName)).toBe(true);
  expect(new Set(trades.map((t) => t.assetid)).size).toBe(trades.length);
  for (const t of trades) expect(t.iconUrl).toBeTruthy();
});

test('every demo item has a built-in image', () => {
  const now = Date.UTC(2026, 10, 15);
  for (const i of buildDemoPortfolio(now)) expect(i.iconUrl).toMatch(/^https:\/\//);
  for (const d of buildDemoSnipes(now)) expect(d.image).toMatch(/^https:\/\//);
});

test('example snipes all pass the demo filters', () => {
  const now = Date.UTC(2026, 10, 15);
  const filters = { ...DEMO_SNIPE_FILTERS, maxAgeMin: 60 };
  const deals = buildDemoSnipes(now);
  expect(selectSnipes(deals, filters, { now })).toHaveLength(deals.length);
});

test("the demo shows deals bought at YouPin's and Buff163's lowest ask", () => {
  const now = Date.UTC(2026, 10, 15);
  const deals = ['youpin', 'buff163'].map((market, i) => {
    const d = buildDemoSnipes(now)[i];
    return { ...d, market, itemLevel: true, priceUsd: d.refs.csfloat.priceUsd * 0.8 };
  });
  expect(selectSnipes(deals, DEMO_SNIPE_FILTERS, { now })).toHaveLength(2);
});

test('demo sell prices cover every held demo item', () => {
  const now = Date.UTC(2026, 10, 15);
  const { prices } = buildDemoSellPrices(now);
  for (const i of buildDemoPortfolio(now).filter((x) => !x.sold)) {
    expect(prices[i.itemName]?.youpin?.priceUsd).toBeGreaterThan(0);
  }
});

test('demo inventory: images built in, holds the demo skins, all priced', () => {
  const now = Date.UTC(2026, 11, 20);
  expect(buildDemoPortfolio(now, { held: false }).every((i) => i.sold)).toBe(true);
  const rows = buildDemoInventory();
  const names = new Set(rows.map((r) => r.name));
  for (const r of rows) expect(r.iconUrl).toBeTruthy();
  for (const i of buildDemoPortfolio(now).filter((x) => !x.sold)) expect(names.has(i.itemName)).toBe(true);
  // The Import page picks the rows with a price: all of them.
  expect(rows.every((r) => r.demoPrice > 0 && r.acquiredAt < Date.now())).toBe(true);
  // Outgoing demo trades find their item by asset id once imported.
  const ids = new Set(rows.map((r) => r.assetid));
  for (const t of buildDemoTrades(now).filter((x) => x.type === 'outgoing')) expect(ids.has(t.assetid)).toBe(true);
  // An incoming trade's skin here too would end up in Portfolio twice.
  for (const t of buildDemoTrades(now).filter((x) => x.type === 'incoming')) expect(ids.has(t.assetid)).toBe(false);
  // The outgoing Ruby is the same copy as the one on the Import page.
  const ruby = rows.find((r) => r.assetid === 'demo-11');
  const sent = buildDemoTrades(now).find((t) => t.assetid === 'demo-11');
  expect([ruby.name, ruby.paintIndex, ruby.floatValue]).toEqual([sent.marketHashName, sent.paintIndex, sent.floatValue]);
  // Every item has a sell price, rubies and emeralds under their own phase.
  const { prices } = buildDemoSellPrices(now);
  for (const r of rows) {
    expect(prices[sellPriceTarget({ itemName: r.name, paintIndex: r.paintIndex }).key]).toBeTruthy();
  }
  expect(itemCategory('★ Specialist Gloves | Fade (Field-Tested)')).toBe('gloves');
  expect(itemCategory('★ Butterfly Knife | Doppler (Factory New)')).toBe('knives');
  expect(itemCategory('StatTrak™ AK-47 | Redline (Field-Tested)')).toBe('rifles');
  expect(itemCategory('USP-S | Neo-Noir (Field-Tested)')).toBe('pistols');
  expect(itemCategory('Kilowatt Case')).toBe('other');
});
