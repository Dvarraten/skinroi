import { keepPicture, pictureKey, pictureOf, removePicture } from './savedPictures';

const item = (extra = {}) => ({ id: 1, itemName: 'AK-47 | Redline (Field-Tested)', floatValue: 0.21, paintSeed: 387, ...extra });
const record = (...items) => ({ keys: items.map(pictureKey), at: items[0].id, demo: true });

test('a picture belongs to one copy, also after a new id or a sale', async () => {
  await keepPicture(record(item()));
  expect(pictureOf(item({ id: 9, sold: true }))).not.toBe(null);
  expect(pictureOf(item({ floatValue: 0.22 }))).toBe(null);
  expect(pictureOf(item({ stickers: [{ stickerId: 5, slot: 0, wear: 0.4 }] }))).toBe(null);
});

test('copies without a float are told apart by id', () => {
  expect(pictureKey(item({ floatValue: undefined }))).not.toBe(pictureKey(item({ floatValue: undefined, id: 2 })));
});

test('found before and after Steam filled in the details, and gone from both', async () => {
  const bare = item({ id: 3, floatValue: 0.3, paintSeed: undefined });
  const full = { ...bare, paintSeed: 12 };
  const made = record(bare, full);
  await keepPicture(made);
  expect(pictureOf(bare)).toBe(made);
  expect(pictureOf(full)).toBe(made);
  const newer = { ...record(full), at: 4 };
  await keepPicture(newer);
  expect(pictureOf(full)).toBe(newer);
  expect(pictureOf(bare)).toBe(null);
  await removePicture(newer);
  expect(pictureOf(full)).toBe(null);
});
