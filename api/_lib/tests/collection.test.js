// The public collection: only what the owner picked leaves, and only while it is on.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { freshEnv, req, res } from './helpers.js';
import { signSession } from '../auth.js';
import items from '../../items/index.js';

const OWNER = '76561198000000001';
const OTHER = '76561198000000002';
const ICON = 'https://community.akamai.steamstatic.com/economy/image/abc';
const secret = { purchasePrice: 812.4, platform: 'youpin', datePurchased: '2026-12-01', notes: 'from Bob', assetid: '4242', tradeid: '77', listed: { price: 900 } };

let redis;
beforeEach(() => {
  redis = freshEnv();
  redis.data.set(`skinroi:items:${OWNER}`, [
    { id: 1, itemName: 'AWP | Asiimov (Field-Tested)', iconUrl: ICON, floatValue: 0.2, paintSeed: 5, stickers: [{ stickerId: 3, slot: 0, wear: 0.1, price: 55, image: 'https://evil.example/x.png' }], ...secret },
    { id: 2, itemName: 'AK-47 | Slate (Field-Tested)', iconUrl: 'https://evil.example/track.png', ...secret },
    { id: 3, itemName: 'M4A4 | Howl (Minimal Wear)', sold: true, salePrice: 5000, ...secret },
    { id: 4, itemName: 'Not picked', ...secret },
  ]);
});

async function call(options) {
  const r = res();
  await items(req(options), r);
  return r;
}
const save = (id, body) => call({ method: 'POST', query: { collection: '1' }, headers: { cookie: `cs2-session=${signSession(id)}` }, body });
const visit = (name, extra = {}) => call({ query: { publicCollection: name, ...extra } });
const page = { name: 'ludde', picks: [2, 1, 3], showProfile: false, enabled: true };

test('visitors see the picked, held items and nothing private', async () => {
  assert.equal((await save(OWNER, page)).statusCode, 200);
  const { body } = await visit('ludde');
  assert.deepEqual(body.items.map((i) => i.itemName), ['AK-47 | Slate (Field-Tested)', 'AWP | Asiimov (Field-Tested)']);
  const sent = JSON.stringify(body);
  for (const word of [OWNER, '812.4', 'youpin', '2026-12-01', 'Bob', '4242', 'evil.example', 'Not picked', 'Howl', '900', '55']) {
    assert.ok(!sent.includes(word), `leaks ${word}`);
  }
  assert.equal(body.owner, null);
  assert.equal(body.items[1].iconUrl, ICON);
});

test('off until published, and gone when taken down', async () => {
  assert.equal((await visit('ludde')).statusCode, 404);
  await save(OWNER, page);
  assert.equal((await visit('ludde')).statusCode, 200);
  await save(OWNER, { ...page, enabled: false });
  assert.equal((await visit('ludde')).statusCode, 404);
  // The name stays theirs.
  assert.equal((await save(OTHER, page)).statusCode, 409);
});

test('a new name frees the old one', async () => {
  await save(OWNER, page);
  await visit('ludde');
  await save(OWNER, { ...page, name: 'ludde-cs' });
  assert.equal((await visit('ludde')).statusCode, 404);
  assert.equal((await visit('ludde-cs')).statusCode, 200);
  redis.data.set(`skinroi:items:${OTHER}`, []);
  assert.equal((await save(OTHER, page)).statusCode, 200);
});

test('bad requests', async () => {
  assert.equal((await call({ method: 'POST', query: { collection: '1' }, body: page })).statusCode, 401);
  for (const name of ['ab', 'skinroi', 'a b c', '-abc', 'Ludde', '../x', undefined]) {
    assert.equal((await save(OWNER, { ...page, name })).statusCode, 400, String(name));
  }
  assert.equal((await save(OWNER, { ...page, picks: [] })).statusCode, 400);
  assert.equal((await visit('ludde', { x: '1' })).statusCode, 400);
});

test('a second visit is answered from the ready page', async () => {
  await save(OWNER, page);
  await visit('ludde');
  redis.calls = [];
  await visit('ludde');
  assert.deepEqual(redis.calls.map(([c]) => c), ['get']);
});

const preview = (name) => call({ query: { collectionPreview: name, name } });

test('link preview: title and picture, escaped, and only while the page is on', async () => {
  redis.data.get(`skinroi:items:${OWNER}`)[0].itemName = 'AWP | "><script>alert(1)</script>';
  assert.equal((await preview('ludde')).statusCode, 404);
  await save(OWNER, page);
  const r = await preview('Ludde');
  assert.equal(r.statusCode, 200);
  assert.match(r.body, /property="og:title" content="ludde&#39;s CS2 collection"/);
  assert.match(r.body, /2 skins: AK-47 \| Slate/);
  // The first pick has no Steam picture, so the next one's is used.
  assert.ok(r.body.includes(`property="og:image" content="${ICON}/512fx384f"`));
  assert.ok(!r.body.includes('<script'));
  for (const word of [OWNER, '812.4', 'evil.example', 'Howl']) assert.ok(!r.body.includes(word), `leaks ${word}`);
  await save(OWNER, { ...page, enabled: false });
  const off = await preview('ludde');
  assert.equal(off.statusCode, 404);
  assert.ok(!off.body.includes('ludde'));
});
