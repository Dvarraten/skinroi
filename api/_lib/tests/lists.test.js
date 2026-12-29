// The price lists (/best) and loadouts (/loadouts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { COLORS, GLOVE_COLORS, GUN_COLORS, KNIFE_FINISHES } from '../skin-pages/colors.js';
import { BUDGETS, LISTS, LOADOUTS, SLOTS, bestPage, listBySlug, listPageFor, listPaths, listRows, loadoutBySlug, loadoutPage, loadoutSets, loadoutsPage, pickLoadout } from '../skin-pages/lists.js';
import { SKINS, marketName } from '../skin-pages/skins.js';

const BASE = 'https://www.skinroi.com';
const titles = new Set(SKINS.map((s) => s.title));

// Every normal wear of every skin, at a price that differs per skin.
function allPrices() {
  const prices = {};
  SKINS.forEach((skin, i) => {
    const normal = skin.variants.find((v) => v.variant === 'Normal');
    (normal?.wears || []).forEach((wear, w) => {
      prices[marketName(skin.name, 'Normal', wear)] = { skinport: [50 + ((i * 7919) % 90000) + w, 3] };
    });
  });
  return { at: { skinport: Date.now(), whitemarket: Date.now() }, prices };
}

test('every skin picked for a colour is in the catalog', () => {
  const finishes = new Set(SKINS.map((s) => s.title.split(' | ')[1]));
  for (const color of COLORS) {
    for (const f of KNIFE_FINISHES[color]) assert.ok(finishes.has(f), f);
    for (const name of GLOVE_COLORS[color]) assert.ok(titles.has(name), name);
    for (const [weapon, list] of Object.entries(GUN_COLORS[color])) {
      for (const f of list.split(', ')) assert.ok(titles.has(`${weapon} | ${f}`), `${color}: ${weapon} | ${f}`);
    }
  }
});

test('a list is sorted by price, and the cheapest knives are one per type', () => {
  const prices = allPrices();
  const offers = SKINS.map((skin) => ({ skin, cents: 100 + (skin.slug.length % 9) }));
  const rows = listRows(listBySlug('cheapest-knives'), offers);
  assert.equal(new Set(rows.map((r) => r.skin.weaponSlug)).size, rows.length);
  const html = listPageFor(listBySlug('cheapest-karambit'), prices, BASE);
  const shown = [...html.matchAll(/class="from">\$([\d,.]+)</g)].map((m) => Number(m[1].replace(/,/g, '')));
  assert.ok(shown.length > 3);
  assert.deepEqual(shown, [...shown].sort((a, b) => a - b));
  assert.match(html, /<link rel="canonical" href="https:\/\/www\.skinroi\.com\/best\/cheapest-karambit">/);
});

test('a budget is never passed, and a set that cannot fit is left out', () => {
  const slot = (...cents) => cents.map((c) => ({ cents: c, skin: { slug: String(c) } }));
  const slots = [slot(10, 400), slot(20, 300), ...SLOTS.slice(2).map(() => slot(1, 100, 200))];
  for (const budget of [40, 100, 500, 900, 5000]) {
    const picks = pickLoadout(slots, budget);
    assert.ok(picks.reduce((n, o) => n + o.cents, 0) <= budget, String(budget));
  }
  assert.equal(pickLoadout(slots, 20), null);
  const offers = SKINS.map((skin, i) => ({ skin, cents: 100 + ((i * 7919) % 90000) }));
  for (const loadout of LOADOUTS) {
    for (const set of loadoutSets(loadout, offers)) {
      const max = BUDGETS.find((b) => b.id === set.id).dollars * 100;
      if (max) assert.ok(set.total <= max, `${loadout.slug} ${set.id}`);
      assert.equal(set.total, set.picks.reduce((n, o) => n + (o?.cents || 0), 0));
    }
  }
});

test('every page renders, with short titles', () => {
  const prices = allPrices();
  const pages = [
    bestPage(prices, BASE), loadoutsPage(prices, BASE),
    ...LISTS.map((l) => listPageFor(l, prices, BASE)),
    ...LOADOUTS.map((l) => loadoutPage(l, prices, BASE)),
  ];
  for (const html of pages) {
    const title = html.match(/<title>(.*?)<\/title>/)[1].replace(/&#\d+;/g, '.');
    assert.ok(title.length <= 60, title);
    assert.doesNotMatch(html, /undefined|NaN/);
  }
  assert.equal(new Set(LISTS.map((l) => l.slug)).size, LISTS.length);
  const titles = pages.map((html) => html.match(/<title>(.*?)<\/title>/)[1]);
  assert.equal(new Set(titles).size, titles.length);
  for (const title of titles) assert.match(title, /CS2/);
});

test('without prices nothing is marked noindex; with none for sale, lists are', () => {
  assert.doesNotMatch(listPageFor(listBySlug('cheapest-gloves'), null, BASE), /noindex/);
  const empty = { at: { skinport: Date.now(), whitemarket: Date.now() }, prices: {} };
  assert.match(listPageFor(listBySlug('cheapest-gloves'), empty, BASE), /noindex/);
  assert.match(loadoutPage(loadoutBySlug('red'), empty, BASE), /noindex/);
  assert.deepEqual(listPaths(empty), ['/best', '/loadouts']);
});

test('every new address has its rewrite', () => {
  const sources = JSON.parse(fs.readFileSync(new URL('../../../vercel.json', import.meta.url))).rewrites.map((r) => r.source);
  for (const source of ['/best', '/best/:slug', '/loadouts', '/loadouts/:slug']) assert.ok(sources.includes(source), source);
});
