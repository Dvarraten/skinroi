// The portfolio as a CSV file (`;` between columns and decimal commas, so
// Excel opens it right in Swedish and most of Europe). The first columns are
// for reading; the last one, "SkinROI data", holds the whole item as JSON so
// importing the file again loses nothing (utils/importCSV.js). This is the
// backup; the formatted spreadsheet for reading is exportSheet.js.
import { downloadFile } from './downloadFile';
import { periodFileName } from './exportPeriod';
import { realApplied } from './stickers';

export const CSV_HEADERS = [
  'Skin Name', 'Purchase Date', 'Website Bought On', 'Purchase Price', 'Sold Date', 'Website Sold On',
  'Sold Price', 'Profit $', 'Profit %', 'Notes', 'Pending',
  'Type', 'Amount', 'Fee %', 'Float', 'Pattern', 'Stickers', 'SkinROI data',
];

const number = (value, decimals = 2) => {
  const n = Number(value);
  if (value === null || value === undefined || value === '' || !Number.isFinite(n)) return '';
  return (decimals == null ? String(n) : n.toFixed(decimals)).replace('.', ',');
};

const cell = (value) => {
  const text = String(value ?? '');
  return /[",;\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

const row = (item) => [
  item.itemName,
  item.datePurchased,
  item.platform || '',
  number(item.purchasePrice),
  item.dateSold || '',
  item.soldPlatform || '',
  item.salePrice ? number(item.salePrice) : '',
  number(item.profit),
  number(item.profitPercent),
  item.notes || '',
  item.pending ? 'true' : 'false',
  item.isTransaction ? item.transactionType : 'item',
  item.isTransaction ? number(item.transactionAmount) : '',
  item.isTransaction ? number(item.transactionFeePercent) : '',
  number(item.floatValue, null),
  item.paintSeed ?? '',
  realApplied(item.stickers).map((s) => s.name).filter(Boolean).join(', '),
  JSON.stringify(item),
].map(cell).join(';');

export const itemsToCSV = (items) => [CSV_HEADERS.join(';'), ...items.map(row)].join('\n');

// `range` is the period the items are from (utils/exportPeriod.js), for the file name.
export const exportToCSV = (items, range = null) => {
  // The byte order mark tells Excel it is UTF-8 (★ and ™ in the names).
  downloadFile(['\ufeff', itemsToCSV(items)], `cs2-trading-export-${periodFileName(range)}.csv`, 'text/csv;charset=utf-8;');
};
