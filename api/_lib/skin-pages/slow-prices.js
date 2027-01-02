// Prices for the public skin pages from markets without a file with every price.
// Their API takes hundreds of calls, so a request does as many as it has time for
// and saves how far it got; the pages keep the last full round until the next is done.
//
//   GET /api/items?skinPrices=dmarket   100 names a call with the site's own keys (as in Snipes)
//   GET /api/items?skinPrices=skins     Skins.com's listings, cheapest first, 200 a call, no key
//   { at, prices: { [market name, or name|phase]: [cents, listings] } }
//
//   skinroi:{dmprices,skinscom}:1        gzipped { at, prices, round: { at, next: prices so far, left }, wait }
//   skinroi:{dmprices,skinscom}:1:lock   one request at a time (60 s TTL)
//
// On a preview deployment the pages only read what is saved; opening the address above
// in a browser reads a whole round, by reloading itself until it is done.
//
// DMarket's Dopplers are left out: its price is for the name, not the phase.
import { getRedis } from '../redis.js';
import { fetchDmarketPrices } from '../snipes/dmarket.js';
import { needsPhase } from '../snipes/normalize.js';
import { get, isPreview, loadSet, pack, savedKey, send, unpack } from './prices.js';
import { knownMarketNames } from './skins.js';

const DROP_MS = 48 * 3600_000;
const KEEP_S = 7 * 86400;
const NAMES_PER_CALL = 100;
const CALL_TIMEOUT_MS = 7000;
const NEXT_PART_MS = 5 * 60_000;
const ROUND_MS = 24 * 3600_000; // a round that takes longer starts over
const PAUSE_MS = 3600_000; // after an error
const MIN_COMPARED = 200;

const dmarketOn = () => Boolean(process.env.DMARKET_PUBLIC_KEY && process.env.DMARKET_SECRET_KEY);

// One page of Skins.com's listings into `next`. The cheapest come first, so the first
// price of a name is its lowest. "… (Factory New) - Phase 2" is a Doppler's phase.
export function readSkinsCom(rows, next, known = knownMarketNames()) {
  for (const row of rows) {
    const [, itemName, phase] = /^(.*?)(?: - ([A-Z][A-Za-z]+(?: [A-Za-z0-9]+)?))?$/.exec(row?.market_name || '') || [];
    const cents = Math.round(Number(row?.purchase_price));
    if (!(cents > 0) || !known.has(itemName)) continue;
    for (const name of phase ? [itemName, `${itemName}|${phase}`] : [itemName]) {
      const before = next[name];
      next[name] = before ? [Math.min(before[0], cents), before[1] + 1] : [cents, 1];
    }
  }
}

// `left`: what remains of a round, null when it is done. `step` does one call.
const SOURCES = {
  dmarket: {
    key: 'skinroi:dmprices:1',
    on: dmarketOn,
    freshMs: 6 * 3600_000,
    workMs: 14_000, // of the function's 30 s
    gapMs: 250, // Snipes and the owner's account share the limit (20 calls a second)
    // Only names another market sells: the rest are mostly versions that don't exist.
    start: (others) => Object.keys(others).filter((name) => !needsPhase(name)),
    async step(left, next) {
      const names = left.slice(0, NAMES_PER_CALL);
      for (const [name, ref] of await fetchDmarketPrices(names)) {
        const cents = Math.round(ref.priceUsd * 100);
        if (cents > 0 && ref.count !== 0) next[name] = [cents, ref.count || 0];
      }
      return left.length > names.length ? left.slice(names.length) : null;
    },
  },
  skins: {
    key: 'skinroi:skinscom:1',
    on: () => true,
    freshMs: 12 * 3600_000, // about 340 calls a round
    workMs: 20_000,
    gapMs: 500, // their limit is 120 calls a minute, and a minute's ban above it
    start: () => ({ cursor: '' }),
    async step({ cursor }, next) {
      const page = JSON.parse(await get(`https://trading-api.skins.com/trading/items?${new URLSearchParams({
        per_page: 200, auction: 'no', is_commodity: 'no', order: 'market_value', sort: 'asc', ...(cursor && { cursor }),
      })}`, {}, CALL_TIMEOUT_MS));
      readSkinsCom(page.data, next);
      return page.next_cursor && page.data.length ? { cursor: page.next_cursor } : null;
    },
  },
};
export const slowMarkets = () => Object.keys(SOURCES).filter((m) => SOURCES[m].on());

// These are shown to everybody, and DMarket doesn't say if a price is in dollars or
// cents. So a round only counts when it agrees with the other markets: 1 when it does,
// 0.01 for cents that were read as dollars, null when it is neither.
export function scaleOf(prices, others) {
  const ratios = Object.entries(prices).flatMap(([name, [cents]]) => {
    const rows = Object.values(others[name] || {});
    return rows.length ? [cents / Math.min(...rows.map((r) => r[0]))] : [];
  }).sort((a, b) => a - b);
  if (ratios.length < MIN_COMPARED) return null;
  const middle = ratios[Math.floor(ratios.length / 2)];
  if (middle > 0.5 && middle < 2) return 1;
  return middle > 50 && middle < 200 ? 0.01 : null;
}

const pause = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

async function work(market, data, others) {
  const { start, step, workMs, gapMs, freshMs } = SOURCES[market];
  const started = Date.now();
  const kept = data.round && started - data.round.at < ROUND_MS ? data.round : null;
  const round = kept || { at: started, next: {}, left: start(others) };
  try {
    while (round.left && Date.now() - started < workMs) {
      round.left = await step(round.left, round.next);
      if (round.left) await pause(gapMs);
    }
    if (round.left) return { ...data, round, failed: undefined, wait: Date.now() + (isPreview() ? 0 : NEXT_PART_MS) };
    const scale = scaleOf(round.next, others);
    if (!scale) throw new Error('the prices don\'t match the other markets, not shown');
    const prices = Object.fromEntries(Object.entries(round.next).map(([name, [cents, n]]) => [name, [Math.max(1, Math.round(cents * scale)), n]]));
    return { at: round.at, prices, wait: round.at + freshMs };
  } catch (err) {
    console.error(`[skin-pages] ${market} failed:`, err?.message);
    // A round that ended wrong starts over; one that was cut off goes on.
    return { ...data, round: round.left ? round : undefined, wait: Date.now() + PAUSE_MS, failed: String(err?.message).slice(0, 200) };
  }
}

// Visits to the pages start the parts, but on a quiet day they are too few for a round.
// The sweep's runs, spread over the day, start one each. The part is read by the
// request this makes, which goes on after loadSet has stopped waiting. The other markets'
// prices are asked for first, so the CDN has them when a visitor comes.
export async function startSlowParts() {
  for (const market of ['1', 'items', ...slowMarkets()]) await loadSet(market).catch(() => null);
}

export async function handleSlowPrices(market, res, { readOnly = false } = {}) {
  const key = savedKey(SOURCES[market].key);
  let data = {};
  const none = () => {
    if (isPreview()) {
      const reading = data.round && !(data.wait > Date.now());
      res.setHeader('Cache-Control', 'no-store');
      if (reading) res.setHeader('Refresh', '1');
      return res.status(404).json({ reading: Boolean(reading), names: Object.keys(data.round?.next || {}).length, failed: data.failed });
    }
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=300, stale-while-revalidate=86400');
    // How far the first round got, since the logs are the owner's only.
    return res.status(404).json({ error: 'no prices right now', names: Object.keys(data.round?.next || {}).length, failed: data.failed });
  };
  if (!SOURCES[market].on()) return none();
  const redis = getRedis();
  const saved = await redis.get(key);
  data = (saved && unpack(saved)) || {};
  if (!readOnly && !(data.wait > Date.now())) {
    const others = await loadSet('1');
    if (others && await redis.set(`${key}:lock`, 1, { nx: true, ex: 60 })) {
      data = await work(market, data, others.prices);
      await redis.set(key, pack(data), { ex: KEEP_S });
      await redis.del(`${key}:lock`);
    }
  }
  if (!data.prices || Date.now() - data.at > DROP_MS) return none();
  return send(res, { at: data.at, prices: data.prices }, data.wait - Date.now());
}
