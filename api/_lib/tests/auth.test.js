/* global globalThis */
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { freshEnv, req, res, cookieFrom } from './helpers.js';
import {
  checkAssertion, STEAM_OP,
} from '../../auth/callback.js';
import callback from '../../auth/callback.js';
import steamLogin from '../../auth/steam.js';
import logout from '../../auth/logout.js';
import { getLoginNext, getLoginSource, getSessionSteamId, signSession, verifyToken } from '../auth.js';

const APP = 'https://www.skinroi.com';
const STATE = 'a'.repeat(32);
const VICTIM = '76561198000000001';

function assertion(overrides = {}, now = Date.now()) {
  return {
    'openid.ns': 'http://specs.openid.net/auth/2.0',
    'openid.mode': 'id_res',
    'openid.op_endpoint': STEAM_OP,
    'openid.claimed_id': `https://steamcommunity.com/openid/id/${VICTIM}`,
    'openid.identity': `https://steamcommunity.com/openid/id/${VICTIM}`,
    'openid.return_to': `${APP}/api/auth/callback?state=${STATE}`,
    'openid.response_nonce': `${new Date(now).toISOString().slice(0, 19)}Zabc123`,
    'openid.assoc_handle': '1234567890',
    'openid.signed': 'signed,op_endpoint,claimed_id,identity,return_to,response_nonce,assoc_handle',
    'openid.sig': 'c2lnbmF0dXJl',
    state: STATE,
    ...overrides,
  };
}


let steamCalls;
beforeEach(() => {
  freshEnv();
  steamCalls = 0;
  globalThis.fetch = async () => {
    steamCalls += 1;
    return { text: async () => 'ns:http://specs.openid.net/auth/2.0\nis_valid:true\n' };
  };
});

test('checkAssertion accepts a response made for this site and browser', () => {
  assert.deepEqual(checkAssertion(assertion(), { appUrl: APP, state: STATE }).steamId, VICTIM);
});

test('checkAssertion refuses responses made for another site, browser or provider', () => {
  const cases = {
    otherSite: { 'openid.return_to': 'https://evil.example/api/auth/callback?state=' + STATE },
    otherState: { 'openid.return_to': `${APP}/api/auth/callback?state=${'b'.repeat(32)}` },
    otherProvider: { 'openid.op_endpoint': 'https://evil.example/openid/login' },
    notSteamId: { 'openid.claimed_id': `https://evil.example/openid/id/${VICTIM}` },
    idMismatch: { 'openid.identity': 'https://steamcommunity.com/openid/id/76561198000000002' },
    unsignedReturnTo: { 'openid.signed': 'signed,op_endpoint,claimed_id,identity,response_nonce' },
    oldNonce: { 'openid.response_nonce': '2020-01-01T00:00:00Zabc' },
    wrongMode: { 'openid.mode': 'cancel' },
  };
  for (const [name, o] of Object.entries(cases)) {
    assert.ok(checkAssertion(assertion(o), { appUrl: APP, state: STATE }).error, name);
  }
  assert.ok(checkAssertion(assertion(), { appUrl: APP, state: null }).error, 'no state cookie');
});

test('login: /api/auth/steam sets a state cookie that is in return_to', () => {
  const r = res();
  steamLogin(req(), r);
  const state = cookieFrom(r, 'cs2-login-state');
  assert.match(state, /^[a-f0-9]{32}$/);
  const url = new URL(r.redirectedTo);
  assert.equal(url.searchParams.get('openid.return_to'), `${APP}/api/auth/callback?state=${state}`);
});

test('callback: valid login sets a session; replaying the same response is refused', async () => {
  const cookie = `cs2-login-state=${STATE}`;
  // Built once: the nonce holds the current second, so a second call could differ.
  const query = assertion();
  const r1 = res();
  await callback(req({ query, headers: { cookie } }), r1);
  assert.equal(r1.statusCode, 302);
  const token = cookieFrom(r1, 'cs2-session');
  assert.equal(verifyToken(token).steamId, VICTIM);

  const r2 = res();
  await callback(req({ query, headers: { cookie } }), r2);
  assert.equal(r2.statusCode, 401);
  assert.equal(cookieFrom(r2, 'cs2-session'), null);
});

test('callback: a response for another site is refused without asking Steam', async () => {
  const r = res();
  await callback(req({
    query: assertion({ 'openid.return_to': 'https://evil.example/cb' }),
    headers: { cookie: `cs2-login-state=${STATE}` },
  }), r);
  assert.equal(r.statusCode, 401);
  assert.equal(steamCalls, 0);
  assert.equal(cookieFrom(r, 'cs2-session'), null);
});

test('callback: Steam saying is_valid:false is refused', async () => {
  globalThis.fetch = async () => ({ text: async () => 'is_valid:false\n' });
  const r = res();
  await callback(req({ query: assertion(), headers: { cookie: `cs2-login-state=${STATE}` } }), r);
  assert.equal(r.statusCode, 401);
});

test('session tokens: tampered, foreign-secret and expired tokens are refused; old format still works', () => {
  const token = signSession(VICTIM);
  assert.equal(verifyToken(token).steamId, VICTIM);
  const [, ts, sid, sig] = token.split('.');
  assert.equal(verifyToken(`76561198000000002.${ts}.${sid}.${sig}`), null);
  assert.equal(verifyToken(token.slice(0, -1) + (token.endsWith('0') ? '1' : '0')), null);
  assert.equal(verifyToken(signSession(VICTIM, Date.now() - 31 * 24 * 3600 * 1000)), null);
  const legacyPayload = `${VICTIM}.${Date.now()}`;
  const legacy = `${legacyPayload}.${createHmac('sha256', 'test-session-secret').update(legacyPayload).digest('hex')}`;
  assert.equal(verifyToken(legacy).steamId, VICTIM);
});

test('logout revokes the session server-side, so a copied cookie stops working', async () => {
  const cookie = `cs2-session=${signSession(VICTIM)}`;
  assert.equal(await getSessionSteamId(req({ headers: { cookie } })), VICTIM);
  const r = res();
  await logout(req({ method: 'POST', headers: { cookie } }), r);
  assert.equal(r.body.ok, true);
  assert.equal(await getSessionSteamId(req({ headers: { cookie } })), null);
  // Another session of the same user is unaffected.
  assert.equal(await getSessionSteamId(req({ headers: { cookie: `cs2-session=${signSession(VICTIM)}` } })), VICTIM);
});

test('login leads back to the page it started on, and only to our own pages', async () => {
  for (const [next, expected] of [
    ['/snipes', '/snipes'], ['/csfloat-watch', '/csfloat-watch'], [undefined, '/'],
    ['https://evil.example', '/'], ['//evil.example', '/'], ['/u/ludde', '/'], ['/api/auth/logout', '/'],
  ]) {
    freshEnv();
    const r1 = res();
    steamLogin(req({ query: { next, src: 'reddit' } }), r1);
    const cookie = [r1.headers['set-cookie']].flat()[0].split(';')[0];
    assert.deepEqual(getLoginSource(req({ headers: { cookie } })), { source: 'reddit', campaign: '' });
    assert.equal(getLoginNext(req({ headers: { cookie } })), expected);
  }
  for (const page of ['evil.example', '/evil.example', '%2f%2fevil']) {
    assert.equal(getLoginNext(req({ headers: { cookie: `cs2-login-state=${STATE}...${page}` } })), '/');
  }
  // All the way through the callback.
  freshEnv();
  const r2 = res();
  await callback(req({ query: assertion(), headers: { cookie: `cs2-login-state=${STATE}...trades` } }), r2);
  assert.equal(r2.redirectedTo, '/trades');
});
