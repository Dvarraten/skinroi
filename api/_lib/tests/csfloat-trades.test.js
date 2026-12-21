import { test } from 'node:test';
import assert from 'node:assert/strict';
import { attachCsfloatPrices, boughtItemDetails, itemDetails } from '../csfloat-trades.js';

const trade = {
  offerId: '900', side: 'incoming', priceUsd: 412.5, assetId: '111', marketHashName: 'AK-47 | Case Hardened (Field-Tested)',
  csfloatTradeId: 't1',
  ...itemDetails({
    float_value: 0.2512, paint_seed: 661, paint_index: 44, def_index: 7,
    stickers: [{ stickerId: 4859, slot: 0, name: 'Sticker | Foo', wear: 0.1, icon_url: 'x' }],
    keychains: [{ stickerId: 3, slot: 0, pattern: 5000 }],
  }),
};

test('csfloat trades: details from the CSFloat item fill a pending entry without them', () => {
  const pending = [{ type: 'incoming', assetid: '222', tradeid: '900', marketHashName: trade.marketHashName }];
  const [out] = attachCsfloatPrices(pending, [trade]);
  assert.equal(out.csfloatPrice, 412.5);
  assert.equal(out.floatValue, 0.2512);
  assert.equal(out.paintSeed, 661);
  assert.equal(out.paintIndex, 44);
  assert.deepEqual(out.stickers, [{ slot: 0, stickerId: 4859, name: 'Sticker | Foo', wear: 0.1 }]);
  assert.deepEqual(out.keychains, [{ slot: 0, stickerId: 3, pattern: 5000 }]);
});

test('csfloat trades: inspect data already on the entry is kept', () => {
  const pending = [{ type: 'incoming', assetid: '222', tradeid: '900', marketHashName: trade.marketHashName, floatValue: 0.25, paintSeed: 1 }];
  const [out] = attachCsfloatPrices(pending, [trade]);
  assert.equal(out.floatValue, 0.25);
  assert.equal(out.paintSeed, 1);
});

test('csfloat trades: bought list has only incoming trades with a float', () => {
  const sold = { ...trade, side: 'outgoing', offerId: '901' };
  const noFloat = { offerId: '902', side: 'incoming', priceUsd: 3, marketHashName: 'Case', csfloatTradeId: 't3' };
  const list = boughtItemDetails([trade, sold, noFloat]);
  assert.equal(list.length, 1);
  assert.equal(list[0].offerId, '900');
  assert.equal(list[0].price, 412.5);
  assert.equal(list[0].floatValue, 0.2512);
});
