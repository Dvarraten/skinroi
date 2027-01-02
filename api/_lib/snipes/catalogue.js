// Snipes from the whole catalogue: each time csm/sweep.js has read an item, every market's
// lowest ask is held against what the others pay. Snipes otherwise only sees items in
// DMarket's newest listings and CSFloat's feed.
//
//   skinroi:csm:deals   gzipped { rows: [{ core, roi, deal }] }, with the records; the best
//                       deals of the last hours. scan.js adds them to its own.
//
// An ask on 35 markets is always far off somewhere, so before a price counts:
// - buying: read within BUY_MAX_AGE_MS and at least LOW of the middle ask (lower is a
//   broken row or another item)
// - selling: read within SELL_MAX_AGE_MS and at most HIGH of the middle ask, and outside
//   the big four with MIN_LISTED listings, or one hopeful seller would make a deal
import { gunzipSync, gzipSync } from 'node:zlib';
import { SNIPE_BUY_IDS, SNIPE_SELL_IDS } from '../../../src/shared/csmMarkets.js';
import { getPlatformFee } from '../../../src/utils/platformFees.js';
import { needsPhase } from '../doppler-phase.js';
import { MARKET_INFO } from '../csm/markets.js';
import { recordRef, splitKey, storeDb } from '../csm/store.js';
import { MARKET } from '../skin-pages/market-links.js';
import { illiquidNameReason, isLiquidEnough } from './liquidity.js';

export const CATALOGUE_KEY = 'skinroi:csm:deals';
const HOUR = 3600_000;
const BUY_MAX_AGE_MS = 5 * HOUR;
const SELL_MAX_AGE_MS = 4 * HOUR;
const LOW = 0.5;
const HIGH = 1.25;
const MIN_LISTED = 5;
const MIN_ROI = 0.02;
const BIG = new Set(['youpin', 'buff163', 'csfloat', 'dmarket']);
// Where most users sell, and what the page starts with: these deals go first.
const CORE = ['youpin', 'buff163', 'csfloat'];
const PER_ITEM = 4; // buy markets of one item
const PER_MARKET = 8; // kept for every buy market, so picking one of them shows something
export const MAX_CATALOGUE = 300;

const CODE = Object.fromEntries(Object.entries(MARKET_INFO).map(([code, { id }]) => [id, code]));
const SELL = new Set(SNIPE_SELL_IDS);

function buyUrl(id, name, phase, links) {
  const template = links?.[CODE[id]];
  if (template) return template.replace('{name}', encodeURIComponent(name));
  if (id === 'skinland') return `https://skin.land/market/csgo/${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')}/`;
  return MARKET[id]?.link(name, phase) || null;
}

const net = (refs, except, ids) => Math.max(0, ...ids.filter((id) => id !== except && refs[id]).map((id) => refs[id].priceUsd * (1 - getPlatformFee(id, undefined, refs[id].priceUsd))));

// The deals in one record, best first.
export function recordDeals(key, record, { links, now, minPriceUsd = 2 }) {
  const { name, phase } = splitKey(key);
  if (illiquidNameReason(name) || (needsPhase(name) && !phase)) return [];
  const all = {};
  for (const [code, { id }] of Object.entries(MARKET_INFO)) {
    const ref = recordRef(record, code);
    if (ref) all[id] = ref;
  }
  const steamVolume = all.steam?.volume24h ?? null;
  if (!isLiquidEnough({ youpin: all.youpin, buff163: all.buff163, csfloat: { priceUsd: all.csfloat?.priceUsd ?? null, steamVolume } })) return [];
  const asks = Object.entries(all).filter(([id]) => id !== 'steam').map(([, r]) => r.askUsd).sort((a, b) => a - b);
  const middle = asks[Math.floor(asks.length / 2)];

  // What a deal carries: the prices to sell at, without what the page has no use for.
  const refs = {};
  for (const [id, r] of Object.entries(all)) {
    if (now - r.updatedAt > SELL_MAX_AGE_MS || (id !== 'steam' && r.askUsd > middle * HIGH)) continue;
    if (id === 'youpin' || id === 'buff163') refs[id] = { priceUsd: r.priceUsd, askUsd: r.askUsd, bidUsd: r.bidUsd, count: r.count, updatedAt: r.updatedAt };
    else if (id === 'steam' || (SELL.has(id) && (BIG.has(id) || r.count >= MIN_LISTED))) refs[id] = { priceUsd: r.priceUsd, updatedAt: r.updatedAt };
  }
  // The page works out the same liquidity score, so it needs the same inputs.
  refs.csfloat = { ...refs.csfloat, steamVolume };

  const deals = [];
  for (const id of SNIPE_BUY_IDS) {
    const r = all[id];
    if (!r || r.askUsd < minPriceUsd || r.askUsd < middle * LOW || now - r.updatedAt > BUY_MAX_AGE_MS) continue;
    const core = net(refs, id, CORE) / r.askUsd - 1;
    const roi = net(refs, id, SNIPE_SELL_IDS) / r.askUsd - 1;
    if (roi < MIN_ROI) continue;
    const url = buyUrl(id, name, phase, links);
    if (!url) continue;
    deals.push({
      core,
      roi,
      deal: {
        id: `${id}:${key}`, market: id, listingId: null, name, phase, priceUsd: r.askUsd, readAt: r.updatedAt,
        float: null, paintSeed: null, stickers: [], stickerValueUsd: 0, tradeLocked: false, image: null, url,
        listedAt: null, marketInfo: {}, itemLevel: true, catalogue: true, refs, seenAt: now,
      },
    });
  }
  return deals.sort(byWorth).slice(0, PER_ITEM);
}

// What pays on the usual sell markets first, then what only pays on another one.
const byWorth = (a, b) => (b.core >= MIN_ROI) - (a.core >= MIN_ROI) || (a.core >= MIN_ROI ? b.core - a.core : b.roi - a.roi);

// The best few of every buy market, then the best of the rest.
export function pickDeals(rows, max = MAX_CATALOGUE) {
  const sorted = [...rows].sort(byWorth);
  const taken = {};
  const first = sorted.filter((r) => { taken[r.deal.market] = (taken[r.deal.market] || 0) + 1; return taken[r.deal.market] <= PER_MARKET; });
  const chosen = new Set(first);
  return [...first, ...sorted.filter((r) => !chosen.has(r))].slice(0, max);
}

const pack = (v) => gzipSync(JSON.stringify(v)).toString('base64');
const unpack = (text) => {
  try { return JSON.parse(gunzipSync(Buffer.from(text, 'base64')).toString()); } catch { return null; }
};
const stillGood = (row, now) => now - row.deal.readAt < BUY_MAX_AGE_MS;

// After a sweep: `read` is Map(key → record) of what it read. Those items' old deals go.
export async function saveCatalogueDeals(db, read, { links, now, minPriceUsd }) {
  const before = unpack(await db.get(CATALOGUE_KEY))?.rows || [];
  const seen = new Map(before.map((r) => [r.deal.id, r.deal]));
  const keyOf = (d) => (d.phase ? `${d.name}|${d.phase}` : d.name);
  const rows = before.filter((r) => !read.has(keyOf(r.deal)) && stillGood(r, now));
  for (const [key, record] of read) {
    for (const row of recordDeals(key, record, { links, now, minPriceUsd })) {
      const old = seen.get(row.deal.id);
      if (old) row.deal.seenAt = old.seenAt;
      rows.push(row);
    }
  }
  const kept = pickDeals(rows);
  await db.set(CATALOGUE_KEY, pack({ rows: kept }), { ex: 6 * 3600 });
  return kept.length;
}

const WARM_MS = 5 * 60_000;
let warm = { at: 0, rows: [] };

// The deals for scan.js. None when the database doesn't answer: Snipes has its own.
export async function loadCatalogueDeals(now = Date.now()) {
  try {
    if (now - warm.at > WARM_MS) warm = { at: now, rows: unpack(await storeDb().get(CATALOGUE_KEY))?.rows || [] };
  } catch (err) {
    console.warn('[snipes] catalogue deals unavailable:', err?.message);
  }
  return warm.rows.filter((r) => stillGood(r, now)).map((r) => r.deal);
}

export function resetCatalogueForTests() {
  warm = { at: 0, rows: [] };
}
