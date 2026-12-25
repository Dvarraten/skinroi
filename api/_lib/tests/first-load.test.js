// What the site waits for when it opens: who is signed in, and the portfolio.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { freshEnv, req, res } from './helpers.js';
import { signSession } from '../auth.js';
import { getProfile } from '../profile.js';
import { DOPPLER_ICON_PAINT_INDEX } from '../doppler-icons.js';
import items from '../../items/index.js';

const ID = '76561198000000001';
const KEY = `skinroi:profile:${ID}`;
const DAY = 24 * 60 * 60 * 1000;
const realFetch = global.fetch;
const xml = (name) => ({ ok: true, text: async () => `<steamID><![CDATA[${name}]]></steamID><avatarFull><![CDATA[https://a/${name}.jpg]]></avatarFull>` });

let redis;
beforeEach(() => { redis = freshEnv(); });
afterEach(() => { global.fetch = realFetch; });

test('a profile from today is used without asking Steam', async () => {
  global.fetch = () => assert.fail('asked Steam');
  redis.data.set(KEY, { avatarUrl: 'x', personaName: 'Saved', at: 10 * DAY });
  assert.deepEqual(await getProfile(ID, 10 * DAY + 1000), { avatarUrl: 'x', personaName: 'Saved' });
});

test('an older profile is refreshed, but a slow or failing Steam gives the saved one', async () => {
  const old = { avatarUrl: 'x', personaName: 'Saved', at: 1 * DAY };
  redis.data.set(KEY, old);
  global.fetch = async () => xml('New');
  assert.equal((await getProfile(ID, 3 * DAY)).personaName, 'New');
  assert.equal(redis.data.get(KEY).at, 3 * DAY);

  redis.data.set(KEY, old);
  global.fetch = () => new Promise(() => {});
  assert.equal((await getProfile(ID, 3 * DAY)).personaName, 'Saved');

  global.fetch = async () => { throw new Error('down'); };
  assert.equal((await getProfile(ID, 3 * DAY)).personaName, 'Saved');
});

test('the portfolio says when a Doppler phase was filled in, so it is saved once', async () => {
  const [icon, paintIndex] = Object.entries(DOPPLER_ICON_PAINT_INDEX)[0];
  const doppler = { id: 1, itemName: '★ Karambit | Doppler (Factory New)', assetid: '5', iconUrl: icon };
  const load = async (list) => {
    redis.data.set(`skinroi:items:${ID}`, list);
    const r = res();
    await items(req({ headers: { cookie: `cs2-session=${signSession(ID)}` } }), r);
    return r.body;
  };
  const filled = await load([doppler]);
  assert.equal(filled.changed, true);
  assert.equal(filled.items[0].paintIndex, paintIndex);
  assert.equal((await load(filled.items)).changed, undefined);
});
