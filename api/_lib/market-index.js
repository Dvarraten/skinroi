// CS2 market index for the "CS2 market" chart on Analytics.
//
// A real market cap (Pricempire, CSMarketCap) multiplies each skin's price
// by how many copies exist. Valve doesn't publish supply, and the sites
// that estimate it sell it only in paid APIs, so this is a free stand-in:
// the sum of the lowest Buff163 ask of one copy of every skin (stickers,
// graffiti, patches, music kits and charms left out, and anything under
// $0.50). It moves with the market but is not a market cap in dollars.
//
// Source: csgotrader.app's free Buff163 dump (the same file Snipes falls
// back to) plus its Steam dump, whose 7/30/90-day average prices give the
// change over those windows from day one and seed a rough history.
//
// Served from GET /api/snipes?market=1 (public, CDN-cached; the Vercel Hobby
// plan allows only 12 functions).
//   → { rows: [{ d, v, n, est? }], change: { d7, d30, d90 }, updatedAt }
//
// Redis budget: one key, skinroi:marketidx (≤ 730 rows, ~40 KB), read at
// most every CDN window and rewritten at most every 6 h. Rebuilding needs
// two big downloads, so a lock keeps it to one instance at a time.

import { getRedis } from './redis.js';
import { fetchJson, toNumber } from './snipes/normalize.js';

export const KEY = 'skinroi:marketidx';
const LOCK_KEY = 'skinroi:marketidx:lock';
const BUFF_URL = 'https://prices.csgotrader.app/latest/buff163.json';
const STEAM_URL = 'https://prices.csgotrader.app/latest/steam.json';
export const MAX_DAYS = 730;
export const REFRESH_MS = 6 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const MIN_PRICE = 0.5;
// Not skins: their counts and prices swing with every new tournament.
const SKIP_RE = /^(Sticker|Sealed Graffiti|Graffiti|Patch|Music Kit|StatTrak™ Music Kit|Charm|Souvenir Charm)\b/;

export const day = (ms) => new Date(ms).toISOString().slice(0, 10);
const round = (n, p = 2) => Math.round(n * 10 ** p) / 10 ** p;
const pct = (now, then) => (then > 0 ? round((now / then - 1) * 100) : null);

// buff: { name: { starting_at: { price } } }, steam: { name: { last_24h, last_7d, last_30d, last_90d } }
export function computeIndex(buff, steam) {
  let v = 0;
  let n = 0;
  const s = { h: 0, d7: 0, d30: 0, d90: 0 };
  for (const [name, entry] of Object.entries(buff || {})) {
    if (SKIP_RE.test(name)) continue;
    const price = toNumber(entry?.starting_at?.price);
    if (!(price >= MIN_PRICE)) continue;
    v += price;
    n += 1;
    // Steam's averages, only over items that have all four windows, so the
    // ratios compare the same basket.
    const st = steam?.[name];
    const w = [st?.last_24h, st?.last_7d, st?.last_30d, st?.last_90d].map(toNumber);
    if (w.every((x) => x > 0)) {
      s.h += w[0]; s.d7 += w[1]; s.d30 += w[2]; s.d90 += w[3];
    }
  }
  if (!n) return null;
  return {
    v: round(v),
    n,
    // Steam's last-24h average against the window averages.
    ratios: s.h > 0 ? { d7: s.d7 / s.h, d30: s.d30 / s.h, d90: s.d90 / s.h } : null,
  };
}

// Adds or replaces today's row. The first time (no history yet) it also
// adds rough points 90, 30 and 7 days back from Steam's average prices,
// marked est, so the chart isn't empty on day one.
export function upsertRow(stored, idx, now = Date.now()) {
  const prev = stored && Array.isArray(stored.rows) ? stored.rows : [];
  let rows = prev.filter((r) => r && typeof r.d === 'string' && Number.isFinite(r.v));
  const today = day(now);
  const row = { d: today, v: idx.v, n: idx.n };
  if (!rows.some((r) => !r.est) && idx.ratios) {
    rows = [90, 30, 7].map((back) => ({
      d: day(now - back * DAY_MS),
      v: round(idx.v * idx.ratios[`d${back}`]),
      n: idx.n,
      est: true,
    }));
  }
  rows = rows.filter((r) => r.d !== today);
  rows.push(row);
  rows.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
  const change = idx.ratios
    ? { d7: pct(1, idx.ratios.d7), d30: pct(1, idx.ratios.d30), d90: pct(1, idx.ratios.d90) }
    : stored?.change || null;
  return { rows: rows.slice(-MAX_DAYS), change, updatedAt: now };
}

export function isStale(stored, now = Date.now()) {
  if (!stored?.updatedAt) return true;
  return now - stored.updatedAt >= REFRESH_MS || day(stored.updatedAt) !== day(now);
}

// Warm instances answer from memory while the stored copy is fresh.
let memo = null;
export function resetMarketIndexForTests() { memo = null; }

export async function loadMarketIndex({ fetcher = fetchJson, now = Date.now() } = {}) {
  if (memo && !isStale(memo, now)) return memo;
  const redis = getRedis();
  let stored = await redis.get(KEY);
  if (isStale(stored, now) && (await redis.set(LOCK_KEY, '1', { nx: true, ex: 10 * 60 }))) {
    try {
      const [buff, steam] = await Promise.all([
        fetcher(BUFF_URL, {}, 20000),
        fetcher(STEAM_URL, {}, 20000).catch(() => null),
      ]);
      const idx = computeIndex(buff, steam);
      if (idx) {
        stored = upsertRow(stored, idx, now);
        await redis.set(KEY, stored);
        await redis.del(LOCK_KEY);
      }
    } catch (e) {
      // Keep serving what we have. The lock stays, so the big downloads are
      // retried after 10 min instead of on every request.
      console.error('[market-index] refresh failed:', e?.message || e);
    }
  }
  if (stored) memo = stored;
  return stored || { rows: [], change: null, updatedAt: null };
}
