// The portfolio as a formatted spreadsheet for Google Sheets and Excel: a
// Summary, then Holding, Sold and Transactions. Numbers and dates are real
// ones, so every locale shows and sorts them right, and the totals are
// formulas: they follow the filters and any change made in the sheet.
// The CSV (exportCSV.js) is the one that can be imported back.
import { displayPhase } from '../shared/dopplerPhase.js';
import { PLATFORM_CONFIG } from '../components/PlatformBadge';
import { SHEET_COLORS as C } from '../themes/themes';
import { downloadFile } from './downloadFile';
import { periodFileName, periodText } from './exportPeriod';
import { bestNet, localDay } from './portfolioValue';
import { realApplied } from './stickers';
import { isPlainSwap } from './swaps';
import { buildXlsx, colName } from './xlsx';

const USD = '"$"#,##0.00;-"$"#,##0.00';
const GAIN = '+"$"#,##0.00;-"$"#,##0.00;"$"0.00';
const PERCENT = '+0.0%;-0.0%;0.0%';
const DATE = 'yyyy-mm-dd';
const COUNT = '#,##0';

const DAY_MS = 24 * 60 * 60 * 1000;
const EPOCH = Date.UTC(1899, 11, 30); // day 0 in every spreadsheet
const WEAR = /\s*\((Factory New|Minimal Wear|Field-Tested|Well-Worn|Battle-Scarred)\)\s*$/;

const num = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const cents = (v) => (v == null ? null : Math.round(v * 100) / 100);
const total = (list) => cents(list.reduce((sum, v) => sum + (num(v) || 0), 0));
const market = (id) => (id ? PLATFORM_CONFIG[id]?.label || (id === 'other' ? 'Other' : id) : null);

// "2026-12-26" (or a full ISO string) → the spreadsheet's day number.
export function dateSerial(date) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(date || ''));
  return m ? (Date.UTC(+m[1], +m[2] - 1, +m[3]) - EPOCH) / DAY_MS : null;
}

// "4x Crown (Foil), Hot Howl"
function applied(item) {
  const counts = new Map();
  for (const s of [...realApplied(item.stickers), ...realApplied(item.keychains)]) {
    if (s?.name) counts.set(s.name, (counts.get(s.name) || 0) + 1);
  }
  return [...counts].map(([name, n]) => (n > 1 ? `${n}x ${name}` : name)).join(', ') || null;
}

function status(item) {
  return [
    item.pending && 'On hold',
    item.listed && `Listed on ${market(item.listed.platform)}`,
    item.inStorage && 'Storage unit',
  ].filter(Boolean).join(', ') || null;
}

const ITEM_COLUMNS = [
  { title: 'Item', width: 38, get: (i) => String(i.itemName || '').replace(WEAR, '') },
  { title: 'Wear', width: 15, get: (i) => WEAR.exec(i.itemName || '')?.[1] },
  { title: 'Phase', width: 12, get: (i) => displayPhase(i) },
  { title: 'Float', width: 12, format: '0.0000####', get: (i) => num(i.floatValue) },
  { title: 'Pattern', width: 11, align: 'center', format: '0', get: (i) => num(i.paintSeed) },
  { title: 'Bought', width: 12, format: DATE, get: (i) => dateSerial(i.datePurchased) },
  { title: 'Bought on', width: 13, get: (i) => market(i.platform) },
];
const LAST_COLUMNS = [
  { title: 'Stickers', width: 44, get: applied },
  { title: 'Notes', width: 34, get: (i) => i.notes },
];

const holdingColumns = (prices, now) => {
  const cost = (i) => num(i.purchasePrice);
  const value = (i) => cents(bestNet(prices, i, now));
  const gain = (i) => (value(i) == null ? null : cents(value(i) - cost(i)));
  return [
    ...ITEM_COLUMNS,
    { title: 'Days held', width: 13, format: COUNT, formula: (at) => `TODAY()-${at('Bought')}`, get: (i) => {
      const day = dateSerial(i.datePurchased);
      return day == null ? null : dateSerial(localDay(now)) - day;
    } },
    { title: 'Cost', width: 13, format: USD, sum: true, get: cost },
    ...(prices ? [
      { title: 'Value now', width: 13, format: USD, sum: true, get: value },
      { title: 'Profit now', width: 13, format: GAIN, sum: true, signed: true, get: gain },
      { title: 'ROI now', width: 13, align: 'center', format: PERCENT, signed: true, ratio: ['Profit now', 'Cost'], get: (i) => (gain(i) != null && cost(i) > 0 ? gain(i) / cost(i) : null) },
    ] : []),
    { title: 'Status', width: 20, get: status },
    ...LAST_COLUMNS,
  ];
};

// A plain swap made nothing and its cost moved on to the skin received, so its
// money cells stay empty and the totals match the site's.
const money = (get) => (i) => (isPlainSwap(i) ? null : num(get(i)));
const SOLD_COLUMNS = [
  ...ITEM_COLUMNS,
  { title: 'Sold', width: 12, format: DATE, get: (i) => dateSerial(i.dateSold || i.datePurchased) },
  { title: 'Sold on', width: 13, get: (i) => (i.swap ? 'Swap' : market(i.soldPlatform)) },
  { title: 'Days held', width: 13, format: COUNT, get: (i) => {
    const from = dateSerial(i.datePurchased);
    const to = dateSerial(i.dateSold);
    return from == null || to == null ? null : Math.max(0, to - from);
  } },
  { title: 'Cost', width: 13, format: USD, sum: true, get: money((i) => i.purchasePrice) },
  { title: 'Sold for', width: 13, format: USD, sum: true, get: money((i) => i.salePrice) },
  { title: 'After fee', width: 13, format: USD, sum: true, get: money((i) => cents((num(i.purchasePrice) || 0) + (num(i.profit) || 0))) },
  { title: 'Profit', width: 13, format: GAIN, sum: true, signed: true, get: money((i) => cents(num(i.profit))) },
  { title: 'ROI', width: 12, align: 'center', format: PERCENT, signed: true, ratio: ['Profit', 'Cost'], get: money((i) => (num(i.purchasePrice) > 0 ? (num(i.profit) || 0) / num(i.purchasePrice) : null)) },
  ...LAST_COLUMNS,
];

const TRANSACTION_COLUMNS = [
  { title: 'Date', width: 14, format: DATE, get: (i) => dateSerial(i.dateSold || i.datePurchased) },
  { title: 'Type', width: 14, get: (i) => (i.transactionType === 'withdrawal' ? 'Withdrawal' : 'Deposit') },
  { title: 'Market', width: 14, get: (i) => market(i.platform) },
  { title: 'Amount', width: 14, format: USD, sum: true, get: (i) => num(i.transactionAmount) },
  { title: 'Fee %', width: 10, format: '0.0#%', get: (i) => (num(i.transactionFeePercent) == null ? null : num(i.transactionFeePercent) / 100) },
  { title: 'Fee', width: 12, align: 'center', format: USD, sum: true, get: (i) => cents(Math.abs(num(i.profit) || 0)) },
  { title: 'Notes', width: 34, get: (i) => i.notes },
];

// Numbers to the right, except where text comes next and would touch them.
const alignOf = (c) => c.align || (c.format && c.format !== DATE ? 'right' : 'left');
const FIRST = 3; // totals on row 1, titles on row 2

// One list sheet, plus `ref(title)`: that column's cells for other sheets'
// formulas, and `sum(title)`: what they add up to now.
function listSheet(name, tab, columns, items) {
  const last = Math.max(FIRST, items.length + FIRST - 1);
  const letter = (title) => colName(columns.findIndex((c) => c.title === title));
  const range = (title) => `${letter(title)}${FIRST}:${letter(title)}${last}`;
  const values = items.map((item) => columns.map((c) => c.get(item) ?? null));
  const sum = (title) => total(values.map((v) => v[columns.findIndex((c) => c.title === title)]));

  const totalStyle = { bold: true, color: C.text, fill: C.total };
  const totals = columns.map((c, i) => {
    const s = { ...totalStyle, format: c.format, align: alignOf(c) };
    if (i === 0) {
      const what = name === 'Transactions' ? 'transactions' : 'items';
      return { s: totalStyle, v: `Total: ${items.length} ${what}`, f: `"Total: "&SUBTOTAL(103,${range(c.title)})&" ${what}"` };
    }
    if (c.sum) return { s, v: sum(c.title), f: `SUBTOTAL(109,${range(c.title)})` };
    if (c.ratio) {
      const [part, whole] = c.ratio;
      return { s, v: sum(whole) ? sum(part) / sum(whole) : 0, f: `IF(${letter(whole)}1>0,${letter(part)}1/${letter(whole)}1,0)` };
    }
    return { s: totalStyle };
  });

  const titles = columns.map((c) => ({ v: c.title, s: { bold: true, color: C.headerText, fill: C.header, align: alignOf(c) } }));
  const styles = columns.map((c, i) => ({ color: C.text, line: C.line, format: c.format, align: alignOf(c), bold: i === 0 && c.title === 'Item' }));
  const body = values.map((row, r) => ({
    height: 21,
    cells: row.map((v, i) => ({
      v, s: styles[i], f: v != null && columns[i].formula ? columns[i].formula((title) => `${letter(title)}${r + FIRST}`) : undefined,
    })),
  }));
  return {
    sheet: {
      name, tab,
      widths: columns.map((c) => c.width),
      rows: [{ height: 26, cells: totals }, { height: 24, cells: titles }, ...body],
      freeze: { rows: 2, cols: 1 },
      filter: `A2:${colName(columns.length - 1)}${last}`,
      signed: { ranges: columns.filter((c) => c.signed).flatMap((c) => [`${letter(c.title)}1`, range(c.title)]), up: C.profit, down: C.loss },
    },
    values,
    sum,
    ref: (title) => `${name}!${range(title).replace(/([A-Z]+)(\d+)/g, '$$$1$$$2')}`,
    column: (title) => columns.findIndex((c) => c.title === title),
  };
}

function summarySheet({ holding, sold, transactions, now, priced, range }) {
  const cells = []; // [row][column], both from 0
  const put = (r, c, cell) => { (cells[r] = cells[r] || [])[c] = cell; };
  const signed = [];
  const heights = { 0: 32, 1: 20 };

  put(0, 0, { v: 'SkinROI portfolio', s: { bold: true, size: 18, color: C.text } });
  put(1, 0, { v: `Exported ${localDay(now)}. All amounts in US dollars.${priced ? ' Value now is the best YouPin or CSFloat price after fees.' : ''}`, s: { color: C.subtext } });

  if (range) put(2, 0, { v: `Period: ${periodText(range)}. Sold items by the day they were sold, held ones by the day they were bought.`, s: { color: C.text, bold: true } });

  // Figures: a small label over a large number.
  const figures = (r, c, list) => {
    heights[r] = 20;
    heights[r + 1] = 30;
    list.forEach(({ label, v, f, format, sign }, i) => {
      put(r, c + i, { v: label, s: { color: C.subtext, align: 'right' } });
      put(r + 1, c + i, { v, f, s: { bold: true, size: 14, color: C.text, format, align: 'right', line: C.line } });
      if (sign) signed.push(`${colName(c + i)}${r + 2}`);
    });
  };
  const heldCost = holding.sum('Cost');
  const heldGain = priced ? holding.sum('Profit now') : 0;
  // Items without a price count at cost, as on the site.
  figures(3, 0, [
    { label: 'Items held', v: holding.values.length, f: `COUNTA(${holding.ref('Item')})`, format: COUNT },
    { label: 'Cost', v: heldCost, f: `SUM(${holding.ref('Cost')})`, format: USD },
    ...(priced ? [
      { label: 'Value now', v: cents(heldCost + heldGain), f: 'B5+D5', format: USD },
      { label: 'Profit now', v: heldGain, f: `SUM(${holding.ref('Profit now')})`, format: GAIN, sign: true },
      { label: 'ROI now', v: heldCost > 0 ? heldGain / heldCost : 0, f: 'IF(B5>0,D5/B5,0)', format: PERCENT, sign: true },
    ] : []),
  ]);
  const soldCost = sold.sum('Cost');
  const profit = sold.sum('Profit');
  const sales = sold.values.filter((v) => v[sold.column('Profit')] != null);
  figures(6, 0, [
    { label: 'Items sold', v: sales.length, f: `COUNT(${sold.ref('Profit')})`, format: COUNT },
    { label: 'Cost', v: soldCost, f: `SUM(${sold.ref('Cost')})`, format: USD },
    { label: 'Sold after fees', v: sold.sum('After fee'), f: `SUM(${sold.ref('After fee')})`, format: USD },
    { label: 'Profit', v: profit, f: `SUM(${sold.ref('Profit')})`, format: GAIN, sign: true },
    { label: 'ROI', v: soldCost > 0 ? profit / soldCost : 0, f: 'IF(B8>0,D8/B8,0)', format: PERCENT, sign: true },
  ]);
  if (transactions) {
    const typed = (type) => ({
      v: total(transactions.values.filter((v) => v[1] === type).map((v) => v[transactions.column('Amount')])),
      f: `SUMIFS(${transactions.ref('Amount')},${transactions.ref('Type')},"${type}")`,
      format: USD,
    });
    const fees = transactions.sum('Fee');
    figures(3, 6, [
      { label: 'Deposited', ...typed('Deposit') },
      { label: 'Withdrawn', ...typed('Withdrawal') },
      { label: 'Fees', v: fees, f: `SUM(${transactions.ref('Fee')})`, format: USD },
    ]);
    figures(6, 6, [{ label: 'Profit incl. fees', v: cents(profit - fees), f: 'D8-I5', format: GAIN, sign: true }]);
  }

  // Two tables beside each other: sales per month and per market.
  const col = (title) => sold.column(title);
  const sheetTable = (c, title, heads, rows) => {
    const top = 9;
    heights[top] = 26;
    heights[top + 1] = 24;
    put(top, c, { v: title, s: { bold: true, size: 12, color: C.text } });
    heads.forEach((h, i) => put(top + 1, c + i, { v: h, s: { bold: true, color: C.headerText, fill: C.header, align: i ? 'right' : 'left' } }));
    rows.forEach((row, r) => {
      heights[top + 2 + r] = 21;
      const at = top + 3 + r;
      row(at).forEach(({ v, f, format }, i) => put(at - 1, c + i, { v, f, s: { color: C.text, line: C.line, format, align: i ? 'right' : 'left' } }));
    });
    if (rows.length) {
      for (const i of [heads.indexOf('Profit'), heads.indexOf('ROI')]) signed.push(`${colName(c + i)}${top + 3}:${colName(c + i)}${top + 2 + rows.length}`);
    }
  };
  const group = (key) => {
    const map = new Map();
    for (const v of sales) {
      const k = key(v);
      if (k != null) map.set(k, [...(map.get(k) || []), v]);
    }
    return map;
  };
  const figuresOf = (list) => ({
    cost: total(list.map((v) => v[col('Cost')])),
    profit: total(list.map((v) => v[col('Profit')])),
  });

  const byMonth = group((v) => {
    const day = v[col('Sold')];
    if (day == null) return null;
    const d = new Date(EPOCH + day * DAY_MS);
    return dateSerial(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString());
  });
  sheetTable(0, 'Sales per month', ['Month', 'Items', 'Cost', 'Profit', 'ROI'], [...byMonth].sort((a, b) => b[0] - a[0]).map(([month, list]) => (r) => {
    const f = figuresOf(list);
    const inMonth = `${sold.ref('Sold')},">="&A${r},${sold.ref('Sold')},"<"&EDATE(A${r},1)`;
    return [
      { v: month, format: 'mmm yyyy' },
      { v: list.length, f: `COUNTIFS(${inMonth},${sold.ref('Profit')},"<>")`, format: COUNT },
      { v: f.cost, f: `SUMIFS(${sold.ref('Cost')},${inMonth})`, format: USD },
      { v: f.profit, f: `SUMIFS(${sold.ref('Profit')},${inMonth})`, format: GAIN },
      { v: f.cost > 0 ? f.profit / f.cost : 0, f: `IF(C${r}>0,D${r}/C${r},0)`, format: PERCENT },
    ];
  }));

  const byMarket = [...group((v) => v[col('Sold on')])].map(([name, list]) => ({ name, list, ...figuresOf(list) }));
  sheetTable(6, 'Sales per market', ['Sold on', 'Items', 'Cost', 'Profit', 'ROI'], byMarket.sort((a, b) => b.profit - a.profit).map((m) => (r) => {
    const on = `${sold.ref('Sold on')},G${r}`;
    return [
      { v: m.name },
      { v: m.list.length, f: `COUNTIFS(${on},${sold.ref('Profit')},"<>")`, format: COUNT },
      { v: m.cost, f: `SUMIFS(${sold.ref('Cost')},${on})`, format: USD },
      { v: m.profit, f: `SUMIFS(${sold.ref('Profit')},${on})`, format: GAIN },
      { v: m.cost > 0 ? m.profit / m.cost : 0, f: `IF(I${r}>0,J${r}/I${r},0)`, format: PERCENT },
    ];
  }));

  return {
    name: 'Summary', tab: C.header,
    widths: [18, 16, 18, 16, 13, 5, 18, 16, 16, 16, 13],
    rows: Array.from(cells, (row, r) => ({ height: heights[r], cells: Array.from(row || [], (c) => c || null) })),
    signed: { ranges: signed, up: C.profit, down: C.loss },
  };
}

const newestFirst = (key) => (a, b) => String(key(b) || '').localeCompare(String(key(a) || ''));

// `items` are the ones to export; `range` is the period they are from, or null.
export function portfolioSheets(items, { prices, range = null, now = Date.now() } = {}) {
  const real = items.filter((i) => !i.isTransaction);
  const held = real.filter((i) => !i.sold).sort(newestFirst((i) => i.datePurchased));
  const closed = real.filter((i) => i.sold).sort(newestFirst((i) => i.dateSold || i.datePurchased));
  const moves = items.filter((i) => i.isTransaction).sort(newestFirst((i) => i.dateSold || i.datePurchased));
  const priced = !!prices && held.some((i) => bestNet(prices, i, now) != null);

  const holding = listSheet('Holding', C.subtext, holdingColumns(priced ? prices : null, now), held);
  const sold = listSheet('Sold', C.profit, SOLD_COLUMNS, closed);
  const transactions = moves.length ? listSheet('Transactions', C.line, TRANSACTION_COLUMNS, moves) : null;
  return [
    summarySheet({ holding, sold, transactions, now, priced, range }),
    holding.sheet, sold.sheet, ...(transactions ? [transactions.sheet] : []),
  ];
}

export function exportToSheet(items, options = {}) {
  downloadFile(
    [buildXlsx(portfolioSheets(items, options))],
    `skinroi-portfolio-${periodFileName(options.range)}.xlsx`,
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  );
}
