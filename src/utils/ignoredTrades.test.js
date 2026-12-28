import { parseLimit, splitIgnored } from './ignoredTrades';

const entry = (assetid, type, marketHashName, rest = {}) => ({ assetid, type, marketHashName, tradeid: `t${assetid}`, ...rest });
const prices = { Case: 0.4, Sticker: 0.1, Dollar: 1, Knife: 200, Unlisted: null };
const ids = (list) => list.map((e) => e.assetid);
const split = (pending, { items = [], by, minUsd = 1 } = {}) => splitIgnored(pending, items, { minUsd, by, prices });
const ignored = (pending, options) => ids(split(pending, options).ignored);

test('ignores what is under the limit on Buff163, whatever CSFloat says', () => {
  const pending = [
    entry('1', 'incoming', 'Case'), entry('2', 'outgoing', 'Sticker'), entry('3', 'incoming', 'Knife'),
    entry('4', 'incoming', 'Case', { csfloatPrice: 1.5 }), entry('5', 'incoming', 'Knife', { csfloatPrice: 0.5 }),
  ];
  expect(ignored(pending)).toEqual(['1', '2', '4']);
  expect(ids(split(pending).kept)).toEqual(['3', '5']);
});

test('exactly the limit, no price and no limit are kept', () => {
  const pending = [entry('1', 'incoming', 'Dollar'), entry('2', 'incoming', 'Unlisted')];
  expect(ignored(pending)).toEqual([]);
  expect(ignored([entry('1', 'incoming', 'Case')], { minUsd: null })).toEqual([]);
});

test('one that is not looked up yet is shown but not settled', () => {
  const pending = [entry('1', 'incoming', 'New'), entry('2', 'incoming', 'Unlisted')];
  for (const by of ['item', 'trade']) {
    const { kept, settled } = split(pending, { by });
    expect([ids(kept), ids(settled)]).toEqual([['1', '2'], ['2']]);
  }
});

test('a sent item the portfolio holds is kept, so it can be marked sold', () => {
  const pending = [entry('1', 'outgoing', 'Case')];
  for (const by of ['item', 'trade']) {
    expect(ignored(pending, { by, items: [{ itemName: 'Case', assetid: '1' }] })).toEqual([]);
    expect(ignored(pending, { by, items: [{ itemName: 'Case' }] })).toEqual([]);
    expect(ignored(pending, { by, items: [{ itemName: 'Case', assetid: '9' }] })).toEqual(['1']);
    expect(ignored(pending, { by, items: [{ itemName: 'Case', assetid: '1', sold: true }] })).toEqual(['1']);
  }
});

test('a swap is ignored whole or not at all', () => {
  const swap = (given) => [entry('1', 'incoming', 'Case', { tradeid: 's' }), entry('2', 'outgoing', given, { tradeid: 's' })];
  for (const by of ['item', 'trade']) {
    expect(ignored(swap('Knife'), { by })).toEqual([]);
    expect(ignored(swap('Sticker'), { by })).toEqual(['1', '2']);
  }
});

describe('by whole trade', () => {
  const trade = (names, rest) => names.map((name, i) => entry(String(i + 1), 'incoming', name, { tradeid: 't', ...rest }));

  test('many cheap items count together', () => {
    expect(ignored(trade(['Case', 'Case', 'Case']))).toEqual(['1', '2', '3']);
    expect(ignored(trade(['Case', 'Case', 'Case']), { by: 'trade' })).toEqual([]);
    expect(ignored(trade(['Case', 'Case']), { by: 'trade' })).toEqual(['1', '2']);
  });

  test('an item without a price keeps the trade', () => {
    expect(ignored(trade(['Case', 'Unlisted']), { by: 'trade' })).toEqual([]);
  });

  test('what is left of a trade does not disappear', () => {
    expect(ignored(trade(['Case'], { tradeItems: 3 }), { by: 'trade' })).toEqual([]);
    expect(ignored(trade(['Case', 'Case'], { tradeItems: 2 }), { by: 'trade' })).toEqual(['1', '2']);
  });
});

test('parseLimit', () => {
  expect(['1', '0,5', '2.349', '', '0', '-1', 'x'].map(parseLimit)).toEqual([1, 0.5, 2.35, null, null, null, null]);
});
