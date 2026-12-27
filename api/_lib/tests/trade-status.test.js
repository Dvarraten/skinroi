import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { freshEnv, req, res } from './helpers.js';
import { savePairing, claimPairing } from '../extension-store.js';
import { tradeStatuses } from '../trade-status.js';
import trades from '../../extension/trades.js';

const NOW = Date.UTC(2026, 11, 21, 12);
const DAY = 24 * 60 * 60 * 1000;
const STEAM = '76561198000000001';

test('trade status: waiting, added with value, sold, skipped, untracked', () => {
  const state = {
    pending: [{ type: 'incoming', assetid: '1', marketHashName: 'A', detectedAt: new Date(NOW - DAY).toISOString() }],
    dismissedAssetIds: ['outgoing:4'],
  };
  const items = [
    { id: 1, itemName: 'AK-47 | Redline (Field-Tested)', purchasePrice: 20, assetid: '2', acquiredAt: NOW - 2 * DAY, addedVia: 'csfloat-auto', sold: false },
    { id: 2, itemName: 'B', purchasePrice: 10, salePrice: 12, profit: 1.76, profitPercent: 17.6, sold: true, soldAt: NOW - DAY, assetid: '3', soldPlatform: 'csfloat' },
    { id: 3, itemName: 'C', purchasePrice: 5, salePrice: 4, profit: -1.08, profitPercent: -21.6, sold: true, soldAt: NOW - 3600e3 },
  ];
  const sellPrices = { prices: { 'AK-47 | Redline (Field-Tested)': { csfloat: { priceUsd: 25, at: NOW - 3600e3 } } } };
  const { results, summary } = tradeStatuses({
    keys: [
      { type: 'incoming', assetid: '1' },
      { type: 'incoming', assetid: '2' },
      { type: 'outgoing', assetid: '3' },
      { type: 'outgoing', assetid: '4' },
      { type: 'outgoing', assetid: '5', name: 'C', detectedAt: NOW - 2 * 3600e3 },
      { type: 'outgoing', assetid: '6', name: 'D' },
      { type: 'bogus', assetid: '7' },
    ],
    state, items, sellPrices, now: NOW,
  });
  assert.equal(results.length, 6);
  assert.equal(results[0].status, 'waiting');
  assert.equal(results[0].holdEndsAt, NOW - DAY + 7 * DAY);
  assert.deepEqual(
    { s: results[1].status, value: results[1].value, unrealized: results[1].unrealized, auto: results[1].auto, hold: results[1].holdEndsAt },
    { s: 'added', value: 24.5, unrealized: 4.5, auto: true, hold: NOW + 5 * DAY },
  );
  assert.equal(results[2].status, 'sold');
  assert.equal(results[2].profit, 1.76);
  assert.equal(results[3].status, 'skipped');
  assert.equal(results[4].status, 'sold', 'matched by name for an item without asset id');
  assert.equal(results[4].profit, -1.08);
  assert.equal(results[5].status, 'untracked');
  assert.deepEqual(summary, { waiting: 1, days: 7, sold: 2, profit: 0.68, holding: 1 });
});

test('trade status: old CSFloat price is not used as a value', () => {
  const { results } = tradeStatuses({
    keys: [{ type: 'incoming', assetid: '2' }],
    state: {},
    items: [{ itemName: 'X', purchasePrice: 1, assetid: '2', sold: false }],
    sellPrices: { prices: { X: { csfloat: { priceUsd: 3, at: NOW - 3 * DAY } } } },
    now: NOW,
  });
  assert.equal(results[0].value, null);
});

let redis;
beforeEach(() => { redis = freshEnv(); });

test('POST /api/extension/trades { status } answers per item and writes nothing', async () => {
  await savePairing('ABCD-EFGH', STEAM);
  const { secret } = await claimPairing('ABCD-EFGH', '0.8.0');
  redis.data.set(`skinroi:items:${STEAM}`, [{ itemName: 'X', purchasePrice: 1, assetid: '9', sold: false }]);
  const before = redis.writes().length;
  const r = res();
  await trades(req({ method: 'POST', headers: { authorization: `Bearer ${secret}` }, body: { status: [{ type: 'incoming', assetid: '9' }] } }), r);
  assert.equal(r.statusCode, 200);
  assert.equal(r.body.results[0].status, 'added');
  assert.equal(redis.writes().length, before);

  const anon = res();
  await trades(req({ method: 'POST', body: { status: [] } }), anon);
  assert.equal(anon.statusCode, 401);
});

test('trade status: fade % and blue % for the popup', () => {
  const { results } = tradeStatuses({
    keys: [{ type: 'incoming', assetid: '1' }, { type: 'incoming', assetid: '2' }, { type: 'incoming', assetid: '3' }],
    state: { pending: [{ type: 'incoming', assetid: '1', marketHashName: '★ Karambit | Fade (Factory New)', paintSeed: 412 }] },
    items: [
      { itemName: 'AK-47 | Case Hardened (Field-Tested)', purchasePrice: 1, assetid: '2', paintSeed: 661, sold: false },
      { itemName: 'AK-47 | Redline (Field-Tested)', purchasePrice: 1, assetid: '3', paintSeed: 661, sold: false },
    ],
    now: NOW,
  });
  assert.deepEqual(results.map((r) => r.pattern), ['Fade 100%', 'Blue 97.6%', undefined]);
});

test('trade status: both sides of a swap, and a plain one is not counted as sold', () => {
  const { results, summary } = tradeStatuses({
    keys: [{ type: 'incoming', assetid: '1' }, { type: 'outgoing', assetid: '2' }],
    state: {},
    items: [
      { itemName: 'In', purchasePrice: 10, assetid: '1', swapCash: 0, sold: false },
      { itemName: 'Out', purchasePrice: 10, salePrice: 10, profit: 0, swap: true, assetid: '2', sold: true, soldAt: NOW - DAY },
    ],
    now: NOW,
  });
  assert.deepEqual(results.map((r) => [r.status, r.swap]), [['added', true], ['sold', true]]);
  assert.equal(summary.sold, 0);
});
