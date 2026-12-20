import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAggregated } from '../snipes/dmarket.js';
import { dmarketRef } from '../snipes/scan.js';

test('an aggregated row becomes a sell ref', () => {
  const ref = parseAggregated({ title: 'AK-47 | Redline (Field-Tested)', offerBestPrice: '35.12', offerCount: 40, orderBestPrice: 33.5, orderCount: '12' }, 1);
  assert.deepEqual(ref, { priceUsd: 35.12, askUsd: 35.12, bidUsd: 33.5, count: 40, bidCount: 12, updatedAt: 1 });
  assert.equal(parseAggregated({ title: 'x', offerBestPrice: { Amount: '2.5', Currency: 'USD' } }).askUsd, 2.5);
  assert.equal(parseAggregated({ title: 'x', offerBestPrice: 0 }), null);
});

test('DMarket prices that look like cents are scaled', () => {
  const base = { youpin: { askUsd: 35 } };
  assert.equal(dmarketRef({ priceUsd: 36, askUsd: 36, bidUsd: 34 }, base).askUsd, 36);
  const scaled = dmarketRef({ priceUsd: 3600, askUsd: 3600, bidUsd: 3400 }, base);
  assert.equal(scaled.askUsd, 36);
  assert.equal(scaled.bidUsd, 34);
  assert.equal(dmarketRef(null, base), null);
});
