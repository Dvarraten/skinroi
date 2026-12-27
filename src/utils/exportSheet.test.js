import { TextEncoder as NodeTextEncoder } from 'util';
import { buildDemoPortfolio, buildDemoSellPrices } from './demoPortfolio';
import { dateSerial, portfolioSheets } from './exportSheet';
import { portfolioSnapshot } from './portfolioValue';
import { portfolioStats } from './portfolioStats';
import { buildXlsx, colName } from './xlsx';

// jsdom has no TextEncoder, and its Uint8Array isn't Node's.
beforeAll(() => {
  global.TextEncoder = class { encode(text) { return Uint8Array.from(new NodeTextEncoder().encode(text)); } };
});

const now = Date.parse('2026-12-26T12:00:00Z');
const base = { purchasePrice: 0, notes: '', datePurchased: '2026-12-01', platform: 'csfloat', pending: false };
const deposit = {
  ...base, id: 900, itemName: 'Buff163 Deposit', sold: true, dateSold: '2026-12-02', profit: -5, salePrice: 0,
  platform: 'buff163', isTransaction: true, transactionType: 'deposit', transactionAmount: 500, transactionFeePercent: 1,
};
const swap = { ...base, id: 901, itemName: 'AWP | Asiimov (Field-Tested)', purchasePrice: 90, sold: true, swap: true, salePrice: 90, profit: 0, dateSold: '2026-12-03' };
const items = [...buildDemoPortfolio(now), deposit, swap];
const prices = buildDemoSellPrices(now).prices;

const sheet = (sheets, name) => sheets.find((s) => s.name === name);
const byTitle = (s, row) => Object.fromEntries(s.rows[1].cells.map((c, i) => [c.v, s.rows[row].cells[i].v]));
const figure = (s, row, label) => s.rows[row + 1].cells[s.rows[row].cells.findIndex((c) => c?.v === label)].v;

test('dates become spreadsheet days', () => {
  expect(dateSerial('2026-12-26')).toBe(46382);
  expect(dateSerial('2026-12-26T23:59:00.000Z')).toBe(46382);
  expect(dateSerial('')).toBeNull();
  expect([0, 25, 26, 701, 702].map(colName)).toEqual(['A', 'Z', 'AA', 'ZZ', 'AAA']);
});

test('the summary shows the same figures as the site', () => {
  const summary = sheet(portfolioSheets(items, { prices, now }), 'Summary');
  const stats = portfolioStats(items);
  const snapshot = portfolioSnapshot(items, prices, now);
  expect(figure(summary, 3, 'Cost')).toBeCloseTo(stats.totalActive, 2);
  expect(figure(summary, 3, 'Value now')).toBeCloseTo(snapshot.market, 1);
  expect(figure(summary, 6, 'Profit incl. fees')).toBeCloseTo(stats.totalProfit, 1);
  expect(figure(summary, 6, 'Items sold')).toBe(stats.totalSoldCount - 1); // without the deposit
});

test('rows hold numbers and days, with name and wear apart', () => {
  const holding = sheet(portfolioSheets(items, { prices, now }), 'Holding');
  const rows = holding.rows.slice(2).map((_, i) => byTitle(holding, i + 2));
  expect(rows).toHaveLength(8);
  expect(rows.find((r) => r.Item === 'AWP | Asiimov')).toMatchObject({ Wear: 'Field-Tested', Float: 0.2861, Cost: 104.9, 'Bought on': 'CSFloat', 'Days held': 9 });
});

test('a plain swap has no money cells, so totals stay right', () => {
  const sold = sheet(portfolioSheets(items, { now }), 'Sold');
  const row = sold.rows.slice(2).map((_, i) => byTitle(sold, i + 2)).find((r) => r['Sold on'] === 'Swap');
  expect(row).toMatchObject({ Cost: null, Profit: null, ROI: null });
});

test('value columns only with prices, Transactions only when there are any', () => {
  const sheets = portfolioSheets(buildDemoPortfolio(now), { now });
  expect(sheets.map((s) => s.name)).toEqual(['Summary', 'Holding', 'Sold']);
  expect(sheets[1].rows[1].cells.map((c) => c.v)).not.toContain('Value now');
});

test('an empty portfolio still makes a file', () => {
  expect(buildXlsx(portfolioSheets([], { now })).length).toBeGreaterThan(1000);
});

test('text is never a formula and cannot break the file', () => {
  const file = buildXlsx(portfolioSheets([{ ...base, id: 1, itemName: 'A <b> & "c"', sold: false, notes: '=1+1\u0001' }], { now }));
  const text = Buffer.from(file).toString('utf8');
  expect(text.slice(0, 2)).toBe('PK');
  expect(text).toContain('A &lt;b&gt; &amp; &quot;c&quot;');
  expect(text).toContain('<t xml:space="preserve">=1+1</t>');
  expect(text).not.toContain('<f>=');
});

test('the summary names the period', () => {
  const [summary] = portfolioSheets(items, { now, range: { from: '2026-12-01', to: '2026-12-31' } });
  expect(summary.rows[2].cells[0].v).toMatch(/^Period: 2026-12-01 to 2026-12-31\./);
});
