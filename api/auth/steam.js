// GET /api/auth/steam — redirects the browser to Steam's OpenID login page.
// A random state goes into a short-lived cookie and into return_to, so the
// callback only accepts a login this browser started (see _lib/auth.js).
import { startAppLogin } from '../_lib/app-login.js';
import { appBaseUrl, newLoginState, setLoginStateCookie } from '../_lib/auth.js';
import { rateLimit } from '../_lib/rate-limit.js';
import { cleanCampaign, loginSourceOf } from '../_lib/stats.js';
import { knownPath } from '../../src/shared/pagePaths.js';

export default async function handler(req, res) {
  if (!rateLimit(req, res, 'login', { limit: 20 })) return undefined;
  const appUrl = appBaseUrl();
  const state = newLoginState();
  const returnTo = `${appUrl}/api/auth/callback?state=${state}`;

  const params = new URLSearchParams({
    'openid.ns': 'http://specs.openid.net/auth/2.0',
    'openid.mode': 'checkid_setup',
    'openid.return_to': returnTo,
    'openid.realm': appUrl + '/',
    'openid.identity': 'http://specs.openid.net/auth/2.0/identifier_select',
    'openid.claimed_id': 'http://specs.openid.net/auth/2.0/identifier_select',
  });

  // Where the visitor first came from (the site passes the page's utm_source,
  // utm_campaign and referrer site), so a new account can be counted per source.
  const q = req.query || {};
  const source = loginSourceOf(q);
  if (q.app === '1') await startAppLogin(state).catch((err) => console.warn('[auth] app login', err?.message));
  setLoginStateCookie(res, state, {
    source: source === 'direct' ? '' : source,
    campaign: cleanCampaign(q.cmp),
    next: knownPath(q.next),
  });
  res.redirect(302, `https://steamcommunity.com/openid/login?${params}`);
  return undefined;
}
