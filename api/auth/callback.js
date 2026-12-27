// GET /api/auth/callback — Steam sends the browser back here after login.
//
// Before trusting the response we check that it was made for this site and
// this browser, then ask Steam to confirm its signature, then make sure the
// same response can't be used twice:
//   1. mode id_res from Steam's endpoint, with every field that matters signed
//   2. return_to is exactly our callback with this browser's login state
//      (a response made for another site, or for someone else's browser, fails)
//   3. claimed_id/identity is a Steam profile id
//   4. response_nonce is at most 5 min old (cheap check before calling Steam)
//   5. Steam says is_valid:true (check_authentication)
//   6. the nonce has not been seen before (SET NX in Redis, 10 min)
import { createHash } from 'crypto';
import {
  appBaseUrl, clearLoginStateCookie, getLoginNext, getLoginSource, getLoginState, setSessionCookie,
} from '../_lib/auth.js';
import { getRedis } from '../_lib/redis.js';
import { rateLimit } from '../_lib/rate-limit.js';
import { withSentry } from '../_lib/sentry.js';
import { trackLogin } from '../_lib/stats.js';

export const STEAM_OP = 'https://steamcommunity.com/openid/login';
const CLAIMED_RE = /^https:\/\/steamcommunity\.com\/openid\/id\/(\d{17})$/;
const REQUIRED_SIGNED = ['claimed_id', 'identity', 'return_to', 'response_nonce', 'op_endpoint'];
const NONCE_MAX_AGE_MS = 5 * 60 * 1000;
const NONCE_TTL_S = 10 * 60;

const str = (v) => (typeof v === 'string' ? v : '');

// The Steam ID if the response is shaped right for this site and browser,
// else { error }. Pure, so it can be tested.
export function checkAssertion(query, { appUrl, state, now = Date.now() }) {
  const q = query || {};
  if (str(q['openid.mode']) !== 'id_res') return { error: 'not a login response' };
  if (str(q['openid.op_endpoint']) !== STEAM_OP) return { error: 'wrong provider' };
  if (!state || str(q['openid.return_to']) !== `${appUrl}/api/auth/callback?state=${state}`) {
    return { error: 'login was not started in this browser' };
  }
  const claimed = str(q['openid.claimed_id']);
  const match = claimed.match(CLAIMED_RE);
  if (!match || str(q['openid.identity']) !== claimed) return { error: 'invalid Steam ID' };
  const signed = str(q['openid.signed']).split(',');
  if (!REQUIRED_SIGNED.every((f) => signed.includes(f))) return { error: 'response not fully signed' };
  const nonce = str(q['openid.response_nonce']);
  const issued = Date.parse(nonce.slice(0, 20));
  if (!Number.isFinite(issued) || Math.abs(now - issued) > NONCE_MAX_AGE_MS) return { error: 'login response expired' };
  return { steamId: match[1], nonce };
}

// Only the openid.* fields go back to Steam; our own `state` stays here.
function verifyParams(query) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query || {})) {
    if (k.startsWith('openid.') && typeof v === 'string') params.set(k, v);
  }
  params.set('openid.mode', 'check_authentication');
  return params;
}

async function handler(req, res) {
  if (!rateLimit(req, res, 'login', { limit: 20 })) return undefined;
  const query = req.query || {};
  const loginSource = getLoginSource(req);
  const next = getLoginNext(req);
  clearLoginStateCookie(res);

  const checked = checkAssertion(query, { appUrl: appBaseUrl(), state: getLoginState(req) });
  if (checked.error) return res.status(401).send(`Steam login failed: ${checked.error}. Try signing in again.`);

  let text;
  try {
    const verifyRes = await fetch(STEAM_OP, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: verifyParams(query).toString(),
      signal: AbortSignal.timeout(10000),
    });
    text = await verifyRes.text();
  } catch (err) {
    return res.status(502).send('Could not reach Steam to verify login');
  }
  if (!/^is_valid:true$/m.test(text)) {
    return res.status(401).send('Steam login validation failed');
  }

  // One login per Steam response: a replayed response is refused.
  const nonceKey = `skinroi:openid-nonce:${createHash('sha256').update(checked.nonce).digest('hex').slice(0, 32)}`;
  const fresh = await getRedis().set(nonceKey, 1, { nx: true, ex: NONCE_TTL_S });
  if (!fresh) return res.status(401).send('This login link was already used. Try signing in again.');

  setSessionCookie(res, checked.steamId);
  // Counted for the owner's statistics page; never blocks the login.
  await trackLogin(checked.steamId, loginSource).catch(err => console.warn('[stats] login count failed', err?.message));
  res.redirect(302, next);
  return undefined;
}

export default withSentry(handler);
