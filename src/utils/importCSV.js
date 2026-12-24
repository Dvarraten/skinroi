// Reads a CSV written by exportCSV.js back into portfolio items. Older files
// have only the first 11 columns. In newer ones the "SkinROI data" column
// brings the float, stickers, picture, transactions and so on; the readable
// columns still win where they differ from it, so a price or note changed in
// Excel is what gets imported.

const parseNumber = (text) => {
  const n = parseFloat(String(text ?? '').trim().replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

// Text → rows of cells. Quoted cells may hold `;`, quotes and line breaks.
export function parseCSV(text) {
  const rows = [];
  let cells = [];
  let cell = '';
  let quoted = false;
  const src = String(text || '').replace(/^\ufeff/, '');
  const endRow = () => {
    cells.push(cell);
    if (cells.some((c) => c.trim())) rows.push(cells);
    cells = [];
    cell = '';
  };
  for (let i = 0; i < src.length; i += 1) {
    const ch = src[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (src[i + 1] === '"') { cell += '"'; i += 1; }
      else quoted = false;
    } else if (ch === '"') quoted = true;
    else if (ch === ';') { cells.push(cell); cell = ''; }
    else if (ch === '\n') endRow();
    else if (ch !== '\r') cell += ch;
  }
  endRow();
  return rows;
}

function readData(text) {
  try {
    const data = JSON.parse(text);
    return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
  } catch { return null; }
}

// The number in a readable column, or the exact one behind it when they agree.
const pick = (shown, exact) => (
  typeof exact === 'number' && shown != null && Math.abs(shown - exact) <= 0.0051 ? exact : shown
);

function toItem(cells, id) {
  const col = (i) => String(cells[i] ?? '').trim();
  const itemName = col(0);
  if (!itemName) return null;
  const data = readData(col(17));
  const type = col(11);
  const transaction = type === 'deposit' || type === 'withdrawal';
  const sold = !!col(4) || transaction;
  const item = {
    ...(data || { expectedDelivery: null, iconUrl: null }),
    itemName,
    datePurchased: col(1) || new Date().toISOString().split('T')[0],
    platform: col(2) || 'csfloat',
    purchasePrice: pick(parseNumber(col(3)), data?.purchasePrice) ?? 0,
    sold,
    dateSold: sold ? col(4) || col(1) : null,
    soldPlatform: col(5) || null,
    salePrice: pick(parseNumber(col(6)), data?.salePrice) ?? (transaction ? 0 : null),
    profit: sold ? pick(parseNumber(col(7)), data?.profit) : null,
    profitPercent: sold ? pick(parseNumber(col(8)), data?.profitPercent) : null,
    notes: col(9),
    pending: col(10) === 'true',
  };
  if (transaction) {
    item.isTransaction = true;
    item.transactionType = type;
    item.transactionAmount = pick(parseNumber(col(12)), data?.transactionAmount) ?? 0;
    item.transactionFeePercent = pick(parseNumber(col(13)), data?.transactionFeePercent) ?? 0;
  }
  const floatValue = parseNumber(col(14));
  if (floatValue != null) item.floatValue = floatValue;
  const paintSeed = parseNumber(col(15));
  if (paintSeed != null) item.paintSeed = paintSeed;
  item.id = id;
  return { item, sourceId: data?.id ?? null };
}

// { items, skipped }: `skipped` counts rows already in the portfolio (same
// item id and name), so importing the same file twice adds nothing twice.
export function importFromCSV(text, existing = []) {
  const have = new Map(existing.map((i) => [i.id, i.itemName]));
  const start = Date.now();
  const items = [];
  let skipped = 0;
  parseCSV(text).slice(1).forEach((cells, i) => {
    const row = toItem(cells, start + i);
    if (!row) return;
    if (row.sourceId != null && have.get(row.sourceId) === row.item.itemName) skipped += 1;
    else items.push(row.item);
  });
  return { items, skipped };
}
