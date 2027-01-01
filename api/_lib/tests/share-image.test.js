// The pictures for search results and shared links: whole item, right size, no open proxy.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { freshEnv, req, res } from './helpers.js';
import items from '../../items/index.js';

const realFetch = global.fetch;
const realError = console.error;
let asked;
let steam;

const call = async (skinImage) => {
  const r = res();
  await items(req({ query: { skinImage }, method: 'GET' }), r);
  return r;
};

beforeEach(async () => {
  freshEnv();
  asked = [];
  // A white bar from edge to edge, as a rifle is in Steam's picture.
  const bar = await sharp({ create: { width: 512, height: 100, channels: 4, background: '#fff' } }).png().toBuffer();
  steam = await sharp({ create: { width: 512, height: 384, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: bar }]).png().toBuffer();
  global.fetch = async (url) => { asked.push(String(url)); return steam ? new Response(steam) : new Response('no', { status: 500 }); };
  console.error = () => {};
});
afterEach(() => { global.fetch = realFetch; console.error = realError; });

test('both shapes have the whole item in the middle', async () => {
  for (const [shape, height] of [['square', 1200], ['wide', 630]]) {
    const r = await call(`${shape}/ak-47-redline.jpg`);
    assert.equal(r.statusCode, 200);
    assert.equal(r.getHeader('Content-Type'), 'image/jpeg');
    assert.match(r.getHeader('Cache-Control'), /s-maxage=2592000/);
    const { data, info } = await sharp(r.body).greyscale().raw().toBuffer({ resolveWithObject: true });
    assert.deepEqual([info.width, info.height], [1200, height]);
    const at = (x) => data[Math.round(height / 2) * 1200 + x];
    assert.ok(at(600) > 240, 'the item is in the middle');
    assert.ok(at(20) < 150 && at(1180) < 150, 'with room on both sides');
  }
});

test('a case has one too, and only known items are asked for', async () => {
  assert.equal((await call('square/kilowatt-case.jpg')).statusCode, 200);
  assert.ok(asked.every((url) => url.startsWith('https://community.akamai.steamstatic.com/')), asked[0]);
  asked = [];
  for (const bad of ['square/nothing.jpg', 'square/ak-47-redline', 'constructor/ak-47-redline.jpg', 'square', 'square/ak-47-redline.jpg/x', 'https://evil.example/a.jpg']) {
    assert.equal((await call(bad)).statusCode, 404, bad);
  }
  assert.deepEqual(asked, []);
});

test("Steam's own picture stands in when ours can't be made", async () => {
  steam = null;
  const r = await call('square/ak-47-redline.jpg');
  assert.equal(r.statusCode, 302);
  assert.match(r.getHeader('Location'), /^https:\/\/community\.akamai\.steamstatic\.com\//);
  assert.match(r.getHeader('Cache-Control'), /s-maxage=300/);
});
