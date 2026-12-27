import { groupSwaps, isPlainSwap, spentOn, splitEven, swapOutItem, swapProfit, swapTotals } from './swaps';

const e = (assetid, tradeid, more) => ({ assetid, tradeid, ...more });

test('a trade with skins both ways is one swap', () => {
  const r = groupSwaps([e(1, 'a'), e(2, 'b'), e(3, 'a')], [e(4, 'a'), e(5, 'c')]);
  expect(r.swaps).toEqual([{ tradeid: 'a', received: [e(1, 'a'), e(3, 'a')], given: [e(4, 'a')] }]);
  expect(r.incoming).toEqual([e(2, 'b')]);
  expect(r.outgoing).toEqual([e(5, 'c')]);
});

test('entries without a trade id or with a CSFloat price are never a swap', () => {
  expect(groupSwaps([e(1, null), e(2, 'a', { csfloatPrice: 5 })], [e(3, null), e(4, 'a')]).swaps).toEqual([]);
});

test('cost carries over with the cash difference', () => {
  expect(swapTotals([100, 50], 20)).toEqual({ cost: 150, total: 170, gain: 0 });
  expect(swapTotals([100], -30)).toEqual({ cost: 100, total: 70, gain: 0 });
  expect(swapTotals([100], -130)).toEqual({ cost: 100, total: 0, gain: 30 });
});

test('with values the difference is profit or loss', () => {
  expect(swapProfit([100, 50], 20, [120, 80])).toBe(30);
  expect(swapProfit([100], -30, [60])).toBe(-10);
  expect(swapProfit([100], -130, [5])).toBe(35);
  expect(isPlainSwap(swapOutItem({ purchasePrice: 80 }, -5))).toBe(false);
});

test('splits to the cent', () => {
  expect(splitEven(10, 3)).toEqual([3.34, 3.33, 3.33]);
  expect(splitEven(0.01, 2)).toEqual([0.01, 0]);
});

test('the given item is closed at its cost', () => {
  const out = swapOutItem({ id: 1, purchasePrice: 80, listed: { price: 90 } }, 0, 1767000000000);
  expect(out).toMatchObject({ sold: true, salePrice: 80, profit: 0, swap: true });
  expect(out.listed).toBeUndefined();
  expect(isPlainSwap(out)).toBe(true);
  expect(isPlainSwap(swapOutItem({ purchasePrice: 80 }, 5))).toBe(false);
  expect(spentOn({ purchasePrice: 90, swapCash: 10 })).toBe(10);
});
