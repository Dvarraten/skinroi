import { compareRows, ownMarketLink } from './marketCompare';
import { buildDemoMarketRows } from './demoPortfolio';
import { setFeeOverrides } from './platformFees';

afterEach(() => setFeeOverrides({}));

test('after-fee price and profit only where the fee is known; best by net', () => {
  const rows = [
    { market: 'othermarket', label: 'Other market', askUsd: 100, available: true },
    { market: 'csfloat', label: 'CSFloat', askUsd: 99, available: true },
    { market: 'youpin', label: 'Youpin', askUsd: 98.5, available: true },
    { market: 'skinbaron', label: 'SkinBaron', askUsd: null, available: true },
  ];
  const { rows: out, best } = compareRows(rows, 90, 'AK-47 | Redline (Field-Tested)');
  expect(out[0].net).toBeNull();
  expect(out[0].link).toBeNull();
  expect(out[1].net).toBeCloseTo(97.02);
  expect(out[2].net).toBeCloseTo(97.52);
  expect(out[2].profit).toBeCloseTo(7.52);
  expect(out[3].priced).toBe(false);
  expect(best).toBe('youpin');
});

test('an own fee from Settings makes a market comparable', () => {
  expect(compareRows([{ market: 'othermarket', label: 'Other market', askUsd: 100 }], 50, 'x').best).toBeNull();
  setFeeOverrides({ othermarket: '6' });
  const { best } = compareRows([{ market: 'othermarket', label: 'Other market', askUsd: 100 }], 50, 'x');
  expect(best).toBe('othermarket');
});

test('own links are encoded and missing for unknown markets', () => {
  expect(ownMarketLink('steam', '★ Karambit | Doppler (Factory New)')).toContain('%E2%98%85');
  expect(ownMarketLink('youpin', 'x')).toBeNull();
});

test('demo rows exist for demo items, cheapest first', () => {
  const rows = buildDemoMarketRows('AWP | Asiimov (Field-Tested)');
  expect(rows.length).toBe(12);
  const asks = rows.filter((r) => r.askUsd != null).map((r) => r.askUsd);
  expect([...asks].sort((a, b) => a - b)).toEqual(asks);
  expect(buildDemoMarketRows('Nope')).toEqual([]);
});
