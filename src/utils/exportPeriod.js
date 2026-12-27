// The period picked for an export (Settings → Data). Days are "YYYY-MM-DD".
import { localDay } from './portfolioValue';

export const EXPORT_PERIODS = [
  { value: 'all', label: 'All time' },
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: '90d', label: 'Last 90 days' },
  { value: 'month', label: 'This month' },
  { value: 'last-month', label: 'Last month' },
  { value: 'year', label: 'This year' },
  { value: 'last-year', label: 'Last year' },
  { value: 'custom', label: 'Custom dates' },
];

// A picked period → { from, to }, both days included and either one null when
// open; null for all time. Periods up to today have no end, because item dates
// are saved in UTC and can be a day ahead.
export function periodRange(period, custom = {}, now = Date.now()) {
  const d = new Date(now);
  const [y, m] = [d.getFullYear(), d.getMonth()];
  const day = (...date) => localDay(new Date(...date).getTime());
  const back = /^(\d+)d$/.exec(period);
  if (back) return { from: day(y, m, d.getDate() - Number(back[1]) + 1), to: null };
  switch (period) {
    case 'month': return { from: day(y, m, 1), to: null };
    case 'last-month': return { from: day(y, m - 1, 1), to: day(y, m, 0) };
    case 'year': return { from: day(y, 0, 1), to: null };
    case 'last-year': return { from: day(y - 1, 0, 1), to: day(y - 1, 11, 31) };
    case 'custom': {
      const from = custom.from || null;
      const to = custom.to || null;
      if (!from && !to) return null;
      return from && to && from > to ? { from: to, to: from } : { from, to };
    }
    default: return null;
  }
}

// Sold items and transactions count on the day they were sold or made, held
// items on the day they were bought, so every item is in one period only and
// the sales are the ones Overview shows.
export function itemsInPeriod(items, range) {
  if (!range) return items;
  return items.filter((i) => {
    const day = String((i.sold && i.dateSold) || i.datePurchased || '').slice(0, 10);
    return !!day && (!range.from || day >= range.from) && (!range.to || day <= range.to);
  });
}

// "2026-12-01 to 2026-12-31", "from …", "until …"
export function periodText({ from, to }) {
  if (from && to) return from === to ? from : `${from} to ${to}`;
  return from ? `from ${from}` : `until ${to}`;
}

// The dates in an export's file name: the period, else the day it was made.
export function periodFileName(range, now = Date.now()) {
  const today = localDay(now);
  if (!range) return today;
  return range.from ? `${range.from}_${range.to || today}` : `until-${range.to}`;
}
