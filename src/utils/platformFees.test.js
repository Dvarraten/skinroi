import { getPlatformFee, formatPlatformFee, setFeeOverrides, defaultPlatformFee } from './platformFees';

test('seller fees per platform', () => {
  expect(getPlatformFee('csfloat')).toBe(0.02);
  expect(getPlatformFee('buff163')).toBe(0.015);
  expect(getPlatformFee('youpin')).toBe(0.01);
  expect(getPlatformFee('buffmarket')).toBe(0.01);
  expect(getPlatformFee('lisskins')).toBe(0.01);
  expect(getPlatformFee('csdeals')).toBe(0.02);
  expect(getPlatformFee('skinbaron')).toBe(0.15);
  expect(getPlatformFee('unknown')).toBe(0);
});

test('CS.MONEY charges 3% above $1000', () => {
  expect(getPlatformFee('csmoney', undefined, 999)).toBe(0.05);
  expect(getPlatformFee('csmoney', undefined, 1500)).toBe(0.03);
});

test('SkinBaron charges 2% on expensive items', () => {
  expect(getPlatformFee('skinbaron', undefined, 900)).toBe(0.15);
  expect(getPlatformFee('skinbaron', undefined, 1500)).toBe(0.02);
});

test('Skinport charges 6% from $1000', () => {
  expect(getPlatformFee('skinport')).toBe(0.08);
  expect(getPlatformFee('skinport', undefined, 999.99)).toBe(0.08);
  expect(getPlatformFee('skinport', undefined, 1000)).toBe(0.06);
  expect(getPlatformFee('skinport', undefined, '1500')).toBe(0.06);
  setFeeOverrides({ skinport: '2' });
  expect(getPlatformFee('skinport', undefined, 1500)).toBe(0.02);
  setFeeOverrides({});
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

test('own fees from Settings override the standard fee', () => {
  setFeeOverrides({ youpin: '0.5', csfloat: '', buff163: 'x' });
  expect(getPlatformFee('youpin')).toBeCloseTo(0.005);
  expect(getPlatformFee('csfloat')).toBe(0.02);
  expect(getPlatformFee('buff163')).toBe(0.015);
  expect(defaultPlatformFee('youpin')).toBe(0.01);
  setFeeOverrides({});
  expect(getPlatformFee('youpin')).toBe(0.01);
});
