// GET /api/auth/steam — redirects the browser to Steam's OpenID login page.
// A random state goes into a short-lived cookie and into return_to, so the
// callback only accepts a login this browser started (see _lib/auth.js).
import { appBaseUrl, newLoginState, setLoginStateCookie } from '../_lib/auth.js';
import { rateLimit } from '../_lib/rate-limit.js';

export default function handler(req, res) {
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

  setLoginStateCookie(res, state);
  res.redirect(302, `https://steamcommunity.com/openid/login?${params}`);
  return undefined;
}
