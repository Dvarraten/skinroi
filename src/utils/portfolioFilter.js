// Search, filters, sorting and totals for the Portfolio list. Plain functions;
// hooks/usePortfolioView.js holds the state.
import { displayPhase } from '../shared/dopplerPhase';
import { matchesItem } from './itemSearch';
import { ITEM_TYPES, itemType } from './itemType';
import { bestNet, localDay } from './portfolioValue';

// '' = not filtered. `market` is where a held item was bought and where a
// sold one was sold; `status` is Holding only, `period` Sold only.
export const NO_FILTERS = { type: '', market: '', status: '', period: '' };

export const STATUS_OPTIONS = [
  { value: '', label: 'Any status' },
  { value: 'tradeable', label: 'Tradeable' },
  { value: 'hold', label: 'On trade hold' },
  { value: 'listed', label: 'Listed for sale' },
  { value: 'storage', label: 'In storage unit' },
];
const STATUS = {
  tradeable: (i) => !i.pending,
  hold: (i) => !!i.pending,
  listed: (i) => !!i.listed,
  storage: (i) => !!i.inStorage,
};
export const PERIOD_OPTIONS = [
  { value: '', label: 'Any time' },
  { value: '7', label: 'Last 7 days' },
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
  { value: 'year', label: 'This year' },
];

export const marketOf = (item) => (item.sold ? item.soldPlatform || item.platform : item.platform) || '';

export const activeFilterCount = (filters) => Object.values(filters).filter(Boolean).length;

// First day (YYYY-MM-DD) of a period, today included; null = no limit.
export function periodStart(period, now = Date.now()) {
  if (!period) return null;
  if (period === 'year') return `${localDay(now).slice(0, 4)}-01-01`;
  const d = new Date(now);
  return localDay(new Date(d.getFullYear(), d.getMonth(), d.getDate() - (Number(period) - 1)).getTime());
}

export function filterItems(items, { search = '', filters = NO_FILTERS, now = Date.now() } = {}) {
  const from = periodStart(filters.period, now);
  return items.filter((item) => (
    (!filters.type || itemType(item) === filters.type)
    && (!filters.market || marketOf(item) === filters.market)
    && (!filters.status || STATUS[filters.status](item))
    && (!from || String(item.dateSold || '').slice(0, 10) >= from)
    && matchesItem(search, item.itemName, { phase: displayPhase(item), extra: [item.notes, item.paintSeed] })
  ));
}

// The types and markets that occur in the list, with how many of each, so
// the menus only offer what gives a result.
export function filterChoices(items) {
  const types = new Map();
  const markets = new Map();
  for (const item of items) {
    const t = itemType(item);
    types.set(t, (types.get(t) || 0) + 1);
    const m = marketOf(item);
    if (m) markets.set(m, (markets.get(m) || 0) + 1);
  }
  return {
    types: ITEM_TYPES.filter((t) => types.has(t.value)).map((t) => ({ ...t, count: types.get(t.value) })),
    markets: [...markets].map(([value, count]) => ({ value, count })).sort((a, b) => b.count - a.count),
  };
}

// Totals for the listed items. Held: cost, and value and profit if sold now
// for the ones with a fresh price. Sold: profit, what came in after fees, ROI.
export function listTotals(items, { sold = false, prices = null, now = Date.now() } = {}) {
  let cost = 0;
  let profit = 0;
  let net = 0;
  let priced = 0;
  for (const item of items) {
    const paid = Number(item.purchasePrice) || 0;
    cost += paid;
    if (sold) {
      profit += Number(item.profit) || 0;
      if (!item.isTransaction) net += paid + (Number(item.profit) || 0);
      continue;
    }
    const value = prices ? bestNet(prices, item, now) : null;
    if (value == null) continue;
    priced += 1;
    net += value;
    profit += value - paid;
  }
  return { count: items.length, cost, net, profit, priced, roi: sold && cost > 0 ? (profit / cost) * 100 : null };
}
