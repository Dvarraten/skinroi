// Extra Snipes markets from CSMarketAPI: an item's lowest ask (and best buy
// order, listings, 24 h sales) on Skinport, Market.CSGO, Waxpeer and
// White.market by default (CSMARKETAPI_SNIPES_MARKETS, their codes), and always
// CSFloat's lowest ask, only as a price to sell at (csfloat-lowest.js). They
// work like DMarket's aggregated prices: one more market to sell on, and an
// item deal when buying there at the lowest ask and selling elsewhere pays.
//
// CSMarketAPI has no bulk call and charges 1 credit per market per item, and
// the free plan has 20,000 credits a month. So per round only the
// CSMARKETAPI_SNIPES_PER_ROUND (default 4) uncached items most likely to be
// deals are looked up, each answer is cached 1 h (the page hides sell prices
// older than its "price age" filter, 60 min by default), and Snipes stops
// for the day at CSMARKETAPI_SNIPES_DAILY_CREDITS (default 480), leaving the
// rest of the day's budget for Compare markets (market-prices.js). Those are
// handed out through the day (pacedCap): all at once they were gone within a
// few hours after midnight UTC, and the prices too old to show an hour later.

import {
  csmarketKey, dailyBudget, fetchLatest, spendCredits, MARKET_INFO,
} from '../market-prices.js';
import { SNIPE_SELL_IDS } from '../../../src/shared/csmMarkets.js';
import { loadPlan, loadRecords, marketLink, recordRef } from '../csm/store.js';

// With Pro every item's saved prices (csm/store.js) come first, and only items whose
// record is old or missing are looked up, within the PRO_ limits.
const PRO_FRESH_MS = 2 * 60 * 60 * 1000;
const PRO_PER_ROUND = 8;
const PRO_DAILY = 25_000;
// Fresh for 1 h; kept 24 h and still used after that. Stale items are looked
// up again (after items with no entry) when the round and day have credits.
const FRESH_MS = 60 * 60 * 1000;
const KEEP_S = 24 * 60 * 60;
const DEFAULT_MARKETS = ['SKINPORT', 'MARKETCSGO', 'WAXPEER', 'WHITEMARKET'];
const key = (name) => `skinroi:snipes:csm:${name}`;

export function snipeMarkets(env = process.env) {
  const list = String(env.CSMARKETAPI_SNIPES_MARKETS || '')
    .split(',').map((s) => s.trim().toUpperCase()).filter((m) => /^[A-Z0-9]{2,20}$/.test(m));
  const codes = list.length ? [...new Set(list)] : DEFAULT_MARKETS;
  return codes.map((code) => ({ code, id: MARKET_INFO[code]?.id || code.toLowerCase() }));
}

// What a lookup asks for: those and CSFloat, whose listings to buy come from
// the extension's feed instead.
const lookupMarkets = (env) => [...snipeMarkets(env).filter((m) => m.code !== 'CSFLOAT'), { code: 'CSFLOAT', id: 'csfloat' }];
// Prices scan.js has from elsewhere, or that only come along from the saved records.
const OWN = new Set(['youpin', 'buff163', 'dmarket', 'csfloat']);
const EXTRA = Object.entries(MARKET_INFO).filter(([, { id }]) => SNIPE_SELL_IDS.includes(id) && !OWN.has(id)).map(([code, { id }]) => ({ code, id }));

// Our market ids, for scan.js's list of sell markets.
export function snipeMarketIds(env = process.env) {
  return csmarketKey(env) ? snipeMarkets(env).map((m) => m.id).filter((id) => id !== 'csfloat') : [];
}

const intEnv = (v, d) => (Number.isFinite(Number(v)) && v !== '' && v != null ? Number(v) : d);

// How much of the day's cap may be spent by now: an hour's share more for
// every hour. What a quiet night leaves unspent is there in the morning.
export function pacedCap(cap, now) {
  return Math.floor((cap * (new Date(now).getUTCHours() + 1)) / 24);
}

// A normalized CSMarketAPI row → a sell-market ref like DMarket's. updatedAt is
// when CSMarketAPI read the market (it can be hours ago), not when we asked.
export function rowToRef(row, at) {
  if (!row || row.available === false || row.askUsd == null) return null;
  return {
    priceUsd: row.askUsd,
    askUsd: row.askUsd,
    bidUsd: row.bidUsd ?? null,
    count: row.listings ?? null,
    bidCount: row.bidVolume ?? null,
    volume24h: row.volume24h ?? null,
    url: row.link || null,
    updatedAt: row.at ? Math.min(row.at, at) : at,
  };
}

// A saved record as an entry like a lookup's.
function recordEntry(record, markets, name, links) {
  return Object.fromEntries(markets.map(({ id, code }) => {
    const ref = recordRef(record, code);
    return [id, ref && { ...ref, url: marketLink(links, code, name) }];
  }));
}

// items: [{ name, priority }] (higher priority first). Returns
// { refs: Map(name → { [marketId]: ref | null }), warning }.
export async function loadCsmarketRefs(redis, items, { env = process.env, fetchImpl = fetch, now = Date.now() } = {}) {
  const refs = new Map();
  if (!csmarketKey(env) || !items.length) return { refs, warning: null };
  const markets = lookupMarkets(env);
  const names = [...new Set(items.map((i) => i.name))];
  const cached = await redis.mget(...names.map(key));
  const fresh = new Set();
  const age = new Map();
  names.forEach((n, i) => {
    const v = cached[i];
    if (!v) return;
    const { cachedAt, ...entry } = v;
    refs.set(n, entry);
    age.set(n, cachedAt || 0);
    if (now - (cachedAt || 0) < FRESH_MS) fresh.add(n);
  });
  const plan = await loadPlan(redis, now);
  const pro = Boolean(plan?.pro);
  for (const [n, record] of await loadRecords(names, now)) {
    if (record.main <= (age.get(n) || 0) || now - record.main > KEEP_S * 1000) continue;
    refs.set(n, recordEntry(record, [...EXTRA, ...markets], n, plan.links));
    age.set(n, record.main);
    if (now - record.main < PRO_FRESH_MS) fresh.add(n);
  }

  const perRound = pro ? PRO_PER_ROUND : intEnv(env.CSMARKETAPI_SNIPES_PER_ROUND, 4);
  const cap = pacedCap(pro ? PRO_DAILY : Math.min(intEnv(env.CSMARKETAPI_SNIPES_DAILY_CREDITS, 480), dailyBudget(env)), now);
  // No entry first, then stale ones, each by priority.
  const missing = [...items]
    .filter((i) => !fresh.has(i.name))
    .sort((a, b) => (refs.has(a.name) - refs.has(b.name)) || (b.priority - a.priority) || (age.get(a.name) || 0) - (age.get(b.name) || 0))
    .map((i) => i.name)
    .filter((n, i, all) => all.indexOf(n) === i)
    .slice(0, perRound);

  let warning = null;
  const due = [];
  for (const name of missing) {
    if (!(await spendCredits(redis, markets.length, cap, now))) break;
    due.push(name);
  }
  const results = await Promise.allSettled(
    due.map((name) => fetchLatest(redis, { name, markets: markets.map((m) => m.code) }, { env, fetchImpl, now })),
  );
  const pipe = redis.pipeline();
  results.forEach((r, i) => {
    const name = due[i];
    if (r.status !== 'fulfilled') {
      if (!refs.has(name)) warning = `CSMarketAPI: ${r.reason?.message || r.reason}`;
      return;
    }
    const entry = {};
    for (const m of markets) entry[m.id] = rowToRef(r.value.find((row) => row.market === m.id), now);
    refs.set(name, { ...refs.get(name), ...entry });
    pipe.set(key(name), { ...entry, cachedAt: now }, { ex: KEEP_S });
  });
  if (results.some((r) => r.status === 'fulfilled')) await pipe.exec();
  if (warning) console.warn('[snipes]', warning);
  return { refs, warning };
}
