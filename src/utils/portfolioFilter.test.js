import { NO_FILTERS, filterChoices, filterItems, listTotals, periodStart } from './portfolioFilter';
import { itemType } from './itemType';
import { sortItems } from '../hooks/usePortfolioView';

const NOW = new Date(2026, 11, 24, 12).getTime();
const held = [
  { id: 1, itemName: '★ Karambit | Doppler (Factory New)', purchasePrice: 800, platform: 'buff163', paintIndex: 419 },
  { id: 2, itemName: 'AK-47 | Redline (Field-Tested)', purchasePrice: 30, platform: 'csfloat', notes: 'flip', pending: true },
  { id: 3, itemName: 'AWP | Asiimov (Field-Tested)', purchasePrice: 100, platform: 'csfloat', paintSeed: 661 },
];
const sold = [
  { id: 4, sold: true, itemName: 'AK-47 | Slate (Field-Tested)', purchasePrice: 10, profit: 5, platform: 'csfloat', soldPlatform: 'youpin', dateSold: '2026-12-20' },
  { id: 5, sold: true, itemName: 'USP-S | Printstream (Minimal Wear)', purchasePrice: 100, profit: -10, platform: 'youpin', soldPlatform: 'csfloat', dateSold: '2026-10-01' },
  { id: 6, sold: true, isTransaction: true, itemName: 'CSFloat Deposit', purchasePrice: 0, profit: -2, platform: 'csfloat', dateSold: '2026-12-24' },
];
const ids = (list) => list.map((i) => i.id);
const pick = (list, filters, search = '') => ids(filterItems(list, { search, filters: { ...NO_FILTERS, ...filters }, now: NOW }));

test('item types come from the name', () => {
  const type = (itemName) => itemType({ itemName });
  expect(type('★ Karambit')).toBe('knife');
  expect(type('★ StatTrak™ Bayonet | Fade (Factory New)')).toBe('knife');
  expect(type('★ Hand Wraps | Slaughter (Field-Tested)')).toBe('gloves');
  expect(type('StatTrak™ AK-47 | Redline (Field-Tested)')).toBe('rifle');
  expect(type('Souvenir AWP | Dragon Lore (Factory New)')).toBe('rifle');
  expect(type('Zeus x27 | Olympus (Factory New)')).toBe('pistol');
  expect(type('Sticker | Crown (Foil)')).toBe('sticker');
  expect(type('Kilowatt Case')).toBe('other');
});

test('filters combine with each other and with the search', () => {
  expect(pick(held, {})).toEqual([1, 2, 3]);
  expect(pick(held, { type: 'rifle' })).toEqual([2, 3]);
  expect(pick(held, { type: 'rifle', status: 'hold' })).toEqual([2]);
  expect(pick(held, { status: 'tradeable' })).toEqual([1, 3]);
  expect(pick(held, { market: 'csfloat' }, 'awp')).toEqual([3]);
  expect(pick(held, {}, 'kara p2')).toEqual([1]);
  expect(pick(held, {}, 'flip')).toEqual([2]);
  expect(pick(held, {}, '661')).toEqual([3]);
});

test('sold items filter on where and when they sold', () => {
  expect(pick(sold, { market: 'youpin' })).toEqual([4]);
  expect(pick(sold, { period: '7' })).toEqual([4, 6]);
  expect(pick(sold, { period: 'year' })).toEqual([4, 5, 6]);
  expect(periodStart('7', NOW)).toBe('2026-12-18');
});

test('menus only offer what is in the list', () => {
  const { types, markets } = filterChoices(held);
  expect(types.map((t) => [t.value, t.count])).toEqual([['knife', 1], ['rifle', 2]]);
  expect(markets).toEqual([{ value: 'csfloat', count: 2 }, { value: 'buff163', count: 1 }]);
});

test('totals', () => {
  expect(listTotals(sold, { sold: true })).toMatchObject({ count: 3, cost: 110, net: 105, profit: -7 });
  const prices = { 'AWP | Asiimov (Field-Tested)': { csfloat: { priceUsd: 200, at: NOW } } };
  const t = listTotals(held, { prices, now: NOW });
  expect(t).toMatchObject({ count: 3, cost: 930, priced: 1 });
  expect(t.net).toBeCloseTo(196);
  expect(t.profit).toBeCloseTo(96);
});

test('sorting on profit now puts items without a price last', () => {
  const prices = {
    'AWP | Asiimov (Field-Tested)': { csfloat: { priceUsd: 200, at: NOW } },
    'AK-47 | Redline (Field-Tested)': { csfloat: { priceUsd: 20, at: NOW } },
  };
  expect(ids(sortItems(held, 'gain-high', { prices, now: NOW }))).toEqual([3, 2, 1]);
  expect(ids(sortItems(held, 'gain-low', { prices, now: NOW }))).toEqual([2, 3, 1]);
});
