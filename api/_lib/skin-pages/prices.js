// Prices for the public skin pages (/skins/…). Only sources that hand out their
// prices for use on other sites may be added here, since anyone can read the
// pages: Skinport's public API (docs.skinport.com, no key) and White.market's
// partner export (api.white.market/docs_partner). Never CSFloat, YouPin,
// Buff163, SteamDT or CSMarketAPI prices.
//
//   GET /api/items?skinPrices=1   every skin's lowest price per market
//   GET /api/items?skinPrices=all every item's, compact, for Import Inventory
//
// Both sources are one file for all items. The answer is kept 6 h by Vercel's
// CDN, which the pages read it through, and in one Redis key that is only read
// when the CDN has none, so crawlers never reach Redis or the markets.
//
//   skinroi:skinprices:2     gzipped { checkedAt, at: { market: ms }, prices }
//   skinroi:skinprices:2:lock  one fetch at a time (60 s TTL)
//   skinroi:skinprices:all:1   the same for every item (cases, stickers and so on),
//                              only fetched when someone opens Import Inventory
//
// prices: { [market name, or name|phase]: { [market]: [cents, listings, link?] } }
import { gunzipSync, gzipSync } from 'node:zlib';
import { sellPriceTarget } from '../../../src/shared/dopplerPhase.js';
import { appBaseUrl } from '../auth.js';
import { getRedis } from '../redis.js';
import { knownMarketNames } from './skins.js';

// The number goes up when the list of names grows, so a saved copy without
// them isn't served.
const KEY = 'skinroi:skinprices:2';
const ALL_KEY = 'skinroi:skinprices:all:1';
const EVERY_NAME = { has: (name) => typeof name === 'string' && name.length > 0 && name.length < 200 };
const FRESH_MS = 6 * 3600_000;
const RETRY_MS = 30 * 60_000; // a market didn't answer
const DROP_MS = 48 * 3600_000; // too old to show
const KEEP_S = 7 * 86400;
const FETCH_TIMEOUT_MS = 15_000;

const cents = (v) => {
  const n = Math.round(parseFloat(v) * 100);
  return n > 0 ? n : null;
};
const count = (v) => Math.max(0, Math.trunc(Number(v)) || 0);

async function get(url, headers = {}) {
  const r = await fetch(url, { headers: { Accept: 'application/json', ...headers }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.text();
}

// Skinport lists Doppler phases one by one: each gets its own entry, and the
// name itself the cheapest of them.
export function readSkinport(rows, known = knownMarketNames()) {
  const out = {};
  for (const row of rows) {
    const name = row?.market_hash_name;
    const price = cents(row?.min_price);
    if (!price || !known.has(name)) continue;
    const listings = count(row.quantity);
    if (row.version) out[`${name}|${row.version}`] = [price, listings];
    const before = out[name];
    out[name] = before ? [Math.min(before[0], price), before[1] + listings] : [price, listings];
  }
  return out;
}

const WHITE_LINK = /^https:\/\/(?:www\.)?white\.market\/[^\s"'<>]*$/;

// White.market's export is documented as one JSON object per line; a plain
// JSON array is read too. A Doppler's phase comes from its paint index.
export function readWhiteMarket(text, known = knownMarketNames()) {
  const body = text.trim();
  const rows = body.startsWith('[') ? JSON.parse(body) : body.split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l));
  const out = {};
  for (const row of rows) {
    const name = row?.market_hash_name;
    const price = cents(row?.price);
    if (!price || !known.has(name)) continue;
    const link = WHITE_LINK.test(row.market_product_link || '') ? row.market_product_link : null;
    const { key } = sellPriceTarget({ itemName: name, paintIndex: Number(row.paint_index) });
    for (const k of new Set([name, key])) {
      if (!out[k] || price < out[k][0]) out[k] = [price, count(row.market_product_count), ...(link ? [link] : [])];
    }
  }
  return out;
}

// `known` limits which names are read: the pages' skins unless given (price-history.js reads all).
export const SOURCES = {
  skinport: async (known) => readSkinport(JSON.parse(await get('https://api.skinport.com/v1/items?app_id=730&currency=USD&tradable=0', { 'Accept-Encoding': 'br' })), known),
  // The export files have their own host (the one White.market's official SDKs use), not api.white.market.
  whitemarket: async (known) => readWhiteMarket(await get('https://export.white.market/v1/prices/730.json'), known),
};
export const MARKETS = Object.keys(SOURCES);

const pack = (data) => gzipSync(JSON.stringify(data)).toString('base64');
const unpack = (text) => {
  try { return JSON.parse(gunzipSync(Buffer.from(text, 'base64')).toString()); } catch { return null; }
};

// Asks every market. One that fails keeps its last prices for up to two days.
async function refresh(before, now, known) {
  const at = {};
  const prices = {};
  await Promise.all(MARKETS.map(async (market) => {
    let rows = null;
    try {
      rows = await SOURCES[market](known);
      if (!Object.keys(rows).length) throw new Error('no prices in the answer');
      at[market] = now;
    } catch (err) {
      console.error(`[skin-pages] ${market} failed:`, err?.message);
      if (now - (before?.at?.[market] || 0) > DROP_MS) return;
      at[market] = before.at[market];
      rows = Object.fromEntries(Object.entries(before.prices).filter(([, p]) => p[market]).map(([name, p]) => [name, p[market]]));
    }
    for (const [name, row] of Object.entries(rows)) (prices[name] ||= {})[market] = row;
  }));
  return { checkedAt: now, at, prices };
}

const freshFor = (data, now) => {
  const complete = MARKETS.every((m) => data.at[m] === data.checkedAt);
  return data.checkedAt + (complete ? FRESH_MS : RETRY_MS) - now;
};

export async function handleSkinPrices(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'method not allowed' });
  }
  // Other parameters would each get their own copy in the CDN's cache.
  const every = req.query.skinPrices === 'all';
  if (Object.keys(req.query).length > 1 || (!every && req.query.skinPrices !== '1')) return res.status(400).json({ error: 'unknown parameter' });
  const key = every ? ALL_KEY : KEY;

  const now = Date.now();
  // A request can get past the CDN, and the list of every item is large: the
  // answer is kept here too, so it isn't read from Redis each time.
  const held = answers.get(key);
  if (held && held.until > now) return send(res, held.body, held.until - now);
  const redis = getRedis();
  const saved = await redis.get(key);
  let data = saved ? unpack(saved) : null;
  if (!data || freshFor(data, now) <= 0) {
    if (await redis.set(`${key}:lock`, 1, { nx: true, ex: 60 })) {
      data = await refresh(data, now, every ? EVERY_NAME : undefined);
      // The compact list has no links, so they aren't saved for it either.
      if (every) Object.values(data.prices).forEach((rows) => Object.values(rows).forEach((row) => row.splice(2)));
      await redis.set(key, pack(data), { ex: KEEP_S });
    }
  }
  if (!data || !Object.keys(data.at).length) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(503).json({ error: 'no prices right now' });
  }
  const body = every ? compact(data) : { at: data.at, prices: data.prices };
  const left = freshFor(data, now);
  if (left > 0) answers.set(key, { until: now + left, body });
  return send(res, body, left);
}

const answers = new Map(); // per server instance

function send(res, body, left) {
  const seconds = Math.max(120, Math.round(left / 1000));
  res.setHeader('Cache-Control', `public, max-age=0, s-maxage=${seconds}, stale-while-revalidate=86400`);
  return res.json(body);
}

// 25,000 items as { name: [cents per market] }, with the seller fees to go with them.
function compact({ at, prices }) {
  return {
    at,
    markets: MARKETS,
    prices: Object.fromEntries(Object.entries(prices).map(([name, rows]) => [name, MARKETS.map((m) => rows[m]?.[0] || 0)])),
  };
}

let warm = null; // { at, data }, per server instance
const WARM_MS = 30 * 60_000;

// The prices for a page, through the CDN; null when there are none.
export async function loadSkinPrices() {
  if (warm && Date.now() - warm.at < WARM_MS) return warm.data;
  try {
    warm = { at: Date.now(), data: JSON.parse(await get(`${appBaseUrl()}/api/items?skinPrices=1`)) };
  } catch (err) {
    console.error('[skin-pages] prices unavailable:', err?.message);
  }
  return warm?.data || null;
}

export function resetSkinPricesForTests() {
  warm = null;
  answers.clear();
}
