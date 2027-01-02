// The owner's list of who has signed in (Site statistics): how often each
// account visits, whether the extension is paired and what it has been used
// for. Counts only: never item names, prices, amounts or keys.
//
// Counted per account (nothing for the owner, nothing outside production):
//   skinroi:stats:acct:{steamId}   hash: visits, first, seen, p:{page} (how many page
//                                  loads opened it). Gone 180 days after the last visit
//   skinroi:stats:visit:{steamId}  a visit is under way (30 min), so reloads
//                                  don't count as new ones
// Worked out from what the account has saved:
//   skinroi:stats:portfolios       hash: steamId → { v, held, sold, imported, cash },
//                                  read again only when the portfolio's version changed
//   skinroi:stats:accounts-cache   the finished list (10 min)
import { fillProfiles } from './profile.js';
import { getRedis } from './redis.js';
import { JOINED, SEEN, USERS, dropOldJoined, isAdmin, statsEnabled } from './stats.js';

const VISIT_S = 30 * 60;
const ACCOUNT_TTL_S = 180 * 24 * 3600;
const CACHE_TTL_S = 600;
const UNFINISHED_TTL_S = 60; // some names are still missing: try again soon
export const PORTFOLIOS = 'skinroi:stats:portfolios';
export const ACCOUNTS_CACHE = 'skinroi:stats:accounts-cache';
const acctKey = (id) => `skinroi:stats:acct:${id}`;

// Portfolio is left out: every visit starts there.
export const COUNTED_PAGES = [
  'sold', 'handleItems', 'snipes', 'analytics', 'add', 'import', 'update-inventory',
  'about', 'settings', 'connections', 'collection',
];

// A signed-in app load: 1 command, 5 when it starts a new visit.
export async function trackVisit(steamId, now = Date.now()) {
  if (!statsEnabled() || !steamId || isAdmin(steamId)) return;
  const redis = getRedis();
  const isNew = await redis.set(`skinroi:stats:visit:${steamId}`, 1, { nx: true, ex: VISIT_S });
  if (!isNew) return;
  const p = redis.pipeline();
  p.hincrby(acctKey(steamId), 'visits', 1);
  p.hset(acctKey(steamId), { seen: now });
  p.hsetnx(acctKey(steamId), 'first', now);
  p.expire(acctKey(steamId), ACCOUNT_TTL_S);
  await p.exec();
}

// The site says once per page load that a page was opened: 1 command.
export async function trackPage(steamId, page) {
  if (!statsEnabled() || !steamId || isAdmin(steamId) || !COUNTED_PAGES.includes(page)) return;
  await getRedis().hincrby(acctKey(steamId), `p:${page}`, 1);
}

// How many of each, never what. "imported" as in src/utils/steamImport.js.
export function countPortfolio(items) {
  const out = { held: 0, sold: 0, imported: 0, cash: 0 };
  for (const it of Array.isArray(items) ? items : []) {
    if (!it) continue;
    if (it.isTransaction) { out.cash += 1; continue; }
    out[it.sold ? 'sold' : 'held'] += 1;
    if (it.addedVia === 'steam-import' || (it.assetid && !it.addedVia && typeof it.acquiredAt !== 'number')) out.imported += 1;
  }
  return out;
}

async function mgetAll(redis, keys, size) {
  const out = [];
  for (let i = 0; i < keys.length; i += size) out.push(...await redis.mget(...keys.slice(i, i + size)));
  return out;
}

// Counts per account. Portfolios are big, so only changed ones are read.
async function portfolioCounts(redis, ids) {
  const versions = await mgetAll(redis, ids.map((id) => `skinroi:items-ver:${id}`), 500);
  const known = (await redis.hgetall(PORTFOLIOS)) || {};
  const counts = {};
  const changed = [];
  ids.forEach((id, i) => {
    const v = Number(versions[i]) || 0;
    if (known[id]?.v === v) counts[id] = known[id];
    else changed.push([id, v]);
  });
  for (let i = 0; i < changed.length; i += 10) {
    const part = changed.slice(i, i + 10);
    const lists = await redis.mget(...part.map(([id]) => `skinroi:items:${id}`));
    const fresh = Object.fromEntries(part.map(([id, v], j) => [id, { v, ...countPortfolio(lists[j]) }]));
    await redis.hset(PORTFOLIOS, fresh);
    Object.assign(counts, fresh);
  }
  return counts;
}

const toMap = (flat) => {
  const map = new Map();
  for (let i = 0; i < (flat || []).length; i += 2) map.set(String(flat[i]), Number(flat[i + 1]));
  return map;
};

// Everyone who has signed in except the owner, last visit first.
export async function readAccounts({ refresh = false } = {}) {
  const redis = getRedis();
  if (!refresh) {
    const cached = await redis.get(ACCOUNTS_CACHE);
    if (Array.isArray(cached)) return cached;
  }
  await dropOldJoined(redis);
  const [members, joinedRows, seenRows] = await redis.pipeline()
    .smembers(USERS)
    .zrange(JOINED, 0, -1, { withScores: true })
    .zrange(SEEN, 0, -1, { withScores: true })
    .exec();
  const ids = (members || []).map(String).filter((id) => /^\d{17}$/.test(id) && !isAdmin(id)); // not the '0' marker, not the owner
  if (!ids.length) return [];
  const joined = toMap(joinedRows);
  const seen = toMap(seenRows);

  const [profiles, extensions, collections, portfolios] = await Promise.all([
    mgetAll(redis, ids.map((id) => `skinroi:profile:${id}`), 500),
    mgetAll(redis, ids.map((id) => `skinroi:ext-info:${id}`), 500),
    mgetAll(redis, ids.map((id) => `skinroi:pub:${id}`), 500),
    portfolioCounts(redis, ids),
  ]);
  const p = redis.pipeline();
  ids.forEach((id) => { p.hgetall(acctKey(id)); p.exists(`skinroi:conn:${id}`); });
  const perAccount = await p.exec();

  const missing = ids.filter((id, i) => !profiles[i]?.personaName);
  const filled = missing.length ? await fillProfiles(missing) : {};

  const accounts = ids.map((steamId, i) => {
    const profile = filled[steamId] || profiles[i];
    const acct = perAccount[2 * i] || {};
    const ext = extensions[i];
    const { held = 0, sold = 0, imported = 0, cash = 0 } = portfolios[steamId] || {};
    // The profile is read again on a visit (at most daily), so its date is a
    // last visit from before visits were counted. A public collection can
    // refresh it too, so it says nothing for those accounts.
    const profileAt = collections[i] ? 0 : Number(profiles[i]?.at) || 0;
    return {
      steamId,
      name: profile?.personaName || null,
      avatarUrl: profile?.avatarUrl || null,
      joinedAt: joined.get(steamId) || null,
      seenAt: Math.max(Number(acct.seen) || 0, seen.get(steamId) || 0, profileAt) || null,
      visits: Number(acct.visits) || 0,
      firstVisitAt: Number(acct.first) || null,
      pages: Object.fromEntries(COUNTED_PAGES.filter((k) => acct[`p:${k}`]).map((k) => [k, Number(acct[`p:${k}`])])),
      // Picked field by field: ext-info also holds the extension's secret.
      extension: ext ? { version: ext.extVersion || null, lastSeen: ext.lastSeen || null, pairedAt: ext.pairedAt || null } : null,
      held, sold, imported, cash,
      linkedMarket: Number(perAccount[2 * i + 1]) === 1,
      collection: collections[i]?.enabled === true,
    };
  }).sort((a, b) => (b.seenAt || 0) - (a.seenAt || 0) || a.steamId.localeCompare(b.steamId));
  const unfinished = accounts.some((a) => !a.name);
  await redis.set(ACCOUNTS_CACHE, accounts, { ex: unfinished ? UNFINISHED_TTL_S : CACHE_TTL_S });
  return accounts;
}
