// The owner's CSFloat listing watch. A program on the owner's computer
// (worker/src/watch.js) reads the newest CSFloat listings, decides which ones
// deserve an alert (src/shared/listingWatch.js) and sends the Discord message
// itself. The server only
//   - hands out Buff163 / YouPin prices from the same caches as Snipes,
//   - keeps the settings the owner edits on the page, and
//   - keeps the latest alerts and the program's status for the page.
//
// Redis keys, one writer each so nothing overwrites anything else:
//   skinroi:watch:cfg:{steamId}   settings (written by the page)
//   skinroi:watch:log:{steamId}   { alerts, status, updatedAt } (written by the program, 7 d TTL)
//   skinroi:watch:limits:{steamId} the last 20 times CSFloat rate limited it (30 d TTL).
//                                 Small and on its own, since every page asks for it.
//   skinroi:watch:day:{steamId}:{day} how that day's alerts (UTC) turned out: a hash of
//                                 listing id → alert + outcome (written by the program,
//                                 45 d TTL). A hash, so one change never rewrites the day.
//   skinroi:watch:undercut:{steamId} item keys to send undercut alerts for (written by the page)
//   skinroi:watch:stall:{steamId} the owner's CSFloat listings and the lowest price beside
//                                 them (written by the program, 7 d TTL)

import { getRedis } from '../redis.js';
import { loadCsfloatTrades } from '../csfloat-trades.js';
import { cleanWatchSettings } from '../../../src/shared/listingWatch.js';
import { itemKey, normalizePhase } from './normalize.js';
import { getReferencePrices } from './reference.js';

const cfgKey = (steamId) => `skinroi:watch:cfg:${steamId}`;
const logKey = (steamId) => `skinroi:watch:log:${steamId}`;
const limitsKey = (steamId) => `skinroi:watch:limits:${steamId}`;
const picksKey = (steamId) => `skinroi:watch:undercut:${steamId}`;
const stallKey = (steamId) => `skinroi:watch:stall:${steamId}`;
const dayKey = (steamId, day) => `skinroi:watch:day:${steamId}:${day}`;
const utcDay = (ms) => new Date(ms).toISOString().slice(0, 10);
const DAY_MS = 24 * 60 * 60 * 1000;
const RESULTS_TTL_S = 45 * 24 * 60 * 60;
const MAX_RESULTS = 200;
export const MAX_RESULT_DAYS = 31;
const LIMITS_TTL_S = 30 * 24 * 60 * 60;
const MAX_LIMITS = 20;
const LOG_TTL_S = 7 * 24 * 60 * 60;
const MAX_ALERTS = 100;
const MAX_ITEMS = 100;
const MAX_STALL = 400;
const STEAM_IMG = 'https://community.cloudflare.steamstatic.com/economy/image/';

const str = (v, max = 200) => (typeof v === 'string' && v ? v.slice(0, max) : null);
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

// What the page shows. since: the updatedAt it already has.
export async function loadWatch(steamId, since = 0) {
  const [cfg, log, limits] = await getRedis().mget(cfgKey(steamId), logKey(steamId), limitsKey(steamId));
  const settings = cleanWatchSettings(cfg);
  if (since && log?.updatedAt === since) return { unchanged: true, settings, updatedAt: since };
  return { settings, alerts: log?.alerts || [], status: log?.status || null, limits: limits || [], updatedAt: log?.updatedAt || 0 };
}

// For the warning in the navigation, asked for on every page: one small read.
export async function loadWatchLimits(steamId) {
  return { limits: (await getRedis().get(limitsKey(steamId))) || [] };
}

// The alerts of the last `days` days with how they turned out, newest first.
// What the program can't see is added here: listings in the owner's CSFloat
// trades on the server (a trade's contract id is the listing's id).
export async function loadWatchResults(steamId, days, now = Date.now()) {
  const n = Math.min(MAX_RESULT_DAYS, Math.max(1, Math.floor(days) || 1));
  const pipe = getRedis().pipeline();
  // One more, since the owner's day starts before or after the UTC day.
  for (let i = 0; i <= n; i += 1) pipe.hgetall(dayKey(steamId, utcDay(now - i * DAY_MS)));
  const [rows, trades] = await Promise.all([pipe.exec(), loadCsfloatTrades(steamId)]);
  const bought = new Map(trades.filter((t) => t.side === 'incoming' && t.listingId).map((t) => [t.listingId, t]));
  const results = rows.flatMap((day) => Object.values(day || {})).filter((r) => r?.id).map((r) => {
    const t = !r.boughtUsd && bought.get(r.id);
    return t ? { ...r, state: 'sold', boughtUsd: t.priceUsd, boughtAt: r.soldAt || r.foundAt } : r;
  });
  return { results: results.sort((a, b) => b.foundAt - a.foundAt) };
}

async function saveResults(redis, steamId, list, now) {
  const byDay = new Map();
  for (const r of list) {
    if (r.foundAt > now + DAY_MS || r.foundAt < now - RESULTS_TTL_S * 1000) continue;
    const day = utcDay(r.foundAt);
    byDay.set(day, { ...byDay.get(day), [r.id]: r });
  }
  if (!byDay.size) return;
  const pipe = redis.pipeline();
  for (const [day, fields] of byDay) {
    pipe.hset(dayKey(steamId, day), fields);
    pipe.expire(dayKey(steamId, day), RESULTS_TTL_S);
  }
  await pipe.exec();
}

export async function saveWatchSettings(steamId, raw) {
  const settings = cleanWatchSettings(raw);
  await getRedis().set(cfgKey(steamId), settings);
  return { settings };
}

// The Undercut tab: what is listed on CSFloat and which of it is watched.
export async function loadUndercut(steamId) {
  const [picks, stall] = await getRedis().mget(picksKey(steamId), stallKey(steamId));
  return { picks: picks || [], stall: stall || null };
}

export async function saveUndercutPicks(steamId, raw) {
  const picks = [...new Set((Array.isArray(raw) ? raw : []).map((k) => str(k)).filter(Boolean))].slice(0, MAX_STALL);
  await getRedis().set(picksKey(steamId), picks);
  return { picks };
}

function cleanStall(s, now) {
  const items = (Array.isArray(s.items) ? s.items : []).slice(0, MAX_STALL).map((i) => {
    const name = str(i?.name);
    const priceUsd = num(i?.priceUsd);
    if (!name || !(priceUsd > 0)) return null;
    const phase = normalizePhase(i.phase);
    const image = str(i.image, 1000);
    return {
      key: itemKey(name, phase), name, phase, priceUsd,
      image: image?.startsWith(STEAM_IMG) ? image : null,
      count: num(i.count) || 1,
      lowUsd: num(i.lowUsd),
      lowId: /^\d+$/.test(i.lowId) ? String(i.lowId) : null,
      cheaper: num(i.cheaper) || 0,
      checkedAt: num(i.checkedAt),
    };
  }).filter(Boolean);
  return { items, error: str(s.error, 300), at: now };
}

// One call from the program: { items: [{ name, phase }], alerts, results, limits,
// status, stall, history }. history: true asks for the alerts stored here.
// Everything is optional. The answer always has the current settings, so an
// edit on the page reaches the program with its next call.
export async function watchCheckIn(steamId, body, now = Date.now()) {
  const redis = getRedis();
  const alerts = (Array.isArray(body?.alerts) ? body.alerts : []).map(cleanAlert).filter(Boolean);
  const writesLog = alerts.length > 0 || !!body?.status;

  const [cfg, picks, log = null] = await redis.mget(
    cfgKey(steamId), picksKey(steamId), ...(writesLog || body?.history ? [logKey(steamId)] : []),
  );
  if (body?.stall && typeof body.stall === 'object') {
    await redis.set(stallKey(steamId), cleanStall(body.stall, now), { ex: LOG_TTL_S });
  }

  if (writesLog) {
    // Sent again with the same id = the program learned more about it.
    const byId = new Map((log?.alerts || []).map((a) => [a.id, a]));
    for (const a of alerts) byId.set(a.id, a);
    await redis.set(logKey(steamId), {
      alerts: [...byId.values()].sort((a, b) => b.foundAt - a.foundAt).slice(0, MAX_ALERTS),
      status: cleanStatus(body.status, now) || log?.status || null,
      updatedAt: now,
    }, { ex: LOG_TTL_S });
  }

  const results = (Array.isArray(body?.results) ? body.results : []).slice(0, MAX_RESULTS).map(cleanResult).filter(Boolean);
  if (results.length) await saveResults(redis, steamId, results, now);

  const limits = (Array.isArray(body?.limits) ? body.limits : []).map(cleanLimit).filter(Boolean);
  if (limits.length) {
    // Keyed by time, so one sent twice (its answer got lost) counts once.
    const byAt = new Map([...((await redis.get(limitsKey(steamId))) || []), ...limits].map((l) => [l.at, l]));
    await redis.set(limitsKey(steamId), [...byAt.values()].sort((a, b) => b.at - a.at).slice(0, MAX_LIMITS), { ex: LIMITS_TTL_S });
  }

  const { refs, warning } = await watchPrices(redis, body?.items);
  return { settings: cleanWatchSettings(cfg), undercut: picks || [], steamId, refs, warning, ...(body?.history ? { history: log?.alerts || [] } : {}) };
}

async function watchPrices(redis, items) {
  const wanted = new Map();
  for (const i of (Array.isArray(items) ? items : []).slice(0, MAX_ITEMS)) {
    const name = str(i?.name);
    if (!name) continue;
    const phase = normalizePhase(i.phase);
    const key = itemKey(name, phase);
    wanted.set(key, { name, phase, key });
  }
  if (!wanted.size) return { refs: {}, warning: null };
  try {
    const found = await getReferencePrices(redis, [...wanted.values()]);
    const refs = {};
    for (const key of wanted.keys()) {
      const r = found.get(key) || {};
      refs[key] = { buff163: slimRef(r.buff163), youpin: slimRef(r.youpin) };
    }
    return { refs, warning: found.warning || null };
  } catch (e) {
    console.warn('[watch] prices failed:', e.message);
    // No refs = the program asks again later.
    return { refs: {}, warning: 'Buff163 prices are unavailable right now' };
  }
}

// The fields the rules and the liquidity score need.
function slimRef(r) {
  if (!r?.askUsd) return null;
  return { askUsd: r.askUsd, priceUsd: r.priceUsd, bidUsd: r.bidUsd ?? null, count: r.count ?? null };
}

// "0.15-0.18", the float range a price was compared in.
const floatLabel = (v) => (/^\d\.\d\d-\d\.\d\d$/.test(v) ? v : null);

function cleanAlert(a) {
  const id = str(a?.id, 40);
  const name = str(a?.name);
  const priceUsd = num(a?.priceUsd);
  if (!id || !/^\d+$/.test(id) || !name || !(priceUsd > 0)) return null;
  const image = str(a.image, 1000);
  return {
    id,
    name,
    priceUsd,
    phase: normalizePhase(a.phase),
    float: num(a.float),
    paintSeed: num(a.paintSeed),
    stickers: num(a.stickers) || 0,
    image: image?.startsWith(STEAM_IMG) ? image : null,
    listedAt: num(a.listedAt),
    foundAt: num(a.foundAt) || Date.now(),
    buffUsd: num(a.buffUsd),
    youpinUsd: num(a.youpinUsd),
    orderUsd: num(a.orderUsd),
    liquidity: num(a.liquidity),
    trendPct: num(a.trendPct),
    score: num(a.score),
    reasons: (Array.isArray(a.reasons) ? a.reasons : [])
      .filter((r) => ['buff', 'youpin', 'next', 'order'].includes(r?.type) && num(r.pct) != null)
      .slice(0, 3)
      .map((r) => ({ type: r.type, pct: r.pct, refUsd: num(r.refUsd), range: floatLabel(r.range) })),
  };
}

// An alert with its outcome, without its picture and empty fields: a month of
// these is read at once.
function cleanResult(r) {
  const alert = cleanAlert(r);
  if (!alert) return null;
  const out = {
    ...alert,
    image: null,
    reasons: alert.reasons.map(({ type, pct }) => ({ type, pct })),
    state: ['listed', 'sold', 'gone'].includes(r.state) ? r.state : 'listed',
    soldAt: num(r.soldAt),
    soldUsd: num(r.soldUsd),
    boughtAt: num(r.boughtAt),
    boughtUsd: num(r.boughtUsd),
  };
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v != null));
}

// kind: '429' = refused, 'quota' = the last call of CSFloat's window was used.
function cleanLimit(l) {
  const at = num(l?.at);
  if (!(at > 0) || !['429', 'quota'].includes(l.kind)) return null;
  return {
    at,
    until: num(l.until),
    kind: l.kind,
    call: ['feed', 'lowest', 'orders', 'check', 'account', 'trend', 'trades', 'undercut', 'stall'].includes(l.call) ? l.call : null,
    calls10m: num(l.calls10m),
    limit: num(l.limit),
    left: num(l.left),
  };
}

function cleanStatus(s, now) {
  if (!s || typeof s !== 'object') return null;
  return {
    at: now,
    account: str(s.account, 60),
    checked: num(s.checked) || 0,
    skipped: num(s.skipped) || 0,
    pausedUntil: num(s.pausedUntil),
    error: str(s.error, 300),
    discord: s.discord === true,
    off: s.off === true,
    startedAt: num(s.startedAt),
  };
}
