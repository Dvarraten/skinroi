// Undercut alerts: a Discord message when someone lists one of the owner's own
// CSFloat listings cheaper. Only for the skins picked on the page (CSFloat Watch,
// Undercut); SkinROI hands out the picks with every check-in.
//
//   1. the owner's public stall, GET /users/{steamId}/stall, has what is listed;
//   2. GET /listings/{id}/similar gives the 10 cheapest copies of the same item.
// Both have budgets of their own (50000, and 20 a minute), so the feed is never
// slowed down. Copies of a Doppler only count when the phase is the same.
//
// Being undercut already when a skin is picked, or after the owner changed
// their own price, is not news: the page shows it, no message.
//
// Like watch.js: no network or clock of its own.

import { normalizeCsfloatListings } from '../../api/_lib/snipes/csfloat.js';
import { itemKey } from '../../api/_lib/snipes/normalize.js';
import { csfloatListingsPath } from './config.js';

const MIN = 60 * 1000;
const STALL_MS = 2 * MIN;
const CHECK_MS = 2 * MIN;
// Each takes 4 s, and a round should fit before the next feed call.
const CHECKS_PER_RUN = 3;
// While an item is undercut, a still lower price is told at most this often.
const AGAIN_MS = 60 * MIN;
const REPORT_MS = 10 * MIN;
const STALL_PAGE = 40;
const STALL_PAGES = 10;

const below = (a, b) => a < b - 0.005;
const normalize = (rows) => normalizeCsfloatListings((rows || []).filter((r) => r.type === 'buy_now' && (!r.state || r.state === 'listed')));
const keyOf = (l) => itemKey(l.name, l.phase);

// Listings → one row per item, with the owner's cheapest copy of it.
export function groupStall(listings) {
  const rows = new Map();
  for (const l of listings) {
    const key = keyOf(l);
    const old = rows.get(key);
    const mine = old && old.priceUsd <= l.priceUsd ? old
      : { key, name: l.name, phase: l.phase, image: l.image, id: String(l.listingId), priceUsd: l.priceUsd, float: l.float };
    rows.set(key, { ...mine, count: (old?.count || 0) + 1 });
  }
  return [...rows.values()].sort((a, b) => b.priceUsd - a.priceUsd);
}

// store: { read(), write(obj) }, its own file. notify.undercut(u) sends the message.
export function createUndercut({ stallFetch, similarFetch, skinroi, notify, store, now = Date.now, log = () => {} }) {
  const saved = store.read();
  let steamId = null;
  let picks = new Set();
  let stall = [];
  let stallAt = 0;
  let error = null;
  const lows = new Map(); // key → { priceUsd (null = nobody else), float, id, cheaper, at }
  // key → what the owner knows: { mine, low (null = was cheapest), at }
  const told = new Map(Object.entries(saved.told || {}));
  let reported = null;
  let reportedAt = 0;
  const save = () => store.write({ told: Object.fromEntries(told) });

  async function readStall() {
    stallAt = now();
    const rows = [];
    let cursor = null;
    for (let page = 0; page < STALL_PAGES; page += 1) {
      const res = await stallFetch(`/api/v1/users/${steamId}/stall?limit=${STALL_PAGE}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
      if (!res.ok) {
        error = `CSFloat did not show your listings (HTTP ${res.status}). Is your stall public there?`;
        return;
      }
      const json = await res.json();
      rows.push(...(json?.data || []));
      cursor = json?.cursor;
      if (!cursor || !json.data?.length || rows.length >= (json.total_count ?? Infinity)) break;
    }
    error = null;
    stall = groupStall(normalize(rows));
    const listed = new Set(stall.map((s) => s.key));
    for (const map of [lows, told]) for (const key of map.keys()) if (!listed.has(key)) map.delete(key);
  }

  async function check(mine) {
    const res = await similarFetch(`${csfloatListingsPath}/${mine.id}/similar`);
    // Just sold or taken down: the next stall tells.
    if (res.status === 404) return;
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    const rows = (Array.isArray(json) ? json : json?.data || []).filter((r) => String(r?.seller?.steam_id) !== steamId);
    const rivals = normalize(rows).filter((l) => keyOf(l) === mine.key).sort((a, b) => a.priceUsd - b.priceUsd);
    const low = rivals[0];
    lows.set(mine.key, {
      priceUsd: low?.priceUsd ?? null, float: low?.float ?? null, id: low ? String(low.listingId) : null,
      cheaper: rivals.filter((l) => below(l.priceUsd, mine.priceUsd)).length, at: now(),
    });
    await judge(mine, low);
  }

  async function judge(mine, low) {
    const cut = low && below(low.priceUsd, mine.priceUsd) ? low.priceUsd : null;
    const was = told.get(mine.key);
    const know = (at = was?.at || 0) => told.set(mine.key, { mine: mine.priceUsd, low: cut, at });
    if (!was || was.mine !== mine.priceUsd || cut == null) return know();
    if (was.low != null && !below(cut, was.low)) return know();
    if (was.low != null && now() - was.at < AGAIN_MS) return undefined;
    log(`UNDERCUT ${mine.key}: $${cut.toFixed(2)}, yours $${mine.priceUsd.toFixed(2)}`);
    // Not known until it is sent, so a failed message is tried again.
    if (notify.enabled) {
      await notify.undercut({
        ...mine, lowUsd: cut, lowFloat: low.float, lowId: String(low.listingId), cheaper: lows.get(mine.key).cheaper,
      });
    }
    return know(now());
  }

  async function report() {
    const items = stall.map((s) => {
      const low = picks.has(s.key) ? lows.get(s.key) : null;
      return { ...s, lowUsd: low?.priceUsd ?? null, lowId: low?.id ?? null, cheaper: low?.cheaper ?? 0, checkedAt: low?.at ?? null };
    });
    const facts = JSON.stringify([error, items.map(({ checkedAt, ...rest }) => [rest, !!checkedAt])]);
    if (facts === reported && now() - reportedAt < REPORT_MS) return;
    await skinroi.watchCheckIn({ stall: { items, error } });
    reported = facts;
    reportedAt = now();
  }

  return {
    // The answer of any check-in.
    use(answer) {
      if (answer?.steamId) steamId = String(answer.steamId);
      if (!Array.isArray(answer?.undercut)) return;
      picks = new Set(answer.undercut);
      for (const key of told.keys()) if (!picks.has(key)) told.delete(key);
    },
    // A few calls per round. Never throws.
    async run() {
      if (!steamId) return;
      try {
        if (now() - stallAt >= STALL_MS) await readStall();
        const age = (s) => now() - (lows.get(s.key)?.at || 0);
        const due = stall.filter((s) => picks.has(s.key) && age(s) >= CHECK_MS)
          .sort((a, b) => age(b) - age(a)).slice(0, CHECKS_PER_RUN);
        for (const s of due) await check(s);
      } catch (err) {
        log(`undercut: ${err.message || err}`);
      }
      try {
        save();
        await report();
      } catch (err) {
        log(`undercut, SkinROI: ${err.message || err}`);
      }
    },
  };
}
