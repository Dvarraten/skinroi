import { splitSkinName } from '../shared/skinName';

test.each([
  ['★ Karambit | Gamma Doppler', '★ Karambit', 'Gamma Doppler'],
  ['★ StatTrak™ Butterfly Knife | Crimson Web', '★ StatTrak™ Butterfly Knife', 'Crimson Web'],
  ['Sticker | ZywOo (Gold) | Paris 2023', 'Sticker', 'ZywOo (Gold) | Paris 2023'],
  ['★ Karambit', '★ Karambit', 'Vanilla'],
  ['CSFloat Deposit', 'Transaction', 'CSFloat Deposit'],
  ['Fracture Case', 'Case', 'Fracture Case'],
  ['Something else', 'Item', 'Something else'],
])('%s is split over two lines', (name, weapon, skin) => {
  expect(splitSkinName(name)).toEqual({ weapon, skin });
});
