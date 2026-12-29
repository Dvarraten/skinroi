// The public trade up calculator: its page, what the browser reads from the
// server, and that none of it reaches Redis.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { freshEnv, req, res } from './helpers.js';
import items from '../../items/index.js';
import { resetSkinPricesForTests } from '../skin-pages/prices.js';
import { SKINS, marketName } from '../skin-pages/skins.js';
import { contractFromHash, openCatalog } from '../../../src/shared/tradeUp.js';

const PATH = '/tools/trade-up-calculator';
// Every version of every skin for sale at $10, knives and gloves at $100.
const PRICES = {
  at: { skinport: Date.UTC(2026, 11, 29, 8), whitemarket: Date.UTC(2026, 11, 29, 9) },
  prices: Object.fromEntries(SKINS.flatMap((s) => s.variants.flatMap(({ variant, wears }) => wears.map((wear) => [
    marketName(s.name, variant, wear), { skinport: [s.name.startsWith('★') ? 10000 : 1000, 3] },
  ])))),
};

const realFetch = global.fetch;
const realError = console.error;
let redis;
let prices;

const call = async (query, method = 'GET') => {
  const r = res();
  await items(req({ query, method }), r);
  return r;
};

beforeEach(() => {
  redis = freshEnv();
  resetSkinPricesForTests();
  prices = PRICES;
  console.error = () => {};
  global.fetch = async () => (prices ? new Response(JSON.stringify(prices)) : new Response('no', { status: 503 }));
});
afterEach(() => { global.fetch = realFetch; console.error = realError; });

test('the page has its title, address, rules and knife contracts', async () => {
  const r = await call({ tradeUp: 'page', utm_source: 'x' });
  assert.equal(r.statusCode, 200);
  assert.match(r.getHeader('Cache-Control'), /s-maxage=21600, stale-while-revalidate=86400/);
  const [, title] = r.body.match(/<title>(.*?)<\/title>/);
  assert.ok(title.length <= 60, title);
  const [, description] = r.body.match(/<meta name="description" content="(.*?)">/);
  assert.ok(description.length < 155, description);
  for (const part of [
    `<link rel="canonical" href="https://www.skinroi.com${PATH}">`, '"BreadcrumbList"', '<noscript>',
    'How trade ups work', 'Knife and glove trade ups', 'read <time datetime="2026-12-29T08:00:00.000Z">',
  ]) assert.ok(r.body.includes(part), part);
  assert.equal(redis.calls.length, 0);
});

test('each case row links to a whole contract', async () => {
  const { body } = await call({ tradeUp: 'page' });
  const catalog = openCatalog((await call({ tradeUp: 'data' })).body);
  const links = [...body.matchAll(/<a href="(#i=[^"]+)" data-contract>/g)].map((m) => m[1]);
  assert.ok(links.length > 40, links.length);
  for (const hash of links) assert.equal(contractFromHash(hash, catalog).inputs[0]?.count, 5, hash);
  assert.equal(redis.calls.length, 0);
});

test('without prices there is no table, and the CDN asks again soon', async () => {
  prices = null;
  const r = await call({ tradeUp: 'page' });
  assert.equal(r.statusCode, 200);
  assert.ok(!r.body.includes('Knife and glove trade ups'));
  assert.equal(r.getHeader('Cache-Control'), 'public, max-age=0, s-maxage=300');
  const data = await call({ tradeUp: 'data' });
  assert.equal(data.body.at, null);
  assert.equal(data.getHeader('Cache-Control'), 'public, max-age=0, s-maxage=300');
});

test('the data and the pictures', async () => {
  const data = await call({ tradeUp: 'data' });
  assert.equal(data.statusCode, 200);
  assert.equal(data.body.at, PRICES.at.skinport);
  assert.match(data.getHeader('Cache-Control'), /s-maxage=21600/);
  assert.ok(data.body.skins.length > 1900);
  const images = await call({ tradeUp: 'images' });
  assert.match(images.getHeader('Cache-Control'), /s-maxage=86400/);
  assert.ok(images.body['ak-47-redline']);
  assert.equal(redis.calls.length, 0);
});

test('other methods, values and parameters are refused', async () => {
  assert.equal((await call({ tradeUp: 'page' }, 'POST')).statusCode, 405);
  assert.equal((await call({ tradeUp: 'nope' })).statusCode, 404);
  assert.equal((await call({ tradeUp: 'data', x: '1' })).statusCode, 400);
  assert.equal((await call({ tradeUp: 'images', x: '1' })).statusCode, 400);
});

test('the address, the sitemap, the header and the browser\'s copy of the maths', async () => {
  const root = new URL('../../../', import.meta.url);
  const config = JSON.parse(readFileSync(new URL('vercel.json', root)));
  assert.equal(config.rewrites.find((r) => r.source === PATH).destination, '/api/items?tradeUp=page');
  assert.ok((await call({ skinSitemap: '1' })).body.includes(`https://www.skinroi.com${PATH}</loc>`));
  assert.ok((await call({ tradeUp: 'page' })).body.includes(`<a href="${PATH}">Trade-ups</a>`));
  assert.ok(readFileSync(new URL('scripts/copy-pattern-lib.js', root), 'utf8').includes('\'tradeUp.js\''));
});
