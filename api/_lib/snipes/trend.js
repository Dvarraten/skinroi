// The price trend behind a deal in Snipes: the lowest listing over time on the market it
// is bought on and the one it is sold on, from CSMarketAPI's listing history.
//
//   GET /api/snipes?trend=1&name=&phase=&markets=csfloat,youpin&days=30   (signed in)
//     → { name, phase, days, times: [ms], series: { csfloat: [cents | null], youpin: […] } }
//
// A history call costs 4 credits a market for 30 days and 8 for 90 (latest prices cost 1),
// so it is only made when someone opens a deal, is kept for hours and has a limit of its
// own inside the one every lookup shares (market-prices.js).
//
//   skinroi:snipes:trend:{days}:{markets}:{name}[|phase]   KEEP_S
//   skinroi:snipes:trend-credits:{day}                     credits used that UTC day
import { MARKET_INFO } from '../../../src/shared/csmMarkets.js';
import { getSessionSteamId } from '../auth.js';
import { needsPhase } from '../doppler-phase.js';
import { getRedis } from '../redis.js';
import { hit } from '../rate-limit.js';
import { isAdmin } from '../stats.js';
import { isPro } from '../csm/store.js';
import { checkAnswer, csmarketKey, dailyBudget, fail, MAX_NAME, PHASES, spendCredits } from '../market-prices.js';

const API = 'https://api.csmarketapi.com/v2/listings/history/aggregate';
const HOUR = 3600_000;
const DAY = 24 * HOUR;
// days → credits a market, and how far apart the points are.
const RANGES = { 30: { weight: 4, step: 6 * HOUR }, 90: { weight: 8, step: DAY } };
const KEEP_S = 3 * 3600;
export const TREND_DAILY_CREDITS = 6000;
const PER_ACCOUNT = 60; // lookups a day; the owner has no limit

const CODE = Object.fromEntries(Object.entries(MARKET_INFO).map(([code, { id }]) => [id, code]));

// The ends of the periods the points stand for; the last one is now.
export function pointTimes(days, now) {
  const { step } = RANGES[days];
  const times = [];
  for (let t = Math.ceil((now - days * DAY) / step) * step; t < now; t += step) times.push(t);
  return [...times, now];
}

// CSMarketAPI has a row for each change, newest first → one price per point, null when
// nothing was for sale. A point is the price that stood the middle of the time in its
// period, so one mispriced listing that sold in minutes makes no spike; the last is the
// newest price, as in the row above the graph.
export function seriesFrom(rows, times, step, phase = null) {
  const changes = (Array.isArray(rows) ? rows : [])
    .filter((r) => !phase || r?.phase === phase)
    .map((r) => ({ at: Date.parse(r?.fetched_at), cents: r?.available !== false && Number(r?.ask_price) > 0 ? Math.round(Number(r.ask_price) * 100) : null }))
    .filter((r) => Number.isFinite(r.at))
    .sort((a, b) => a.at - b.at);
  let i = 0;
  let current = null;
  return times.map((end, n) => {
    const start = n ? times[n - 1] : end - step;
    while (i < changes.length && changes[i].at <= start) current = changes[i++].cents;
    const held = [];
    let from = start;
    while (i < changes.length && changes[i].at <= end) {
      held.push([current, changes[i].at - from]);
      from = changes[i].at;
      current = changes[i++].cents;
    }
    held.push([current, end - from]);
    if (n === times.length - 1) return current;
    const priced = held.filter(([cents, ms]) => cents != null && ms > 0).sort((a, b) => a[0] - b[0]);
    let left = priced.reduce((sum, [, ms]) => sum + ms, 0) / 2;
    for (const [cents, ms] of priced) {
      left -= ms;
      if (left <= 0) return cents;
    }
    return null;
  });
}

const creditsKey = (now) => `skinroi:snipes:trend-credits:${new Date(now).toISOString().slice(0, 10)}`;

// Takes the credits from this page's own limit and the shared one, or throws.
async function reserve(redis, cost, { env, pro, now }) {
  const key = creditsKey(now);
  const used = await redis.incrby(key, cost);
  if (used === cost) await redis.expire(key, 2 * 86400);
  if (used <= TREND_DAILY_CREDITS && await spendCredits(redis, cost, dailyBudget(env, pro), now)) return;
  await redis.incrby(key, -cost);
  throw fail(429, 'No more price trends right now. Try again later.');
}

export async function loadTrend(redis, { name, phase = null, markets, days, steamId = null }, { env = process.env, fetchImpl = fetch, now = Date.now() } = {}) {
  const ids = [...new Set(markets)].sort(); // the same graph whichever of them is bought on
  const ck = `skinroi:snipes:trend:${days}:${ids.join('+')}:${name}${phase ? `|${phase}` : ''}`;
  const cached = await redis.get(ck);
  if (cached?.times) return cached;

  if (steamId && !isAdmin(steamId) && !hit(`trend:${steamId}`, PER_ACCOUNT, DAY, now)) {
    throw fail(429, `You have opened ${PER_ACCOUNT} price trends today. Try again tomorrow.`);
  }
  const { weight, step } = RANGES[days];
  const cost = weight * ids.length;
  await reserve(redis, cost, { env, pro: await isPro(redis, now), now });

  const url = new URL(API);
  url.searchParams.set('market_hash_name', name);
  for (const id of ids) url.searchParams.append('markets', CODE[id]);
  url.searchParams.set('currency', 'USD');
  // A minute short of the limit: a call that takes a moment must not cost the next step.
  url.searchParams.set('since', new Date(now - days * DAY + 60_000).toISOString());
  if (phase) url.searchParams.set('phase', phase);
  url.searchParams.set('key', csmarketKey(env));
  let status;
  let body;
  try {
    const r = await fetchImpl(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(15_000) });
    status = r.status;
    body = await r.json().catch(() => null);
  } catch {
    throw fail(502, 'CSMarketAPI did not answer');
  }
  // What they don't charge for goes back here too.
  if (status < 200 || status >= 300) await redis.incrby(creditsKey(now), -cost);
  const found = await checkAnswer(redis, { status, body, credits: cost, now });

  const times = pointTimes(days, now);
  const series = Object.fromEntries(ids.map((id) => [id, seriesFrom(found ? body?.series?.[CODE[id]] : [], times, step, phase)]));
  const result = { name, phase, days, times, series };
  await redis.set(ck, result, { ex: KEEP_S });
  return result;
}

export async function handleTrend(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const steamId = await getSessionSteamId(req);
  if (!steamId) return res.status(401).json({ error: 'not authenticated' });
  if (!csmarketKey()) return res.status(404).json({ error: 'Price trends are off (no CSMARKETAPI_KEY)' });
  const text = (v) => (typeof v === 'string' ? v.trim() : '');
  const name = text(req.query.name);
  const phase = text(req.query.phase) || null;
  const markets = text(req.query.markets).split(',');
  const days = Number(req.query.days) || 30;
  if (!name || name.length > MAX_NAME) return res.status(400).json({ error: 'bad name' });
  if (phase ? !PHASES.includes(phase) : needsPhase(name)) return res.status(400).json({ error: 'unknown phase' });
  if (markets.length > 2 || !markets.every((id) => Object.hasOwn(CODE, id))) return res.status(400).json({ error: 'unknown market' });
  if (!Object.hasOwn(RANGES, days)) return res.status(400).json({ error: 'days must be 30 or 90' });
  try {
    return res.json(await loadTrend(getRedis(), { name, phase, markets, days, steamId }));
  } catch (e) {
    if (e.expose) return res.status(e.status || 500).json({ error: e.message });
    throw e;
  }
}
