// /api/snipes
//
// GET  — current deals found across marketplaces. Rescans server-fetched
//        sources lazily (see _lib/snipes/scan.js) and returns every deal the
//        server kept; ROI, fees and liquidity filters run in the browser.
//        Requires a SkinROI session so anonymous traffic can't burn API quota.
// GET ?since=<meta.updatedAt> — { unchanged: true, meta } when the deals
//        haven't changed since, so polling doesn't re-read the whole list.
// GET ?stored=1 — the deals as they are, without a scan first. The page asks for
//        this when it opens, since a scan can take many seconds.
// GET ?meta=1 — only { meta }: when the last scan was, for the About page.
// GET ?demo=1 — public, delayed preview for the logged-out demo: only deals
//        first seen at least 15 min ago, at most 100 (see _lib/snipes/demo.js), without
//        buy links. Never rescans, only reads Redis, and is CDN-cached.
// POST — the browser extension pushes raw CSFloat listings it fetched from
//        the user's own IP (see _lib/snipes/csfloat.js for why the server
//        can't). Authenticated via Authorization: Bearer {ext-secret}.
//        Body: { market: 'csfloat', listings: [raw /api/v1/listings rows] }
//        → { ok, checked, matched, csfloatLookups: [] }. The empty list tells
//        extensions there is nothing to look up on CSFloat (the names used to
//        come here; CSFloat prices now come from CSMarketAPI).
//
// GET ?trend=1&name=&markets= — a deal's price history on the market it is bought on
//        and the one it is sold on (see _lib/snipes/trend.js). Signed in only.
//
// ?watch=1 — the owner's CSFloat listing watch (_lib/snipes/watch.js). Only
//        for ADMIN_STEAM_IDS, 404 for everyone else. With the session cookie:
//        GET alerts + settings (&since=<updatedAt>; &limits=1 for only the rate
//        limits, &undercut=1 for the own listings), POST { settings } or
//        { undercut: [item keys] }. With
//        the Bearer secret: POST { items, alerts, status } from worker/.
//
// All live in one file because the Vercel Hobby plan allows 12 functions.

import { getSessionSteamId } from '../_lib/auth.js';
import { extractBearer, resolveSecret } from '../_lib/extension-store.js';
import { normalizeCsfloatListings } from '../_lib/snipes/csfloat.js';
import {
  ensureFresh, ingestListings, loadSnipes, loadSnipesMeta, minPriceCents,
} from '../_lib/snipes/scan.js';
import { isSnipesFeeder } from '../_lib/snipes/feeder.js';
import { DEMO_DELAY_MS, demoDeals, demoSource } from '../_lib/snipes/demo.js';
import { handleTrend } from '../_lib/snipes/trend.js';
import { serverErrorText, withSentry } from '../_lib/sentry.js';
import { isAdmin } from '../_lib/stats.js';
import {
  loadUndercut, loadWatch, loadWatchLimits, loadWatchResults, saveUndercutPicks, saveWatchSettings, watchCheckIn,
} from '../_lib/snipes/watch.js';

const MAX_LISTINGS = 200;

async function handler(req, res) {
  if (req.query?.watch && ['GET', 'POST'].includes(req.method)) return handleWatch(req, res);
  if (req.method === 'GET') return handleGet(req, res);
  if (req.method === 'POST') return handleIngest(req, res);
  res.setHeader('Allow', 'GET, POST');
  return res.status(405).json({ error: 'method not allowed' });
}

async function handleGet(req, res) {
  if (req.query?.demo) return handleDemo(req, res);
  if (req.query?.trend) return handleTrend(req, res);
  if (!(await getSessionSteamId(req))) return res.status(401).json({ error: 'not authenticated' });

  res.setHeader('Cache-Control', 'no-store');
  if (req.query?.meta) {
    try {
      return res.json({ meta: await loadSnipesMeta() });
    } catch (e) {
      return res.status(503).json({ error: serverErrorText(e) });
    }
  }
  let scanned = false;
  try {
    if (!req.query?.stored) scanned = await ensureFresh();
  } catch (e) {
    // A failed scan shouldn't hide the deals we already have.
    console.error('[snipes] scan failed:', e);
  }
  try {
    // ?since=<meta.updatedAt from the last answer>: when nothing changed,
    // answer from the small meta key instead of re-reading every deal.
    const since = Number(req.query?.since) || 0;
    if (since && !scanned) {
      const meta = await loadSnipesMeta();
      if (meta?.updatedAt && meta.updatedAt <= since) return res.json({ unchanged: true, meta });
    }
    return res.json(await loadSnipes());
  } catch (e) {
    console.error('[snipes] load failed:', e);
    return res.status(500).json({ error: serverErrorText(e) });
  }
}

async function handleWatch(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const secret = extractBearer(req);
    if (secret) {
      const steamId = await resolveSecret(secret);
      if (!steamId) return res.status(401).json({ error: 'not paired' });
      if (!isAdmin(steamId)) return res.status(404).json({ error: 'not found' });
      if (req.method !== 'POST') return res.status(405).json({ error: 'method not allowed' });
      return res.json({ ok: true, ...(await watchCheckIn(steamId, req.body)) });
    }
    const steamId = await getSessionSteamId(req);
    if (!isAdmin(steamId)) return res.status(404).json({ error: 'not found' });
    if (req.method === 'GET' && req.query.limits) return res.json(await loadWatchLimits(steamId));
    if (req.method === 'GET' && req.query.results) return res.json(await loadWatchResults(steamId, Number(req.query.results)));
    if (req.method === 'GET' && req.query.undercut) return res.json(await loadUndercut(steamId));
    if (req.method === 'GET') return res.json(await loadWatch(steamId, Number(req.query.since) || 0));
    if (Array.isArray(req.body?.undercut)) return res.json({ ok: true, ...(await saveUndercutPicks(steamId, req.body.undercut)) });
    if (!req.body?.settings || typeof req.body.settings !== 'object') {
      return res.status(400).json({ error: 'settings missing' });
    }
    return res.json({ ok: true, ...(await saveWatchSettings(steamId, req.body.settings)) });
  } catch (e) {
    console.error('[watch] failed:', e);
    return res.status(503).json({ error: serverErrorText(e) });
  }
}

async function handleDemo(req, res) {
  // The CDN caches /api/snipes?demo=1 for a minute; any other query would
  // get its own cache entry and reach Redis on every call.
  const keys = Object.keys(req.query || {});
  if (keys.length !== 1 || req.query.demo !== '1') return res.status(400).json({ error: 'use /api/snipes?demo=1' });
  try {
    const list = await loadSnipes();
    const { meta } = list;
    const deals = await demoSource(list);
    // One Redis read per minute at most, however many visitors there are.
    res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=120');
    return res.json({
      deals: demoDeals(deals),
      meta: meta ? { lastScan: meta.lastScan, delayedMinutes: DEMO_DELAY_MS / 60000 } : null,
      demo: true,
    });
  } catch (e) {
    console.error('[snipes] demo load failed:', e);
    return res.status(500).json({ error: 'Snipes preview unavailable' });
  }
}

async function handleIngest(req, res) {
  const steamId = await resolveSecret(extractBearer(req));
  if (!steamId) return res.status(401).json({ error: 'not paired' });
  // Anyone else's push writes nothing and is answered as skipped, so their
  // extension shows no error (see _lib/snipes/feeder.js).
  if (!isSnipesFeeder(steamId)) return res.json({ ok: true, skipped: true, checked: 0, matched: 0, csfloatLookups: [] });

  const { market, listings, lowest } = req.body || {};
  if (market !== 'csfloat') return res.status(400).json({ error: 'unsupported market' });

  // Lowest prices an extension was asked for before this stopped: not used.
  if (Array.isArray(lowest)) return res.json({ ok: true, stored: 0, matched: 0 });

  if (!Array.isArray(listings)) return res.status(400).json({ error: 'listings must be an array' });
  try {
    const normalized = normalizeCsfloatListings(listings.slice(0, MAX_LISTINGS), {
      minPriceCents: minPriceCents(),
    });
    const result = await ingestListings('csfloat', normalized);
    return res.json({ ok: true, ...result, csfloatLookups: [] });
  } catch (e) {
    console.error('[snipes] ingest failed:', e);
    return res.status(503).json({ error: serverErrorText(e) });
  }
}

export default withSentry(handler);
