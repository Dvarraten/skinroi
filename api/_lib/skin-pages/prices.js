// Prices for the public skin pages (/skins/…). Every other market comes from
// CSMarketAPI (csm/public.js), which the owner has approved for these pages. The
// sources here are the ones a marketplace itself offers openly: Skinport's public API
// (docs.skinport.com), White.market's partner export (api.white.market/docs_partner)
// and LIS-SKINS' price file, none with a key, and the APIs in slow-prices.js.
// Which markets were looked at and why the others are out: .claude/rules/public-pages.md.
//
//   GET /api/items?skinPrices=1       every skin's lowest price per market
//   GET /api/items?skinPrices=items   the same for cases, stickers, charms and agents
//   GET /api/items?skinPrices=all     every item's, compact, for Import Inventory
//   GET /api/items?skinPrices=csm-…   CSMarketAPI's markets (csm/public.js)
//   GET /api/items?skinPrices=dmarket|skins  markets that take many calls (slow-prices.js)
//
// Skins and items are two answers, since one with everything and its links
// would pass Vercel's 4.5 MB limit.
//
// Each source here is one file for all items. The answer is kept 6 h by Vercel's
// CDN, which the pages read it through, and in one Redis key that is only read
// when the CDN has none, so crawlers never reach Redis or the markets. Asking the
// markets takes seconds, so nobody waits for it while there are saved prices to show:
// the answer is the saved ones, and the new ones are there for the next request.
//
//   skinroi:skinprices:2     gzipped { at: { market: ms }, failed: { market: { at, times } }, prices }
//   skinroi:itemprices:1     the same for ?skinPrices=items
//   …:lock                   one fetch at a time (60 s TTL)
//   skinroi:skinprices:all:1 the same for ?skinPrices=all, only fetched when
//                            someone opens Import Inventory
//
// prices: { [market name, or name|phase]: { [market]: [cents, listings] } }
import { gunzipSync, gzipSync } from 'node:zlib';
import { sellPriceTarget } from '../../../src/shared/dopplerPhase.js';
import { appBaseUrl } from '../auth.js';
import { inBackground } from '../background.js';
import { addCsmParts, handleCsmPart, isCsmPart, partsOf } from '../csm/public.js';
import { getRedis } from '../redis.js';
import { itemMarketNames } from './item-index.js';
import { knownMarketNames } from './skins.js';
import { handleSlowPrices, slowMarkets } from './slow-prices.js';

// The number goes up when the list of names grows, so a saved copy without
// them isn't served.
const EVERY_NAME = { has: (name) => typeof name === 'string' && name.length > 0 && name.length < 200 };
const SETS = {
  1: { key: 'skinroi:skinprices:2', known: knownMarketNames },
  items: { key: 'skinroi:itemprices:1', known: itemMarketNames },
  all: { key: 'skinroi:skinprices:all:1', known: () => EVERY_NAME, compact: true },
};
// A preview deployment shows its own code's prices, not the live site's, and keeps
// them under its own keys, since previews share the live site's Redis.
export const isPreview = () => process.env.VERCEL_ENV === 'preview';
export const savedKey = (key) => (isPreview() ? key.replace('skinroi:', 'skinroi:preview:') : key);
const FRESH_MS = 6 * 3600_000;
const RETRY_MS = 30 * 60_000; // a market didn't answer; twice as long after each miss in a row
const TOGETHER_MS = 3600_000; // due this soon: asked at the same time, so the markets keep pace
const DROP_MS = 48 * 3600_000; // too old to show
const KEEP_S = 7 * 86400;
const FETCH_TIMEOUT_MS = 15_000;

const cents = (v) => {
  const n = Math.round(parseFloat(v) * 100);
  return n > 0 ? n : null;
};
const count = (v) => Math.max(0, Math.trunc(Number(v)) || 0);

export async function get(url, headers = {}, timeout = FETCH_TIMEOUT_MS) {
  const r = await fetch(url, { headers: { Accept: 'application/json', ...headers }, signal: AbortSignal.timeout(timeout) });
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
    const { key } = sellPriceTarget({ itemName: name, paintIndex: Number(row.paint_index) });
    for (const k of new Set([name, key])) {
      if (!out[k] || price < out[k][0]) out[k] = [price, count(row.market_product_count)];
    }
  }
  return out;
}

// LIS-SKINS has the phase in the name ("★ Karambit | Doppler Phase 2 (Factory New)")
// and no row for the Doppler as a whole.
export function readLisSkins(rows, known = knownMarketNames()) {
  const out = {};
  for (const row of rows) {
    if (typeof row?.name !== 'string') continue;
    const { key, name } = sellPriceTarget({ itemName: row.name });
    const price = cents(row.price);
    const listings = count(row.count);
    if (!price || !listings || !known.has(name)) continue;
    if (key !== name) out[key] = [price, listings];
    const before = out[name];
    out[name] = before ? [Math.min(before[0], price), before[1] + listings] : [price, listings];
  }
  return out;
}

// `known` limits which names are read: the pages' skins unless given (price-history.js reads all).
export const SOURCES = {
  skinport: async (known) => readSkinport(JSON.parse(await get('https://api.skinport.com/v1/items?app_id=730&currency=USD&tradable=0', { 'Accept-Encoding': 'br' })), known),
  // The export files have their own host (the one White.market's official SDKs use), not api.white.market.
  whitemarket: async (known) => readWhiteMarket(await get('https://export.white.market/v1/prices/730.json'), known),
  lisskins: async (known) => readLisSkins(JSON.parse(await get('https://lis-skins.com/market_export_json/csgo.json')), known),
};
export const MARKETS = Object.keys(SOURCES);

export const pack = (data) => gzipSync(JSON.stringify(data)).toString('base64');
export const unpack = (text) => {
  try { return JSON.parse(gunzipSync(Buffer.from(text, 'base64')).toString()); } catch { return null; }
};

// When a market is to be asked next.
function nextAsk(data, market) {
  const failed = data?.failed?.[market];
  if (failed) return failed.at + Math.min(FRESH_MS, RETRY_MS * 2 ** (failed.times - 1));
  return (data?.at?.[market] || 0) + FRESH_MS;
}

// Asks the markets that are due. One that fails keeps its last prices for up to two days.
async function refresh(before, now, { known }) {
  const at = {};
  const failed = {};
  const prices = {};
  await Promise.all(MARKETS.map(async (market) => {
    let rows = null;
    const wait = nextAsk(before, market) - now;
    if (wait <= 0 || (wait < TOGETHER_MS && !before?.failed?.[market])) {
      try {
        rows = await SOURCES[market](known());
        if (!Object.keys(rows).length) throw new Error('no prices in the answer');
        at[market] = now;
      } catch (err) {
        console.error(`[skin-pages] ${market} failed:`, err?.message);
        rows = null;
        failed[market] = { at: now, times: (before?.failed?.[market]?.times || 0) + 1 };
      }
    } else if (before?.failed?.[market]) failed[market] = before.failed[market];
    if (!rows) {
      if (now - (before?.at?.[market] || 0) > DROP_MS) return;
      at[market] = before.at[market];
      rows = Object.fromEntries(Object.entries(before.prices).filter(([, p]) => p[market]).map(([name, p]) => [name, p[market]]));
    }
    for (const [name, row] of Object.entries(rows)) (prices[name] ||= {})[market] = row.slice(0, 2);
  }));
  return { at, failed, prices };
}

const freshFor = (data, now) => Math.min(...MARKETS.map((m) => nextAsk(data, m))) - now;

export async function handleSkinPrices(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'method not allowed' });
  }
  // Other parameters would each get their own copy in the CDN's cache.
  if (slowMarkets().includes(req.query.skinPrices) && Object.keys(req.query).length === 1) return handleSlowPrices(req.query.skinPrices, res);
  if (isCsmPart(req.query.skinPrices) && Object.keys(req.query).length === 1) return handleCsmPart(req.query.skinPrices, res);
  const set = Object.hasOwn(SETS, req.query.skinPrices) ? SETS[req.query.skinPrices] : null;
  if (Object.keys(req.query).length > 1 || !set) return res.status(400).json({ error: 'unknown parameter' });

  const now = Date.now();
  const key = savedKey(set.key);
  // A request can get past the CDN, and the list of every item is large: the
  // answer is kept here too, so it isn't read from Redis each time.
  const held = answers.get(set.key);
  if (held && held.until > now) return send(res, held.body, held.until - now);
  const redis = getRedis();
  const saved = await redis.get(key);
  let data = saved ? unpack(saved) : null;
  if (!data || freshFor(data, now) <= 0) {
    if (await redis.set(`${key}:lock`, 1, { nx: true, ex: 60 })) {
      const before = data;
      const asking = refresh(before, now, set).then(async (next) => {
        await redis.set(key, pack(next), { ex: KEEP_S });
        return next;
      });
      const showable = before && Object.keys(before.at).length > 0 && Object.values(before.at).every((at) => now - at < DROP_MS);
      const later = showable && inBackground(asking.catch((err) => console.error('[skin-pages] prices not refreshed:', err?.message)));
      if (!later) data = await asking;
    }
  }
  if (!data || !Object.keys(data.at).length) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(503).json({ error: 'no prices right now' });
  }
  const body = set.compact ? compact(data) : { at: data.at, prices: data.prices };
  const left = freshFor(data, now);
  if (left > 0) answers.set(set.key, { until: now + left, body });
  return send(res, body, left);
}

const answers = new Map(); // per server instance

export function send(res, body, left) {
  const seconds = Math.max(120, Math.round(left / 1000));
  res.setHeader('Cache-Control', `public, max-age=0, s-maxage=${seconds}, stale-while-revalidate=86400`);
  return res.json(body);
}

// 25,000 items as { name: [cents per market] }.
function compact({ at, prices }) {
  return {
    at,
    markets: MARKETS,
    prices: Object.fromEntries(Object.entries(prices).map(([name, rows]) => [name, MARKETS.map((m) => rows[m]?.[0] || 0)])),
  };
}

const warm = new Map(); // set -> { at, data }, per server instance
// Reading and joining every answer takes half a second of CPU.
const WARM_MS = 2 * 3600_000;
const OLD_MS = 6 * 3600_000; // until then a page is made from what is here while newer prices are fetched
const MISSING_MS = 5 * 60_000; // as long, when there was no answer
const SLOW_WAIT_MS = 4000; // a page doesn't wait while a slow market is being read; that goes on without it

// A preview asks itself, since its own address may need a Vercel sign-in.
async function ownAnswer(set) {
  let body = null;
  let status = 200;
  const res = {
    setHeader() {},
    status(code) { status = code; return res; },
    json(data) { body = data; return res; },
  };
  if (isCsmPart(set)) await handleCsmPart(set, res);
  else if (SETS[set]) await handleSkinPrices({ method: 'GET', query: { skinPrices: set } }, res);
  else await handleSlowPrices(set, res, { readOnly: true });
  return status === 200 ? body : null;
}

const loading = new Map(); // set -> the request on its way, so pages opened together share it

export async function loadSet(set) {
  if (isPreview() && !isCsmPart(set)) return ownAnswer(set);
  const held = warm.get(set);
  const age = held ? Date.now() - held.at : Infinity;
  if (age < (held?.data ? WARM_MS : MISSING_MS)) return held.data;
  if (!loading.has(set)) loading.set(set, fetchSet(set, held).finally(() => loading.delete(set)));
  const next = loading.get(set);
  return held && age < OLD_MS && inBackground(next) ? held.data : next;
}

async function fetchSet(set, held) {
  let data = held?.data || null;
  const slow = !SETS[set];
  try {
    data = isPreview() ? await ownAnswer(set) : JSON.parse(await get(`${appBaseUrl()}/api/items?skinPrices=${set}`, {}, slow ? SLOW_WAIT_MS : undefined));
  } catch (err) {
    console.error(`[skin-pages] prices (${set}) unavailable:`, err?.message);
    // The pages do without a slow market, so it isn't asked for again by each of them.
    if (!slow) return data;
  }
  warm.set(set, { at: Date.now(), data });
  return data;
}

const merged = new Map(); // set -> { parts, data }: the last answer with every market

// The prices for a page, through the CDN; null when there are none.
export async function loadSkinPrices(set = '1') {
  if (set !== '1' && set !== 'items') return loadSet(set);
  const markets = set === '1' ? slowMarkets() : [];
  const parts = await Promise.all([set, ...markets, ...partsOf(set === '1' ? 's' : 'i')].map(loadSet));
  const [first, ...more] = parts;
  if (!first || !more.some(Boolean)) return first;
  const held = merged.get(set);
  if (held && held.parts.length === parts.length && parts.every((p, i) => p === held.parts[i])) return held.data;
  const data = { at: { ...first.at }, prices: { ...first.prices } };
  markets.forEach((market, i) => {
    const answer = more[i];
    if (!answer) return;
    data.at[market] = answer.at;
    for (const [name, row] of Object.entries(answer.prices)) data.prices[name] = { ...data.prices[name], [market]: row };
  });
  const whole = addCsmParts(data, more.slice(markets.length));
  merged.set(set, { parts, data: whole });
  return whole;
}

let together = null; // the last one made: { skins, items, data }

// Both answers as one, for pages that show skins beside cases. Null unless both
// are there.
export async function loadAllPrices() {
  const [skins, items] = await Promise.all([loadSkinPrices(), loadSkinPrices('items')]);
  if (!skins || !items) return null;
  if (together?.skins === skins && together.items === items) return together.data;
  // The older of the two reads, per market; a market missing from either is missing.
  const at = Object.fromEntries(Object.keys(skins.at).filter((m) => items.at[m]).map((m) => [m, Math.min(skins.at[m], items.at[m])]));
  const oldest = Math.min(skins.oldest || Infinity, items.oldest || Infinity);
  const data = Object.keys(at).length ? { at, prices: { ...items.prices, ...skins.prices }, ...(oldest < Infinity ? { oldest } : {}) } : null;
  together = { skins, items, data };
  return data;
}

export function resetSkinPricesForTests() {
  warm.clear();
  loading.clear();
  merged.clear();
  together = null;
  answers.clear();
}
