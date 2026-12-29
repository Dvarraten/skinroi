// The marketplace pages and the fee calculator: no prices, so no market or
// Redis call, and the fees agree with the app's except where listed.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { freshEnv, req, res } from './helpers.js';
import items from '../../items/index.js';
import { afterFee } from '../skin-pages/markets.js';
import { MARKETS } from '../skin-pages/markets-data.js';
import { getPlatformFee } from '../../../src/utils/platformFees.js';

const realFetch = global.fetch;
let asked;

const call = async (skinPage) => {
  const r = res();
  await items(req({ query: { skinPage }, method: 'GET' }), r);
  return r;
};

beforeEach(() => {
  freshEnv();
  asked = 0;
  global.fetch = async () => { asked += 1; throw new Error('no calls expected'); };
});
afterEach(() => { global.fetch = realFetch; });

test('every marketplace has a page with its sources, at no cost', async () => {
  for (const m of MARKETS) {
    const r = await call(`market/${m.slug}`);
    assert.equal(r.statusCode, 200);
    for (const [, url] of m.sources) assert.ok(r.body.includes(url), url);
    assert.ok(/<title>.{1,60}<\/title>/.test(r.body), m.slug);
  }
  assert.equal((await call('markets')).statusCode, 200);
  assert.equal((await call('fee-calculator')).statusCode, 200);
  assert.equal((await call('market/gamerpay')).statusCode, 404);
  assert.equal(asked, 0);
});

test('a fee that changes with the price is applied from its limit', () => {
  const { calc } = MARKETS.find((m) => m.slug === 'skinport');
  assert.equal(afterFee(calc, 100), 9200);
  assert.equal(afterFee(calc, 1000), 94000);
});

test('the fees match the app, except YouPin (its page lists 0% to sell)', () => {
  const app = { 'cs-money': 'csmoney', 'white-market': 'whitemarket', 'market-csgo': 'marketcsgo', 'cs-deals': 'csdeals' };
  for (const m of MARKETS) {
    if (!m.calc || m.slug === 'youpin') continue;
    assert.equal(m.calc.rate, getPlatformFee(app[m.slug] || m.slug), m.slug);
  }
});
