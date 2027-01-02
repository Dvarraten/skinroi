// The public price pages: what they show, how often the markets are asked and
// that crawlers never reach Redis or the markets.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { freshEnv, req, res } from './helpers.js';
import items from '../../items/index.js';
import { rewardValue } from '../skin-pages/armory.js';
import { ARMORY } from '../skin-pages/armory-data.js';
import { MARKETS } from '../skin-pages/markets-data.js';
import { knownMarketNames } from '../skin-pages/skins.js';
import { readLisSkins, readSkinport, readWhiteMarket, resetSkinPricesForTests } from '../skin-pages/prices.js';
import { FINISHES, SKINS, WEAPONS, phasePictureSlug, skinBySlug, versionBySlug, versionPath, versionsOf } from '../skin-pages/skins.js';
import { versionPage } from '../skin-pages/render.js';
import { listPaths } from '../skin-pages/lists.js';
import { patternPaths } from '../pattern-pages/pages.js';
import { caseValue } from '../skin-pages/items.js';
import { APP_MENU, SITE_MENUS } from '../../../src/shared/siteMenus.js';
import { PAGE_PATHS } from '../../../src/shared/pagePaths.js';
import { SUB_MENUS, sidebar } from '../skin-pages/sidebar.js';
import { PAINT_INDEX_PHASES } from '../../../src/shared/dopplerPhase.js';
import { floatPreview } from '../skin-pages/float-preview.js';
import { itemPath, itemPaths } from '../skin-pages/item-index.js';
import { AGENT_ROWS, CASES, COLLECTIONS, STICKER_ROWS, STICKER_SETS } from '../skin-pages/items-data.js';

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

const LIS = [
  { name: REDLINE, price: 26, count: 50 },
  { name: '★ Karambit | Doppler Phase 1 (Factory New)', price: 1200, count: 4 },
];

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
  answers = { 'api.skinport.com': JSON.stringify(SKINPORT), 'export.white.market': WHITE, 'lis-skins.com': JSON.stringify(LIS) };
  console.error = () => {};
  global.fetch = async (url) => {
    const { host } = new URL(url);
    asked.push(host);
    if (host === 'www.skinroi.com') {
      const r = await call({ skinPrices: new URL(url).searchParams.get('skinPrices') });
      return new Response(JSON.stringify(r.body), { status: r.statusCode });
    }
    return answers[host] ? new Response(answers[host]) : new Response('no', { status: 500 });
  };
});
afterEach(() => { global.fetch = realFetch; console.error = realError; });

test('a skin page has every market, the lowest price and a canonical address', async () => {
  const r = await call({ skinPage: 'ak-47-redline' });
  assert.equal(r.statusCode, 200);
  assert.match(r.getHeader('Cache-Control'), /s-maxage=43200/);
  for (const part of [
    '<link rel="canonical" href="https://www.skinroi.com/skins/ak-47-redline">',
    '<strong>$24.10</strong>', 'Open on White.market', '<small>Field-Tested</small>', '<dd>0.1 – 0.7</dd>',
    'Price by market (Field-Tested)', '$25.24', '$26.00', 'https://skinport.com/item/ak-47-redline-field-tested',
    'https://lis-skins.com/market/csgo/ak-47-redline-field-tested/', 'href="/skins/ak-47-redline/field-tested"',
    'href="/skins/ak-47-redline/stattrak-field-tested"',
  ]) assert.ok(r.body.includes(part), part);
  // The product data is the cheapest version alone, never a range across versions.
  const product = [...r.body.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)]
    .map((m) => JSON.parse(m[1])).find((d) => d['@type'] === 'Product');
  assert.equal(product.name, REDLINE);
  assert.deepEqual(product.offers, {
    '@type': 'AggregateOffer', priceCurrency: 'USD', lowPrice: '24.10', highPrice: '26.00', offerCount: 467,
  });
});

test('every wear of a skin has a page with all markets', async () => {
  const r = await call({ skinPage: 'ak-47-redline/field-tested' });
  assert.equal(r.statusCode, 200);
  for (const part of [
    '<title>AK-47 Redline (Field-Tested) Price in CS2</title>',
    '<link rel="canonical" href="https://www.skinroi.com/skins/ak-47-redline/field-tested">',
    '<strong>$24.10</strong>', 'Open on White.market', '<dd>0.15 – 0.38</dd>', '>405<',
    'href="/skins/ak-47-redline/stattrak-field-tested"',
  ]) assert.ok(r.body.includes(part), part);
  assert.ok(!r.body.includes('noindex'));
  const statTrak = (await call({ skinPage: 'ak-47-redline/stattrak-field-tested' })).body;
  assert.ok(statTrak.includes('<strong>$54.11</strong>') && statTrak.includes('Open on Skinport'));
  for (const gone of ['Seller gets', 'Read']) assert.ok(!r.body.includes(gone), `${gone}: the owner wants the page short`);
  assert.ok((await call({ skinPage: 'ak-47-redline/minimal-wear' })).body.includes('noindex'), 'nobody sells it');
  for (const slug of ['ak-47-redline/factory-new', 'ak-47-redline/x', 'nothing/field-tested', 'ak-47-redline/field-tested/x']) {
    assert.equal((await call({ skinPage: slug })).statusCode, 404, slug);
  }
});

test('version pages: one address each, and titles that fit', async () => {
  const seen = new Set();
  for (const skin of SKINS) for (const { variant, wear, phase } of versionsOf(skin)) {
    const path = versionPath(skin, variant, wear, phase);
    assert.ok(!seen.has(path) && /^\/skins\/[a-z0-9-]+\/[a-z0-9-]+$/.test(path), path);
    seen.add(path);
    const found = versionBySlug(path.slice('/skins/'.length));
    assert.ok(found.skin === skin && found.variant === variant && found.wear === wear && found.phase === phase, path);
    const [, title] = versionPage(found, null, 'https://x').match(/<title>(.*?)<\/title>/);
    assert.ok(title.replace(/&#\d+;/g, '_').length <= 60, title);
  }
});

test('LIS-SKINS has the Doppler phase in the name', () => {
  const rows = [['Phase 1', 1200, 4], ['Ruby', 7000, 2]].map(([p, price, count]) => ({ name: `★ Karambit | Doppler ${p} (Factory New)`, price, count }));
  assert.deepEqual(readLisSkins([null, ...rows, { name: REDLINE, price: 1, count: 0 }]), {
    [KARAMBIT]: [120000, 6], [`${KARAMBIT}|Phase 1`]: [120000, 4], [`${KARAMBIT}|Ruby`]: [700000, 2],
  });
});

test('a version nobody sells is not linked', async () => {
  const skin = SKINS.find((s) => s.slug === 'ak-47-redline');
  assert.ok(skin.variants.some((v) => v.variant === 'Souvenir'));
  const { body } = await call({ skinPage: 'ak-47-redline' });
  assert.ok(!body.includes('/ak-47-redline/souvenir-'));
  assert.ok(body.includes('/ak-47-redline/stattrak-'));
});

test('titles fit in a search result', async () => {
  const { body } = await call({ skinPage: 'ak-47-redline' });
  assert.ok(body.includes('<title>AK-47 Redline Price in CS2 - Every Wear Compared</title>'));
  for (const s of SKINS) {
    const [, title] = (await call({ skinPage: s.slug })).body.match(/<title>(.*?)<\/title>/);
    assert.ok(title.replace(/&#\d+;/g, '_').length <= 60, title);
  }
});

test('a skin nobody sells is noindex, unless a market is missing', async () => {
  const { body } = await call({ skinPage: 'awp-asiimov' });
  assert.ok(body.includes('<meta name="robots" content="noindex, follow">'));
  resetSkinPricesForTests();
  redis.data.clear();
  answers = {};
  assert.ok(!(await call({ skinPage: 'awp-asiimov' })).body.includes('noindex'));
});

test('a finish has a page listing it across weapons', async () => {
  const r = await call({ skinPage: 'finish/doppler' });
  assert.equal(r.statusCode, 200);
  assert.ok(r.body.includes(`<title>All ${FINISHES.find((f) => f.slug === 'doppler').skins.length} Doppler Skins in CS2 With Prices</title>`));
  assert.ok(r.body.includes('href="/skins/karambit-doppler"'));
  assert.ok(!r.body.includes('href="/skins/karambit-gamma-doppler"'));
  assert.ok(r.body.includes('<link rel="canonical" href="https://www.skinroi.com/finishes/doppler">'));
  assert.equal((await call({ skinPage: 'finish/nothing' })).statusCode, 404);
  assert.ok(FINISHES.every((f) => f.skins.length > 1));
});

test('every Doppler phase has a page per wear, with its own price, picture and links', async () => {
  const skin = (await call({ skinPage: 'karambit-doppler' })).body;
  assert.ok(skin.includes('<small>Lowest price</small><strong>$1,083.21</strong>'));
  assert.ok(skin.includes('href="/skins/karambit-doppler/ruby-factory-new"'));
  assert.ok(!skin.includes('black-pearl-factory-new'), 'nobody sells it');
  const r = await call({ skinPage: 'karambit-doppler/ruby-factory-new' });
  assert.equal(r.statusCode, 200);
  for (const part of [
    '<h1>Karambit | Doppler Ruby</h1>', '<link rel="canonical" href="https://www.skinroi.com/skins/karambit-doppler/ruby-factory-new">',
    'https://skinport.com/item/karambit-doppler-factory-new+ruby', 'data-phase="Ruby"', `data-trend="${KARAMBIT}|Ruby"`,
    '/skin-images/square/karambit-doppler-ruby.jpg', skinBySlug('karambit-doppler').phases.find((p) => p.phase === 'Ruby').image,
  ]) assert.ok(r.body.includes(part), part);
  assert.ok(!r.body.includes('noindex') && !r.body.includes('<select aria-label="Phase"'));
  const first = (await call({ skinPage: 'karambit-doppler/phase-1-factory-new' })).body;
  assert.ok(first.includes('https://lis-skins.com/market/csgo/%E2%98%85-karambit-doppler-phase-1-factory-new/'));
  assert.ok((await call({ skinPage: 'karambit-doppler/black-pearl-factory-new' })).body.includes('noindex'));
  for (const slug of ['karambit-doppler/emerald-factory-new', 'karambit-doppler/ruby', 'karambit-fade/ruby-factory-new']) {
    assert.equal((await call({ skinPage: slug })).statusCode, 404, slug);
  }
  const sitemap = (await call({ skinSitemap: '1' })).body;
  assert.ok(sitemap.includes('/skins/karambit-doppler/ruby-factory-new</loc>') && !sitemap.includes('black-pearl'));
});

test('every Doppler has its phases, and their pictures have addresses of their own', () => {
  for (const skin of SKINS) {
    const count = !/Doppler/.test(skin.name) ? 0 : /Gamma/.test(skin.name) ? 5 : 7;
    assert.equal(skin.phases.length, count, skin.name);
    for (const { phase } of skin.phases) assert.equal(skinBySlug(phasePictureSlug(skin, phase)), null);
  }
});

test('a knife without wear has a page for StatTrak™ of its own', async () => {
  answers['api.skinport.com'] = JSON.stringify([
    { market_hash_name: '★ Karambit', min_price: 900, quantity: 2 }, { market_hash_name: '★ StatTrak™ Karambit', min_price: 800, quantity: 1 },
  ]);
  const normal = (await call({ skinPage: 'karambit-vanilla' })).body;
  assert.ok(normal.includes('<strong>$900.00</strong>') && normal.includes('href="/skins/karambit-vanilla/stattrak"'));
  const statTrak = (await call({ skinPage: 'karambit-vanilla/stattrak' })).body;
  assert.ok(statTrak.includes('<strong>$800.00</strong>') && statTrak.includes('<dd>None</dd>'));
});

test('a skin\'s page has the same parts in the same order as a charm\'s', async () => {
  const parts = (html) => [...html.matchAll(/<h2>([A-Za-z ]+)|class="(top|stats|cards|markets)"/g)].map((m) => (m[1] || m[2]).trim().replace(/^More .*/, 'More'));
  const order = ['top', 'stats', 'cards', 'Price trend', 'Price by market', 'markets', 'More', 'Own CS'];
  for (const slug of ['ak-47-redline', 'ak-47-redline/field-tested', 'karambit-doppler/ruby-factory-new']) {
    assert.deepEqual(parts((await call({ skinPage: slug })).body), order, slug);
  }
});

test('many pages ask each market once and Redis once', async () => {
  for (const slug of ['all', 'ak-47', 'ak-47-redline', 'karambit-doppler', 'awp-asiimov']) await call({ skinPage: slug });
  assert.equal(asked.filter((h) => h === 'api.skinport.com').length, 1);
  // Skins.com, which answers nothing here, is an answer of its own (it compares with the first, without asking for it again) and is left alone after that.
  // The four parts of CSMarketAPI's prices (csm/public.js) are answers of their own too.
  assert.equal(asked.filter((h) => h === 'www.skinroi.com').length, 6);
  assert.equal(redis.calls.length, 11);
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
  // Only the one that failed is asked again, and later for each miss.
  t.mock.timers.tick(121 * 60_000);
  redis.data.delete('skinroi:skinprices:2:lock');
  asked = [];
  r = await call({ skinPrices: '1' });
  assert.deepEqual(asked, ['export.white.market']);
  assert.match(r.getHeader('Cache-Control'), /s-maxage=3600,/);
  t.mock.timers.tick(48 * 3600_000);
  redis.data.delete('skinroi:skinprices:2:lock');
  r = await call({ skinPrices: '1' });
  assert.equal(r.body.prices[REDLINE].whitemarket, undefined);
  assert.ok(r.body.prices[REDLINE].skinport);
});

// Vercel's way to go on after the answer (background.js).
function onVercel(t) {
  const key = Symbol.for('@vercel/request-context');
  const work = [];
  global[key] = { get: () => ({ waitUntil: (p) => work.push(p) }) };
  t.after(() => { delete global[key]; });
  return work;
}

test('nobody waits for the markets while there are saved prices', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  await call({ skinPrices: '1' });
  const work = onVercel(t);
  const waiting = [];
  const now = global.fetch;
  global.fetch = (...args) => new Promise((resolve) => { waiting.push(() => resolve(now(...args))); });
  t.mock.timers.tick(7 * 3600_000);
  redis.data.delete('skinroi:skinprices:2:lock');
  answers['api.skinport.com'] = JSON.stringify([{ ...SKINPORT[0], min_price: 30 }]);
  let r = await call({ skinPrices: '1' }); // while no market has answered
  assert.equal(r.body.prices[REDLINE].skinport[0], 2524);
  assert.match(r.getHeader('Cache-Control'), /s-maxage=120,/);
  waiting.forEach((go) => go());
  await Promise.all(work);
  r = await call({ skinPrices: '1' });
  assert.equal(r.body.prices[REDLINE].skinport[0], 3000);
  // Too old to show: then it does wait.
  t.mock.timers.tick(49 * 3600_000);
  redis.data.delete('skinroi:skinprices:2:lock');
  global.fetch = now;
  answers['api.skinport.com'] = JSON.stringify([{ ...SKINPORT[0], min_price: 31 }]);
  assert.equal((await call({ skinPrices: '1' })).body.prices[REDLINE].skinport[0], 3100);
});

test('a page is made from the prices at hand while newer ones are fetched', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  await call({ skinPage: 'ak-47-redline' });
  const work = onVercel(t);
  const now = global.fetch;
  global.fetch = () => new Promise(() => {}); // never answers
  t.mock.timers.tick(121 * 60_000);
  assert.ok((await call({ skinPage: 'ak-47-redline' })).body.includes('$24.10'));
  assert.ok(work.length > 0);
  global.fetch = now;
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
  answers = {}; // no prices: every skin is listed
  const { body } = await call({ skinSitemap: '1' });
  const urls = [...body.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
  const fixed = 6 + MARKETS.length; // home, /skins, /armory, /portfolio-tracker, /markets, the calculator
  const before = fixed + itemPaths(null).length + patternPaths().length;
  assert.equal(urls.length, before + WEAPONS.length + FINISHES.length + SKINS.length + listPaths(null).length);
  assert.equal(new Set(urls).size, urls.length);
  assert.ok(urls.slice(before).every((u) => /^https:\/\/www\.skinroi\.com\/((skins|finishes|best|loadouts)\/[a-z0-9-]+|best|loadouts)$/.test(u)));
});

test('the sitemap leaves out skins nobody sells', async () => {
  const { body } = await call({ skinSitemap: '1' });
  assert.ok(body.includes('/skins/ak-47-redline<'));
  assert.ok(!body.includes('/skins/awp-asiimov<'));
  assert.ok(body.includes('/skins/ak-47-redline/stattrak-field-tested<'));
  assert.ok(!body.includes('/skins/ak-47-redline/minimal-wear<'));
});

test('a skin with a pattern page links to it', async () => {
  assert.ok((await call({ skinPage: 'karambit-fade' })).body.includes('href="/patterns/karambit-fade"'));
  assert.ok(!(await call({ skinPage: 'ak-47-redline' })).body.includes('href="/patterns/'));
});

test('the Genuine copy of a skin gets no page of its own', () => {
  assert.ok(SKINS.some((s) => s.slug === 'p250-x-ray'));
  assert.ok(!SKINS.some((s) => s.name.startsWith('Genuine ')));
});

test("White.market's Dopplers get a price per phase", () => {
  const rows = [['415', '6000'], ['418', '1000'], ['418', '1100']].map(([paint_index, price]) => ({ market_hash_name: KARAMBIT, price, paint_index, market_product_count: 2 }));
  assert.deepEqual(readWhiteMarket(JSON.stringify([...rows, { market_hash_name: REDLINE, price: '24', paint_index: '282', market_product_count: 1 }])), {
    [KARAMBIT]: [100000, 2], [`${KARAMBIT}|Ruby`]: [600000, 2], [`${KARAMBIT}|Phase 1`]: [100000, 2], [REDLINE]: [2400, 1],
  });
});

test('odd answers from the markets are left out', () => {
  assert.deepEqual(readSkinport([null, { market_hash_name: REDLINE, min_price: 'x' }]), {});
  assert.deepEqual(readWhiteMarket(JSON.stringify([{ market_hash_name: REDLINE, price: 1, market_product_link: 'https://evil.example/' }])), { [REDLINE]: [100, 0] });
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
  assert.ok(body.includes('Not enough listings to compare right now.'), 'one priced reward is not a comparison');
  assert.ok(body.includes('from $0.50'));
  assert.ok(body.includes('Too few prices'));
  // One sticker of many for sale: a minimum, marked as one, with no median.
  assert.ok(body.includes('<span class="none">min.</span> $'));
  assert.ok(body.includes(`1/${ARMORY.find((r) => r.kind === 'stickers').pool.length} for sale`));
});

test('each reward in the table shows its most expensive item', async () => {
  const boom = ARMORY.find((r) => r.slug === 'dr-boom-charms');
  const dear = boom.pool.find((i) => i.name === 'Charm | Butane Buddy');
  answers['api.skinport.com'] = JSON.stringify(boom.pool.map((i) => ({ market_hash_name: i.name, min_price: i === dear ? 40 : 1, quantity: 1 })));
  const { body } = await call({ skinPage: 'armory' });
  const link = body.slice(body.indexOf('href="#dr-boom-charms"><span'));
  assert.ok(link.slice(0, link.indexOf('</a>')).includes(dear.image));
});

test('the public pages\' styles and scripts are asked for again after a deploy', () => {
  const rules = JSON.parse(fs.readFileSync(new URL('../../../vercel.json', import.meta.url))).headers;
  const cacheOf = (path) => rules.filter((r) => r.source !== '/(.*)' && new RegExp(`^${r.source}$`).test(path))
    .flatMap((r) => r.headers).filter((h) => h.key === 'Cache-Control').map((h) => h.value);
  for (const path of ['/skin-pages/page.css', '/skin-pages/page.js', '/pattern-tools/tools.css', '/pattern-tools/lib/blueTable.js']) {
    assert.deepEqual(cacheOf(path), ['public, max-age=0, must-revalidate'], path);
  }
  assert.match(cacheOf('/skin-pages/hanken-grotesk.woff2')[0], /max-age=86400/);
});

test('a reward is worth its items weighed by rarity and wear', () => {
  // One of each of two rarities: 5 in 6 and 1 in 6.
  const reward = { credits: 1, pool: [{ name: 'a', tier: 2 }, { name: 'b', tier: 3 }] };
  const prices = { prices: { a: { skinport: [100, 1] }, b: { skinport: [700, 1] } } };
  const value = rewardValue(reward, prices);
  assert.equal(value.average, 200);
  assert.equal(value.median, 100);
  assert.ok(Math.abs(value.net - 184) < 1e-9);
  // Without a price for one of the rarities there is only a minimum.
  // (New prices are always a new object: what is worked out from the old ones is remembered.)
  const least = rewardValue(reward, { prices: { a: prices.prices.a } });
  assert.deepEqual([least.partial, least.average, least.median], [true, 83, null]);
  assert.equal(rewardValue(reward, { prices: {} }).average, null);
});

test('every Armory skin has a skin page and every item a price is asked for', () => {
  for (const reward of ARMORY) {
    for (const item of reward.pool) {
      if (reward.kind === 'collection') assert.ok(SKINS.some((s) => s.name === item.name), item.name);
      else assert.ok(knownMarketNames().has(item.name), item.name);
    }
  }
});

const STICKER = STICKER_ROWS[0][0];
const ITEMS = [
  { market_hash_name: 'Fracture Case', min_price: 0.5, quantity: 100 },
  { market_hash_name: STICKER, min_price: 3, quantity: 1 },
  { market_hash_name: 'Charm | Lil\' Ava', min_price: 1.5, quantity: 2 },
];

test('every case, collection, sticker, charm and agent page answers, with its own address and a short title', async () => {
  const every = itemPaths(null);
  assert.equal(new Set(every).size, every.length);
  // Of the 11,000 stickers every 20th is enough, and the longest names.
  const single = new Set(STICKER_ROWS.map((r) => itemPath(r[0])));
  const long = new Set([...single].sort((a, b) => b.length - a.length).slice(0, 50));
  const paths = every.filter((path, i) => !single.has(path) || long.has(path) || i % 20 === 0);
  for (const path of paths) {
    const [, kind, slug] = path.split('/');
    const page = slug ? `${{ cases: 'case', collections: 'collection' }[kind] || kind}/${slug}` : kind;
    const r = await call({ skinPage: page });
    assert.equal(r.statusCode, 200, page);
    // An escaped character counts as one.
    assert.ok(r.body.match(/<title>(.*?)<\/title>/)[1].replace(/&#\d+;/g, '&').length <= 60, page);
  }
});

test('an unknown case or set is a 404', async () => {
  for (const page of ['case/nope', 'collection/nope', 'stickers/nope', 'charms/nope', 'agents/lil-ava', 'charms/lil-ava/x', 'case/fracture-case/x', 'case/__proto__', 'constructor/a']) {
    assert.equal((await call({ skinPage: page })).statusCode, 404, page);
  }
});

test('cases, stickers and charms have their own price answer, without sticker links', async () => {
  answers['api.skinport.com'] = JSON.stringify([...SKINPORT, ...ITEMS]);
  answers['export.white.market'] = JSON.stringify([{ market_hash_name: STICKER, price: '2.00', market_product_count: 1, market_product_link: 'https://white.market/item/9' }]);
  const r = await call({ skinPrices: 'items' });
  assert.equal(r.statusCode, 200);
  assert.deepEqual(r.body.prices[STICKER], { skinport: [300, 1], whitemarket: [200, 1] });
  assert.equal(r.body.prices[REDLINE], undefined);
  assert.equal((await call({ skinPrices: '1' })).body.prices[STICKER], undefined);
  assert.equal((await call({ skinPrices: 'constructor' })).statusCode, 400);
});

test('a case page shows its price and links its collection', async () => {
  answers['api.skinport.com'] = JSON.stringify([...SKINPORT, ...ITEMS]);
  const { body } = await call({ skinPage: 'case/fracture-case' });
  assert.ok(body.includes('<small>Lowest price</small><strong>$0.50</strong>') && body.includes('Open on Skinport'));
  assert.ok(body.includes('href="/collections/fracture-collection"'));
  assert.ok(body.includes('79.92%'));
});

test("a charm's page has its price, a pattern slider, a chart and the rest of its collection", async () => {
  answers['api.skinport.com'] = JSON.stringify(ITEMS);
  answers['export.white.market'] = JSON.stringify([{ market_hash_name: STICKER, price: '2.00', market_product_count: 1 }]);
  const { body } = await call({ skinPage: 'charms/lil-ava' });
  assert.ok(body.includes('<small>Lowest price</small><strong>$1.50</strong>') && body.includes('Open on Skinport'));
  assert.ok(body.includes('aria-label="Pattern"') && body.includes('data-trend="Charm | Lil&#39; Ava"'));
  assert.ok(body.includes('href="/charms/hot-howl"') && !body.includes('noindex'));
  // One nobody sells has no chart and is not for Google.
  const empty = (await call({ skinPage: 'charms/hot-howl' })).body;
  assert.ok(!empty.includes('data-trend') && empty.includes('name="robots" content="noindex'));
  // An agent looks the same every time.
  const agent = (await call({ skinPage: itemPath(AGENT_ROWS[0][0]).slice(1) })).body;
  assert.ok(agent.includes('Show in 3D') && !agent.includes('type="range"'));
});

test('a case is not estimated when too few of its skins have a price', () => {
  const box = CASES[0];
  assert.equal(caseValue(box, { prices: { [box.title]: { skinport: [100, 1] } } }), null);
});

test('what a case gives back adds up', () => {
  const box = CASES.find((c) => c.title === 'Fracture Case');
  // Every version of everything in it at $1, the case too.
  const prices = { prices: new Proxy({}, { get: () => ({ skinport: [100, 1] }) }) };
  const value = caseValue(box, prices);
  assert.equal(value.cost, 349);
  assert.ok(value.average > 80 && value.average < 100);
  assert.equal(value.average, value.typical);
  assert.equal(value.back, 0);
});

test('a sticker set shows its most expensive sticker, and leads to its page', async () => {
  answers['api.skinport.com'] = JSON.stringify(ITEMS);
  const set = STICKER_SETS.find((s) => s.items.some((i) => STICKER_ROWS[i][0] === STICKER));
  const { body } = await call({ skinPage: `stickers/${set.slug}` });
  assert.ok(body.includes('from $3.00'));
  assert.ok(body.includes(`href="${itemPath(STICKER)}"`));
});

test('a minimum is never named the best reward', async () => {
  const [small, big] = ARMORY.filter((r) => r.kind === 'stickers');
  const boom = ARMORY.find((r) => r.slug === 'dr-boom-charms');
  const list = (names, price) => names.map((name) => ({ market_hash_name: name, min_price: price, quantity: 1 }));
  answers['api.skinport.com'] = JSON.stringify([
    ...list(['Fever Case'], 1), ...list(boom.pool.map((i) => i.name), 1),
    // The rarest of one capsule alone is worth a fortune: a high minimum.
    ...list([small.pool.find((i) => i.tier === Math.max(...small.pool.map((x) => x.tier))).name], 100000),
    ...list(big.pool.map((i) => i.name), 0.1),
  ]);
  const { body } = await call({ skinPage: 'armory' });
  const headline = body.slice(body.indexOf('Best with enough listings'), body.indexOf('A credit costs'));
  assert.ok(headline.length > 0 && !headline.includes(`#${small.slug}`), headline);
  // Nor is it ranked above a full figure, however high it is.
  const row = (r) => body.indexOf(`class="reward" href="#${r.slug}"`);
  assert.ok(row(boom) < row(small) && row(big) < row(small));
});

test('the lists and loadouts answer, and unknown ones are a 404', async () => {
  for (const skinPage of ['best', 'best/cheapest-knives', 'loadouts', 'loadouts/red']) {
    assert.equal((await call({ skinPage })).statusCode, 200, skinPage);
  }
  for (const skinPage of ['best/nothing', 'loadouts/nothing', 'best/cheapest-knives/x']) {
    assert.equal((await call({ skinPage })).statusCode, 404, skinPage);
  }
});

test('a sticker shows the market whose price it has, and its page leads there', async () => {
  answers['api.skinport.com'] = JSON.stringify(ITEMS);
  answers['export.white.market'] = JSON.stringify([{ market_hash_name: STICKER, price: '2.00', market_product_count: 1 }]);
  const set = STICKER_SETS.find((s) => s.items.includes(0));
  const { body } = await call({ skinPage: `stickers/${set.slug}` });
  assert.match(body, /from \$2\.00<small><img[^>]*>White\.market<\/small>/);
  const page = (await call({ skinPage: itemPath(STICKER).slice(1) })).body;
  assert.ok(page.includes(`https://white.market/item?appId=730&#38;nameHash=${encodeURIComponent(STICKER)}`.replace(/'/g, '&#39;')));
});

test('a case page still answers when the two price answers share no market', async () => {
  // Skinport alone has the skins, White.market alone the items.
  answers['api.skinport.com'] = JSON.stringify(SKINPORT.filter((r) => r.market_hash_name === REDLINE));
  answers['export.white.market'] = JSON.stringify([{ market_hash_name: STICKER, price: '2.00', market_product_count: 1 }]);
  const r = await call({ skinPage: 'case/fracture-case' });
  assert.equal(r.statusCode, 200);
  assert.ok(r.body.includes('Prices could not be loaded'));
});

const sideOf = (body) => body.slice(body.indexOf('<aside'), body.indexOf('</aside>'));

test('the account button opens a menu with Sign out', async () => {
  const html = sidebar({ path: '/skins' });
  assert.match(html, /popovertarget="account"/);
  assert.match(html, /<div id="account"[^>]* popover>.*href="\/settings".*data-sign-out/s);
});

test('the sidebar links the app and every public section', async () => {
  const { body } = await call({ skinPage: 'cases' });
  const side = sideOf(body);
  const { rewrites } = JSON.parse(fs.readFileSync(new URL('../../../vercel.json', import.meta.url), 'utf8'));
  for (const { path, page } of APP_MENU) {
    assert.ok(side.includes(`href="${path}"`), path);
    assert.equal(path, PAGE_PATHS[page || 'portfolio']);
  }
  for (const { href } of SITE_MENUS.flatMap((m) => m.links)) {
    assert.ok(side.includes(`href="${href}"`), href);
    assert.ok(rewrites.some((r) => r.source === href), href);
  }
  assert.ok(!side.includes('undefined'), 'a link without an icon');
  assert.ok(side.includes('href="/cases" class="open" aria-current="page"'));
});

test('only the open section shows its buttons, with the open page marked', async () => {
  const market = sideOf((await call({ skinPage: 'market/skinport' })).body);
  assert.ok(!market.includes('href="/markets/skinport"'), 'the marketplaces have no buttons');
  assert.ok(market.includes('href="/markets" class="open" aria-current="true"'));
  assert.ok(!market.includes('href="/loadouts/red"'));
  // A skin marks its weapon group, and an old case gets a button of its own.
  assert.ok(sideOf((await call({ skinPage: 'ak-47-redline' })).body).includes('href="/skins#rifles" aria-current="true"'));
  const old = CASES.at(-1);
  assert.ok(sideOf((await call({ skinPage: `case/${old.slug}` })).body).includes(`href="/cases/${old.slug}" aria-current="page"`));
  assert.ok(sideOf((await call({ skinPage: 'charms' })).body).includes('href="/charms" class="open"'));
});

test('every section button leads to a section that is on the page', async () => {
  const pages = { '/skins': { skinPage: 'all' }, '/best': { skinPage: 'best' }, '/armory': { skinPage: 'armory' }, '/patterns': { patternPage: 'all' } };
  for (const [href] of Object.values(SUB_MENUS).flat()) {
    const [path, id] = href.split('#');
    if (id) assert.ok((await call(pages[path])).body.includes(`id="${id}"`), href);
  }
});

test('every date is YYYY-MM-DD, so it can be shown and sorted', () => {
  for (const row of [...CASES, ...COLLECTIONS, ...STICKER_SETS]) {
    if (row.date) assert.match(row.date, /^\d{4}-\d{2}-\d{2}$/, row.title);
  }
});

test('every case title says CS2, also the long ones', async () => {
  for (const box of CASES) {
    const [, title] = (await call({ skinPage: `case/${box.slug}` })).body.match(/<title>(.*?)<\/title>/);
    assert.ok(title.includes(' - CS2 '), title);
  }
});

test('the float preview covers the wears of the page, on every skin the 3D view has', async () => {
  const page = async (path) => (await call({ skinPage: path })).body;
  const wears = (html) => [...html.matchAll(/data-from="([\d.]+)" data-to="([\d.]+)"/g)].map((m) => [Number(m[1]), Number(m[2])]);
  assert.deepEqual(wears(await page('ak-47-redline')), [[0.1, 0.15], [0.15, 0.38], [0.38, 0.45], [0.45, 0.7]]);
  assert.deepEqual(wears(await page('ak-47-redline/minimal-wear')), [[0.1, 0.15]]);
  assert.ok((await page('ak-47-redline/stattrak-field-tested')).includes('data-stattrak'));
  assert.ok((await page('karambit-doppler')).includes('<option>Black Pearl</option>'));
  assert.ok(!(await page('pp-bizon-judgement-of-anubis')).includes('Float preview'));

  const rows = JSON.parse(fs.readFileSync(new URL('../../../public/pattern-tools/skins.json', import.meta.url)));
  for (const skin of SKINS) {
    const html = floatPreview(skin);
    if (!html) continue;
    // What the browser looks up, one per phase it offers.
    const paints = rows.filter((r) => r[3] === skin.slug).map((r) => PAINT_INDEX_PHASES[r[1]]);
    assert.ok(paints.length, skin.slug);
    for (const [, phase] of html.matchAll(/<option>(.+?)<\/option>/g)) assert.ok(paints.includes(phase), `${skin.slug} ${phase}`);
    const widths = [...html.matchAll(/width:([\d.]+)%/g)].map((m) => Number(m[1]));
    assert.ok(Math.abs(widths.reduce((a, b) => a + b, 0) - 100) < 0.1 && Math.min(...widths) > 7, skin.slug);
  }
});

test('pages fetched ahead: every public page in the menu, never the sign-in or the app', () => {
  const rules = JSON.parse(fs.readFileSync(new URL('../../../public/skin-pages/speculation-rules.json', import.meta.url), 'utf8'));
  const starts = rules.prefetch[0].where.href_matches.map((p) => p.match(/^\/[a-z-]+/)[0]);
  for (const { href } of SITE_MENUS.flatMap((m) => m.links)) assert.ok(starts.includes(href.match(/^\/[a-z-]+/)[0]), href);
  for (const path of ['/api', ...APP_MENU.map((l) => l.path)]) assert.ok(!starts.includes(path), path);
});
