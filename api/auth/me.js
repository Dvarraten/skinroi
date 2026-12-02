// GET  /api/auth/me            → { user } for the current session (isAdmin for the owner)
// GET  /api/auth/me?stats=1    → owner-only site statistics (ADMIN_STEAM_IDS)
// POST /api/auth/me?track=1    → cookieless visit beacon from the site
// The stats routes live here because the Hobby plan allows 12 functions.
import { getSessionSteamId } from '../_lib/auth.js';
import { getProfile } from '../_lib/profile.js';
import { withSentry } from '../_lib/sentry.js';
import { isAdmin, readSummary, trackActive, trackEvent } from '../_lib/stats.js';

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
    try { await trackEvent(req, readBody(req)); } catch (err) { console.warn('[stats] track failed', err?.message); }
    return res.status(204).end();
  }

  const steamId = getSessionSteamId(req);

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
