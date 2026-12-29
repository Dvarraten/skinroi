// The daily price history: nothing lost, nothing saved twice, only the cron may run it.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { freshEnv, req, res } from './helpers.js';
import items from '../../items/index.js';
import { groupOf, MAX_BYTES_MAIN, readDay, savePrices } from '../price-history.js';
import { marketName, SKINS } from '../skin-pages/skins.js';

const REDLINE = 'AK-47 | Redline (Field-Tested)';
const KARAMBIT = '★ Karambit | Doppler (Factory New)';
const SAVED = 'skinroi:pricehist:saved';
const DAY = '2026-12-30';
const at = (hour) => new Date(`${DAY}T${hour}:37:00Z`);
const filler = Array.from({ length: 600 }, (_, i) => `Sticker | Player ${i} | Budapest 2025`);

const realFetch = global.fetch;
const realError = console.error;
const realLog = console.log;
let redis;
let asked;
let answers;

beforeEach(() => {
  redis = freshEnv();
  delete process.env.BACKUP_REDIS_REST_URL;
  process.env.CRON_SECRET = 'cron-secret';
  asked = [];
  answers = {
    'api.skinport.com': JSON.stringify([
      { market_hash_name: REDLINE, version: null, min_price: 25.24, quantity: 405 },
      { market_hash_name: KARAMBIT, version: 'Ruby', min_price: 6820.62, quantity: 6 },
      { market_hash_name: KARAMBIT, version: 'Phase 1', min_price: 1083.21, quantity: 8 },
      { market_hash_name: 'Kilowatt Case', version: null, min_price: 1, quantity: 9 },
      ...filler.map((n) => ({ market_hash_name: n, min_price: 0.5, quantity: 3 })),
    ]),
    'export.white.market': [
      { market_hash_name: REDLINE, price: '24.10', market_product_count: 12, market_product_link: 'https://white.market/item/1' },
      ...filler.map((n) => ({ market_hash_name: n, price: '0.4', market_product_count: 1 })),
    ].map((r) => JSON.stringify(r)).join('\n'),
  };
  console.error = () => {};
  console.log = () => {};
  global.fetch = async (url) => {
    const { host } = new URL(url);
    asked.push(host);
    return answers[host] ? new Response(answers[host]) : new Response('no', { status: 503 });
  };
});
afterEach(() => { global.fetch = realFetch; console.error = realError; console.log = realLog; });

test('saves every item per market, phases and cases too', async () => {
  const r = await savePrices(at('04'));
  assert.equal(r.ok, true);
  assert.deepEqual(await readDay('skinport', 'ak-47', DAY), { [REDLINE]: [2524, 405] });
  assert.deepEqual(await readDay('whitemarket', 'ak-47', DAY), { [REDLINE]: [2410, 12] });
  assert.deepEqual(await readDay('skinport', 'karambit', DAY), {
    [`${KARAMBIT}|Ruby`]: [682062, 6], [`${KARAMBIT}|Phase 1`]: [108321, 8], [KARAMBIT]: [108321, 14],
  });
  assert.deepEqual(await readDay('skinport', 'other', DAY), { 'Kilowatt Case': [100, 9] });
  assert.equal(Object.keys(await readDay('skinport', 'stickers', DAY)).length, 600);
  assert.equal(await readDay('skinport', 'ak-47', '2026-12-29'), null);
});

test('a later run only asks for the market that is missing', async () => {
  const white = answers['export.white.market'];
  delete answers['export.white.market'];
  assert.equal((await savePrices(at('04'))).ok, false);
  assert.ok(await readDay('skinport', 'ak-47', DAY));

  answers['export.white.market'] = white;
  asked = [];
  assert.equal((await savePrices(at('10'))).ok, true);
  assert.deepEqual(asked, ['export.white.market']);

  asked = [];
  redis.calls = [];
  assert.equal((await savePrices(at('16'))).markets.skinport, 'already saved');
  assert.deepEqual(asked, []);
  assert.equal(redis.writes().length, 0);
});

test('a new day is added beside the old ones', async () => {
  await savePrices(at('04'));
  answers['api.skinport.com'] = answers['api.skinport.com'].replace('25.24', '26');
  await savePrices(new Date('2026-12-31T04:37:00Z'));
  assert.equal((await readDay('skinport', 'ak-47', DAY))[REDLINE][0], 2524);
  assert.equal((await readDay('skinport', 'ak-47', '2026-12-31'))[REDLINE][0], 2600);
});

test('a cut-off answer does not count as the day', async () => {
  answers['api.skinport.com'] = JSON.stringify([{ market_hash_name: REDLINE, min_price: 25, quantity: 1 }]);
  assert.equal((await savePrices(at('04'))).markets.skinport, 'failed');
  assert.equal(redis.data.get(SAVED)[`${DAY}|skinport`], undefined);
});

test('stops before the database is full', async () => {
  redis.data.set(SAVED, { bytes: MAX_BYTES_MAIN + 1 });
  await assert.rejects(savePrices(at('04')), /full/);
  assert.deepEqual(asked, []);
});

test('only the cron may save', async () => {
  const call = async (authorization) => {
    const r = res();
    await items(req({ query: { savePrices: '1' }, headers: { authorization } }), r);
    return r;
  };
  assert.equal((await call('Bearer wrong')).statusCode, 401);
  assert.deepEqual(asked, []);
  assert.equal((await call('Bearer cron-secret')).statusCode, 200);
  delete process.env.CRON_SECRET;
  assert.equal((await call('Bearer undefined')).statusCode, 401);
});

test('every skin is saved under the weapon its page uses', () => {
  for (const s of SKINS) {
    for (const { variant, wears } of s.variants) {
      for (const wear of wears) assert.equal(groupOf(marketName(s.name, variant, wear)), s.weaponSlug, `${s.name} ${variant} ${wear}`);
    }
  }
});

test('a phase stays with its weapon', () => {
  assert.equal(groupOf('Glock-18 | Gamma Doppler (Factory New)|Emerald'), 'glock-18');
  assert.equal(groupOf('StatTrak™ Glock-18 | Gamma Doppler (Minimal Wear)|Phase 2'), 'glock-18');
  assert.equal(groupOf('★ StatTrak™ Karambit | Doppler (Factory New)|Ruby'), 'karambit');
});

test('warns while there is still space', async () => {
  const errors = [];
  console.error = (text) => errors.push(text);
  redis.data.set(SAVED, { bytes: MAX_BYTES_MAIN * 0.8 });
  assert.equal((await savePrices(at('04'))).ok, true);
  assert.match(errors.join(), /80%/);
});

test('other items by kind', () => {
  assert.equal(groupOf('StatTrak™ Music Kit | Scarlxrd, CHAIN$AW.LXADXUT.'), 'music-kits');
  assert.equal(groupOf('Sticker | Foil (Holo)'), 'stickers');
  assert.equal(groupOf('Souvenir Charm | Austin 2025 Highlight'), 'charms');
  assert.equal(groupOf('Sir Bloody Miami Darryl | The Professionals'), 'other');
  assert.equal(groupOf('Budapest 2025 Mirage Souvenir Package'), 'other');
  assert.equal(groupOf('constructor | x'), 'other');
});
