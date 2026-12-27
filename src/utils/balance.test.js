import { adjustFor, balanceAtSteps, cashBalance, hasBalance } from './balance';
import { swapOutItem } from './swaps';

const deposit = (amount, fee, day) => ({ isTransaction: true, transactionType: 'deposit', transactionAmount: amount, profit: -fee, sold: true, purchasePrice: 0, dateSold: day });
const withdrawal = (amount, fee, day) => ({ ...deposit(amount, fee, day), transactionType: 'withdrawal' });
const held = { purchasePrice: 200, sold: false, profit: null, datePurchased: '2026-12-10' };
const sold = { purchasePrice: 100, sold: true, profit: 25, datePurchased: '2026-12-05', dateSold: '2026-12-20' };

test('deposits after fee plus sales, minus purchases and withdrawals', () => {
  expect(cashBalance([deposit(1000, 10, '2026-12-01')])).toBe(990);
  // The withdrawal fee is part of the amount, so it isn't taken twice.
  expect(cashBalance([deposit(1000, 10, '2026-12-01'), held, sold, withdrawal(300, 3, '2026-12-22')])).toBe(515);
});

test('a swap only moves its cash', () => {
  const start = deposit(500, 0, '2026-12-01');
  const given = { ...held, purchasePrice: 100 };
  const swap = (cash, gain, cost) => cashBalance([start, swapOutItem(given, gain), { ...held, purchasePrice: cost, swapCash: cash }]);
  expect(swap(0, 0, 100)).toBe(400);
  expect(swap(30, 0, 130)).toBe(370);
  expect(swap(-120, 20, 0.01)).toBe(520); // more cash back than the skin cost
});

test('there is a balance once money has moved or the user has set one', () => {
  expect(hasBalance([held, sold])).toBe(false);
  expect(hasBalance([held, deposit(10, 0, '2026-12-01')])).toBe(true);
  expect(hasBalance([held], 0)).toBe(true);
});

test('setting the balance makes it that number, and later moves follow', () => {
  const adjust = adjustFor([held, sold], 1250.5);
  expect(cashBalance([held, sold], adjust)).toBe(1250.5);
  expect(cashBalance([held, sold, deposit(100, 1, '2026-12-27')], adjust)).toBe(1349.5);
});

test('steps end at the balance, with older and undated moves in the first', () => {
  const steps = [{ to: '2026-12-19' }, { to: '2026-12-21' }, { to: '2026-12-23' }];
  const items = [deposit(1000, 0, '2025-01-01'), { ...held, datePurchased: null }, sold, withdrawal(50, 0, '2026-12-24')];
  expect(balanceAtSteps(items, steps, 5)).toEqual([705, 830, 780]);
  expect(cashBalance(items, 5)).toBe(780);
});
