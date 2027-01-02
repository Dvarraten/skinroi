// GET  /api/auth/me            → { user } for the current session (isAdmin for the owner)
// GET  /api/auth/me?stats=1    → owner-only site statistics (ADMIN_STEAM_IDS)
// GET  /api/auth/me?stats=1&accounts=1 → owner-only list of who has signed in
// POST /api/auth/me?stats=1    → add { day, text } or { remove: id } a note on a day,
//                                or { forecast: { accounts, extension } } new ones a week
// POST /api/auth/me?track=1    → cookieless visit beacon from the site
// POST /api/auth/me?opened=1   → a signed-in account opened a page { page }
// DELETE /api/auth/me          → delete the account and everything saved for it
//                                (see _lib/delete-account.js)
// The stats routes live here because the Hobby plan allows 12 functions.
import { handleDeleteAccount } from '../_lib/delete-account.js';
import { getProfile } from '../_lib/profile.js';
import { appBaseUrl, getSessionSteamId } from '../_lib/auth.js';
import { clientIp, hit } from '../_lib/rate-limit.js';
import { withSentry } from '../_lib/sentry.js';
import { readAccounts, trackPage, trackVisit } from '../_lib/accounts.js';
import { changeForecast, readForecast } from '../_lib/forecast.js';
import { changeNotes, isAdmin, readNotes, readSummary, trackActive, trackEvent } from '../_lib/stats.js';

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

  if (req.method === 'DELETE') {
    if (!isOwnOrigin(req.headers?.origin)) return res.status(403).json({ error: 'forbidden' });
    return handleDeleteAccount(req, res);
  }

  // Fresh: a page load on a deleted account must not count it as a user again.
  const steamId = await getSessionSteamId(req, { fresh: true });

  if (req.method === 'POST' && q.opened) {
    if (steamId && isOwnOrigin(req.headers?.origin) && hit(`opened:${steamId}`, 30, 60_000)) {
      try { await trackPage(steamId, readBody(req).page); } catch (err) { console.warn('[stats] page failed', err?.message); }
    }
    return res.status(204).end();
  }

  if (q.stats) {
    if (!isAdmin(steamId)) return res.status(404).json({ error: 'Not found' });
    try {
      if (req.method === 'POST') {
        const body = readBody(req);
        if (body?.forecast) {
          const forecast = await changeForecast(body.forecast);
          return forecast ? res.json({ forecast }) : res.status(400).json({ error: 'A prediction needs two numbers' });
        }
        const notes = await changeNotes(body);
        return notes ? res.json({ notes }) : res.status(400).json({ error: 'A note needs a day and a text' });
      }
      if (q.accounts) return res.json({ accounts: await readAccounts({ refresh: !!q.refresh }) });
      const [summary, notes] = await Promise.all([readSummary({ refresh: !!q.refresh }), readNotes()]);
      // The numbers are worth showing without the prediction.
      const forecast = await readForecast(summary).catch((err) => {
        console.warn('[stats] forecast failed', err?.message);
        return null;
      });
      return res.json({ ...summary, notes, forecast });
    } catch (err) {
      return res.status(503).json({ error: `Could not read statistics: ${err?.message || err}` });
    }
  }

  if (!steamId) return res.json({ user: null });
  const [{ avatarUrl, personaName }] = await Promise.all([
    getProfile(steamId),
    trackActive(steamId).catch(() => {}),
    trackVisit(steamId).catch(() => {}),
  ]);
  const user = { steamId, avatarUrl, personaName };
  if (isAdmin(steamId)) user.isAdmin = true;
  res.json({ user });
}

export default withSentry(handler);
