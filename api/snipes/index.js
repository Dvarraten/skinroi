// /api/snipes
//
// GET  — current deals found across marketplaces. Rescans server-fetched
//        sources lazily (see _lib/snipes/scan.js) and returns every deal the
//        server kept; ROI, fees and liquidity filters run in the browser.
//        Requires a SkinROI session so anonymous traffic can't burn API quota.
// GET ?since=<meta.updatedAt> — { unchanged: true, meta } when the deals
//        haven't changed since, so polling doesn't re-read the whole list.
// GET ?meta=1 — only { meta }: when the last scan was, for the About page.
// GET ?demo=1 — public, delayed preview for the logged-out demo: only deals
//        first seen at least 15 min ago, at most 40 (see _lib/snipes/demo.js), without
//        buy links. Never rescans, only reads Redis, and is CDN-cached.
// POST — the browser extension pushes raw CSFloat listings it fetched from
//        the user's own IP (see _lib/snipes/csfloat.js for why the server
//        can't). Authenticated via Authorization: Bearer {ext-secret}.
//        Body: { market: 'csfloat', listings: [raw /api/v1/listings rows] }
//        → { ok, checked, matched, csfloatLookups: [names] }
//        The extension then looks up the cheapest CSFloat listings of those
//        names (see _lib/snipes/csfloat-lowest.js) and pushes them back:
//        Body: { market: 'csfloat', lowest: [{ name, rows }] }
//
// ?watch=1 — the owner's CSFloat listing watch (_lib/snipes/watch.js). Only
//        for ADMIN_STEAM_IDS, 404 for everyone else. With the session cookie:
//        GET alerts + settings (&since=<updatedAt>; &limits=1 for only the rate
//        limits), POST { settings }. With
//        the Bearer secret: POST { items, alerts, status } from worker/.
//
// All live in one file because the Vercel Hobby plan allows 12 functions.

import { getSessionSteamId } from '../_lib/auth.js';
import { extractBearer, resolveSecret } from '../_lib/extension-store.js';
import { normalizeCsfloatListings } from '../_lib/snipes/csfloat.js';
import {
  ensureFresh, ingestCsfloatLowest, ingestListings, loadSnipes, loadSnipesMeta, minPriceCents,
} from '../_lib/snipes/scan.js';
import { DEMO_DELAY_MS, demoDeals } from '../_lib/snipes/demo.js';
import { serverErrorText, withSentry } from '../_lib/sentry.js';
import { adminIds, isAdmin } from '../_lib/stats.js';
import { loadWatch, loadWatchLimits, loadWatchResults, saveWatchSettings, watchCheckIn } from '../_lib/snipes/watch.js';

const MAX_LISTINGS = 200;
const MAX_LOOKUPS = 10;
const MAX_LOOKUP_ROWS = 10;

// Snipes data is shared by every user (and the public demo), so only
// trusted extensions may feed it: the Steam IDs in SNIPES_FEEDER_STEAM_IDS,
// else ADMIN_STEAM_IDS. Anyone else's push is answered as skipped and writes
// nothing, so their extension shows no error.
export function snipesFeederIds() {
  const own = (process.env.SNIPES_FEEDER_STEAM_IDS || '').split(',').map((s) => s.trim()).filter(Boolean);
  return own.length ? own : adminIds();
}

export function isSnipesFeeder(steamId) {
  return !!steamId && snipesFeederIds().includes(String(steamId));
}

async function handler(req, res) {
  if (req.query?.watch && ['GET', 'POST'].includes(req.method)) return handleWatch(req, res);
  if (req.method === 'GET') return handleGet(req, res);
  if (req.method === 'POST') return handleIngest(req, res);
  res.setHeader('Allow', 'GET, POST');
  return res.status(405).json({ error: 'method not allowed' });
}

async function handleGet(req, res) {
  if (req.query?.demo) return handleDemo(req, res);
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
    scanned = await ensureFresh();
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
    if (req.method === 'GET') return res.json(await loadWatch(steamId, Number(req.query.since) || 0));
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
    const { deals, meta } = await loadSnipes();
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
  if (!isSnipesFeeder(steamId)) return res.json({ ok: true, skipped: true, checked: 0, matched: 0, csfloatLookups: [] });

  const { market, listings, lowest } = req.body || {};
  if (market !== 'csfloat') return res.status(400).json({ error: 'unsupported market' });

  if (Array.isArray(lowest)) {
    try {
      const entries = lowest.slice(0, MAX_LOOKUPS).map((e) => ({
        name: e?.name,
        rows: Array.isArray(e?.rows) ? e.rows.slice(0, MAX_LOOKUP_ROWS) : null,
      }));
      return res.json({ ok: true, ...(await ingestCsfloatLowest(entries)) });
    } catch (e) {
      console.error('[snipes] lowest ingest failed:', e);
      return res.status(503).json({ error: serverErrorText(e) });
    }
  }

  if (!Array.isArray(listings)) return res.status(400).json({ error: 'listings must be an array' });
  try {
    const normalized = normalizeCsfloatListings(listings.slice(0, MAX_LISTINGS), {
      minPriceCents: minPriceCents(),
    });
    const result = await ingestListings('csfloat', normalized);
    return res.json({ ok: true, ...result });
  } catch (e) {
    console.error('[snipes] ingest failed:', e);
    return res.status(503).json({ error: serverErrorText(e) });
  }
}

export default withSentry(handler);
