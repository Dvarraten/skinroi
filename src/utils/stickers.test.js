import { realApplied } from './stickers';

test('drops the empty rows a comma in a sticker name left behind', () => {
  const real = { name: 'Sticker', image: 'https://x/a.png' };
  const empty = { name: 'Sticker', image: null };
  expect(realApplied([real, real, real, real, empty, empty, empty, empty])).toEqual([real, real, real, real]);
});

test('keeps stickers known by id or by name only', () => {
  const list = [{ stickerId: 76, name: null }, { name: 'Crown (Foil)', image: null }];
  expect(realApplied(list)).toEqual(list);
  expect(realApplied(null)).toEqual([]);
});
