import { changePct, statsView } from './statsView';

const day = (n, more) => ({ day: `2026-12-${String(n).padStart(2, '0')}`, visitors: 10, demo: 2, signups: 1, logins: 3, active: 4, landing: 5, guest: 0, ...more });
const data = {
  daily: Array.from({ length: 30 }, (_, i) => day(i + 1, i >= 23 ? { demo: 4 } : {})),
  totals: { visitors7: 70, visitorsPrev7: 60, visitors30: 300, active7: 9, activePrev7: 8, active30: 20 },
  sources: { x: 5, reddit: 9 }, signupSources: { x: 2, google: 1 },
  campaigns: {}, signupCampaigns: {}, countries: { SE: 3, XX: 7 }, devices: { mobile: 1 },
};
const metric = (key) => statsView(data).metrics.find((m) => m.key === key);

test('people are counted once over a period, events are added up', () => {
  expect(metric('active')).toMatchObject({ week: 9, before: 8, month: 20 });
  expect(metric('demo')).toMatchObject({ week: 28, before: 14, month: 74 });
});

test('a source shows visitors and new accounts, also when it only has one of them', () => {
  expect(statsView(data).sources.map((s) => [s.label, s.visitors, s.accounts])).toEqual([
    ['Reddit', 9, 0], ['X (Twitter)', 5, 2], ['Google', 0, 1],
  ]);
});

test('countries have names, and their share is of all visitors', () => {
  const v = statsView(data);
  expect(v.countries.map((c) => c.label)).toEqual(['Unknown', 'Sweden']);
  expect(v.countriesTotal).toBe(10);
});

test('change from the week before', () => {
  expect(changePct(15, 10)).toBe(50);
  expect(changePct(0, 10)).toBe(-100);
  expect(changePct(5, 0)).toBeNull();
});
