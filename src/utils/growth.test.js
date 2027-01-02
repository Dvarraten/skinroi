import { growthView, predictedOn } from './growth';

const daily = Array.from({ length: 30 }, (_, i) => ({ day: `2026-12-${String(i + 1).padStart(2, '0')}`, signups: i >= 28 ? 2 : 0 }));
const forecast = { day: '2026-12-16', accounts: { base: 13, perWeek: 3.5 }, extension: { base: 0, perWeek: 0 } };
const accounts = Array.from({ length: 17 }, (_, i) => ({ extension: i ? null : { pairedAt: Date.UTC(2026, 11, 28, 9) } }));
const [acc, ext] = growthView(forecast, daily, accounts);

test('the prediction grows from its start and is unknown before it', () => {
  expect(predictedOn(forecast, 'accounts', '2026-12-15')).toBeNull();
  expect(predictedOn(forecast, 'accounts', '2026-12-16')).toBe(13);
  expect(predictedOn(forecast, 'accounts', '2026-12-30')).toBe(20);
});

test('accounts per day are counted back from today', () => {
  expect(acc.rows.slice(27, 30).map((r) => r.actual)).toEqual([13, 15, 17]);
  expect(acc).toMatchObject({ now: 17, predicted: 20, diff: -3, end: '2027-01-27', endPredicted: 34 });
});

test('extensions count from the day they were paired', () => {
  expect(ext.rows.slice(26, 29).map((r) => r.actual)).toEqual([0, 1, 1]);
  expect(ext).toMatchObject({ now: 1, predicted: 0, diff: 1 });
});

test('the days ahead only have a prediction', () => {
  expect(acc.rows).toHaveLength(58);
  expect(acc.rows[57]).toMatchObject({ day: '2027-01-27', actual: null, predicted: 34 });
});
