// GET /api/inventory/state
//
// Returns the current pending list + extension connection info. The pending
// list is written by /api/extension/trades; this endpoint is read-only.
//
// Pending items that came from a CSFloat trade are enriched with
// `csfloatPrice` (USD) so Handle Items can prefill the buy/sell price. The
// enrichment is response-only and never written back to the stored state.
//
// GET ?csfloatDetails=1 also answers `csfloatBought`: the user's incoming
// CSFloat trades with float, seed and stickers, so the site can fill them in
// on portfolio items that were added without them.
//
// GET ?steamInventory=1 — the signed-in user's public CS2 inventory for the
// one-click import on Add item (see _lib/steam-inventory.js). Lives here
// because the Vercel Hobby plan allows 12 functions.

import { DEFAULT_STATE, loadState, publicState } from '../_lib/state.js';
import { getSessionSteamId } from '../_lib/auth.js';
import { loadExtensionInfo } from '../_lib/extension-store.js';
import { loadCsfloatTrades, attachCsfloatPrices, boughtItemDetails } from '../_lib/csfloat-trades.js';
import { loadSteamInventory } from '../_lib/steam-inventory.js';
import { dataLeft } from '../_lib/rate-limit.js';
import { serverErrorText, withSentry } from '../_lib/sentry.js';
import { isAdmin } from '../_lib/stats.js';
import { paintIndexFromIcon } from '../_lib/doppler-phase.js';

// Entries stored before Doppler phases were read from the icon get one here
// (response only, nothing is written).
function withPhase(entry) {
  if (!entry || entry.paintIndex != null) return entry;
  const paintIndex = paintIndexFromIcon(entry.marketHashName, entry.iconUrl);
  return paintIndex == null ? entry : { ...entry, paintIndex };
}

async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'method not allowed' });
  }

  const steamId = await getSessionSteamId(req) || null;

  if (req.query?.steamInventory) {
    if (!steamId) return res.status(401).json({ error: 'not authenticated' });
    res.setHeader('Cache-Control', 'no-store');
    try {
      return res.json(await loadSteamInventory(steamId, { fresh: req.query.fresh === '1' }));
    } catch (err) {
      console.error('[inventory] steam inventory failed:', err.message);
      // Errors with a status are the user-facing ones from steam-inventory.js.
      return res.status(err.status || 500).json({ error: err.status ? err.message : serverErrorText(err), code: err.code || 'error' });
    }
  }

  const disconnected = { connected: false, extVersion: null, pairedAt: null, lastSeen: null };
  if (!steamId) {
    // Logged out: nothing to show, and no Redis read (the old shared
    // pre-login key skinroi:state is never served to anyone).
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json(publicState({ ...DEFAULT_STATE }, { extension: disconnected }));
  }

  if (!isAdmin(steamId) && !dataLeft(res, steamId)) return undefined;
  try {
    const [state, extInfo, csfloatTrades] = await Promise.all([
      loadState(steamId),
      loadExtensionInfo(steamId),
      loadCsfloatTrades(steamId),
    ]);

    const extension = extInfo
      ? {
          connected: true,
          extVersion: extInfo.extVersion,
          pairedAt: extInfo.pairedAt,
          lastSeen: extInfo.lastSeen,
        }
      : disconnected;

    res.setHeader('Cache-Control', 'no-store');
    const pending = attachCsfloatPrices((state.pending || []).map(withPhase), csfloatTrades);

    const extras = { extension };
    if (req.query?.csfloatDetails) extras.csfloatBought = boughtItemDetails(csfloatTrades);
    res.status(200).json(publicState({ ...state, pending }, extras));
  } catch (err) {
    console.error('[inventory] state failed:', err);
    return res.status(500).json({ error: serverErrorText(err) });
  }
}

export default withSentry(handler);
