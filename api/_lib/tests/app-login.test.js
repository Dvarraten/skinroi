/* global globalThis */
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { freshEnv, req, res, cookieFrom } from './helpers.js';
import callback, { STEAM_OP } from '../../auth/callback.js';
import steamLogin from '../../auth/steam.js';
import { verifyToken } from '../auth.js';

const APP = 'https://www.skinroi.com';
const USER = '76561198000000001';

const answer = (state) => ({
  'openid.mode': 'id_res',
  'openid.op_endpoint': STEAM_OP,
  'openid.claimed_id': `https://steamcommunity.com/openid/id/${USER}`,
  'openid.identity': `https://steamcommunity.com/openid/id/${USER}`,
  'openid.return_to': `${APP}/api/auth/callback?state=${state}`,
  'openid.response_nonce': `${new Date().toISOString().slice(0, 19)}Zabc`,
  'openid.signed': 'claimed_id,identity,return_to,response_nonce,op_endpoint',
  state,
});

async function start(query) {
  const r = res();
  await steamLogin(req({ query }), r);
  const cookie = `cs2-login-state=${cookieFrom(r, 'cs2-login-state')}`;
  return { cookie, state: new URL(new URL(r.redirectedTo).searchParams.get('openid.return_to')).searchParams.get('state') };
}
async function call(options) {
  const r = res();
  await callback(req(options), r);
  return r;
}
const codeOn = (r) => /class="code">(\d{6})</.exec(r.body)?.[1];

beforeEach(() => {
  freshEnv();
  globalThis.fetch = async () => ({ text: async () => 'is_valid:true\n' });
});

test('app sign-in that ends without the app\'s cookie shows a code, which signs the app in once', async () => {
  const { cookie, state } = await start({ app: '1', next: '/snipes' });
  const sheet = await call({ query: answer(state) });
  assert.equal(sheet.statusCode, 200);
  assert.equal(cookieFrom(sheet, 'cs2-session'), null);
  const code = codeOn(sheet);
  assert.ok(code);

  const stranger = await call({ method: 'POST', body: { code } });
  assert.equal(stranger.statusCode, 400, 'the code alone is worth nothing');

  const app = await call({ method: 'POST', body: { code }, headers: { cookie } });
  assert.equal(app.statusCode, 200);
  assert.equal(app.body.next, '/snipes');
  assert.equal(verifyToken(cookieFrom(app, 'cs2-session')).steamId, USER);

  const again = await call({ method: 'POST', body: { code }, headers: { cookie } });
  assert.equal(again.statusCode, 400);
  assert.equal(cookieFrom(again, 'cs2-session'), null);
});

test('app sign-in that comes back into the app needs no code', async () => {
  const { cookie, state } = await start({ app: '1' });
  const r = await call({ query: answer(state), headers: { cookie } });
  assert.equal(r.statusCode, 302);
  assert.equal(verifyToken(cookieFrom(r, 'cs2-session')).steamId, USER);
});

test('a normal sign-in without its cookie is still refused', async () => {
  const { state } = await start({});
  const r = await call({ query: answer(state) });
  assert.equal(r.statusCode, 401);
});

test('five wrong codes end the sign-in, also for the right code', async () => {
  const { cookie, state } = await start({ app: '1' });
  const code = codeOn(await call({ query: answer(state) }));
  const wrong = code === '000000' ? '000001' : '000000';
  for (let i = 0; i < 5; i += 1) {
    assert.equal((await call({ method: 'POST', body: { code: wrong }, headers: { cookie } })).statusCode, 400);
  }
  const r = await call({ method: 'POST', body: { code }, headers: { cookie } });
  assert.equal(r.statusCode, 400);
  assert.equal(cookieFrom(r, 'cs2-session'), null);
});

test('no code before Steam has answered', async () => {
  const { cookie } = await start({ app: '1' });
  assert.equal((await call({ method: 'POST', body: { code: '' }, headers: { cookie } })).statusCode, 400);
});
