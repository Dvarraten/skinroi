import { usedMarkets } from './usedMarkets';

test('most used markets first, sales counting double, unknown ones left out', () => {
  const items = [
    { platform: 'youpin' }, { platform: 'youpin' }, { platform: 'other' },
    { platform: 'csfloat', sold: true, soldPlatform: 'csfloat' }, { platform: 'dmarket', isTransaction: true },
  ];
  expect(usedMarkets(items, ['dmarket', 'youpin', 'csfloat'])).toEqual(['csfloat', 'youpin']);
});
