// GET  /api/auth/me            → { user } for the current session (isAdmin for the owner)
// GET  /api/auth/me?stats=1    → owner-only site statistics (ADMIN_STEAM_IDS)
// POST /api/auth/me?track=1    → cookieless visit beacon from the site
// The stats routes live here because the Hobby plan allows 12 functions.
import { getProfile } from '../_lib/profile.js';
import { appBaseUrl, getSessionSteamId } from '../_lib/auth.js';
import { clientIp, hit } from '../_lib/rate-limit.js';
import { withSentry } from '../_lib/sentry.js';
import { isAdmin, readSummary, trackActive, trackEvent } from '../_lib/stats.js';

// The beacon is only counted when it comes from the site itself: browsers
// always send Origin on a POST, and a script that forges it is still held
// to a few calls a minute per IP.
export function isOwnOrigin(origin, appUrl = appBaseUrl()) {
  let host;
  try { host = new URL(String(origin || '')).host; } catch { return false; }
  let own = '';
  try { own = new URL(appUrl).host; } catch { /* ignore */ }
  const bare = own.replace(/^www\./, '');
  return !!host && (host === bare || host === `www.${bare}`);
}

function readBody(req) {
  const b = req.body;
  if (!b) return {};
  if (typeof b === 'string') { try { return JSON.parse(b); } catch { return {}; } }
  return typeof b === 'object' ? b : {};
}

async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const q = req.query || {};

  if (req.method === 'POST' && q.track) {
    // Never let counting break the page: always answer 204.
    if (!isOwnOrigin(req.headers?.origin) || !hit(`track:${clientIp(req)}`, 10, 60_000)) {
      return res.status(204).end();
    }
    try { await trackEvent(req, readBody(req)); } catch (err) { console.warn('[stats] track failed', err?.message); }
    return res.status(204).end();
  }

  const steamId = await getSessionSteamId(req);

  if (q.stats) {
    if (!isAdmin(steamId)) return res.status(404).json({ error: 'Not found' });
    try {
      return res.json(await readSummary({ refresh: !!q.refresh }));
    } catch (err) {
      return res.status(503).json({ error: `Could not read statistics: ${err?.message || err}` });
    }
  }

  if (!steamId) return res.json({ user: null });
  const [{ avatarUrl, personaName }] = await Promise.all([
    getProfile(steamId),
    trackActive(steamId).catch(() => {}),
  ]);
  const user = { steamId, avatarUrl, personaName };
  if (isAdmin(steamId)) user.isAdmin = true;
  res.json({ user });
}

export default withSentry(handler);
