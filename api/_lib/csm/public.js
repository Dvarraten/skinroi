// The saved CSMarketAPI prices for the public pages, beside the markets' own files
// (skin-pages/prices.js). The owner decided on 2026-12-30 that they may be shown there.
//
//   GET /api/items?skinPrices=csm-s0 … csm-s3   skins, one answer per part of the store
//   GET /api/items?skinPrices=csm-i0, csm-i1    cases, stickers, charms and agents
//   { at, links: { [market]: address with {name} }, prices: { [name, or name|phase]:
//     { [market]: [cents, listings, read (minutes since EPOCH)] } } }
//
// Parts, since all of it would pass Vercel's 4.5 MB limit. Vercel's CDN keeps each for
// FRESH_S, which is what a read of the whole part costs the database.
import { MARKET_INFO } from './markets.js';
import { SHARDS, fromMinutes, loadPlan, shardKey, storeDb, toMinutes, unpackRecord } from './store.js';
import { getRedis } from '../redis.js';

const FRESH_S = 4 * 3600;
const NONE_S = 600;
const DROP_MS = 7 * 86400_000;
const FAR_UNDER = 0.4; // of the middle price: a broken row, not a bargain
const MIN_COMPARED = 4;

export const partsOf = (kind) => Array.from({ length: SHARDS[kind] }, (_, i) => `csm-${kind}${i}`);
const PARTS = new Set(Object.keys(SHARDS).flatMap(partsOf));
export const isCsmPart = (set) => PARTS.has(set);

export function publicRows(record, now) {
  const rows = Object.entries(record.rows).filter(([, r]) => now - r.at < DROP_MS);
  const asks = rows.map(([, r]) => r.ask).sort((a, b) => a - b);
  const floor = asks.length >= MIN_COMPARED ? asks[Math.floor(asks.length / 2)] * FAR_UNDER : 0;
  return Object.fromEntries(rows.filter(([, r]) => r.ask >= floor).map(([code, r]) => [MARKET_INFO[code].id, [r.ask, r.listings, toMinutes(r.at)]]));
}

export async function handleCsmPart(set, res) {
  const now = Date.now();
  const plan = await loadPlan(getRedis(), now);
  const all = plan?.pro ? await storeDb().hgetall(shardKey(set.slice(4))) : null;
  if (!all) {
    res.setHeader('Cache-Control', `public, max-age=0, s-maxage=${NONE_S}, stale-while-revalidate=86400`);
    return res.status(404).json({ error: 'no prices right now' });
  }
  const prices = {};
  for (const [key, text] of Object.entries(all)) {
    const record = unpackRecord(text);
    const rows = record && publicRows(record, now);
    if (rows && Object.keys(rows).length) prices[key] = rows;
  }
  const links = Object.fromEntries(Object.entries(plan.links || {}).filter(([code]) => MARKET_INFO[code]).map(([code, url]) => [MARKET_INFO[code].id, url]));
  res.setHeader('Cache-Control', `public, max-age=0, s-maxage=${FRESH_S}, stale-while-revalidate=86400`);
  return res.json({ at: now, links, prices });
}

let links = {}; // as in the last part read; the addresses hardly ever change
export const csmLink = (market, name) => (links[market] ? links[market].replace('{name}', encodeURIComponent(name)) : null);

// `base` ({ at, prices }) with the parts' markets added. A market's own file wins, so
// only what it lacks is taken from here. `oldest`: the least recent price added.
export function addCsmParts(base, parts) {
  const at = { ...base.at };
  const prices = { ...base.prices };
  let oldest = Infinity;
  for (const part of parts) {
    if (!part) continue;
    links = part.links || links;
    for (const [name, rows] of Object.entries(part.prices)) {
      const own = base.prices[name];
      const row = { ...own };
      for (const [market, [cents, listings, read]] of Object.entries(rows)) {
        if (own?.[market]) continue;
        const ms = fromMinutes(read);
        row[market] = [cents, listings, ms];
        at[market] ||= part.at;
        if (ms < oldest) oldest = ms;
      }
      prices[name] = row;
    }
  }
  return { at, prices, ...(oldest < Infinity ? { oldest } : {}) };
}
