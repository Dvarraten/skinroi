// Trade up maths: the rules against worked examples, on the real collections.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tradeUpData, tradeUpImages } from '../trade-up/data.js';
import {
  aheadChance, averageFor, contractFromHash, contractToHash, evaluate, inputProblem, openCatalog, resultsOf, wearOf, wearsOf,
} from '../../../src/shared/tradeUp.js';

const near = (a, b, why) => assert.ok(Math.abs(a - b) < 1e-9, `${why || ''} ${a} is not ${b}`);

// Made-up skins with round numbers. Prices are [price, after fees] per wear.
const flat = (price, net = price) => [price, net, price, net, price, net, price, net, price, net];
const catalogOf = (skins, sets, pools = []) => openCatalog({ skins, sets, pools });
const small = catalogOf([
  ['a', 'A', 4, 0, 0.5, flat(100), flat(200), flat(300)],
  ['b', 'B', 4, 0, 1, flat(50), 0, 0],
  ['a1', 'A1', 5, 0, 0.8, flat(1000, 900), flat(3000), 0],
  ['b1', 'B1', 5, 0.06, 0.8, flat(400, 380), 0, 0],
  ['b2', 'B2', 5, 0, 1, flat(2000, 1900), 0, 0],
], [['One', null, [[0, 1], [2, 1]], null], ['Two', null, [[1, 1], [3, 1], [4, 1]], null]]);
const input = (catalog, slug, float, count, more = {}) => ({ skin: catalog.bySlug.get(slug), float, count, souvenir: false, price: null, ...more });

test('the float is each skin\'s place in its own range, averaged, in the range of the result', () => {
  // The published worked example: 0.05 in 0-0.5 is 0.10, which in 0-0.8 is 0.08.
  const r = evaluate([input(small, 'a', 0.05, 10)]);
  near(r.average, 0.1);
  near(r.outcomes[0].float, 0.08);
  assert.equal(r.outcomes[0].wear, 1);
  // The same example's limit for Factory New: 0.07 / 0.8.
  near(averageFor(small.bySlug.get('a1'), 0), 0.0875);
  assert.equal(evaluate([input(small, 'a', 0.0437, 10)]).outcomes[0].wear, 0);
  assert.equal(evaluate([input(small, 'a', 0.0438, 10)]).outcomes[0].wear, 1);
});

test('skins with different ranges are weighed by their place, not their float', () => {
  // 5 at 0.25 of 0-0.5 (0.5) and 5 at 0.25 of 0-1 (0.25): 0.375. The old formula would say 0.25.
  const r = evaluate([input(small, 'a', 0.25, 5), input(small, 'b', 0.25, 5)]);
  near(r.average, 0.375);
  const float = Object.fromEntries(r.outcomes.map((o) => [o.skin.slug, o.float]));
  near(float.a1, 0.3);
  near(float.b1, 0.06 + 0.375 * 0.74);
  near(float.b2, 0.375);
});

test('chance is the collection\'s share of the skins, split over its results', () => {
  const r = evaluate([input(small, 'a', 0.1, 7), input(small, 'b', 0.1, 3)]);
  const chance = Object.fromEntries(r.outcomes.map((o) => [o.skin.slug, o.chance]));
  near(chance.a1, 0.7);
  near(chance.b1, 0.15);
  near(chance.b2, 0.15);
});

test('cost, average value and the chance to come out ahead', () => {
  const inputs = [input(small, 'a', 0.1, 7), input(small, 'b', 0.1, 3)];
  const r = evaluate(inputs);
  assert.equal(r.cost, 850);
  near(r.value, 0.7 * 1000 + 0.15 * 400 + 0.15 * 2000);
  near(r.net, 0.7 * 900 + 0.15 * 380 + 0.15 * 1900);
  assert.equal(r.unpriced, 0);
  near(aheadChance(r), 0.85);
  near(aheadChance({ ...r, cost: 950 }), 0.15);
  near(aheadChance({ ...r, cost: 950 }, false), 0.85);
  // A price of one's own, and a Souvenir copy at its own price.
  assert.equal(evaluate([{ ...inputs[0], price: 10 }, inputs[1]]).cost, 220);
  assert.equal(evaluate([{ ...inputs[0], souvenir: true }, inputs[1]]).cost, 2250);
});

test('what has no listing is not hidden', () => {
  const none = catalogOf([
    ['a', 'A', 4, 0, 1, flat(0), 0, 0], ['x', 'X', 5, 0, 1, flat(500), 0, 0], ['y', 'Y', 5, 0, 1, flat(0), 0, 0],
  ], [['One', null, [[0, 1], [1, 1], [2, 1]], null]]);
  const r = evaluate([input(none, 'a', 0.1, 10)]);
  assert.equal(r.cost, null);
  assert.equal(aheadChance(r), null);
  near(r.unpriced, 0.5);
  near(r.value, 250);
});

const market = tradeUpData(null);
const real = openCatalog(market);
const slugs = (list) => list.map((r) => r.skin.slug).sort();

test('real collections: ten skins of one rarity', () => {
  // Nine Fracture Classified and one from Cobblestone, whose only Covert is the Dragon Lore.
  const fracture = real.sets.find((s) => s.name === 'Fracture');
  const classified = fracture.items.filter((r) => r.skin.tier === 4).map((r) => r.skin);
  const coverts = slugs(fracture.items.filter((r) => r.skin.tier === 5));
  assert.equal(coverts.length, 2);
  const r = evaluate([{ skin: classified[0], float: 0.2, count: 9 }, { skin: real.bySlug.get('m4a1-s-knight'), float: 0.01, count: 1 }]);
  const chance = Object.fromEntries(r.outcomes.map((o) => [o.skin.slug, o.chance]));
  near(chance['awp-dragon-lore'], 0.1);
  for (const slug of coverts) near(chance[slug], 0.45);
});

test('real collections: every Glock-18 Gamma Doppler phase is a result of its own', () => {
  const skin = real.sets.find((s) => s.name === '2021 Train').items.find((r) => r.skin.tier === 4).skin;
  const r = evaluate([{ skin, float: skin.min, count: 10 }]);
  const chance = Object.fromEntries(r.outcomes.map((o) => [o.skin.slug, o.chance]));
  near(chance['glock-18-gamma-doppler'], 5 / 6);
  near(chance['m4a4-the-coalition'], 1 / 6);
});

test('five Covert give a knife or gloves from the case, StatTrak™ only knives', () => {
  const covert = (name) => real.sets.find((s) => s.name === name).items.find((r) => r.skin.tier === 5).skin;
  const kilowatt = evaluate([{ skin: covert('Kilowatt'), float: 0.2, count: 5 }]);
  assert.equal(kilowatt.size, 5);
  assert.equal(kilowatt.outcomes.length, 13);
  assert.ok(kilowatt.outcomes.every((o) => o.skin.slug.startsWith('kukri-knife')));
  near(kilowatt.outcomes.reduce((n, o) => n + o.chance, 0), 1);
  const vanilla = kilowatt.outcomes.find((o) => o.skin.slug === 'kukri-knife-vanilla');
  assert.deepEqual([vanilla.float, vanilla.wear], [null, null]);
  assert.equal(resultsOf(covert('Kilowatt'), true).length, 13);

  assert.equal(resultsOf(covert('Clutch')).length, 24);
  assert.equal(resultsOf(covert('Clutch'), true).length, 0);
  // Not a case: nothing above Covert.
  assert.equal(resultsOf(real.bySlug.get('awp-dragon-lore')).length, 0);
  // A Doppler is one finish, whatever its phases.
  assert.equal(new Set(slugs(resultsOf(covert('Chroma')))).size, 30);
});

test('what can\'t go together', () => {
  const a = small.bySlug.get('a');
  assert.equal(evaluate([input(small, 'a', 0.1, 9)]), null);
  assert.equal(evaluate([input(small, 'a', 0.1, 11)]), null);
  assert.equal(evaluate([input(small, 'a', 0.6, 10)]), null);
  assert.equal(inputProblem(input(small, 'a', 0.6, 10), 4, false), 'float');
  assert.equal(inputProblem(input(small, 'a', 0.1, 10), 5, false), 'rarity');
  assert.equal(inputProblem(input(small, 'a1', 0.1, 5), 5, false), 'no-result');
  assert.equal(inputProblem(input(small, 'b', 0.1, 10), 4, true), 'no-result');
  assert.equal(inputProblem(input(small, 'a', 0.1, 10, { souvenir: true }), 4, true), 'mixed');
  assert.equal(inputProblem({ skin: a, float: NaN, count: 1 }, 4, false), 'float');
});

test('wears and their limits', () => {
  assert.deepEqual([0, 0.0699, 0.07, 0.15, 0.38, 0.45, 1].map((f) => wearOf(f)), [0, 0, 1, 2, 3, 4, 4]);
  assert.deepEqual(wearsOf(small.bySlug.get('b1')).map((w) => [w.wear, w.from, w.to]),
    [[0, 0.06, 0.07], [1, 0.07, 0.15], [2, 0.15, 0.38], [3, 0.38, 0.45], [4, 0.45, 0.8]]);
  // A range that ends where a wear starts doesn't have that wear.
  assert.deepEqual(wearsOf({ min: 0, max: 0.07 }).map((w) => w.wear), [0]);
  assert.equal(wearOf(0.07, { min: 0, max: 0.07 }), 0);
  assert.equal(averageFor({ min: 0.06, max: 0.08 }, 2), null);
});

test('a contract survives its address, and a bad address does no harm', () => {
  const inputs = [input(small, 'a', 0.123456789, 7, { souvenir: true }), input(small, 'b', 0.25, 3, { price: 1234 })];
  const hash = contractToHash(inputs, false);
  assert.equal(hash, '#i=a,0.123456789,7,s;b,0.25,3,,1234');
  assert.deepEqual(contractFromHash(hash, small), { inputs, statTrak: false });
  const st = contractToHash([input(small, 'a', 0.1, 10)], true);
  assert.equal(contractFromHash(st, small).statTrak, true);
  assert.equal(contractToHash([], false), '');
  for (const bad of ['', '#', '#i=', '#i=nope,0.1,10', '#i=a,9,10', '#i=a,0.1,99', '#i=a,x,1', '#i=a,,5', '#i=%E0%A4%A', '#i=a,0.1,1.5', '#i=a']) {
    assert.deepEqual(contractFromHash(bad, small).inputs, [], bad);
  }
  assert.equal(contractFromHash('#i=a,0.1,6;b,0.1,6', small).inputs.length, 1);
});

test('the data has a picture and a known rarity for every skin', () => {
  const images = tradeUpImages();
  assert.ok(real.skins.length > 1900 && real.sets.length > 80);
  for (const skin of real.skins) {
    assert.ok(images[skin.slug], `${skin.slug} has no picture`);
    assert.ok(skin.tier != null, skin.slug);
  }
});
