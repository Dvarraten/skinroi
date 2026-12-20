/* global globalThis */
// A CSFloat push also runs the DMarket scan when it is due, so Snipes keeps
// scanning DMarket while nobody has the page open.
import test from 'node:test';
import assert from 'node:assert/strict';
import { freshEnv } from './helpers.js';
import { ingestListings } from '../snipes/scan.js';

test('a push runs a due DMarket scan once, then waits for the interval', async () => {
  const redis = freshEnv();
  const realFetch = globalThis.fetch;
  let dmarketCalls = 0;
  globalThis.fetch = async (url) => {
    if (String(url).includes('dmarket')) dmarketCalls += 1;
    throw new Error('offline in tests');
  };
  try {
    await ingestListings('csfloat', []);
    const meta = redis.data.get('skinroi:snipes:meta');
    assert.ok(meta.lastScan, 'push records the scan time');
    assert.equal(meta.sources.dmarket.lastRun, meta.lastScan);
    assert.equal(meta.sources.csfloat.via, 'extension');
    const writesBefore = redis.writes().length;

    const firstCalls = dmarketCalls;
    await ingestListings('csfloat', []);
    const again = redis.data.get('skinroi:snipes:meta');
    assert.equal(again.lastScan, meta.lastScan, 'no second scan within the interval');
    assert.equal(dmarketCalls, firstCalls);
    assert.ok(redis.writes().length > writesBefore);
  } finally {
    globalThis.fetch = realFetch;
  }
});
