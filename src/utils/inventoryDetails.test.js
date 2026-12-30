import { planDetailBackfill, applyDetailPatches } from './inventoryDetails';

const item = (id, itemName, extra = {}) => ({ id, itemName, purchasePrice: 10, sold: false, ...extra });
const row = (assetid, name, extra = {}) => ({ assetid, name, ...extra });
const AK = 'AK-47 | Redline (Field-Tested)';

test('fills float, seed and stickers by assetid', () => {
  const stickers = [{ name: 'Sticker | Crown (Foil)', image: 'x' }];
  const p = planDetailBackfill(
    [item(1, AK, { assetid: '9' })],
    [row('9', AK, { floatValue: 0.21, paintSeed: 387, stickers })],
  );
  expect(p.get(1)).toEqual({ floatValue: 0.21, paintSeed: 387, stickers });
});

test('fills by name when there is exactly one item and one free copy', () => {
  const p = planDetailBackfill([item(1, AK)], [row('9', AK, { floatValue: 0.21, paintSeed: 5 })]);
  expect(p.get(1)).toEqual({ floatValue: 0.21, paintSeed: 5 });
});

test('never guesses between two copies', () => {
  const rows = [row('8', AK, { floatValue: 0.3 }), row('9', AK, { floatValue: 0.21 })];
  expect(planDetailBackfill([item(1, AK)], rows).size).toBe(0);
  expect(planDetailBackfill([item(1, AK), item(2, AK)], [rows[0]]).size).toBe(0);
});

test('a copy owned by another item (assetid) is not free for name matching', () => {
  const items = [item(1, AK), item(2, AK, { assetid: '8', floatValue: 0.3 })];
  const rows = [row('8', AK, { floatValue: 0.3 }), row('9', AK, { floatValue: 0.21 })];
  // Item 2 holds a copy with an id, so only item 1 lacks an id: one holder,
  // one free copy.
  expect(planDetailBackfill(items, rows).get(1)).toEqual({ floatValue: 0.21 });
});

test('sold items and items that already have a float are left alone', () => {
  const rows = [row('9', AK, { floatValue: 0.21, paintSeed: 1 })];
  expect(planDetailBackfill([item(1, AK, { sold: true })], rows).size).toBe(0);
  expect(planDetailBackfill([item(1, AK, { floatValue: 0.5 })], rows).size).toBe(0);
});

test('applyDetailPatches keeps other fields and untouched items', () => {
  const items = [item(1, AK, { notes: 'hi' }), item(2, 'Other')];
  const out = applyDetailPatches(items, new Map([[1, { floatValue: 0.1 }]]));
  expect(out[0]).toEqual({ ...items[0], floatValue: 0.1 });
  expect(out[1]).toBe(items[1]);
});

test('a Doppler that already has a float still gets its phase', () => {
  const name = '★ Karambit | Doppler (Factory New)';
  const p = planDetailBackfill([item(1, name, { assetid: '9', floatValue: 0.01 })], [row('9', name, { floatValue: 0.01, paintIndex: 419 })]);
  expect(p.get(1)).toEqual({ paintIndex: 419 });
  // A name that already says the phase needs nothing.
  const named = '★ Karambit | Doppler Phase 2 (Factory New)';
  expect(planDetailBackfill([item(1, named, { assetid: '9', floatValue: 0.01 })], [row('9', name, { paintIndex: 419 })]).size).toBe(0);
});

test('an item from a trade is found by the id the sender had for it, also among several copies', () => {
  const rows = [
    row('51', AK, { fromAssetid: '1', floatValue: 0.21, paintSeed: 5, tradeHold: true }),
    row('52', AK, { fromAssetid: '2', floatValue: 0.33, tradeHold: true }),
  ];
  const p = planDetailBackfill([item(1, AK, { assetid: '2', tradeid: 't' }), item(2, AK, { assetid: '1', tradeid: 't' })], rows);
  expect(p.get(1)).toEqual({ floatValue: 0.33 });
  expect(p.get(2)).toEqual({ floatValue: 0.21, paintSeed: 5 });
});

test('an item from a trade whose id is gone is found by name only when it is certain', () => {
  const traded = item(1, AK, { assetid: '1', tradeid: 't' });
  const rows = [row('8', AK, { floatValue: 0.3 }), row('9', AK, { floatValue: 0.21 })];
  expect(planDetailBackfill([traded], [rows[1]]).get(1)).toEqual({ floatValue: 0.21 });
  expect(planDetailBackfill([traded], rows).size).toBe(0);
  // The other copy belongs to an item that knows its float.
  expect(planDetailBackfill([traded, item(2, AK, { assetid: '2', floatValue: 0.3 })], rows).get(1)).toEqual({ floatValue: 0.21 });
  // Not from a trade, or in a storage unit: it may not be this copy.
  expect(planDetailBackfill([{ ...traded, tradeid: undefined }], [rows[1]]).size).toBe(0);
  expect(planDetailBackfill([{ ...traded, inStorage: true }], [rows[1]]).size).toBe(0);
});
