// The public pattern pages and the offline reading of inspect links.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { freshEnv, req, res } from './helpers.js';
import items from '../../items/index.js';
import { decodeInspectLink, encodeInspectItem } from '../../../src/shared/inspectLink.js';
import { PATTERN_SKINS, patternPageUrl, patternPaths } from '../pattern-pages/pages.js';
import { EXAMPLES, patternIndex, patternPage, patternRows } from '../pattern-pages/render.js';
import { SKINS } from '../skin-pages/skins.js';

// Test vectors from @vlydev/cs2-masked-inspect-ts (MIT).
const PLAIN = '00183C20B803280538E9A3C5DD0340E102C246A0D1';
const KEYED = '4B5BD7E4B68FF5B880C5B54A53EC6C6BBC41634D7B4873A680CBB1480BAC49A56E6C13';

let redis;
beforeEach(() => { redis = freshEnv(); });

const call = async (query, method = 'GET') => {
  const r = res();
  await items(req({ query, method }), r);
  return r;
};

test('an inspect link is read with or without the steam:// part', () => {
  for (const link of [PLAIN, `steam://rungame/730/76561202255233023/+csgo_econ_action_preview%20${PLAIN}`]) {
    const item = decodeInspectLink(link);
    assert.deepEqual([item.defIndex, item.paintIndex, item.seed], [60, 440, 353]);
    assert.ok(Math.abs(item.float - 0.005411) < 1e-5);
  }
  assert.equal(decodeInspectLink(`+csgo_econ_action_preview%20A${PLAIN}`).seed, 353);
  assert.equal(decodeInspectLink(`S76561198000000000A123D${PLAIN}`).payload, PLAIN);
  const keyed = decodeInspectLink(`steam://run/730//+csgo_econ_action_preview%20${KEYED}`);
  assert.deepEqual([keyed.defIndex, keyed.paintIndex, keyed.seed], [5031, 1399, 359]);
});

test('an item described by hand becomes data the 3D view can read', () => {
  const item = { defIndex: 9, paintIndex: 38, seed: 921, float: 0.018139643594622612, statTrak: true };
  const payload = encodeInspectItem(item);
  assert.deepEqual(decodeInspectLink(payload), { ...item, payload });
  // The same item, float bits and checksum as the published test vector.
  const { float } = decodeInspectLink(PLAIN);
  assert.equal(encodeInspectItem({ defIndex: 60, paintIndex: 440, seed: 353, float }).slice(2, -8), '183C20B80338E9A3C5DD0340E102');
});

test('links that can\'t be read say why', () => {
  const problem = (link) => decodeInspectLink(link).problem;
  assert.equal(problem(''), 'empty');
  assert.equal(problem('steam://rungame/730/76561202255233023/+csgo_econ_action_preview%20S76561198000000000A123D456'), 'old');
  assert.equal(problem('hello'), 'broken');
  assert.equal(problem(PLAIN.slice(0, 15)), 'broken');
  assert.equal(problem(PLAIN.slice(0, 16)), 'broken');
});

test('a fade page ranks every pattern', async () => {
  const skin = PATTERN_SKINS.find((s) => s.slug === 'karambit-fade');
  assert.equal(patternRows(skin).length, 1001);
  const r = await call({ patternPage: 'karambit-fade' });
  assert.equal(r.statusCode, 200);
  assert.match(r.getHeader('Cache-Control'), /s-maxage=86400/);
  for (const skin of PATTERN_SKINS) assert.ok(patternPage(skin, 'https://x').match(/<title>(.*?)<\/title>/)[1].length <= 60, skin.slug);
  assert.ok(r.body.includes('<title>Karambit Fade Pattern List - Fade % for Every Seed</title>'));
  assert.ok(r.body.includes('<link rel="canonical" href="https://www.skinroi.com/patterns/karambit-fade">'));
  assert.equal(redis.calls.length, 0);
});

test('a blue gem page shows both sides', async () => {
  const { body } = await call({ patternPage: 'ak-47-case-hardened' });
  assert.ok(body.includes('Top blue') && body.includes('Magazine blue'));
  assert.ok(body.includes('<dt>Best pattern</dt><dd>#661</dd>'));
});

test('the checker, the list and unknown addresses', async (t) => {
  assert.ok((await call({ patternPage: 'checker' })).body.includes('data-link-form'));
  t.mock.method(global, 'fetch', async () => { throw new Error('no prices'); });
  assert.ok((await call({ patternPage: 'all' })).body.includes('/patterns/karambit-fade'));
  assert.equal((await call({ patternPage: 'ak-47-redline' })).statusCode, 404);
  assert.equal((await call({ patternPage: 'all' }, 'POST')).statusCode, 405);
});

test('every page is in the sitemap, and only skins with a page get an address', async () => {
  const { body } = await call({ skinSitemap: '1' });
  for (const path of patternPaths()) assert.ok(body.includes(`https://www.skinroi.com${path}</loc>`), path);
  assert.equal(patternPageUrl(SKINS.find((s) => s.slug === 'ak-47-redline')), null);
  assert.equal(patternPageUrl(SKINS.find((s) => s.slug === 'karambit-fade')), '/patterns/karambit-fade');
});

test('skins with the same ranking point to one page', async () => {
  const { body } = await call({ patternPage: 'bayonet-fade' });
  assert.ok(body.includes('<link rel="canonical" href="https://www.skinroi.com/patterns/butterfly-knife-fade">'));
  assert.ok(!patternPaths().includes('/patterns/bayonet-fade'));
  assert.ok(patternPaths().includes('/patterns/butterfly-knife-fade'));
});

test('the checker\'s examples are skins it knows, with a float they can have', async () => {
  const rows = JSON.parse(readFileSync(new URL('../../../public/pattern-tools/skins.json', import.meta.url)));
  const { body } = await call({ patternPage: 'checker' });
  const links = [...body.matchAll(/data-example="([^"]+)"/g)].map(([, link]) => decodeInspectLink(link));
  assert.equal(links.length, EXAMPLES.length);
  links.forEach((item, i) => {
    const row = rows.find((r) => r[0] === item.defIndex && r[1] === item.paintIndex);
    assert.equal(row?.[3], EXAMPLES[i][0]);
    assert.ok(item.float >= row[4] && item.float <= row[5]);
  });
});

test('the files the build requires are deployed', () => {
  const ignore = readFileSync(new URL('../../../.vercelignore', import.meta.url), 'utf8');
  assert.ok(ignore.includes('!scripts/copy-pattern-lib.js'));
});

test('the checker\'s skin list names every skin with a pattern page', () => {
  const rows = JSON.parse(readFileSync(new URL('../../../public/pattern-tools/skins.json', import.meta.url)));
  const slugs = new Set(rows.map((r) => r[3]));
  for (const s of PATTERN_SKINS) assert.ok(slugs.has(s.slug), s.slug);
  // And there is a picture for each of them.
  for (const [defIndex, paintIndex, , slug] of rows.filter((r) => PATTERN_SKINS.some((s) => s.slug === r[3]))) {
    const images = JSON.parse(readFileSync(new URL(`../../../public/pattern-tools/images/${defIndex}.json`, import.meta.url)));
    assert.ok(images[paintIndex], slug);
  }
});

test('the 3D view\'s site may be framed', () => {
  const read = (path) => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');
  const [, origin] = read('public/pattern-tools/viewer.js').match(/const ORIGIN = '(.+)';/);
  assert.ok(read('vercel.json').includes(`frame-src ${origin};`));
});

test('the list goes from the most to the least expensive skin', () => {
  const prices = { at: {}, prices: { '★ Karambit | Fade (Factory New)': { skinport: [200000, 1] }, 'AWP | Fade (Factory New)': { skinport: [90000, 1] }, 'MP7 | Fade (Factory New)': { skinport: [3000, 1] } } };
  const body = patternIndex('https://www.skinroi.com', prices);
  const at = ['karambit-fade', 'awp-fade', 'mp7-fade', 'aug-amber-fade'].map((slug) => body.indexOf(`href="/patterns/${slug}"`));
  assert.ok(at[0] > 0);
  assert.deepEqual(at, [...at].sort((a, b) => a - b));
});
