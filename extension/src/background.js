// Background: a service worker in Chrome, an event page in Firefox. Runs on a chrome.alarms schedule and reacts to
// popup "Sync now" messages. Every tick it pulls the user's accepted trade
// offers from Steam via both IEconService/GetTradeOffers and
// IEconService/GetTradeHistory, merges them by tradeofferid, and pushes the
// union to the SkinROI backend.
//
// The backend handles the pairedAt cutoff: trades accepted before pairing are
// silently recorded in processedTradeIds without surfacing in Handle Items.
// Trades accepted on or after pairing go straight to pending. No baseline seed
// or first-sync special-casing is needed on the extension side.

import { POLL_INTERVAL_MIN, CSFLOAT_LISTINGS_URL, isAllowedBaseUrl } from './lib/config.js';
import {
  getPairing,
  pushActivity,
  addRecentTrades,
  saveLastPoll,
  getDescCache,
  saveDescCache,
  getInspectCache,
  saveInspectCache,
  getVerboseLogging,
  getInventoryPush,
  saveInventoryPush,
  getSnipesFeeder,
  saveSnipesFeeder,
} from './lib/storage.js';
import {
  getSteamIdFromCookie,
  fetchSessionAccessToken,
  fetchAcceptedTradeOffers,
  fetchInventoryDescriptions,
  inventoryFingerprint,
  tradedFromIds,
  fetchTradeHistory,
  normalizeAcceptedOffers,
  normalizeTradeHistoryOffers,
  collectMissingClassIds,
  resolveUnknownClassIds,
  collectTradeIdsMissingDescriptions,
  resolveDescriptionsViaTradeStatus,
} from './lib/steam.js';
import { enrichOffersWithInspect } from './lib/inspect.js';
import { runSellPrices } from './lib/sellprices.js';
import { pushOffers, pushSnipeListings, pushInventory } from './lib/skinroi.js';
import { runSnipeLookups } from './lib/snipelookups.js';
import { csfloatFetch, csfloatPausedUntil } from './lib/csfloat.js';
import { connect } from './lib/connect.js';
import { hasSiteAccess } from './lib/access.js';
import { keepAlive } from './lib/keepalive.js';

const ALARM_NAME = 'skinroi-poll';

// The secret is in this storage: keep it out of reach of scripts that run in web
// pages, our own content script included (it needs none of it).
chrome.storage.local.setAccessLevel?.({ accessLevel: 'TRUSTED_CONTEXTS' })?.catch(() => {});

// The inventory goes to SkinROI when it changed, else at most this often (so
// the site knows the copy is still current).
const INVENTORY_PUSH_EVERY_MS = 60 * 60 * 1000;

// Sends the inventory this poll read from Steam anyway, for the site's
// Import / Update inventory (Steam rate limits SkinROI's server). Never fails
// the poll.
async function maybePushInventory(inventory) {
  if (!inventory?.pages?.length) return;
  try {
    const fp = inventoryFingerprint(inventory);
    const last = await getInventoryPush();
    if (last?.fp === fp && Date.now() - (last.at || 0) < INVENTORY_PUSH_EVERY_MS) return;
    await pushInventory(inventory);
    await saveInventoryPush(fp);
  } catch (err) {
    console.debug('[skinroi] inventory push failed', err?.message || err);
  }
}

// Prevent overlapping polls if one runs long. Alarms can fire again while a
// previous invocation is still awaiting fetch responses.
let pollInFlight = false;

function schedulePoll() {
  chrome.alarms.create(ALARM_NAME, {
    delayInMinutes: 0.5,
    periodInMinutes: POLL_INTERVAL_MIN,
  });
}

chrome.runtime.onInstalled.addListener(() => {
  // 0.7.0 had a forum post reminder; drop its alarm if it was switched on.
  chrome.alarms.clear('skinroi-forum-remind');
  schedulePoll();
});

chrome.runtime.onStartup.addListener(schedulePoll);

// Firefox forgets alarms when the extension is switched off, and switching it
// on again is neither an install nor a browser start.
chrome.alarms.get(ALARM_NAME).then((alarm) => { if (!alarm) schedulePoll(); });

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_NAME) {
    keepAlive(() => pollAndRecord({ manual: false })).catch((err) => console.error('[skinroi] poll failed', err));
    keepAlive(runSnipes).catch((err) => console.error('[skinroi] snipes failed', err));
    keepAlive(runSellPricesSafe);
  }
});

// Popup → background: "Sync now" button. Always signal completion so the
// popup can re-render its activity list even if we log nothing.
function checkNow() {
  keepAlive(runSnipes).catch((err) => console.error('[skinroi] snipes failed', err));
  keepAlive(runSellPricesSafe);
  return keepAlive(() => pollAndRecord({ manual: true }));
}

// Only SkinROI itself may hand over a code, never another page or extension.
const fromSkinroi = (sender) => {
  try { return sender.id === chrome.runtime.id && isAllowedBaseUrl(new URL(sender.url).origin); } catch { return false; }
};

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.type === 'connect') {
    if (!fromSkinroi(sender)) return false;
    keepAlive(() => connect(msg.code)).then(
      () => {
        sendResponse({ ok: true });
        // Check right away: Import Inventory is the next step on the site.
        checkNow().catch((err) => safeLogError(err));
      },
      (err) => sendResponse({ ok: false, error: String(err) }),
    );
    return true; // async response
  }
  if (msg?.type === 'runPollNow') {
    checkNow().then(
      (result) => sendResponse({ ok: true, result }),
      (err) => sendResponse({ ok: false, error: String(err) })
    );
    return true; // async response
  }
  return false;
});

// Route expected/handled errors through the popup activity log only.
// Deliberately no console.error — that lights up chrome://extensions/?errors
// with red badges for every transient Steam blip, which is scary noise for
// something we already retry and recover from. Reserve console.error for
// genuine unhandled bugs (below).
async function safeLogError(msg) {
  try {
    await pushActivity({ kind: 'error', message: String(msg).slice(0, 200) });
  } catch (e) {
    // pushActivity itself failing IS a real bug — chrome.storage.local
    // being broken means the extension can't do its job.
    console.error('[skinroi] pushActivity failed', e);
  }
}

// ── Snipes: forward the newest CSFloat listings to the backend ──────────────
// and look up the cheapest CSFloat listing of the items it asks about.
// Only for the accounts SkinROI takes listings from (the site's owner): other
// users' browsers never make these calls. Needs no Steam login.
// No API key is sent; CSFloat serves listings to the browser session as-is.
let snipesInFlight = false;

async function runSnipes() {
  if (snipesInFlight) return;
  snipesInFlight = true;
  try {
    const { secret } = await getPairing();
    if (!secret || !(await getSnipesFeeder())) return;
    // Rate limited earlier: stay quiet until the pause is over.
    if (await csfloatPausedUntil()) return;
    let rows;
    try {
      const res = await csfloatFetch(CSFLOAT_LISTINGS_URL);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      rows = Array.isArray(json) ? json : json?.data || [];
    } catch (err) {
      await safeLogError(`CSFloat listings: ${err.message || err}`);
      return;
    }
    let pushed;
    try {
      pushed = await pushSnipeListings(rows);
    } catch (err) {
      await safeLogError(`Snipes push: ${err.message || err}`);
      return;
    }
    // Then the cheapest CSFloat listing of the items the backend asks about.
    const lookupError = await runSnipeLookups(pushed?.csfloatLookups);
    if (lookupError) await safeLogError(lookupError);
  } finally {
    snipesInFlight = false;
  }
}

// ── Sell prices for Home: CSFloat lowest listing per owned item ──
let sellPricesInFlight = false;

async function runSellPricesSafe() {
  if (sellPricesInFlight) return;
  sellPricesInFlight = true;
  try {
    const { secret } = await getPairing();
    if (!secret) return;
    if (await csfloatPausedUntil()) return;
    const result = await runSellPrices();
    for (const [market, err] of Object.entries(result?.status || {})) {
      if (err) await safeLogError(`Sell prices (${market}): ${err}`);
    }
  } catch (err) {
    await safeLogError(`Sell prices: ${err.message || err}`);
  } finally {
    sellPricesInFlight = false;
  }
}

// Runs a poll and remembers how it went, so the popup can say "checked 5 min
// ago" or name what is wrong. A poll skipped because one is already running
// (or because nothing is paired) says nothing new and is not recorded.
async function pollAndRecord(opts) {
  const result = await runPoll(opts);
  if (result?.skipped !== 'in_flight' && result?.skipped !== 'not_paired') {
    try { await saveLastPoll(result); } catch { /* status line only */ }
  }
  return result;
}

async function runPoll({ manual = false } = {}) {
  if (pollInFlight) {
    if (manual) await pushActivity({ kind: 'info', message: 'Poll already running' });
    return { skipped: 'in_flight' };
  }
  pollInFlight = true;
  try {
    const verbose = await getVerboseLogging();
    const dbg = verbose ? (...a) => console.log(...a) : () => {};

    const { secret, steamId: pairedSteamId, baseUrl } = await getPairing();
    if (!secret) {
      if (manual) await safeLogError('Extension is not paired — enter a code first.');
      return { skipped: 'not_paired' };
    }

    if (!(await hasSiteAccess(baseUrl))) {
      await safeLogError('No access to Steam or SkinROI in this browser');
      return { skipped: 'no_access' };
    }

    const cookieSteamId = await getSteamIdFromCookie();
    if (!cookieSteamId) {
      await safeLogError('Not signed in to Steam');
      return { skipped: 'not_logged_in_to_steam' };
    }
    if (pairedSteamId && cookieSteamId !== pairedSteamId) {
      await safeLogError(`Steam ID mismatch (${cookieSteamId} vs paired ${pairedSteamId})`);
      return { skipped: 'steam_id_mismatch', cookieSteamId, pairedSteamId };
    }

    let token;
    try {
      token = await fetchSessionAccessToken();
    } catch (err) {
      await safeLogError(`Token: ${err.message || err}`);
      return { skipped: 'no_token' };
    }

    // ── GetTradeOffers ────────────────────────────────────────────────────────
    let raw;
    try {
      raw = await fetchAcceptedTradeOffers(token);
    } catch (err) {
      await safeLogError(`GetTradeOffers: ${err.message || err}`);
      return { skipped: 'fetch_failed' };
    }

    const acceptedCount = raw.offers.filter((o) => Number(o.trade_offer_state) === 3).length;
    dbg(
      '[skinroi] poll', manual ? '(manual)' : '(alarm)',
      'raw:', raw.offers.length, 'accepted:', acceptedCount
    );

    // ── Description cache: merge from offer response + persistent cache + inventory ──
    try {
      const cached = await getDescCache();
      for (const [k, v] of Object.entries(cached)) {
        if (!raw.descByKey.has(k)) raw.descByKey.set(k, v);
      }
    } catch (err) {
      console.debug('[skinroi] desc cache load failed', err?.message || err);
    }
    let inventory = null;
    try {
      const { descByKey: invDesc, inventory: read } = await fetchInventoryDescriptions(cookieSteamId);
      for (const [k, v] of invDesc) {
        if (!raw.descByKey.has(k)) raw.descByKey.set(k, v);
      }
      inventory = read;
    } catch (err) {
      console.debug('[skinroi] inventory desc lookup failed', err?.message || err);
    }

    // ── GetTradeHistory ───────────────────────────────────────────────────────
    // Paginates up to 50 pages × 500 trades = 25 000 trades. Results are merged
    // with GetTradeOffers by tradeofferid; GetTradeOffers data takes precedence
    // because it carries time_updated (actual accepted time), whereas
    // GetTradeHistory only has time_init (when the trade was created). Trades
    // only present in history still benefit from new_assetid (the correct
    // assetid for inspect links on received items). A failure here is non-fatal:
    // GetTradeOffers already covers the post-pairing window.
    let historyTrades = [];
    let historyDescByKey = new Map();
    try {
      const histResult = await fetchTradeHistory(token);
      historyTrades = histResult.trades;
      historyDescByKey = histResult.descByKey;
      dbg('[skinroi] history pages fetched, trades:', historyTrades.length, 'descs:', histResult.descByKey.size);
    } catch (err) {
      dbg('[skinroi] GetTradeHistory FAILED:', err?.message || err);
      console.debug('[skinroi] GetTradeHistory failed (non-fatal):', err?.message || err);
    }

    // Before the trades, so the server can give new ones their float and pattern
    // from it, and after the history, which ties the senders' asset ids to ours.
    if (inventory) await maybePushInventory({ ...inventory, tradedFrom: tradedFromIds(inventory, historyTrades) });

    // Merge history descriptions before normalizing so all items can be named.
    for (const [k, v] of historyDescByKey) {
      if (!raw.descByKey.has(k)) raw.descByKey.set(k, v);
    }

    // ── GetTradeStatus: descriptions for buy-order / settlement-delayed trades ─
    // Offers with `delay_settlement: true` (e.g. CSFloat auto-accept) carry
    // `missing: true` on items and no descriptions. GetTradeStatus with the
    // offer's `tradeid` returns descriptions including market_hash_name, so we
    // resolve them here before persisting and normalizing.
    try {
      const missingTradeids = collectTradeIdsMissingDescriptions(raw.offers, raw.descByKey);
      if (missingTradeids.length > 0) {
        const added = await resolveDescriptionsViaTradeStatus(token, missingTradeids, raw.descByKey);
        dbg('[skinroi] GetTradeStatus added', added, 'descriptions for', missingTradeids.length, 'trade(s)');
      }
    } catch (err) {
      console.debug('[skinroi] GetTradeStatus fallback failed:', err?.message || err);
    }

    // Persist the union so future syncs can name outgoing items.
    try {
      const flat = {};
      for (const [k, v] of raw.descByKey) {
        flat[k] = {
          market_hash_name: v.market_hash_name,
          name: v.name,
          icon_url: v.icon_url,
          classid: v.classid,
          instanceid: v.instanceid,
        };
      }
      await saveDescCache(flat);
    } catch (err) {
      console.debug('[skinroi] desc cache save failed', err?.message || err);
    }

    // ── Fallback: GetAssetClassInfo for items with no description ─────────────
    // Some outgoing items (e.g. sold via YouPin) leave the user's inventory
    // before the poll runs, and Steam omits their descriptions from the offer
    // response. GetAssetClassInfo is a public endpoint that returns descriptions
    // by classid and doesn't require the item to be in any particular inventory.
    try {
      const missing = collectMissingClassIds(raw.offers, raw.descByKey);
      if (missing.length > 0) {
        const beforeSize = raw.descByKey.size;
        dbg('[skinroi] resolving', missing.length, 'missing classid(s) via GetAssetClassInfo');
        await resolveUnknownClassIds(missing, raw.descByKey);
        dbg('[skinroi] GetAssetClassInfo added', raw.descByKey.size - beforeSize, 'descriptions');
      }
    } catch (err) {
      console.debug('[skinroi] GetAssetClassInfo fallback failed:', err?.message || err);
    }

    // ── Normalize + merge ─────────────────────────────────────────────────────
    const offersNormalized = normalizeAcceptedOffers(raw.offers, raw.descByKey);
    const historyNormalized = normalizeTradeHistoryOffers(historyTrades, raw.descByKey);

    // GetTradeHistory's tradeid is NOT the same as an offer's tradeofferid — it
    // corresponds to the `tradeid` field on the offer. Dedup by that field so the
    // same trade doesn't appear twice (once from GetTradeOffers and once from
    // GetTradeHistory). GetTradeOffers data takes precedence (carries time_updated
    // as acceptedAt; history only has time_init).
    const offerTradeIds = new Set(
      raw.offers
        .map((o) => (o.tradeid != null ? String(o.tradeid) : ''))
        .filter(Boolean)
    );
    const allOffers = [
      ...offersNormalized,
      ...historyNormalized.filter((h) => !offerTradeIds.has(h.tradeid)),
    ];

    dbg(
      '[skinroi] merged offers:', allOffers.length,
      '(offers:', offersNormalized.length,
      'history:', historyNormalized.length,
      'descs:', raw.descByKey.size, ')'
    );
    if (acceptedCount > offersNormalized.length) {
      const droppedOffers = raw.offers.filter(
        (o) => Number(o.trade_offer_state) === 3 &&
          !offersNormalized.some((n) => n.tradeofferid === String(o.tradeofferid))
      );
      // Separate "no CS2 items at all" (correct) from "CS2 items with missing desc" (bug).
      const noCS2 = droppedOffers.filter((o) => {
        const items = [...(o.items_to_receive || []), ...(o.items_to_give || [])];
        return !items.some((it) => it.appid == null || String(it.appid) === '730');
      });
      const missingDesc = droppedOffers.length - noCS2.length;
      dbg(
        '[skinroi] dropped:', droppedOffers.length,
        '— non-CS2 offers (correct):', noCS2.length,
        '— CS2 offers with missing descriptions (bug):', missingDesc
      );
      if (missingDesc > 0) {
        dbg('[skinroi] CS2 offers with missing desc, ids:',
          droppedOffers.filter((o) => {
            const items = [...(o.items_to_receive || []), ...(o.items_to_give || [])];
            return items.some((it) => it.appid == null || String(it.appid) === '730');
          }).map((o) => String(o.tradeofferid))
        );
      }
    }

    // ── CSFloat inspect enrichment ────────────────────────────────────────────
    if (allOffers.length > 0) {
      try {
        const inspectCache = await getInspectCache();
        await enrichOffersWithInspect({
          offers: allOffers,
          descByKey: raw.descByKey,
          ownerSteamId: cookieSteamId,
          cache: inspectCache,
          since: (await getPairing()).pairedAt,
        });
        await saveInspectCache(inspectCache);
      } catch (err) {
        console.debug('[skinroi] inspect enrichment failed', err?.message || err);
      }
    }

    // ── Push to backend ───────────────────────────────────────────────────────
    let result;
    try {
      result = await pushOffers({ offers: allOffers });
    } catch (err) {
      await safeLogError(`Push: ${err.message || err}`);
      return { skipped: 'push_failed' };
    }

    if (typeof result.snipesFeeder === 'boolean') await saveSnipesFeeder(result.snipesFeeder);

    const accepted = result.accepted || 0;
    const historical = result.historical || 0;
    dbg('[skinroi] backend: accepted:', accepted, 'historical:', historical);
    if (accepted > 0) {
      await pushActivity({ kind: 'push', accepted, total: allOffers.length, items: result.newItems || [] });
      await addRecentTrades(result.newItems);
    } else if (historical > 0) {
      await pushActivity({
        kind: 'info',
        message: `Recorded ${historical} historical trade${historical === 1 ? '' : 's'} (before pairing — not added to Handle Items)`,
      });
    } else if (manual) {
      await pushActivity({ kind: 'info', message: 'No new trades detected' });
    }
    return { pushed: allOffers.length, ...result };
  } catch (err) {
    await safeLogError(`Unexpected: ${err.message || err}`);
    return { skipped: 'unexpected', error: String(err) };
  } finally {
    pollInFlight = false;
  }
}
