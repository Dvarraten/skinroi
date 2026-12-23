import { sortAlerts, watchProfits } from './watchProfit';

const alerts = [
  { id: 'big', priceUsd: 1000, buffUsd: 1100, liquidity: 80, foundAt: 1 },
  { id: 'roi', priceUsd: 100, buffUsd: 130, liquidity: 60, foundAt: 2 },
  { id: 'bare', priceUsd: 500, liquidity: null, foundAt: 3 },
];
const ids = (by) => sortAlerts(alerts, by).map((a) => a.id);

test('profit is counted after the seller fee', () => {
  const [best] = watchProfits(alerts[1]);
  expect(best.profitUsd).toBeCloseTo(130 * 0.985 - 100);
  expect(best.roi).toBeCloseTo(0.2805);
});

test('sorts alerts, those without the value last', () => {
  expect(ids('newest')).toEqual(['bare', 'roi', 'big']);
  expect(ids('roi')).toEqual(['roi', 'big', 'bare']);
  expect(ids('profit')).toEqual(['big', 'roi', 'bare']);
  expect(ids('liquidity')).toEqual(['big', 'roi', 'bare']);
  expect(ids('price')).toEqual(['roi', 'bare', 'big']);
  expect(ids('unknown')).toEqual(ids('newest'));
});
