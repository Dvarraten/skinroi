// DMarket — CS2 offers from the marketplace API. Prices are USD cents.
//
// The old /exchange/v1/market/items endpoint now answers 410 Gone and points
// to /marketplace-api/v2/offers. That endpoint isn't in DMarket's public docs
// yet, so the parser below accepts the field layouts seen in the wild
// (flat offer objects, or fields nested under `attributes`). If DMarket
// answers but nothing parses, the error lists the keys we got back so the
// shape can be fixed quickly.
//
// The endpoint needs DMARKET_PUBLIC_KEY + DMARKET_SECRET_KEY (Trading API
// keys from the DMarket account settings); requests are Ed25519-signed with
// the "dmar ed25519" scheme. Keys are checked up front and a 401 says what
// was sent, so a bad key setup shows up in the Snipes header.

import crypto from 'node:crypto';
import { fetchJson, normalizePhase, toMillis, toNumber } from './normalize.js';

const API = 'https://api.dmarket.com';
const OFFERS_PATH = '/marketplace-api/v2/offers';
const CS2_GAME_ID = 'a8db';
// PKCS#8 DER prefix for a raw 32-byte Ed25519 seed.
const ED25519_PKCS8_PREFIX = Buffer.from('302e020100300506032b657004220420', 'hex');

export async function fetchDmarketListings({ minPriceCents }) {
  const keys = readKeys();
  const base = { gameId: CS2_GAME_ID, limit: '100', currency: 'USD' };
  // Newest first when DMarket accepts the sort; some API versions reject
  // unknown params with 400, so fall back to the default order.
  let json;
  try {
    try {
      json = await get(keys, { ...base, orderBy: 'createdAt', orderDir: 'desc' });
    } catch (e) {
      if (e.status !== 400) throw e;
      json = await get(keys, base);
    }
  } catch (e) {
    if (e.status === 401 || e.status === 403) e.message += ` (${describeKeys(keys)})`;
    throw e;
  }

  const rows = json?.offers || json?.objects || json?.items || (Array.isArray(json?.data) ? json.data : []);
  const listings = rows.map(toListing).filter(Boolean);
  if (rows.length && !listings.length) {
    throw new Error(`DMarket answered but no offer could be read. Keys: ${describe(json, rows[0])}`);
  }
  if (!rows.length && json && typeof json === 'object' && !Array.isArray(json) && !('offers' in json)) {
    throw new Error(`DMarket answered without an offers list. Keys: ${describe(json)}`);
  }
  return listings.filter((l) => l.priceUsd * 100 >= minPriceCents);
}

async function get(keys, params) {
  const path = `${OFFERS_PATH}?${new URLSearchParams(params)}`;
  return fetchJson(API + path, { headers: signHeaders(keys, 'GET', path) });
}

// Reads and checks the key pair. Returns null when neither key is set; throws
// a readable error when they are set but can't be right.
function readKeys() {
  const clean = (v) => (v || '').trim().replace(/^["']|["']$/g, '').trim().toLowerCase();
  const pub = clean(process.env.DMARKET_PUBLIC_KEY);
  const secret = clean(process.env.DMARKET_SECRET_KEY);
  if (!pub && !secret) return null;
  if (!pub) throw new Error('DMARKET_SECRET_KEY is set but DMARKET_PUBLIC_KEY is missing');
  if (!secret) throw new Error('DMARKET_PUBLIC_KEY is set but DMARKET_SECRET_KEY is missing');
  if (!/^[0-9a-f]{64}$/.test(pub)) {
    const hint = pub.length === 128 ? ' (are the two keys swapped?)' : /^[0-9a-f]+$/.test(pub) ? '' : ' (not all hex)';
    throw new Error(`DMARKET_PUBLIC_KEY should be 64 hex characters, got ${pub.length}${hint}`);
  }
  if (!/^[0-9a-f]{128}$/.test(secret)) {
    throw new Error(`DMARKET_SECRET_KEY should be 128 hex characters, got ${secret.length}`);
  }
  // DMarket secret keys are hex: 32-byte seed followed by the 32-byte public key.
  const raw = Buffer.from(secret, 'hex');
  const privateKey = crypto.createPrivateKey({
    key: Buffer.concat([ED25519_PKCS8_PREFIX, raw.subarray(0, 32)]),
    format: 'der',
    type: 'pkcs8',
  });
  const derivedPub = crypto.createPublicKey(privateKey).export({ format: 'der', type: 'spki' }).subarray(-32).toString('hex');
  if (derivedPub !== pub) {
    throw new Error('DMARKET_PUBLIC_KEY does not belong to DMARKET_SECRET_KEY (keys from different pairs?)');
  }
  return { pub, privateKey };
}

function describeKeys(keys) {
  if (!keys) return 'no DMarket keys in this deployment: set DMARKET_PUBLIC_KEY and DMARKET_SECRET_KEY for Production and redeploy';
  return `signed with public key ${keys.pub.slice(0, 6)}…${keys.pub.slice(-4)}; the key pair is valid, so DMarket rejected it`;
}

function describe(json, row) {
  const top = Object.keys(json || {}).join(',');
  const inner = row && typeof row === 'object'
    ? ` | offer: ${Object.keys(row).join(',')}${row.attributes ? ` | attributes: ${Object.keys(row.attributes).join(',')}` : ''}`
    : '';
  return `${top}${inner}`;
}

function signHeaders(keys, method, pathWithQuery, body = '') {
  if (!keys) return {};
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const signature = crypto.sign(null, Buffer.from(method + pathWithQuery + body + timestamp), keys.privateKey);
  return {
    'X-Api-Key': keys.pub,
    'X-Sign-Date': timestamp,
    'X-Request-Sign': `dmar ed25519 ${signature.toString('hex')}`,
  };
}

// Price in USD from whichever field this API version uses.
function priceUsd(o, a) {
  const cents = toNumber(o.priceCents ?? a.priceCents ?? o.price?.USD ?? a.price?.USD);
  if (cents) return cents / 100;
  const amount = toNumber(o.price?.amount ?? a.price?.amount);
  return amount || null;
}

function toListing(o) {
  if (!o || typeof o !== 'object') return null;
  const a = o.attributes || {};
  const cs2 = a.cs2 || o.cs2 || o.extra || {};
  const name = a.title || o.title;
  const price = priceUsd(o, a);
  const id = o.offerId || o.id || o.itemId || a.offerId;
  if (!name || !price || !id) return null;

  const unlockAt = toMillis(o.unlockDate || a.unlockDate);
  const tradeLocked =
    o.locked === true ||
    o.tradable === false ||
    toNumber(cs2.tradeLock) > 0 ||
    (unlockAt != null && unlockAt > Date.now());

  return {
    id: `dmarket:${id}`,
    market: 'dmarket',
    listingId: String(id),
    name,
    phase: normalizePhase(cs2.phase || a.phase),
    priceUsd: price,
    float: toNumber(cs2.float ?? cs2.floatValue),
    paintSeed: cs2.paintSeed ?? null,
    stickers: (cs2.stickers || []).map((s) => ({ name: s.name, priceUsd: null })),
    stickerValueUsd: 0,
    tradeLocked,
    image: o.image || a.image || null,
    url: `https://dmarket.com/ingame-items/item-list/csgo-skins?title=${encodeURIComponent(name)}`,
    listedAt: toMillis(o.createdAt || a.createdAt),
    marketInfo: {},
  };
}

// ── DMarket as a sell market ───────────────────────────────────────────────
//
// An item's lowest DMarket ask (and best buy order) from
// POST /marketplace-api/v1/aggregated-prices, up to 100 titles a call, signed
// like the offers call. DMarket doesn't publish the response format; field
// names follow the bots that use it (aggregatedPrices[].title,
// offerBestPrice, offerCount, orderBestPrice, orderCount). Prices are read as
// USD; scan.js checks them against the other markets in case they turn out
// to be cents. Dopplers are left out: the price is per title, not per phase.

const AGG_PATH = '/marketplace-api/v1/aggregated-prices';
// Fresh for 30 min; kept 24 h and still used after that, refreshed (after
// names with no entry) when the 30 s gate is free.
const DMP_FRESH_MS = 30 * 60 * 1000;
const DMP_KEEP_S = 24 * 60 * 60;
const DMP_GAP_S = 30;
const DMP_PAUSE_S = 5 * 60;
const DMP_429_PAUSE_S = 15 * 60;
const dmpKey = (name) => `skinroi:snipes:dmp:${name}`;
const DMP_GATE_KEY = 'skinroi:snipes:dmp:gate';

// Stored as the ref (or { none: 1 }) plus cachedAt; entries from before
// cachedAt existed count as stale.
function fromCache(v) {
  if (!v || v.none) return null;
  const { cachedAt, ...ref } = v;
  return ref;
}

// names → { refs: Map(name → ref | null), warning }. One call at most every
// 30 s for up to 100 names: names with no entry first, then the oldest.
export async function loadDmarketRefs(redis, names, now = Date.now()) {
  const refs = new Map();
  let keys;
  try {
    keys = readKeys();
  } catch {
    return { refs, warning: null };
  }
  if (!keys || !names.length) return { refs, warning: null };

  const cached = await redis.mget(...names.map(dmpKey));
  const missing = [];
  const stale = [];
  names.forEach((name, i) => {
    const v = cached[i];
    if (!v) return missing.push(name);
    refs.set(name, fromCache(v));
    if (!(now - (v.cachedAt || 0) < DMP_FRESH_MS)) stale.push([name, v.cachedAt || 0]);
  });
  stale.sort((a, b) => a[1] - b[1]);
  const due = [...missing, ...stale.map(([n]) => n)].slice(0, 100);
  if (!due.length) return { refs, warning: null };

  const gate = await redis.set(DMP_GATE_KEY, { at: Date.now() }, { nx: true, ex: DMP_GAP_S });
  if (!gate) return { refs, warning: missing.length ? (await redis.get(DMP_GATE_KEY))?.error || null : null };

  try {
    const fetched = await fetchAggregated(keys, due);
    const pipe = redis.pipeline();
    for (const name of due) {
      const ref = fetched.get(name) || null;
      refs.set(name, ref);
      pipe.set(dmpKey(name), { ...(ref || { none: 1 }), cachedAt: now }, { ex: DMP_KEEP_S });
    }
    await pipe.exec();
    return { refs, warning: null };
  } catch (e) {
    const warning = `DMarket prices: ${e.message}`;
    console.warn('[snipes]', warning);
    await redis.set(DMP_GATE_KEY, { at: Date.now(), error: warning }, { ex: e.status === 429 ? DMP_429_PAUSE_S : DMP_PAUSE_S });
    return { refs, warning };
  }
}

// Up to 100 titles, for the public skin pages: name → { priceUsd, count, … }.
export async function fetchDmarketPrices(titles) {
  const keys = readKeys();
  if (!keys) throw new Error('no DMarket keys');
  return fetchAggregated(keys, titles);
}

async function fetchAggregated(keys, titles) {
  const body = JSON.stringify({ filter: { game: CS2_GAME_ID, titles }, limit: String(titles.length) });
  const json = await fetchJson(API + AGG_PATH, {
    method: 'POST',
    headers: { ...signHeaders(keys, 'POST', AGG_PATH, body), 'Content-Type': 'application/json' },
    body,
  }, 15000);
  const rows = json?.aggregatedPrices || json?.AggregatedTitles || json?.items;
  if (!Array.isArray(rows)) throw new Error(`unexpected answer, keys: ${Object.keys(json || {}).join(',')}`);
  const at = Date.now();
  const out = new Map();
  for (const r of rows) {
    const ref = parseAggregated(r, at);
    if (ref) out.set(r.title || r.MarketHashName, ref);
  }
  return out;
}

// One aggregated row → a sell-market ref like the YouPin / Buff163 ones.
export function parseAggregated(r, at = Date.now()) {
  if (!r || typeof r !== 'object') return null;
  const amount = (v) => toNumber(v && typeof v === 'object' ? v.Amount ?? v.amount ?? v.USD : v);
  const ask = amount(r.offerBestPrice ?? r.Offers?.BestPrice);
  if (!ask) return null;
  const bid = amount(r.orderBestPrice ?? r.Orders?.BestPrice);
  return {
    priceUsd: Math.round(ask * 100) / 100,
    askUsd: Math.round(ask * 100) / 100,
    bidUsd: bid ? Math.round(bid * 100) / 100 : null,
    count: toNumber(r.offerCount ?? r.Offers?.Count),
    bidCount: toNumber(r.orderCount ?? r.Orders?.Count),
    updatedAt: at,
  };
}
