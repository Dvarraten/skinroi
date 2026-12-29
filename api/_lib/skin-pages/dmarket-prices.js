// DMarket's prices for the public skin pages. DMarket has no file with every price:
// its API (the site's own keys, as in Snipes) answers for 100 names a call, so about
// 175 calls a round. A request does as many as it has time for and saves how far it
// got; the pages keep the last full round until the next one is done.
//
//   GET /api/items?skinPrices=dmarket   { at, prices: { [market name]: [cents, listings] } }
//
//   skinroi:dmprices:1        gzipped { at, prices, round: { at, next: [cents, listings] by name, left: [names] }, wait }
//   skinroi:dmprices:1:lock   one request at a time (60 s TTL)
//
// Dopplers are left out: the price is for the name, not the phase.
import { getRedis } from '../redis.js';
import { fetchDmarketPrices } from '../snipes/dmarket.js';
import { needsPhase } from '../snipes/normalize.js';
import { loadSet, pack, send, unpack } from './prices.js';

const KEY = 'skinroi:dmprices:1';
const FRESH_MS = 6 * 3600_000;
const DROP_MS = 48 * 3600_000;
const KEEP_S = 7 * 86400;
const NAMES_PER_CALL = 100;
const CALL_GAP_MS = 250; // Snipes and the owner's account share the limit (20 calls a second)
const WORK_MS = 14_000; // of the function's 30 s
const NEXT_PART_MS = 5 * 60_000;
const PAUSE_MS = 3600_000; // after an error
const MIN_COMPARED = 200;

export const dmarketOn = () => Boolean(process.env.DMARKET_PUBLIC_KEY && process.env.DMARKET_SECRET_KEY);

// DMarket doesn't say if a price is in dollars or cents, and these are shown to
// everybody. So a round only counts when it agrees with the other markets: 1 for
// dollars, 0.01 for cents that were read as dollars, null when it is neither.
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

async function work(data, others) {
  const started = Date.now();
  const round = data.round || {
    at: started,
    next: {},
    // Only names another market sells: the rest are mostly versions that don't exist.
    left: Object.keys(others).filter((name) => !needsPhase(name)),
  };
  try {
    while (round.left.length && Date.now() - started < WORK_MS) {
      const names = round.left.slice(0, NAMES_PER_CALL);
      for (const [name, ref] of await fetchDmarketPrices(names)) {
        const cents = Math.round(ref.priceUsd * 100);
        if (cents > 0 && ref.count !== 0) round.next[name] = [cents, ref.count || 0];
      }
      round.left = round.left.slice(names.length);
      if (round.left.length) await pause(CALL_GAP_MS);
    }
    if (round.left.length) return { ...data, round, wait: Date.now() + NEXT_PART_MS };
    const scale = scaleOf(round.next, others);
    if (!scale) throw new Error('the prices don\'t match the other markets, not shown');
    const prices = Object.fromEntries(Object.entries(round.next).map(([name, [cents, n]]) => [name, [Math.max(1, Math.round(cents * scale)), n]]));
    return { at: round.at, prices, wait: round.at + FRESH_MS };
  } catch (err) {
    console.error('[skin-pages] dmarket failed:', err?.message);
    // A round that ended wrong starts over; one that was cut off goes on.
    return { ...data, round: round.left.length ? round : undefined, wait: Date.now() + PAUSE_MS };
  }
}

export async function handleDmarketPrices(req, res) {
  const none = () => {
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=300');
    return res.status(404).json({ error: 'no prices right now' });
  };
  if (!dmarketOn()) return none();
  const redis = getRedis();
  const saved = await redis.get(KEY);
  let data = (saved && unpack(saved)) || {};
  if (!(data.wait > Date.now())) {
    const others = await loadSet('1');
    if (others && await redis.set(`${KEY}:lock`, 1, { nx: true, ex: 60 })) {
      data = await work(data, others.prices);
      await redis.set(KEY, pack(data), { ex: KEEP_S });
      await redis.del(`${KEY}:lock`);
    }
  }
  if (!data.prices || Date.now() - data.at > DROP_MS) return none();
  return send(res, { at: data.at, prices: data.prices }, data.wait - Date.now());
}
