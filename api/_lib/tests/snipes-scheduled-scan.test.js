/* global globalThis */
// GET /api/snipes?scan=1 lets an outside scheduler keep Snipes scanning
// while nobody has the page open. Only callers with CRON_SECRET get in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { freshEnv, req, res } from './helpers.js';
import snipes from '../../snipes/index.js';

async function call(headers) {
  const r = res();
  await snipes(req({ query: { scan: '1' }, headers }), r);
  return r;
}

test('scheduled scan needs the cron secret, then scans once per interval', async () => {
  const redis = freshEnv();
  const realFetch = globalThis.fetch;
  const realSecret = process.env.CRON_SECRET;
  globalThis.fetch = async () => { throw new Error('offline in tests'); };
  process.env.CRON_SECRET = 'test-cron-secret';
  try {
    assert.equal((await call({})).statusCode, 401);
    assert.equal((await call({ authorization: 'Bearer wrong' })).statusCode, 401);
    assert.equal(redis.data.get('skinroi:snipes:meta'), undefined, 'nothing scanned without the secret');

    const first = await call({ authorization: 'Bearer test-cron-secret' });
    assert.equal(first.statusCode, 200);
    assert.deepEqual(first.body, { ok: true, scanned: true });
    assert.ok(redis.data.get('skinroi:snipes:meta').lastScan);

    const second = await call({ authorization: 'Bearer test-cron-secret' });
    assert.deepEqual(second.body, { ok: true, scanned: false }, 'no rescan within ~90s');
  } finally {
    globalThis.fetch = realFetch;
    if (realSecret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = realSecret;
  }
});

test('without CRON_SECRET set the scheduled scan is closed', async () => {
  freshEnv();
  const realSecret = process.env.CRON_SECRET;
  delete process.env.CRON_SECRET;
  try {
    assert.equal((await call({ authorization: 'Bearer ' })).statusCode, 401);
  } finally {
    if (realSecret !== undefined) process.env.CRON_SECRET = realSecret;
  }
});
