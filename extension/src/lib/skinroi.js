// HTTP client for the SkinROI backend. All calls go through here so retries,
// auth, and error handling are consistent.

import { EXT_VERSION } from './config.js';
import { getPairing } from './storage.js';

async function request(path, { method = 'GET', body = null, auth = false } = {}) {
  const { baseUrl, secret } = await getPairing();
  const headers = { 'Content-Type': 'application/json' };
  if (auth) {
    if (!secret) throw new Error('not paired');
    headers.Authorization = `Bearer ${secret}`;
  }
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const text = await res.text();
  let data = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      // Vercel answers a crashed function with a plain text page ("A server
      // error has occurred ..."). Say that instead of a JSON parse error.
      const snippet = text.replace(/\s+/g, ' ').trim().slice(0, 80);
      throw new Error(`SkinROI server error (HTTP ${res.status}): ${snippet}`);
    }
  }
  if (!res.ok) {
    // Historically we wiped local pairing on any 401 to force re-pair.
    // That was too aggressive — a single transient 401 (routing hiccup,
    // Redis eventual consistency, etc.) would silently disconnect the
    // extension. Just surface the error and let the user disconnect
    // manually if the secret is genuinely revoked.
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  return data;
}

export async function claimCode(code) {
  return request('/api/extension/claim', {
    method: 'POST',
    body: { code, extVersion: EXT_VERSION },
  });
}

// Disconnect: the secret stops working on the server too, so a copy of it is
// worth nothing.
export async function revokePairing() {
  return request('/api/extension/pair', { method: 'DELETE', auth: true });
}

// Push a batch of normalized trade offers to the backend. The backend applies
// the pairedAt cutoff server-side: trades accepted before pairing are silently
// recorded in processedTradeIds without surfacing in Handle Items.
export async function pushOffers({ offers }) {
  const payload = Array.isArray(offers) ? offers : [];
  return request('/api/extension/trades', {
    method: 'POST',
    auth: true,
    body: { offers: payload, extVersion: EXT_VERSION },
  });
}

// Push raw CSFloat listings for the Snipes tab. The backend normalizes and
// prices them; the extension only forwards what CSFloat returned.
export async function pushSnipeListings(listings) {
  return request('/api/snipes', {
    method: 'POST',
    auth: true,
    body: { market: 'csfloat', listings, extVersion: EXT_VERSION },
  });
}

// The user's Steam inventory (slimmed ctx 2 pages, { pages, complete }) for
// Import / Update inventory on the site, since Steam rate limits the server.
export async function pushInventory(inventory) {
  return request('/api/extension/trades', {
    method: 'POST',
    auth: true,
    body: { inventory, extVersion: EXT_VERSION },
  });
}

// Cheapest CSFloat listings of the items the backend asked about after a
// pushSnipeListings: [{ name, rows: raw /api/v1/listings rows }].
export async function pushCsfloatLowest(lowest) {
  return request('/api/snipes', {
    method: 'POST',
    auth: true,
    body: { market: 'csfloat', lowest, extVersion: EXT_VERSION },
  });
}

// Owned item names + stored sell prices (with their age), so the worker can
// refresh only what is due.
export async function getSellPriceState() {
  return request('/api/items?sellPrices=1', { auth: true });
}

// Push freshly fetched CSFloat sell prices for Home.
export async function pushSellPrices({ results, status }) {
  return request('/api/items?sellPrices=1', {
    method: 'POST',
    auth: true,
    body: { results, status, extVersion: EXT_VERSION },
  });
}

// What became of the popup's recent trade items: waiting in Trades, added
// (cost, value), sold (profit) or skipped. keys: [{ type, assetid, name,
// detectedAt }]. Read-only on the server.
export async function getTradeStatus(keys) {
  return request('/api/extension/trades', {
    method: 'POST',
    auth: true,
    body: { status: keys, extVersion: EXT_VERSION },
  });
}
