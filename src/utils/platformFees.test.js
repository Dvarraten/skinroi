import { getPlatformFee, formatPlatformFee } from './platformFees';

test('seller fees per platform', () => {
  expect(getPlatformFee('csfloat')).toBe(0.02);
  expect(getPlatformFee('buff163')).toBe(0.015);
  expect(getPlatformFee('youpin')).toBe(0.01);
  expect(getPlatformFee('unknown')).toBe(0);
});

test('CS.MONEY charges 3% above $1000', () => {
  expect(getPlatformFee('csmoney', undefined, 999)).toBe(0.05);
  expect(getPlatformFee('csmoney', undefined, 1500)).toBe(0.03);
});

test('custom fee only for other', () => {
  expect(getPlatformFee('other', '4')).toBe(0.04);
  expect(getPlatformFee('other')).toBe(0);
  expect(getPlatformFee('csfloat', '4')).toBe(0.02);
});

test('fee labels', () => {
  expect(formatPlatformFee('buff163')).toBe('1.5%');
  expect(formatPlatformFee('skins')).toBe('0%');
});
