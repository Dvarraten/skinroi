/* global globalThis */
// Sign-ups per source: /api/auth/steam keeps the source in the login-state
// cookie, the callback counts a first sign-in under su:{source}.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { freshEnv, req, res, cookieFrom } from './helpers.js';
import steamLogin from '../../auth/steam.js';
import callback, { STEAM_OP } from '../../auth/callback.js';
import { cleanCampaign, loginSourceOf, trackEvent, readSummary, dayKey } from '../stats.js';

const APP = 'https://www.skinroi.com';
const NEW_USER = '76561198000000009';

function assertion(state) {
  return {
    'openid.ns': 'http://specs.openid.net/auth/2.0',
    'openid.mode': 'id_res',
    'openid.op_endpoint': STEAM_OP,
    'openid.claimed_id': `https://steamcommunity.com/openid/id/${NEW_USER}`,
    'openid.identity': `https://steamcommunity.com/openid/id/${NEW_USER}`,
    'openid.return_to': `${APP}/api/auth/callback?state=${state}`,
    'openid.response_nonce': `${new Date().toISOString().slice(0, 19)}Zxyz`,
    'openid.signed': 'signed,op_endpoint,claimed_id,identity,return_to,response_nonce',
    'openid.sig': 'c2ln',
    state,
  };
}

let redis;
beforeEach(() => {
  redis = freshEnv();
  process.env.STATS_ENABLED = '1';
  globalThis.fetch = async () => ({ text: async () => 'is_valid:true\n' });
});

test('cleanCampaign keeps short plain labels only', () => {
  assert.equal(cleanCampaign('Launch'), 'launch');
  assert.equal(cleanCampaign(' Creator Name! '), 'creator-name');
  assert.equal(cleanCampaign('x'.repeat(80)).length, 32);
  assert.equal(cleanCampaign(undefined), '');
});

test('loginSourceOf: utm wins, then the referring site, else direct', () => {
  assert.equal(loginSourceOf({ src: 'Reddit' }), 'reddit');
  assert.equal(loginSourceOf({ src: 'twitter' }), 'x');
  assert.equal(loginSourceOf({ src: 'my-newsletter' }), 'other');
  assert.equal(loginSourceOf({ from: 'https://www.youtube.com' }), 'youtube');
  assert.equal(loginSourceOf({ from: 'https://www.skinroi.com' }), 'direct');
  assert.equal(loginSourceOf({}), 'direct');
  assert.equal(loginSourceOf({ src: ['reddit'] }), 'direct');
});

test('a first sign-in is counted under its source and campaign; a second is not', async () => {
  const r = res();
  steamLogin(req({ query: { src: 'reddit', cmp: 'Launch Week' } }), r);
  const raw = cookieFrom(r, 'cs2-login-state');
  const [state, src, cmp] = raw.split('.');
  assert.match(state, /^[a-f0-9]{32}$/);
  assert.equal(src, 'reddit');
  assert.equal(cmp, 'launch-week');
  assert.equal(new URL(r.redirectedTo).searchParams.get('openid.return_to'), `${APP}/api/auth/callback?state=${state}`);

  const r2 = res();
  await callback(req({ query: assertion(state), headers: { cookie: `cs2-login-state=${raw}` } }), r2);
  assert.equal(r2.statusCode, 302);
  const day = redis.data.get(`skinroi:stats:d:${dayKey()}`);
  assert.equal(day.signups, 1);
  assert.equal(day['su:reddit'], 1);
  assert.equal(day['suc:launch-week'], 1);

  // Same user again (a new Steam response): a login, not a new account.
  const r3 = res();
  steamLogin(req({ query: { src: 'discord' } }), r3);
  const raw2 = cookieFrom(r3, 'cs2-login-state');
  const a2 = assertion(raw2.split('.')[0]);
  a2['openid.response_nonce'] = `${new Date().toISOString().slice(0, 19)}Zother`;
  await callback(req({ query: a2, headers: { cookie: `cs2-login-state=${raw2}` } }), res());
  const after = redis.data.get(`skinroi:stats:d:${dayKey()}`);
  assert.equal(after.logins, 2);
  assert.equal(after.signups, 1);
  assert.equal(after['su:discord'], undefined);
});

test('without a source the cookie is the bare state and sign-ups count as direct', async () => {
  const r = res();
  steamLogin(req(), r);
  const state = cookieFrom(r, 'cs2-login-state');
  assert.match(state, /^[a-f0-9]{32}$/);
  await callback(req({ query: assertion(state), headers: { cookie: `cs2-login-state=${state}` } }), res());
  assert.equal(redis.data.get(`skinroi:stats:d:${dayKey()}`)['su:direct'], 1);
});

test('a forged source in the cookie is ignored, the login still works', async () => {
  const r = res();
  steamLogin(req(), r);
  const state = cookieFrom(r, 'cs2-login-state');
  const r2 = res();
  await callback(req({ query: assertion(state), headers: { cookie: `cs2-login-state=${state}.<script>.x y` } }), r2);
  assert.equal(r2.statusCode, 302);
  const day = redis.data.get(`skinroi:stats:d:${dayKey()}`);
  assert.equal(day['su:direct'], 1);
  assert.ok(!Object.keys(day).some((k) => k.startsWith('suc:')));
});

test('new visitors are counted per campaign and the summary returns it', async () => {
  const ua = { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0) Chrome/130' };
  await trackEvent(req({ headers: ua }), { event: 'view', utm: 'youtube', campaign: 'Creator A' });
  const day = redis.data.get(`skinroi:stats:d:${dayKey()}`);
  assert.equal(day['ref:youtube'], 1);
  assert.equal(day['cmp:creator-a'], 1);
  redis.hgetall = async (k) => redis.data.get(k) || null;
  redis.pfcount = async () => 0;
  redis.scard = async () => 1;
  const s = await readSummary({ refresh: true });
  assert.equal(s.campaigns['creator-a'], 1);
  assert.deepEqual(s.signupSources, {});
});
