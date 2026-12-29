import { applyItemEdit, soldFee, unsellItem } from './editItem';

const held = { id: 1, itemName: 'AK', purchasePrice: 100, platform: 'csfloat', datePurchased: '2026-12-01', notes: '', sold: false, profit: null };
const sold = { ...held, sold: true, salePrice: 200, soldPlatform: 'csfloat', profit: 96, profitPercent: 96, dateSold: '2026-12-10', soldAt: 5, soldVia: 'trades' };

test('a held item changes only what the patch says', () => {
  expect(applyItemEdit(held, { purchasePrice: 90 })).toEqual({ ...held, purchasePrice: 90 });
  const moved = applyItemEdit(held, { datePurchased: '2026-11-20' });
  expect(moved.datePurchased).toBe('2026-11-20');
  expect(new Date(moved.acquiredAt).getDate()).toBe(20);
});

test('a sold item\'s profit follows its cost, price and fee', () => {
  expect(soldFee(sold)).toBeCloseTo(0.02);
  expect(applyItemEdit(sold, { purchasePrice: 150 })).toMatchObject({ profit: 46, salePrice: 200 });
  // A new price keeps the fee the item sold with.
  expect(applyItemEdit(sold, { salePrice: 300 }).profit).toBeCloseTo(194);
  const other = applyItemEdit(sold, { soldPlatform: 'youpin', fee: 0.005 });
  expect(other.profit).toBeCloseTo(99);
  expect(other.profitPercent).toBeCloseTo(99);
  expect(applyItemEdit(sold, { notes: 'x' })).toMatchObject({ profit: 96, soldAt: 5 });
});

test('taking a sale back leaves no trace of it', () => {
  expect(unsellItem(sold)).toEqual({ ...held, salePrice: null, profitPercent: null });
});

test('a Skinport sale saved at 8% keeps its profit after the fee changed', () => {
  const sale = { purchasePrice: 1000, sold: true, soldPlatform: 'skinport', salePrice: 2000, profit: 840, profitPercent: 84 };
  expect(soldFee(sale)).toBe(0.08);
  expect(applyItemEdit(sale, { notes: 'x' }).profit).toBe(840);
});
