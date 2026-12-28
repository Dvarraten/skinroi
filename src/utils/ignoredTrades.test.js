import { parseLimit, splitIgnored } from './ignoredTrades';

const entry = (assetid, type, marketHashName, rest = {}) => ({ assetid, type, marketHashName, tradeid: `t${assetid}`, ...rest });
const PRICES = { Case: 0.4, Sticker: 0.1, Knife: 200, Unlisted: null };
const ignored = (pending, items = [], min = 1) => splitIgnored(pending, items, min, PRICES).ignored.map((e) => e.assetid);

test('ignores what is under the limit, by CSFloat price first', () => {
  const pending = [
    entry('1', 'incoming', 'Case'), entry('2', 'outgoing', 'Sticker'), entry('3', 'incoming', 'Knife'),
    entry('4', 'incoming', 'Case', { csfloatPrice: 1.5 }), entry('5', 'incoming', 'Knife', { csfloatPrice: 0.5 }),
  ];
  expect(ignored(pending)).toEqual(['1', '2', '5']);
  expect(splitIgnored(pending, [], 1, PRICES).kept.map((e) => e.assetid)).toEqual(['3', '4']);
});

test('exactly the limit, no known price and no limit are kept', () => {
  const pending = [entry('1', 'incoming', 'Case', { csfloatPrice: 1 }), entry('2', 'incoming', 'Unlisted'), entry('3', 'incoming', 'New')];
  expect(ignored(pending)).toEqual([]);
  expect(splitIgnored([entry('1', 'incoming', 'Case')], [], null, PRICES).ignored).toEqual([]);
});

test('a sent item the portfolio holds is kept, so it can be marked sold', () => {
  const pending = [entry('1', 'outgoing', 'Case')];
  expect(ignored(pending, [{ itemName: 'Case', assetid: '1' }])).toEqual([]);
  expect(ignored(pending, [{ itemName: 'Case' }])).toEqual([]);
  expect(ignored(pending, [{ itemName: 'Case', assetid: '9' }])).toEqual(['1']);
  expect(ignored(pending, [{ itemName: 'Case', assetid: '1', sold: true }])).toEqual(['1']);
});

test('a swap is ignored whole or not at all', () => {
  const swap = (given) => [entry('1', 'incoming', 'Case', { tradeid: 's' }), entry('2', 'outgoing', given, { tradeid: 's' })];
  expect(ignored(swap('Knife'))).toEqual([]);
  expect(ignored(swap('Sticker'))).toEqual(['1', '2']);
});

test('parseLimit', () => {
  expect(['1', '0,5', '2.349', '', '0', '-1', 'x'].map(parseLimit)).toEqual([1, 0.5, 2.35, null, null, null, null]);
});
