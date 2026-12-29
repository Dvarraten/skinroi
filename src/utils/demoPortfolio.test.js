import { buildDemoPortfolio, buildDemoSellPrices } from './demoPortfolio';
import { buildDemoTrades, demoListing, demoTradesLeft, demoTradesToShow } from './demoTrades';
import { getPlatformFee } from './platformFees';
import { tradeHoldStatus } from './tradeHold';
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

describe('demo trades', () => {
  const now = Date.UTC(2026, 10, 15);
  const trades = buildDemoTrades(now);
  const buys = trades.filter((t) => t.type === 'incoming' && t.csfloatPrice);
  const sales = trades.filter((t) => t.type === 'outgoing' && t.csfloatPrice);
  const asItem = (t) => ({ assetid: t.assetid, itemName: t.marketHashName, paintIndex: t.paintIndex, sold: false });

  test('every price is filled in and every skin has an image', () => {
    for (const t of trades) expect(t.iconUrl).toBeTruthy();
    for (const t of trades) expect(t.csfloatPrice > 0 || t.tradeid === 'demo-swap').toBe(true);
    expect(trades.find((t) => t.tradeid === 'demo-swap' && t.type === 'incoming').demoValue).toBeGreaterThan(0);
  });

  test('the three skins are sold for 3, 10 and 10 percent profit after the fee', () => {
    expect(buys.map((t) => t.csfloatPrice)).toEqual([8215, 570, 60000]);
    const profit = buys.map((b) => {
      const sale = sales.find((t) => t.assetid === b.assetid);
      expect(sale.marketHashName).toBe(b.marketHashName);
      const net = sale.csfloatPrice * (1 - getPlatformFee('csfloat'));
      return Math.round((net / b.csfloatPrice - 1) * 1000) / 10;
    });
    expect(profit).toEqual([3, 10, 10]);
  });

  test('none of the three is on trade hold when it is sold', () => {
    for (const b of buys) expect(tradeHoldStatus(b.detectedAt, now).onHold).toBe(false);
  });

  test('a sale shows up once its skin is added', () => {
    const saleIds = (items) => demoTradesToShow(trades, items).filter((t) => sales.includes(t)).map((t) => t.assetid);
    expect(saleIds([])).toEqual([]);
    expect(saleIds([asItem(buys[0])])).toEqual([buys[0].assetid]);
    expect(saleIds([{ ...asItem(buys[0]), sold: true }])).toEqual([]);
  });

  test('the tour waits for adding, then selling, and not for the swap', () => {
    const swap = trades.filter((t) => t.tradeid === 'demo-swap');
    expect(demoTradesLeft(trades)).toBe('add');
    expect(demoTradesLeft([...sales, ...swap])).toBe('sell');
    expect(demoTradesLeft(swap)).toBe(null);
  });

  test("Portfolio's sell form has a price for every demo skin", () => {
    const { prices } = buildDemoSellPrices();
    const held = [...buildDemoInventory().map((r) => ({ ...r, itemName: r.name })), ...buys.map(asItem)];
    for (const i of held) expect(demoListing(i, prices)?.price).toBeGreaterThan(0);
  });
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
  // The skin given in the demo's swap finds its item once imported.
  const ids = new Set(rows.map((r) => r.assetid));
  expect(ids.has(buildDemoTrades(now).find((t) => t.tradeid === 'demo-swap' && t.type === 'outgoing').assetid)).toBe(true);
  // An incoming trade's skin here too would end up in Portfolio twice.
  for (const t of buildDemoTrades(now).filter((x) => x.type === 'incoming')) expect(ids.has(t.assetid)).toBe(false);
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
