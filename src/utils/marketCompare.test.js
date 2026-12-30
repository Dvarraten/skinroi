import { compareRows, demoBuyLink, freshestOwnRows, mergeMarketRows, ownMarketLink } from './marketCompare';
import { buildDemoMarketRows } from './demoPortfolio';
import { buildDemoSnipes } from './demoSnipes';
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

const HOUR = 3600000;
const now = 100 * HOUR;
const own = [
  { id: 'youpin', label: 'YouPin', state: 'ok', priceUsd: 500, net: 495, age: HOUR / 2, anyPhase: true },
  { id: 'csfloat', label: 'CSFloat', state: 'ok', priceUsd: 700, net: 686, age: 40 * HOUR, anyPhase: false },
];
const row = (market, askUsd, more) => ({ market, label: market, askUsd, available: true, at: now - HOUR / 10, ...more });

test('a newer or phase-exact price from CSMarketAPI replaces our own', () => {
  const { rows } = compareRows([row('youpin', 640), row('csfloat', 650), row('steam', 900)], 600, 'x');
  const fresh = freshestOwnRows(own, rows, now);
  expect(fresh.map((r) => [r.priceUsd, r.anyPhase])).toEqual([[640, false], [650, false]]);
  const list = mergeMarketRows(fresh, rows, 600, 'x', now);
  expect(list.rows.map((r) => r.market)).toEqual(['csfloat', 'youpin', 'steam']);
  expect(list.best).toBe('csfloat');
});

test('our own price stays when it is newer or the only exact one', () => {
  const older = compareRows([row('csfloat', 650, { at: now - 45 * HOUR })], 600, 'x').rows;
  expect(freshestOwnRows(own, older, now)[1].priceUsd).toBe(700);
  const anyPhase = compareRows([row('csfloat', 300, { anyPhase: true })], 600, 'x').rows;
  expect(freshestOwnRows(own, anyPhase, now)[1].priceUsd).toBe(700);
  expect(mergeMarketRows(own, [], 600, 'x', now).best).toBeNull(); // one exact, one any phase
});

test('Steam is never the best market', () => {
  expect(compareRows([row('steam', 900), row('csfloat', 650)], 600, 'x').best).toBe('csfloat');
});

test('Buy in the demo opens the skin on the market of the deal', () => {
  const links = Object.fromEntries(buildDemoSnipes().map((d) => [d.name, demoBuyLink(d)]));
  expect(links['AK-47 | Redline (Field-Tested)']).toBe('https://csfloat.com/search?market_hash_name=AK-47%20%7C%20Redline%20(Field-Tested)&sort_by=lowest_price');
  expect(links['AK-47 | Asiimov (Field-Tested)']).toMatch(/^https:\/\/dmarket\.com\//);
  expect(demoBuyLink({ market: 'unknown', name: 'X' })).toMatch(/^https:\/\/csfloat\.com\//);
});
