// The 24 h memory of items under the liquidity bar, and CSFloat rechecks.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FakeRedis } from './helpers.js';
import { hasBookData, loadIlliquid, markIlliquid } from '../snipes/liquidity.js';
import { needsRecheck } from '../snipes/csfloat-lowest.js';

test('an item under the bar is remembered 24 h with its score', async () => {
  const redis = new FakeRedis();
  await markIlliquid(redis, new Map([['AK-47 | Slate (Field-Tested)', 49]]));
  const [, key, value, opts] = redis.writes()[0];
  assert.equal(key, 'skinroi:snipes:illiq:AK-47 | Slate (Field-Tested)');
  assert.deepEqual(value, { score: 49 });
  assert.equal(opts.ex, 24 * 60 * 60);

  const known = await loadIlliquid(redis, ['AK-47 | Slate (Field-Tested)', 'AWP | Asiimov (Field-Tested)']);
  assert.deepEqual([...known], ['AK-47 | Slate (Field-Tested)']);
});

test('lowering SNIPES_MIN_LIQUIDITY lets remembered items back in', async () => {
  const redis = new FakeRedis();
  await markIlliquid(redis, new Map([['x', 60]]));
  process.env.SNIPES_MIN_LIQUIDITY = '50';
  try {
    assert.equal((await loadIlliquid(redis, ['x'])).size, 0);
  } finally {
    delete process.env.SNIPES_MIN_LIQUIDITY;
  }
  assert.equal((await loadIlliquid(redis, ['x'])).size, 1);
});

test('nothing to remember costs no Redis call', async () => {
  const redis = new FakeRedis();
  await markIlliquid(redis, new Map());
  assert.equal((await loadIlliquid(redis, [])).size, 0);
  assert.equal(redis.calls.length, 0);
});

test('a verdict needs real listing counts', () => {
  assert.equal(hasBookData({ youpin: { count: 12 } }), true);
  // csgotrader fallback only: no counts, so the low score is lack of data.
  assert.equal(hasBookData({ buff163: { priceUsd: 10 } }), false);
  assert.equal(hasBookData({}), false);
});

test('CSFloat cheapest is rechecked after an hour', () => {
  const now = 10 * 60 * 60 * 1000;
  assert.equal(needsRecheck({ at: now - 30 * 60 * 1000 }, now), false);
  assert.equal(needsRecheck({ at: now - 61 * 60 * 1000 }, now), true);
  assert.equal(needsRecheck(null, now), true);
});
