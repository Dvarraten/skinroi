// Steam integration — reads the user's session cookie, extracts a WebAPI
// access token from the logged-in Steam session, and fetches accepted
// trades via IEconService/GetTradeOffers and IEconService/GetTradeHistory.
//
// Both APIs work with the session-derived loyalty token. GetTradeHistory
// provides older trades that may have fallen outside GetTradeOffers' window,
// and returns new_assetid (the item's assetid in the recipient's inventory
// after the trade), which is the correct assetid for inspect links on
// incoming items. Results from both are merged by tradeofferid in background.js.

import {
  STEAM_HOME,
  STEAM_POINTS_CONFIG,
  STEAM_STORE_POINTS_CONFIG,
  STEAM_GET_TRADE_OFFERS,
  STEAM_GET_TRADE_HISTORY,
  STEAM_GET_ASSET_CLASS_INFO,
  STEAM_GET_TRADE_STATUS,
  STEAM_OFFER_STATE_ACCEPTED,
  CS2_APP_ID,
} from './config.js';

// A damaged cookie counts as signed out; an error here would leave the check
// hanging until the browser restarts.
function decodeCookie(value) {
  try { return decodeURIComponent(value); } catch { return ''; }
}

// Read the Steam ID out of the steamLoginSecure cookie. Format: "{id}||{jwt}".
// Returns null if the user isn't logged into Steam in this browser.
export async function getSteamIdFromCookie() {
  return new Promise((resolve) => {
    chrome.cookies.get(
      { url: 'https://steamcommunity.com', name: 'steamLoginSecure' },
      (cookie) => {
        if (!cookie || !cookie.value) return resolve(null);
        const [steamId] = decodeCookie(cookie.value).split('||');
        if (!/^\d{17}$/.test(steamId || '')) return resolve(null);
        resolve(steamId);
      }
    );
  });
}

// Retry a fetch on network errors (TypeError: Failed to fetch). Chrome MV3
// service workers can be killed mid-request, and steamcommunity.com blips
// briefly — both throw as generic network errors. Two quick retries with
// short backoff eliminate the vast majority of transient failures.
async function fetchWithRetry(url, init, attempts = 3, baseDelayMs = 400) {
  let lastErr;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await fetch(url, init);
    } catch (err) {
      lastErr = err;
      if (attempt < attempts) {
        const delay = baseDelayMs * attempt;
        await new Promise((r) => setTimeout(r, delay));
      }
    }
  }
  throw lastErr || new Error('fetch failed');
}

// Fetch a WebAPI access token that grants access to IEconService (trade
// offers, trade history) for the logged-in user. Steam has moved this token
// around before, so several sources are tried in order:
//   1. steamcommunity.com/pointssummary/ajaxgetasyncconfig → data.webapi_token
//   2. the same endpoint on store.steampowered.com
//   3. data-loyalty_webapi_token in the /my/home/ HTML
//   4. the access token inside the steamLoginSecure cookie ("{id}||{jwt}"),
//      used while its exp is in the future
// When all fail, the error lists what each source answered, so the popup's
// problem list says why instead of a bare "sign in to Steam".
export async function fetchSessionAccessToken() {
  const notes = [];

  for (const [label, url] of [
    ['community', STEAM_POINTS_CONFIG],
    ['store', STEAM_STORE_POINTS_CONFIG],
  ]) {
    try {
      const res = await fetchWithRetry(url, { credentials: 'include', redirect: 'follow' });
      if (!res.ok) {
        notes.push(`${label} HTTP ${res.status}`);
        continue;
      }
      const text = await res.text();
      let json = null;
      try { json = JSON.parse(text); } catch { /* login page or HTML */ }
      const token =
        (json?.data && (json.data.webapi_token || json.data.access_token)) ||
        json?.webapi_token ||
        null;
      if (token && typeof token === 'string') return token.trim();
      notes.push(json ? `${label} success=${json.success ?? '?'}` : `${label} not JSON`);
    } catch (err) {
      notes.push(`${label} ${err?.message || err}`);
    }
  }

  let signedOut = false;
  try {
    const home = await fetchWithRetry(STEAM_HOME, { credentials: 'include', redirect: 'follow' });
    if (home.ok) {
      const html = await home.text();
      const m =
        html.match(/data-loyalty_webapi_token\s*=\s*&quot;([^&]+)&quot;/i) ||
        html.match(/data-loyalty_webapi_token\s*=\s*"([^"]+)"/i) ||
        html.match(/&quot;webapi_token&quot;\s*:\s*&quot;([^&]+)&quot;/i) ||
        html.match(/"webapi_token"\s*:\s*"([^"]+)"/i);
      if (m) return m[1].replace(/&quot;/g, '').trim();
      // The steamLoginSecure cookie can outlive the Steam session: Steam then
      // sends /my/home/ to the login page.
      signedOut = /\/login\b/.test(home.url || '') || /g_steamID\s*=\s*false/.test(html);
      notes.push(signedOut ? 'home: signed out' : 'home: no token');
    } else {
      notes.push(`home HTTP ${home.status}`);
    }
  } catch (err) {
    notes.push(`home ${err?.message || err}`);
  }

  const cookieToken = await getCookieAccessToken();
  if (cookieToken.token) return cookieToken.token;
  notes.push(`cookie: ${cookieToken.why}`);

  throw new Error(
    `${signedOut ? 'Steam session expired — sign in to Steam again' : 'Could not read Steam WebAPI token'} (${notes.join('; ')})`
  );
}

// The JWT after "||" in steamLoginSecure is a Steam access token. Returns
// { token } while it hasn't expired, else { why }.
async function getCookieAccessToken() {
  const cookie = await new Promise((resolve) => {
    chrome.cookies.get({ url: 'https://steamcommunity.com', name: 'steamLoginSecure' }, resolve);
  });
  if (!cookie?.value) return { why: 'missing' };
  const jwt = decodeCookie(cookie.value).split('||')[1] || '';
  const part = jwt.split('.')[1];
  if (!part) return { why: 'no token' };
  try {
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)));
    const exp = Number(payload?.exp) || 0;
    if (exp && exp * 1000 < Date.now() + 60 * 1000) return { why: 'expired' };
    return { token: jwt };
  } catch {
    return { why: 'unreadable' };
  }
}

// Fetch trade offers, deduped across three filter modes. Each mode returns
// a different slice of the user's offers; merging them covers all state 3
// (Accepted) trades. Descriptions come back in `response.descriptions`.
export async function fetchAcceptedTradeOffers(token, { maxPagesPerMode = 30 } = {}) {
  const descByKey = new Map();
  const offersById = new Map();

  const futureCutoff = Math.floor(Date.now() / 1000) + 365 * 24 * 3600;
  const modes = [
    { active_only: 'false', historical_only: 'false', time_historical_cutoff: '0' },
    { active_only: 'false', historical_only: 'true', time_historical_cutoff: '0' },
    { active_only: 'true', historical_only: 'false', time_historical_cutoff: String(futureCutoff) },
  ];

  for (const mode of modes) {
    let cursor = 0;
    let pages = 0;
    for (;;) {
      if (pages >= maxPagesPerMode) break;
      const params = new URLSearchParams({
        access_token: token,
        get_sent_offers: 'true',
        get_received_offers: 'true',
        get_descriptions: 'true',
        language: 'english',
        ...mode,
        cursor: String(cursor),
      });
      const url = `${STEAM_GET_TRADE_OFFERS}?${params}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`GetTradeOffers HTTP ${res.status}`);
      const json = await res.json();
      const resp = json.response || {};

      for (const d of resp.descriptions || []) {
        const classid = d.classid != null ? String(d.classid) : '';
        if (!classid) continue;
        const instanceid = d.instanceid != null ? String(d.instanceid) : '0';
        const key = `${classid}_${instanceid}`;
        if (!descByKey.has(key)) descByKey.set(key, d);
      }

      for (const list of [resp.trade_offers_sent, resp.trade_offers_received]) {
        if (!Array.isArray(list)) continue;
        for (const o of list) {
          const id = o?.tradeofferid != null ? String(o.tradeofferid) : '';
          if (!id) continue;
          if (!offersById.has(id)) offersById.set(id, o);
        }
      }

      const next = Number(resp.next_cursor);
      pages += 1;
      if (!Number.isFinite(next) || next <= 0) break;
      cursor = next;
    }
  }

  return { offers: [...offersById.values()], descByKey };
}

// Fallback description source: fetch the user's inventory (ctx 2 + ctx 16)
// and index descriptions by classid_instanceid. Trade offers don't always
// include descriptions, but items INCOMING land in the user's inventory —
// in ctx 16 during 7-day hold, ctx 2 once tradeable — so we can look them
// up here. Outgoing items were in the inventory before they left; caching
// this map across syncs covers them.
//
// Also returns the pages, slimmed (slimInventoryPage), as `inventory`
// ({ pages, complete, protected }, null when Steam refused): SkinROI's server is
// mostly rate limited by Steam, so Import / Update inventory use this copy.
// `protected` is ctx 16, the items on trade hold, which only the owner's own
// browser can read. It costs no extra request: both are read here anyway.
export async function fetchInventoryDescriptions(steamId) {
  const out = new Map();
  let inventory = null;
  const held = [];
  let heldComplete = false;
  for (const ctx of [2, 16]) {
    const pages = [];
    let complete = false;
    try {
      let start = '';
      for (let page = 0; page < 6; page++) {
        const url =
          `https://steamcommunity.com/inventory/${steamId}/${CS2_APP_ID}/${ctx}/?l=english&count=2000` +
          (start ? `&start_assetid=${encodeURIComponent(start)}` : '');
        const res = await fetch(url, { credentials: 'include' });
        if (!res.ok) break;
        const body = await res.json();
        for (const d of body.descriptions || []) {
          const classid = d.classid != null ? String(d.classid) : '';
          if (!classid) continue;
          const instanceid = d.instanceid != null ? String(d.instanceid) : '0';
          const key = `${classid}_${instanceid}`;
          if (!out.has(key)) out.set(key, d);
        }
        (ctx === 2 ? pages : held).push(slimInventoryPage(body));
        if (!body.more_items || !body.last_assetid) { complete = true; break; }
        start = String(body.last_assetid);
      }
    } catch {
      // move on to next ctx on failure
    }
    if (ctx === 16) heldComplete = complete;
    // The server reads at most 3 pages; more means "not the whole inventory".
    if (ctx === 2 && pages.length) inventory = { pages: pages.slice(0, 3), complete: complete && pages.length <= 3 };
  }
  // Only a whole read, so a refused one doesn't empty the list on the site, and
  // not when it would take the push over Vercel's 4.5 MB.
  if (inventory && heldComplete && JSON.stringify({ ...inventory, protected: held }).length < 4_000_000) {
    inventory.protected = held.slice(0, 3);
  }
  return { descByKey: out, inventory };
}

// Only what the server's normalizeInventory reads, so the push stays small:
// asset ids, the descriptions' name / icon / flags plus sticker and charm
// lines, and float + paint seed + inspect data (the one in hex, which says where
// the stickers sit) per asset.
export function slimInventoryPage(body) {
  const keepLine = (d) => typeof d?.value === 'string' && /sticker_info|keychain_info/.test(d.value);
  return {
    total_inventory_count: body?.total_inventory_count ?? null,
    assets: (body?.assets || []).map((a) => ({
      assetid: String(a.assetid), classid: String(a.classid), instanceid: String(a.instanceid ?? '0'),
    })),
    descriptions: (body?.descriptions || []).map((d) => ({
      classid: String(d.classid),
      instanceid: String(d.instanceid ?? '0'),
      market_hash_name: d.market_hash_name,
      icon_url: d.icon_url,
      marketable: d.marketable,
      tradable: d.tradable,
      type: d.type,
      descriptions: (d.descriptions || []).filter(keepLine).map((l) => ({ value: l.value })),
    })),
    asset_properties: (body?.asset_properties || []).map((e) => ({
      assetid: String(e.assetid),
      asset_properties: (e.asset_properties || [])
        .filter((p) => p.propertyid === 1 || p.propertyid === 2 || /^[0-9A-F]{24,1200}$/i.test(p.string_value || '')),
    })),
  };
}

// A received item gets a new asset id, but a trade offer names it by the sender's.
// Steam's trade history has both, so this gives { id in our inventory: sender's id }
// for the copies in `inventory`. The server uses it to tell which copy (float,
// pattern, stickers) a trade brought in.
export function tradedFromIds(inventory, historyTrades) {
  const ours = new Set([...(inventory?.pages || []), ...(inventory?.protected || [])].flatMap((p) => p.assets.map((a) => a.assetid)));
  const out = {};
  for (const t of historyTrades || []) {
    for (const it of Array.isArray(t?.assets_received) ? t.assets_received : []) {
      if (it?.assetid == null || it.new_assetid == null) continue;
      if (it.appid != null && String(it.appid) !== String(CS2_APP_ID)) continue;
      const id = String(it.new_assetid);
      if (ours.has(id) && id !== String(it.assetid)) out[id] = String(it.assetid);
    }
  }
  return out;
}

// Cheap fingerprint of an inventory's asset ids (order-independent), so the
// extension only pushes it again when something came or went, or more of the
// senders' ids became known.
export function inventoryFingerprint(inventory) {
  const ids = [...(inventory?.pages || []), ...(inventory?.protected || [])].flatMap((p) => p.assets.map((a) => a.assetid)).sort();
  let h = 5381;
  for (const ch of ids.join(',')) h = ((h * 33) ^ ch.charCodeAt(0)) >>> 0;
  return `${ids.length}:${h.toString(36)}:${Object.keys(inventory?.tradedFrom || {}).length}`;
}

// Fetch the user's complete trade history via IEconService/GetTradeHistory/v1/.
// Paginates from newest to oldest using (start_after_tradeid, start_after_time)
// cursors until Steam signals no more pages or we hit maxPages.
//
// Returns { trades: [...rawSteamHistoryTrades], descByKey: Map }.
// Callers merge the returned descByKey into the shared descByKey map before
// normalizing, so history descriptions are available alongside offer ones.
export async function fetchTradeHistory(token, { maxPages = 50 } = {}) {
  const descByKey = new Map();
  const trades = [];
  const seenTradeIds = new Set();

  let startAfterTradeId = null;
  let startAfterTime = null;

  for (let page = 0; page < maxPages; page++) {
    const params = new URLSearchParams({
      access_token: token,
      max_trades: '500',
      get_descriptions: 'true',
      language: 'english',
    });
    if (startAfterTradeId) params.set('start_after_tradeid', startAfterTradeId);
    if (startAfterTime != null) params.set('start_after_time', String(startAfterTime));

    const url = `${STEAM_GET_TRADE_HISTORY}?${params}`;
    let res;
    try {
      res = await fetch(url);
    } catch {
      break;
    }
    if (!res.ok) {
      console.debug('[skinroi] GetTradeHistory HTTP', res.status, '— stopping pagination');
      break;
    }

    let json;
    try {
      json = await res.json();
    } catch {
      break;
    }

    const resp = json?.response ?? {};

    for (const d of resp.descriptions || []) {
      const classid = d.classid != null ? String(d.classid) : '';
      if (!classid) continue;
      const instanceid = d.instanceid != null ? String(d.instanceid) : '0';
      const key = `${classid}_${instanceid}`;
      if (!descByKey.has(key)) descByKey.set(key, d);
    }

    const pageTrades = Array.isArray(resp.trades) ? resp.trades : [];
    let lastTrade = null;
    for (const t of pageTrades) {
      const tradeid = t?.tradeid != null ? String(t.tradeid) : '';
      if (!tradeid || seenTradeIds.has(tradeid)) continue;
      seenTradeIds.add(tradeid);
      trades.push(t);
      lastTrade = t;
    }

    if (!resp.more || pageTrades.length === 0 || !lastTrade) break;

    startAfterTradeId = String(lastTrade.tradeid);
    startAfterTime = Number(lastTrade.time_init) || null;
  }

  return { trades, descByKey };
}

// Fallback description resolver: calls ISteamEconomy/GetAssetClassInfo for
// classid/instanceid pairs that weren't returned by GetTradeOffers or
// GetTradeHistory descriptions. This covers items that have left the user's
// inventory (e.g. sold via YouPin) and whose classid Steam omitted from the
// offer description list. No auth required — public endpoint.
export async function resolveUnknownClassIds(missingKeys, descByKey) {
  if (missingKeys.length === 0) return;
  // Batch into groups of 100 (Steam limit per call).
  const BATCH = 100;
  for (let i = 0; i < missingKeys.length; i += BATCH) {
    const batch = missingKeys.slice(i, i + BATCH);
    const params = new URLSearchParams({ appid: String(CS2_APP_ID), language: 'english', class_count: String(batch.length) });
    batch.forEach(({ classid, instanceid }, idx) => {
      params.set(`classid${idx}`, classid);
      params.set(`instanceid${idx}`, instanceid || '0');
    });
    let res;
    try {
      res = await fetch(`${STEAM_GET_ASSET_CLASS_INFO}?${params}`);
    } catch {
      continue;
    }
    if (!res.ok) continue;
    let json;
    try {
      json = await res.json();
    } catch {
      continue;
    }
    const result = json?.result ?? {};
    for (const [, d] of Object.entries(result)) {
      if (!d || typeof d !== 'object') continue;
      const classid = d.classid != null ? String(d.classid) : '';
      if (!classid) continue;
      const instanceid = d.instanceid != null ? String(d.instanceid) : '0';
      const key = `${classid}_${instanceid}`;
      if (!descByKey.has(key)) descByKey.set(key, d);
    }
  }
}

// Collect all classid/instanceid pairs from accepted offers that are missing
// from descByKey. Returns [{classid, instanceid}] for resolveUnknownClassIds.
export function collectMissingClassIds(rawOffers, descByKey) {
  const missing = [];
  const seen = new Set();
  for (const raw of rawOffers || []) {
    if (!raw || Number(raw.trade_offer_state) !== STEAM_OFFER_STATE_ACCEPTED) continue;
    for (const list of [raw.items_to_receive, raw.items_to_give]) {
      if (!Array.isArray(list)) continue;
      for (const it of list) {
        if (!it) continue;
        const appidRaw = it.appid;
        if (appidRaw != null && String(appidRaw) !== String(CS2_APP_ID)) continue;
        const classid = it.classid != null ? String(it.classid) : '';
        if (!classid) continue;
        const instanceid = it.instanceid != null ? String(it.instanceid) : '0';
        const key = `${classid}_${instanceid}`;
        if (!descByKey.has(key) && !seen.has(key)) {
          seen.add(key);
          missing.push({ classid, instanceid });
        }
      }
    }
  }
  return missing;
}

// For accepted offers that have a `tradeid` but whose CS2 items are still
// missing from descByKey, return the list of tradeids. GetTradeStatus can
// then be called to retrieve descriptions for those specific trades.
export function collectTradeIdsMissingDescriptions(rawOffers, descByKey) {
  const tradeids = [];
  for (const raw of rawOffers || []) {
    if (!raw || Number(raw.trade_offer_state) !== STEAM_OFFER_STATE_ACCEPTED) continue;
    const tradeid = raw.tradeid != null ? String(raw.tradeid) : '';
    if (!tradeid) continue;
    const allItems = [...(raw.items_to_receive || []), ...(raw.items_to_give || [])];
    const hasCS2 = allItems.some(
      (it) => it && (it.appid == null || String(it.appid) === String(CS2_APP_ID))
    );
    if (!hasCS2) continue;
    const missingAny = allItems.some((it) => {
      if (!it) return false;
      if (it.appid != null && String(it.appid) !== String(CS2_APP_ID)) return false;
      const classid = it.classid != null ? String(it.classid) : '';
      if (!classid) return false;
      const instanceid = it.instanceid != null ? String(it.instanceid) : '0';
      return !descByKey.has(`${classid}_${instanceid}`);
    });
    if (missingAny) tradeids.push(tradeid);
  }
  return tradeids;
}

// Call IEconService/GetTradeStatus for each tradeid (up to `max` per poll)
// and populate descByKey with any descriptions returned. Returns the count of
// new entries added. Silent on per-trade errors — a failure on one tradeid
// must not abort the rest.
export async function resolveDescriptionsViaTradeStatus(token, tradeids, descByKey, { max = 40 } = {}) {
  let added = 0;
  const limit = Math.min(tradeids.length, max);
  for (let i = 0; i < limit; i++) {
    const tradeid = tradeids[i];
    try {
      const params = new URLSearchParams({
        access_token: token,
        tradeid,
        get_descriptions: 'true',
        language: 'english',
      });
      const res = await fetchWithRetry(`${STEAM_GET_TRADE_STATUS}?${params}`);
      if (!res.ok) continue;
      const json = await res.json();
      for (const d of json?.response?.descriptions || []) {
        const classid = d.classid != null ? String(d.classid) : '';
        if (!classid) continue;
        const instanceid = d.instanceid != null ? String(d.instanceid) : '0';
        const key = `${classid}_${instanceid}`;
        if (!descByKey.has(key)) {
          descByKey.set(key, d);
          added++;
        }
      }
    } catch {
      // skip this tradeid silently
    }
  }
  return added;
}

// Turn Steam's raw offer objects into the shape we push to the backend:
//   { tradeofferid, acceptedAt, items: [{ type, assetid, marketHashName, iconUrl }] }
//
// No time filter — the backend compares acceptedAt against the user's pairedAt
// and handles the historical-vs-new split. We send everything; the server
// dedupes via processedTradeIds and only adds items to pending for trades
// accepted on or after pairing.
export function normalizeAcceptedOffers(rawOffers, descByKey) {
  const seenOfferIds = new Set();
  const out = [];

  for (const raw of rawOffers || []) {
    if (!raw || typeof raw !== 'object') continue;
    if (Number(raw.trade_offer_state) !== STEAM_OFFER_STATE_ACCEPTED) continue;

    const tradeofferid = raw.tradeofferid != null ? String(raw.tradeofferid).trim() : '';
    if (!tradeofferid) continue;
    if (seenOfferIds.has(tradeofferid)) continue;
    seenOfferIds.add(tradeofferid);

    const createdSec = Number(raw.time_created) || 0;
    const updatedSec = Number(raw.time_updated) || createdSec;
    const acceptedAt =
      updatedSec > 0 ? new Date(updatedSec * 1000).toISOString() : new Date().toISOString();

    const tradeid = raw.tradeid != null ? String(raw.tradeid) : '';
    const items = [];
    collectItems(raw.items_to_receive, 'incoming', descByKey, items);
    collectItems(raw.items_to_give, 'outgoing', descByKey, items);

    if (items.length === 0) continue;
    out.push({ tradeofferid, tradeid, acceptedAt, items });
  }

  return out;
}

// Turn Steam's raw GetTradeHistory trade objects into the same
// { tradeofferid, acceptedAt, items[] } shape as normalizeAcceptedOffers.
//
// GetTradeHistory uses `tradeid` (the unique trade identifier — corresponds to
// the `tradeid` field on an accepted offer, not the `tradeofferid`) and
// `time_init` (when initiated). For incoming items we use `new_assetid` — the assetid the
// item has in our inventory after the trade, which is what inspect links
// and the backend need. For outgoing items we use the original `assetid`
// (which was in our inventory before the trade).
export function normalizeTradeHistoryOffers(rawTrades, descByKey) {
  const seenTradeIds = new Set();
  const out = [];

  for (const t of rawTrades || []) {
    if (!t || typeof t !== 'object') continue;
    if (Number(t.status) !== STEAM_OFFER_STATE_ACCEPTED) continue;

    const tradeofferid = t.tradeid != null ? String(t.tradeid).trim() : '';
    if (!tradeofferid || seenTradeIds.has(tradeofferid)) continue;
    seenTradeIds.add(tradeofferid);

    const timeInit = Number(t.time_init) || 0;
    const acceptedAt =
      timeInit > 0 ? new Date(timeInit * 1000).toISOString() : new Date().toISOString();

    const items = [];
    collectTradeHistoryItems(t.assets_received, 'incoming', descByKey, items);
    collectTradeHistoryItems(t.assets_given, 'outgoing', descByKey, items);

    if (items.length === 0) continue;
    out.push({ tradeofferid, tradeid: tradeofferid, acceptedAt, items });
  }

  return out;
}

function collectItems(rawItems, type, descByKey, sink) {
  if (!Array.isArray(rawItems)) return;
  for (const it of rawItems) {
    if (!it || typeof it !== 'object') continue;
    const appidRaw = it.appid;
    if (appidRaw != null && String(appidRaw) !== String(CS2_APP_ID)) continue;

    const classid = it.classid != null ? String(it.classid) : '';
    if (!classid) continue;
    const instanceid = it.instanceid != null ? String(it.instanceid) : '0';
    const desc = descByKey.get(`${classid}_${instanceid}`);
    const marketHashName = (desc?.market_hash_name || desc?.name || '').trim();

    const assetid = it.assetid != null ? String(it.assetid) : '';
    if (!assetid) continue;
    // Drop items we can't name yet. Steam's inventory endpoint sometimes
    // takes a few minutes to propagate a just-received item's description,
    // especially for unique-classid items like Souvenir skins. The 5-min
    // background poll retries automatically; users can add anything the
    // extension permanently missed via the manual Add form.
    if (!marketHashName) continue;

    sink.push({
      type,
      assetid,
      classid,
      instanceid,
      marketHashName,
      iconUrl: desc?.icon_url ? String(desc.icon_url) : '',
    });
  }
}

// Like collectItems but for GetTradeHistory asset lists, where incoming items
// carry new_assetid (the assetid the item has in the recipient's inventory
// after the trade). Using new_assetid for incoming items ensures inspect links
// and the inspect cache key match what's actually in our inventory.
function collectTradeHistoryItems(rawItems, type, descByKey, sink) {
  if (!Array.isArray(rawItems)) return;
  for (const it of rawItems) {
    if (!it || typeof it !== 'object') continue;
    const appidRaw = it.appid;
    if (appidRaw != null && String(appidRaw) !== String(CS2_APP_ID)) continue;

    const classid = it.classid != null ? String(it.classid) : '';
    if (!classid) continue;
    const instanceid = it.instanceid != null ? String(it.instanceid) : '0';
    const desc = descByKey.get(`${classid}_${instanceid}`);
    const marketHashName = (desc?.market_hash_name || desc?.name || '').trim();

    // Incoming: use new_assetid (item is now in our inventory under this id).
    // Outgoing: use assetid (was in our inventory before the trade).
    const rawAssetid =
      type === 'incoming' && it.new_assetid != null
        ? it.new_assetid
        : it.assetid;
    const assetid = rawAssetid != null ? String(rawAssetid) : '';
    if (!assetid) continue;
    if (!marketHashName) continue;

    sink.push({
      type,
      assetid,
      classid,
      instanceid,
      marketHashName,
      iconUrl: desc?.icon_url ? String(desc.icon_url) : '',
    });
  }
}
