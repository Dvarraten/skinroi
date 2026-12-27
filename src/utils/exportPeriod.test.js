import { itemsInPeriod, periodFileName, periodRange } from './exportPeriod';

const now = new Date(2026, 0, 15, 12).getTime(); // 15 January, so last month is last year's

test('periods', () => {
  expect(periodRange('all', {}, now)).toBeNull();
  expect(periodRange('7d', {}, now)).toEqual({ from: '2026-01-09', to: null });
  expect(periodRange('month', {}, now)).toEqual({ from: '2026-01-01', to: null });
  expect(periodRange('last-month', {}, now)).toEqual({ from: '2025-12-01', to: '2025-12-31' });
  expect(periodRange('last-year', {}, now)).toEqual({ from: '2025-01-01', to: '2025-12-31' });
});

test('custom dates: open ends, and swapped ones are put right', () => {
  expect(periodRange('custom', {}, now)).toBeNull();
  expect(periodRange('custom', { from: '2025-05-01' }, now)).toEqual({ from: '2025-05-01', to: null });
  expect(periodRange('custom', { from: '2025-06-01', to: '2025-05-01' }, now)).toEqual({ from: '2025-05-01', to: '2025-06-01' });
});

test('sold items count on their sale day, held ones on the purchase day', () => {
  const items = [
    { id: 1, sold: true, datePurchased: '2025-11-02', dateSold: '2025-12-31T22:00:00.000Z' },
    { id: 2, sold: true, datePurchased: '2025-12-05', dateSold: '2026-01-02' },
    { id: 3, sold: false, datePurchased: '2025-12-01' },
    { id: 4, sold: false },
  ];
  const ids = (range) => itemsInPeriod(items, range).map((i) => i.id);
  expect(ids(periodRange('last-month', {}, now))).toEqual([1, 3]);
  expect(ids(periodRange('month', {}, now))).toEqual([2]);
  expect(ids(null)).toEqual([1, 2, 3, 4]);
});

test('file names say the period', () => {
  expect(periodFileName(null, now)).toBe('2026-01-15');
  expect(periodFileName({ from: '2026-01-01', to: null }, now)).toBe('2026-01-01_2026-01-15');
  expect(periodFileName({ from: null, to: '2025-05-01' }, now)).toBe('until-2025-05-01');
});
