// GET /api/items  — load items for the authenticated user
// POST /api/items — save (replace) items for the authenticated user
// /api/items?sellPrices=1 — YouPin/CSFloat sell prices for owned items
//                           (see _lib/sell-prices.js)
// /api/items?connections=1 — marketplace API keys (see _lib/connections.js)
// /api/items?marketPrices=1&name=… — one item's price on many markets via
//                           CSMarketAPI, for Compare markets (see _lib/market-prices.js)
// /api/items?collection=1, ?publicCollection={name}, ?collectionPreview={name} —
//                           the page a user can share at /u/{name} and its link
//                           preview (see _lib/collection.js)
// /api/items?skinPage={slug}, ?skinSitemap=1, ?skinPrices=1 — the public price pages
//                           at /skins and /armory (see _lib/skin-pages/index.js)
// /api/items?skinImage={square|wide}/{slug}.jpg — their picture for search results and
//                           shared links (see _lib/skin-pages/share-image.js)
// /api/items?patternPage={slug} — the public pattern pages at /patterns and
//                           /tools/pattern-checker (see _lib/pattern-pages/index.js)
// /api/items?tradeUp=page|data|images — the public trade up calculator at
//                           /tools/trade-up-calculator (see _lib/trade-up/index.js)
// GET /api/items?v=1 — only the portfolio's version number (cheap check)
//
// Versioning: every save bumps skinroi:items-ver:{steamId}. GET returns
// { items, version }; POST sends { items, baseVersion } and gets 409
// { error: 'conflict', version } when another tab saved in between, so a
// stale tab can't overwrite newer edits. A POST without baseVersion (an
// older open tab) is still accepted.
// POST /api/items?settings=1 — account settings (see _lib/settings.js); GET
//                       returns them as `settings`, null when never saved
// /api/items?history=1 — daily portfolio value snapshots (see _lib/value-history.js)
// /api/items?backup=1 — daily cron: copy portfolios to the backup database
//                       (see _lib/backup.js)
// /api/items?priceTrend={market name} — one item's price day by day (see _lib/price-trend.js)
// /api/items?savePrices=1 — daily cron: save every item's price (see _lib/price-history.js)
// /api/items?sweepPrices=1 — cron: every item's prices from CSMarketAPI Pro, the
//                       liquid ones most often (see _lib/csm/sweep.js)
import { getSessionSteamId } from '../_lib/auth.js';
import { handleSellPrices } from '../_lib/sell-prices.js';
import { handleConnections } from '../_lib/connections.js';
import { handleMarketPrices } from '../_lib/market-prices.js';
import { handleValueHistory } from '../_lib/value-history.js';
import { handleSettings, settingsKey } from '../_lib/settings.js';
import { handleBackup } from '../_lib/backup.js';
import { handleSavePrices } from '../_lib/price-history.js';
import { handleSweep } from '../_lib/csm/sweep.js';
import { handleCollection, handleCollectionPreview, handlePublicCollection } from '../_lib/collection.js';
import { withPortfolioPhase } from '../_lib/doppler-phase.js';
import { countData, dataLeft } from '../_lib/rate-limit.js';
import { getRedis } from '../_lib/redis.js';
import { withSentry } from '../_lib/sentry.js';
import { isAdmin } from '../_lib/stats.js';

const MAX_ITEMS = 50_000;

function itemsKey(steamId) {
  return `skinroi:items:${steamId}`;
}

function versionKey(steamId) {
  return `skinroi:items-ver:${steamId}`;
}

// Legacy key used before the cs2-tracker → skinroi rename.
function legacyItemsKey(steamId) {
  return `cs2-tracker:items:${steamId}`;
}

async function handler(req, res) {
  if (req.query?.sellPrices) return handleSellPrices(req, res);
  if (req.query?.connections) return handleConnections(req, res);
  if (req.query?.marketPrices) return handleMarketPrices(req, res);
  if (req.query?.settings) return handleSettings(req, res);
  if (req.query?.history) return handleValueHistory(req, res);
  if (req.query?.backup) return handleBackup(req, res);
  if (req.query?.savePrices) return handleSavePrices(req, res);
  if (req.query?.sweepPrices) return handleSweep(req, res);
  if (req.query?.collection) return handleCollection(req, res);
  if (req.query?.collectionPreview) return handleCollectionPreview(req, res);
  if (req.query?.publicCollection) return handlePublicCollection(req, res);
  if (req.query?.priceTrend) {
    const { handlePriceTrend } = await import('../_lib/price-trend.js');
    return handlePriceTrend(req, res);
  }
  if (req.query?.skinImage) {
    const { handleShareImage } = await import('../_lib/skin-pages/share-image.js');
    return handleShareImage(req, res);
  }
  if (req.query?.skinPage || req.query?.skinSitemap || req.query?.skinPrices) {
    // Loaded only for these pages: their list of skins is half a megabyte.
    const { handleSkinPages } = await import('../_lib/skin-pages/index.js');
    return handleSkinPages(req, res);
  }

  if (req.query?.patternPage) {
    const { handlePatternPages } = await import('../_lib/pattern-pages/index.js');
    return handlePatternPages(req, res);
  }

  if (req.query?.tradeUp) {
    const { handleTradeUp } = await import('../_lib/trade-up/index.js');
    return handleTradeUp(req, res);
  }

  const steamId = await getSessionSteamId(req);
  if (!steamId) return res.status(401).json({ error: 'not authenticated' });

  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'GET' && req.query?.v) {
    const version = Number(await getRedis().get(versionKey(steamId))) || 0;
    return res.json({ version });
  }

  if (['GET', 'POST'].includes(req.method) && !isAdmin(steamId) && !dataLeft(res, steamId)) return undefined;

  if (req.method === 'GET') {
    const client = getRedis();
    const [raw, ver, settings] = await client.mget(itemsKey(steamId), versionKey(steamId), settingsKey(steamId));
    const version = Number(ver) || 0;
    countData(steamId, raw);

    if (raw !== null) {
      const stored = Array.isArray(raw) ? raw : [];
      const items = stored.map(withPortfolioPhase);
      // changed: a phase was filled in, so the site should save the list once.
      const changed = items.some((item, i) => item !== stored[i]);
      return res.json({ items, version, settings, ...(changed ? { changed } : {}) });
    }

    // New key missing — check legacy key and migrate if found.
    const legacy = await client.get(legacyItemsKey(steamId));
    if (Array.isArray(legacy) && legacy.length > 0) {
      await client.set(itemsKey(steamId), legacy);
      await client.del(legacyItemsKey(steamId));
      return res.json({ items: legacy, migrated: true, settings });
    }

    // Key has never been written — signal the client to migrate localStorage
    // items rather than overwrite with [].
    return res.json({ items: [], firstLogin: true, settings });
  }

  if (req.method === 'POST') {
    const { items } = req.body || {};
    if (!Array.isArray(items)) return res.status(400).json({ error: 'items must be an array' });
    // Vercel already caps the body at 4.5 MB; these keep junk out of Redis.
    if (items.length > MAX_ITEMS) return res.status(413).json({ error: `at most ${MAX_ITEMS} items` });
    if (!items.every((it) => it && typeof it === 'object' && !Array.isArray(it))) {
      return res.status(400).json({ error: 'every item must be an object' });
    }
    const client = getRedis();
    const baseVersion = req.body?.baseVersion;
    if (Number.isInteger(baseVersion)) {
      const current = Number(await client.get(versionKey(steamId))) || 0;
      if (current !== baseVersion) return res.status(409).json({ error: 'conflict', version: current });
    }
    countData(steamId, items);
    const [, version] = await client.pipeline()
      .set(itemsKey(steamId), items)
      .incr(versionKey(steamId))
      .exec();
    return res.json({ ok: true, count: items.length, version: Number(version) || 0 });
  }

  res.setHeader('Allow', 'GET, POST');
  res.status(405).json({ error: 'method not allowed' });
}

export default withSentry(handler);
