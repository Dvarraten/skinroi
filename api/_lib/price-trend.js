// One item's price day by day, for the chart on the public price pages
// (public/skin-pages/trend.js).
//
//   GET /api/items?priceTrend={market name}
//   GET /api/items?priceTrend={market name}|{Doppler phase}
//     → { kind: 'sales' | 'listings', points: [[ "YYYY-MM-DD", cents, sold ]] }, oldest first
//
// From CSMarketAPI, in this order:
//   sales     what the item was sold for, on the six markets that report it. One credit for
//             every market and day there is, so every item can have a chart.
//   listings  the lowest listing, for an item that is seldom sold: FALLBACK markets for 90
//             days, which costs 16 credits. Always for a Doppler phase, since sales don't
//             say which phase was sold.
// The browser asks when the chart comes into view, never the page itself, and robots.txt
// keeps crawlers away: the pages are far more than a day's credits. The CDN keeps an answer
// for a day, so nothing is saved here but the day's credits:
//   skinroi:csm:trend:{YYYY-MM-DD}   credits used (2 days TTL)
//
// DAILY_CREDITS is what 20 million a month leaves beside the sweep (600,000 a day) and the
// lookups (38,000, which Snipes paces itself on, hence a count of its own).
import { csmarketKey, PAUSE_KEY } from './market-prices.js';
import { isPro } from './csm/store.js';
import { rateLimit } from './rate-limit.js';
import { getRedis } from './redis.js';
import { itemMarketNames } from './skin-pages/item-index.js';
import { knownMarketNames, knownPhaseKeys } from './skin-pages/skins.js';

const API = 'https://api.csmarketapi.com/v2';
const DAILY_CREDITS = 7_000;
const FALLBACK = ['SKINPORT', 'CSFLOAT'];
const FALLBACK_DAYS = 90;
const FALLBACK_CREDITS = FALLBACK.length * 8;
const DAY_MS = 86400_000;
const DAY_S = 86400;
const RETRY_S = 600;
const TIMEOUT_MS = 10_000;
// Fewer days with a sale than this in the last 90 make no trend.
const ENOUGH_DAYS = 8;
// A day's price this many times over or under what is usual around it is a rare float,
// stickers or a mistake, not the item's price.
const FAR = 2.5;
const NEAR_DAYS = 10;

const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10);
const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
const positive = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : null);

// rows: [{ day (ms), price, weight }] in any order → points, one per day: the average of
// the day's prices by weight, without the ones far from the days around it.
function daily(rows) {
  const sorted = [...rows].sort((a, b) => a.day - b.day);
  const days = new Map();
  let from = 0;
  let to = 0;
  for (const row of sorted) {
    while (sorted[from].day < row.day - NEAR_DAYS * DAY_MS) from += 1;
    while (to < sorted.length && sorted[to].day <= row.day + NEAR_DAYS * DAY_MS) to += 1;
    const usual = median(sorted.slice(from, to).map((r) => r.price));
    if (row.price > usual * FAR || row.price < usual / FAR) continue;
    const sum = days.get(row.day) || { total: 0, weight: 0 };
    sum.total += row.price * row.weight;
    sum.weight += row.weight;
    days.set(row.day, sum);
  }
  return days;
}

// Their answer for sales: [{ day, sales: [{ market, median_price, mean_price, volume }] }].
export function salesPoints(body) {
  const rows = [];
  for (const { day, sales } of Array.isArray(body) ? body : []) {
    const at = Date.parse(`${String(day).slice(0, 10)}T00:00:00Z`);
    if (!Number.isFinite(at)) continue;
    for (const s of Array.isArray(sales) ? sales : []) {
      const price = positive(s?.median_price) ?? positive(s?.mean_price);
      const volume = positive(s?.volume);
      if (price && volume) rows.push({ day: at, price, weight: volume });
    }
  }
  return [...daily(rows)].map(([day, { total, weight }]) => [dayOf(day), Math.round((total / weight) * 100), weight]);
}

// Their answer for listings: { series: { MARKET: [{ ask_price, available, fetched_at }] } },
// only the changes, so a price holds until the next one. The lowest of the markets each day.
// With a phase, rows for another or an unknown one are left out.
export function listingPoints(body, now = Date.now(), phase = null) {
  const today = Math.floor(now / DAY_MS);
  const first = today - FALLBACK_DAYS;
  const lowest = new Map();
  for (const series of Object.values(body?.series || {})) {
    const changes = (Array.isArray(series) ? series : [])
      .filter((o) => !phase || o?.phase === phase)
      .map((o) => ({ at: Date.parse(o?.fetched_at), ask: o?.available === false ? null : positive(o?.ask_price) }))
      .filter((o) => Number.isFinite(o.at)).sort((a, b) => a.at - b.at);
    let next = 0;
    let ask = null;
    for (let day = first; day <= today; day += 1) {
      while (next < changes.length && changes[next].at < (day + 1) * DAY_MS) { ask = changes[next].ask; next += 1; }
      if (ask && !(lowest.get(day) <= ask)) lowest.set(day, ask);
    }
  }
  const rows = [...lowest].map(([day, price]) => ({ day: day * DAY_MS, price, weight: 1 }));
  return [...daily(rows)].map(([day, { total }]) => [dayOf(day), Math.round(total * 100), 0]);
}

const creditsKey = (now) => `skinroi:csm:trend:${dayOf(now)}`;

// False, and nothing spent, when that would pass the day's limit.
async function spend(redis, credits, now) {
  const used = await redis.incrby(creditsKey(now), credits);
  if (used === credits) await redis.expire(creditsKey(now), 2 * DAY_S);
  if (used <= DAILY_CREDITS) return true;
  await redis.incrby(creditsKey(now), -credits);
  return false;
}

// One call: its body, null when they have nothing on the item. Throws when the
// limit is reached or there is no answer.
async function ask(redis, path, params, credits, now) {
  if (!(await spend(redis, credits, now))) throw new Error("today's credits are used up");
  const url = new URL(`${API}${path}`);
  for (const [key, value] of params) url.searchParams.append(key, value);
  url.searchParams.set('currency', 'USD');
  url.searchParams.set('key', csmarketKey());
  const r = await fetch(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (r.ok) return r.json();
  // Only successful answers are charged.
  await redis.incrby(creditsKey(now), -credits);
  if (r.status === 404) return null;
  if (r.status === 429) await redis.set(PAUSE_KEY, 1, { ex: 60 });
  throw new Error(`HTTP ${r.status}`);
}

// `key` is a market name, or "name|phase".
export async function loadTrend(redis, key, now = Date.now()) {
  const phase = knownPhaseKeys().has(key) ? key.slice(key.lastIndexOf('|') + 1) : null;
  const name = phase ? key.slice(0, key.lastIndexOf('|')) : key;
  const sales = phase ? [] : salesPoints(await ask(redis, '/sales/history/aggregate', [['market_hash_name', name]], 1, now));
  const recent = dayOf(now - 90 * DAY_MS);
  if (sales.filter(([day]) => day >= recent).length >= ENOUGH_DAYS) return { kind: 'sales', points: sales };
  const since = new Date(now - FALLBACK_DAYS * DAY_MS + 3600_000).toISOString();
  const params = [['market_hash_name', name], ...FALLBACK.map((m) => ['markets', m]), ['since', since], ...(phase ? [['phase', phase]] : [])];
  const listings = listingPoints(await ask(redis, '/listings/history/aggregate', params, FALLBACK_CREDITS, now), now, phase);
  return listings.length > 1 || phase ? { kind: 'listings', points: listings } : { kind: 'sales', points: sales };
}

export async function handlePriceTrend(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'method not allowed' });
  }
  const name = req.query.priceTrend;
  // Other parameters would each get their own copy in the CDN, and their own lookup.
  const known = typeof name === 'string' && (knownMarketNames().has(name) || itemMarketNames().has(name) || knownPhaseKeys().has(name));
  if (!known || Object.keys(req.query).length > 1) {
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=3600');
    return res.status(404).json({ error: 'unknown item' });
  }
  // Per address, so that one visitor can't use up everyone's day.
  if (!rateLimit(req, res, 'trend', { limit: 30 })) return undefined;
  const redis = getRedis();
  try {
    if (!csmarketKey() || !(await isPro(redis))) throw new Error('off without CSMarketAPI Pro');
    if (await redis.get(PAUSE_KEY)) throw new Error('paused after a limit answer');
    const trend = await loadTrend(redis, name);
    res.setHeader('Cache-Control', `public, max-age=0, s-maxage=${DAY_S}, stale-while-revalidate=${DAY_S}`);
    return res.json(trend);
  } catch (err) {
    console.error('[price-trend]', err?.message);
    res.setHeader('Cache-Control', `public, max-age=0, s-maxage=${RETRY_S}`);
    return res.status(503).json({ error: 'no price history right now' });
  }
}
