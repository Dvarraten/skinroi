// The public price pages: what they show, how often the markets are asked and
// that crawlers never reach Redis or the markets.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { freshEnv, req, res } from './helpers.js';
import items from '../../items/index.js';
import { rewardValue } from '../skin-pages/armory.js';
import { ARMORY } from '../skin-pages/armory-data.js';
import { knownMarketNames } from '../skin-pages/skins.js';
import { readSkinport, readWhiteMarket, resetSkinPricesForTests } from '../skin-pages/prices.js';
import { SKINS, WEAPONS } from '../skin-pages/skins.js';
import { patternPaths } from '../pattern-pages/pages.js';

const REDLINE = 'AK-47 | Redline (Field-Tested)';
const KARAMBIT = '★ Karambit | Doppler (Factory New)';
const SKINPORT = [
  { market_hash_name: REDLINE, version: null, min_price: 25.24, quantity: 405 },
  { market_hash_name: 'StatTrak™ AK-47 | Redline (Field-Tested)', version: null, min_price: 54.11, quantity: 79 },
  { market_hash_name: KARAMBIT, version: 'Ruby', min_price: 6820.62, quantity: 6 },
  { market_hash_name: KARAMBIT, version: 'Phase 1', min_price: 1083.21, quantity: 8 },
  { market_hash_name: KARAMBIT, version: 'Black Pearl', min_price: null, quantity: 0 },
  { market_hash_name: 'Kilowatt Case', version: null, min_price: 1, quantity: 9 },
];
const WHITE = [
  { market_hash_name: REDLINE, price: '24.10', market_product_count: 12, market_product_link: 'https://white.market/item/1' },
].map((r) => JSON.stringify(r)).join('\n');

const realFetch = global.fetch;
const realError = console.error;
let redis;
let asked;
let answers;

const call = async (query, method = 'GET') => {
  const r = res();
  await items(req({ query, method }), r);
  return r;
};

beforeEach(() => {
  redis = freshEnv();
  resetSkinPricesForTests();
  asked = [];
  answers = { 'api.skinport.com': JSON.stringify(SKINPORT), 'export.white.market': WHITE };
  console.error = () => {};
  global.fetch = async (url) => {
    const { host } = new URL(url);
    asked.push(host);
    if (host === 'www.skinroi.com') {
      const r = await call({ skinPrices: '1' });
      return new Response(JSON.stringify(r.body), { status: r.statusCode });
    }
    return answers[host] ? new Response(answers[host]) : new Response('no', { status: 500 });
  };
});
afterEach(() => { global.fetch = realFetch; console.error = realError; });

test('a skin page has both markets, the lowest price and a canonical address', async () => {
  const r = await call({ skinPage: 'ak-47-redline' });
  assert.equal(r.statusCode, 200);
  assert.match(r.getHeader('Cache-Control'), /s-maxage=43200/);
  for (const part of [
    '<link rel="canonical" href="https://www.skinroi.com/skins/ak-47-redline">',
    'The cheapest AK-47 Redline costs <strong>$24.10</strong> on White.market (Field-Tested)',
    '$25.24', '$23.22 to the seller', 'https://skinport.com/item/ak-47-redline-field-tested',
    'https://skinport.com/item/stattrak-ak-47-redline-field-tested',
    'there is no Factory New version',
  ]) assert.ok(r.body.includes(part), part);
  // The product data is the cheapest version alone, never a range across versions.
  const product = [...r.body.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)]
    .map((m) => JSON.parse(m[1])).find((d) => d['@type'] === 'Product');
  assert.equal(product.name, REDLINE);
  assert.deepEqual(product.offers, {
    '@type': 'AggregateOffer', priceCurrency: 'USD', lowPrice: '24.10', highPrice: '25.24', offerCount: 417,
  });
});

test('a version nobody sells gets no table of its own', async () => {
  const skin = SKINS.find((s) => s.slug === 'ak-47-redline');
  assert.ok(skin.variants.some((v) => v.variant === 'Souvenir'));
  const { body } = await call({ skinPage: 'ak-47-redline' });
  assert.ok(!body.includes('Souvenir AK-47 Redline price'));
  assert.ok(body.includes('StatTrak™ AK-47 Redline price'));
});

test('titles fit in a search result', async () => {
  const { body } = await call({ skinPage: 'ak-47-redline' });
  assert.ok(body.includes('<title>AK-47 | Redline price in CS2</title>'));
  for (const s of SKINS) assert.ok(`${s.title} price in CS2`.length <= 60, s.title);
});

test('Doppler phases get their own prices and links', async () => {
  const { body } = await call({ skinPage: 'karambit-doppler' });
  assert.ok(body.includes('Ruby (Factory New)'));
  assert.ok(body.includes('https://skinport.com/item/karambit-doppler-factory-new+ruby'));
  assert.ok(!body.includes('Black Pearl'));
  assert.ok(body.includes('The cheapest Karambit Doppler costs <strong>$1,083.21</strong>'));
});

test('many pages ask each market once and Redis once', async () => {
  for (const slug of ['all', 'ak-47', 'ak-47-redline', 'karambit-doppler', 'awp-asiimov']) await call({ skinPage: slug });
  assert.equal(asked.filter((h) => h === 'api.skinport.com').length, 1);
  assert.equal(asked.filter((h) => h === 'www.skinroi.com').length, 1);
  assert.equal(redis.calls.length, 3);
  // Another region without the CDN's copy reads the saved one.
  await call({ skinPrices: '1' });
  assert.equal(asked.filter((h) => h === 'api.skinport.com').length, 1);
});

test('a market that fails keeps its last prices and is asked again sooner', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  await call({ skinPrices: '1' });
  t.mock.timers.tick(7 * 3600_000);
  redis.data.delete('skinroi:skinprices:2:lock');
  delete answers['export.white.market'];
  let r = await call({ skinPrices: '1' });
  assert.deepEqual(r.body.prices[REDLINE].whitemarket.slice(0, 2), [2410, 12]);
  assert.match(r.getHeader('Cache-Control'), /s-maxage=1800,/);
  t.mock.timers.tick(48 * 3600_000);
  redis.data.delete('skinroi:skinprices:2:lock');
  r = await call({ skinPrices: '1' });
  assert.equal(r.body.prices[REDLINE].whitemarket, undefined);
  assert.ok(r.body.prices[REDLINE].skinport);
});

test('no prices at all: the page still works and is not kept long', async () => {
  answers = {};
  const r = await call({ skinPage: 'ak-47-redline' });
  assert.equal(r.statusCode, 200);
  assert.match(r.getHeader('Cache-Control'), /s-maxage=300,/);
  assert.ok(r.body.includes('could not be loaded'));
  assert.ok(!r.body.includes('AggregateOffer'));
});

test('unknown addresses are 404 without a price lookup, and text is escaped', async () => {
  const r = await call({ skinPage: '<script>alert(1)</script>' });
  assert.equal(r.statusCode, 404);
  assert.ok(!r.body.includes('alert(1)'));
  assert.ok(r.body.includes('noindex'));
  assert.equal(asked.length, 0);
  assert.equal((await call({ skinPrices: '1', x: '2' })).statusCode, 400);
});

test('the sitemap has every page once, all with plain addresses', async () => {
  const { body } = await call({ skinSitemap: '1' });
  const urls = [...body.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
  assert.equal(urls.length, 3 + patternPaths().length + WEAPONS.length + SKINS.length);
  assert.equal(new Set(urls).size, urls.length);
  assert.ok(urls.slice(3 + patternPaths().length).every((u) => /^https:\/\/www\.skinroi\.com\/skins\/[a-z0-9-]+$/.test(u)));
});

test('the Genuine copy of a skin gets no page of its own', () => {
  assert.ok(SKINS.some((s) => s.slug === 'p250-x-ray'));
  assert.ok(!SKINS.some((s) => s.name.startsWith('Genuine ')));
});

test('odd answers from the markets are left out', () => {
  assert.deepEqual(readSkinport([null, { market_hash_name: REDLINE, min_price: 'x' }]), {});
  const link = (l) => readWhiteMarket(JSON.stringify([{ market_hash_name: REDLINE, price: 1, market_product_link: l }]))[REDLINE];
  assert.deepEqual(link('http://white.market/x'), [100, 0]);
  assert.deepEqual(link('https://evil.example/white.market/'), [100, 0]);
});

test('the Armory page has every reward, with prices for its case, charms and stickers', async () => {
  const sticker = ARMORY.find((r) => r.kind === 'stickers').pool[0].name;
  answers['api.skinport.com'] = JSON.stringify([
    { market_hash_name: 'Fever Case', min_price: 1, quantity: 9 },
    { market_hash_name: sticker, min_price: 0.5, quantity: 3 },
  ]);
  const { statusCode, body } = await call({ skinPage: 'armory' });
  assert.equal(statusCode, 200);
  assert.ok(body.includes('<link rel="canonical" href="https://www.skinroi.com/armory">'));
  for (const reward of ARMORY) assert.ok(body.includes(`<section id="${reward.slug}">`), reward.slug);
  assert.ok(body.includes('<strong>$0.46</strong>'), 'the case: $1.00 less 8%, for 2 credits');
  assert.ok(!body.includes('best average return'), 'one priced reward is not a comparison');
  assert.ok(body.includes('from $0.50'));
  assert.ok(body.includes('Too few prices'));
});

test('each reward in the table shows its most expensive item', async () => {
  const boom = ARMORY.find((r) => r.slug === 'dr-boom-charms');
  const dear = boom.pool.find((i) => i.name === 'Charm | Butane Buddy');
  answers['api.skinport.com'] = JSON.stringify(boom.pool.map((i) => ({ market_hash_name: i.name, min_price: i === dear ? 40 : 1, quantity: 1 })));
  const { body } = await call({ skinPage: 'armory' });
  const link = body.slice(body.indexOf('href="#dr-boom-charms"><span'));
  assert.ok(link.slice(0, link.indexOf('</a>')).includes(dear.image));
});

test('a reward is worth its items weighed by rarity and wear', () => {
  // One of each of two rarities: 5 in 6 and 1 in 6.
  const reward = { credits: 1, pool: [{ name: 'a', tier: 2 }, { name: 'b', tier: 3 }] };
  const prices = { prices: { a: { skinport: [100, 1] }, b: { skinport: [700, 1] } } };
  const value = rewardValue(reward, prices);
  assert.equal(value.average, 200);
  assert.equal(value.median, 100);
  assert.ok(Math.abs(value.net - 184) < 1e-9);
  // Without a price for one of the rarities there is no honest average.
  delete prices.prices.b;
  assert.equal(rewardValue(reward, prices).average, null);
});

test('every Armory skin has a skin page and every item a price is asked for', () => {
  for (const reward of ARMORY) {
    for (const item of reward.pool) {
      if (reward.kind === 'collection') assert.ok(SKINS.some((s) => s.name === item.name), item.name);
      else assert.ok(knownMarketNames().has(item.name), item.name);
    }
  }
});
