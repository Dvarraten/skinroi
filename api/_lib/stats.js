// Owner-only site statistics, kept as daily aggregate counters in Redis.
//
// Privacy: no cookies, no localStorage, no per-visitor log. A visitor is
// counted once a day by a HyperLogLog of sha256(daily salt + IP + user agent).
// The salt is derived from SESSION_SECRET and the date and never stored, so
// yesterday's hashes can't be linked to today's, and the HyperLogLog itself
// only holds a few bits per hash. Only counts are kept.
//
// Redis budget (free plan): a repeat view the same day costs 2 commands, a new
// visitor of the day about 6, a login 2-3. Daily keys expire on their own.
// Nothing is written outside production (VERCEL_ENV), so `vercel dev` and
// previews never touch the counters; set STATS_ENABLED=1 to test locally.
//
// Keys:
//   skinroi:stats:d:{day}   hash: views, landing, demo, guest, logins, signups,
//                           ref:{source}, c:{country}, dev:{mobile|desktop},
//                           cmp:{utm_campaign} (new visitors),
//                           su:{source}, suc:{utm_campaign} (new accounts)
//   skinroi:stats:uv:{day}  HyperLogLog of visitor hashes
//   skinroi:stats:au:{day}  HyperLogLog of signed-in Steam IDs (active users)
//   skinroi:stats:users     set of every Steam ID that has signed in
//   skinroi:stats:joined    sorted set: accounts by when they were created, the
//                           last RETENTION_DAYS (how far new accounts get)
//   skinroi:stats:seen      the same accounts by when they last opened the site
//   skinroi:stats:notes     the owner's notes on days [{ id, day, text }]
//   skinroi:stats:cache     the admin summary (10 min)
import { createHash, createHmac, randomUUID } from 'crypto';
import { getRedis } from './redis.js';

const DAY_TTL_S = 400 * 24 * 3600;   // daily counters: a bit over a year
const HLL_TTL_S = 100 * 24 * 3600;   // unique-visitor sets: 100 days
const CACHE_TTL_S = 600;
const SUMMARY_DAYS = 30;
const RETENTION_DAYS = 60;
const DAY_MS = 86400000;
const JOINED = 'skinroi:stats:joined';
const SEEN = 'skinroi:stats:seen';
const NOTES = 'skinroi:stats:notes';
const MAX_NOTES = 100;

const BOT_RE = /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|headless|lighthouse|python|curl|wget|httpclient|vercel-screenshot|monitor/i;

export function statsEnabled() {
  return process.env.VERCEL_ENV === 'production' || process.env.STATS_ENABLED === '1';
}

export function adminIds() {
  return (process.env.ADMIN_STEAM_IDS || '').split(',').map(s => s.trim()).filter(Boolean);
}

export function isAdmin(steamId) {
  return !!steamId && adminIds().includes(String(steamId));
}

// UTC day, "2026-12-02".
export function dayKey(ts = Date.now()) {
  return new Date(ts).toISOString().slice(0, 10);
}

function header(req, name) {
  const v = req.headers?.[name];
  return Array.isArray(v) ? v[0] : (v || '');
}

function visitorHash(req, day) {
  const ip = (header(req, 'x-forwarded-for').split(',')[0] || header(req, 'x-real-ip') || '').trim();
  const ua = header(req, 'user-agent');
  const salt = createHmac('sha256', process.env.SESSION_SECRET || 'skinroi').update(`stats:${day}`).digest('hex');
  return createHash('sha256').update(`${salt}|${ip}|${ua}`).digest('hex').slice(0, 24);
}

// Where a visitor came from, in a handful of buckets so the hash stays small.
const SOURCES = [
  ['x', /(^|\.)(x\.com|twitter\.com|t\.co)$/],
  ['reddit', /(^|\.)reddit\.com$|(^|\.)redd\.it$/],
  ['google', /(^|\.)google\.[a-z.]+$/],
  ['youtube', /(^|\.)youtube\.com$|(^|\.)youtu\.be$/],
  ['discord', /(^|\.)discord(app)?\.com$|(^|\.)discord\.gg$/],
  ['tiktok', /(^|\.)tiktok\.com$/],
  ['steam', /(^|\.)steam(community|powered)\.com$/],
  ['instagram', /(^|\.)instagram\.com$/],
  ['twitch', /(^|\.)twitch\.tv$/],
  ['facebook', /(^|\.)(facebook\.com|fb\.com|messenger\.com)$/],
  ['search', /(^|\.)(bing\.com|duckduckgo\.com|yahoo\.com|ecosia\.org|yandex\.[a-z]+)$/],
];
const UTM_SOURCES = new Set(SOURCES.map(([k]) => k).concat(['twitter']));

export function sourceOf(referrer, utm, ownHost) {
  const u = String(utm || '').toLowerCase().trim();
  if (UTM_SOURCES.has(u)) return u === 'twitter' ? 'x' : u;
  if (u) return 'other';
  let host = '';
  try { host = new URL(referrer).hostname.toLowerCase(); } catch { /* no referrer */ }
  if (!host || host === ownHost) return 'direct';
  for (const [key, re] of SOURCES) if (re.test(host)) return key;
  return 'other';
}

// utm_campaign as a short label ("launch", "creator-name"), '' if none. Kept
// short and plain so a made-up link can't fill the hash with junk.
export function cleanCampaign(v) {
  return String(v || '').toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32);
}

function ownHost() {
  try { return new URL(process.env.APP_URL || 'https://skinroi.com').hostname; } catch { return ''; }
}

// The source for /api/auth/steam: the site sends ?src (utm_source or ?ref)
// and ?ref (the referring site, as https://host) from the page load that led
// to the sign-in. Only a bare origin is used, never a full referring URL.
export function loginSourceOf(query = {}) {
  const str = (v) => (typeof v === 'string' ? v : '').slice(0, 200);
  let referrer = '';
  try { referrer = new URL(str(query.from)).origin; } catch { /* none */ }
  return sourceOf(referrer, str(query.src), ownHost());
}

function deviceOf(ua) {
  return /mobile|android|iphone|ipad/i.test(ua) ? 'mobile' : 'desktop';
}

function countryOf(req) {
  const c = header(req, 'x-vercel-ip-country').toUpperCase();
  return /^[A-Z]{2}$/.test(c) ? c : 'XX';
}

// POST beacon from the site. body: { event: 'view'|'demo'|'guest', landing, ref, utm }
export async function trackEvent(req, body = {}) {
  if (!statsEnabled()) return;
  const ua = header(req, 'user-agent');
  if (!ua || BOT_RE.test(ua)) return;
  const redis = getRedis();
  const day = dayKey();
  const dKey = `skinroi:stats:d:${day}`;
  const event = body.event;

  if (event === 'demo' || event === 'guest') {
    await redis.hincrby(dKey, event, 1);
    return;
  }
  if (event !== 'view') return;

  const uvKey = `skinroi:stats:uv:${day}`;
  const p = redis.pipeline();
  p.pfadd(uvKey, visitorHash(req, day));
  p.hincrby(dKey, 'views', 1);
  const [isNew, views] = await p.exec();

  if (Number(views) === 1) {
    // First write of the day: give both keys their lifetime.
    const e = redis.pipeline();
    e.expire(dKey, DAY_TTL_S);
    e.expire(uvKey, HLL_TTL_S);
    await e.exec();
  }
  if (Number(isNew) !== 1) return;  // seen today already: nothing more to count

  const n = redis.pipeline();
  n.hincrby(dKey, `ref:${sourceOf(body.ref, body.utm, ownHost())}`, 1);
  const campaign = cleanCampaign(body.campaign);
  if (campaign) n.hincrby(dKey, `cmp:${campaign}`, 1);
  n.hincrby(dKey, `c:${countryOf(req)}`, 1);
  n.hincrby(dKey, `dev:${deviceOf(ua)}`, 1);
  if (body.landing) n.hincrby(dKey, 'landing', 1);
  await n.exec();
}

// A signed-in app load (from /api/auth/me): one command, three the first time a day.
export async function trackActive(steamId) {
  if (!statsEnabled() || !steamId || isAdmin(steamId)) return;
  const day = dayKey();
  const redis = getRedis();
  const added = await redis.pfadd(`skinroi:stats:au:${day}`, String(steamId));
  if (Number(added) === 1) {
    // Cheap enough to refresh only when the set grew.
    const p = redis.pipeline();
    p.expire(`skinroi:stats:au:${day}`, HLL_TTL_S);
    // xx: only accounts already in the set, i.e. created in the last 60 days.
    p.zadd(SEEN, { xx: true }, { score: Date.now(), member: String(steamId) });
    await p.exec();
  }
}

// Fills skinroi:stats:users with everyone who already has data, the first
// time it is needed, so existing users don't count as sign-ups.
async function seedUsers(redis) {
  const ids = new Set();
  for (const match of ['skinroi:items:*', 'skinroi:ext-info:*']) {
    let cursor = '0';
    do {
      const [next, keys] = await redis.scan(cursor, { match, count: 500 });
      cursor = String(next);
      for (const k of keys) {
        const id = k.split(':').pop();
        if (/^\d{17}$/.test(id)) ids.add(id);
      }
    } while (cursor !== '0');
  }
  ids.add('0'); // marker so the set exists even with no users yet
  await redis.sadd('skinroi:stats:users', ...ids);
}

// A successful Steam login (from /api/auth/callback). `source`/`campaign`
// come from the login-state cookie (see /api/auth/steam); a first sign-in
// adds one to su:{source} (and suc:{campaign}) in the same command batch.
export async function trackLogin(steamId, { source = '', campaign = '' } = {}) {
  if (!statsEnabled() || !steamId || isAdmin(steamId)) return;
  const redis = getRedis();
  if (!(await redis.exists('skinroi:stats:users'))) await seedUsers(redis);
  const day = dayKey();
  const dKey = `skinroi:stats:d:${day}`;
  const p = redis.pipeline();
  p.sadd('skinroi:stats:users', String(steamId));
  p.hincrby(dKey, 'logins', 1);
  const [isNew] = await p.exec();
  if (Number(isNew) !== 1) return;
  const s = redis.pipeline();
  s.hincrby(dKey, 'signups', 1);
  s.hincrby(dKey, `su:${source || 'direct'}`, 1);
  const cmp = cleanCampaign(campaign);
  if (cmp) s.hincrby(dKey, `suc:${cmp}`, 1);
  const joined = { score: Date.now(), member: String(steamId) };
  s.zadd(JOINED, joined);
  s.zadd(SEEN, joined);
  await s.exec();
}

function lastDays(n) {
  const out = [];
  const now = Date.now();
  for (let i = n - 1; i >= 0; i--) out.push(dayKey(now - i * 86400000));
  return out;
}

function addInto(target, prefix, hash) {
  for (const [k, v] of Object.entries(hash || {})) {
    if (!k.startsWith(prefix)) continue;
    const key = k.slice(prefix.length);
    target[key] = (target[key] || 0) + Number(v || 0);
  }
}

// How far the accounts of the last 60 days got: paired the extension, has
// something in the portfolio, and opened the site a week or more after joining
// (out of those old enough). Older accounts are dropped from both sets here.
async function readRetention(redis, now = Date.now()) {
  const since = now - RETENTION_DAYS * DAY_MS;
  const old = (await redis.zrange(JOINED, 0, since, { byScore: true })).map(String);
  if (old.length) await redis.pipeline().zrem(JOINED, ...old).zrem(SEEN, ...old).exec();
  const flat = await redis.zrange(JOINED, 0, -1, { withScores: true });
  const accounts = [];
  for (let i = 0; i < flat.length; i += 2) accounts.push({ id: String(flat[i]), joined: Number(flat[i + 1]) });
  const out = { days: RETENTION_DAYS, accounts: accounts.length, paired: 0, withItems: 0, weekOld: 0, back: 0 };
  if (!accounts.length) return out;
  const p = redis.pipeline();
  for (const a of accounts) {
    p.exists(`skinroi:ext-info:${a.id}`);
    p.strlen(`skinroi:items:${a.id}`); // an empty list is "[]"
  }
  p.zmscore(SEEN, accounts.map((a) => a.id));
  const r = await p.exec();
  const seen = r[r.length - 1] || [];
  accounts.forEach((a, i) => {
    if (Number(r[2 * i])) out.paired += 1;
    if (Number(r[2 * i + 1]) > 2) out.withItems += 1;
    if (now - a.joined < 7 * DAY_MS) return;
    out.weekOld += 1;
    if (Number(seen[i]) - a.joined >= 7 * DAY_MS) out.back += 1;
  });
  return out;
}

// Everyone who has signed in, for the owner's list: Steam ID, the saved name and
// avatar (gone after 30 days away) and, for accounts of the last 60 days, when
// they joined and last opened the site. Newest first, undated ones last. Only
// reads what is already kept: 4 commands, plus 1 per extra 500 accounts.
export async function readAccounts() {
  const redis = getRedis();
  const p = redis.pipeline();
  p.smembers('skinroi:stats:users');
  p.zrange(JOINED, 0, -1, { withScores: true });
  p.zrange(SEEN, 0, -1, { withScores: true });
  const [members, joinedRows, seenRows] = await p.exec();
  const toMap = (flat) => {
    const map = new Map();
    for (let i = 0; i < (flat || []).length; i += 2) map.set(String(flat[i]), Number(flat[i + 1]));
    return map;
  };
  const joined = toMap(joinedRows);
  const seen = toMap(seenRows);
  const ids = (members || []).map(String).filter((id) => /^\d{17}$/.test(id)); // not the '0' marker
  const profiles = [];
  for (let i = 0; i < ids.length; i += 500) {
    profiles.push(...await redis.mget(...ids.slice(i, i + 500).map((id) => `skinroi:profile:${id}`)));
  }
  return ids
    .map((steamId, i) => ({
      steamId,
      name: profiles[i]?.personaName || null,
      avatarUrl: profiles[i]?.avatarUrl || null,
      joinedAt: joined.get(steamId) || null,
      seenAt: seen.get(steamId) || null,
    }))
    .sort((a, b) => (b.joinedAt || 0) - (a.joinedAt || 0) || a.steamId.localeCompare(b.steamId));
}

// The owner's notes: what was posted on which day, shown in the visitor chart.
export async function readNotes() {
  const list = await getRedis().get(NOTES);
  return Array.isArray(list) ? list : [];
}

// { day, text } adds a note, { remove: id } takes one away. Returns the notes,
// newest day first, or null when the input makes no sense.
export async function changeNotes({ day, text, remove } = {}) {
  const notes = await readNotes();
  let next;
  if (remove) next = notes.filter((n) => n.id !== remove);
  else {
    const clean = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 120);
    if (!clean || !/^\d{4}-\d{2}-\d{2}$/.test(day || '') || Number.isNaN(Date.parse(day))) return null;
    next = [{ id: randomUUID().slice(0, 8), day, text: clean }, ...notes];
  }
  next = next.sort((a, b) => b.day.localeCompare(a.day)).slice(0, MAX_NOTES);
  await getRedis().set(NOTES, next);
  return next;
}

// The admin page's numbers for the last 30 days. Cached 10 min so reloading
// the page costs one read.
export async function readSummary({ refresh = false } = {}) {
  const redis = getRedis();
  if (!refresh) {
    const cached = await redis.get('skinroi:stats:cache');
    if (cached) return typeof cached === 'string' ? JSON.parse(cached) : cached;
  }
  if (!(await redis.exists('skinroi:stats:users'))) await seedUsers(redis);
  const days = lastDays(SUMMARY_DAYS);
  const uvKeys = days.map(d => `skinroi:stats:uv:${d}`);
  const auKeys = days.map(d => `skinroi:stats:au:${d}`);

  const p = redis.pipeline();
  days.forEach(d => p.hgetall(`skinroi:stats:d:${d}`));
  uvKeys.forEach(k => p.pfcount(k));
  auKeys.forEach(k => p.pfcount(k));
  p.pfcount(...uvKeys.slice(-7));
  p.pfcount(...uvKeys);
  p.pfcount(...auKeys.slice(-7));
  p.pfcount(...auKeys);
  p.scard('skinroi:stats:users');
  p.pfcount(...uvKeys.slice(-14, -7));
  p.pfcount(...auKeys.slice(-14, -7));
  const r = await p.exec();

  const n = days.length;
  const hashes = r.slice(0, n);
  const uv = r.slice(n, 2 * n);
  const au = r.slice(2 * n, 3 * n);
  const [uv7, uv30, au7, au30, users, uvPrev7, auPrev7] = r.slice(3 * n).map(Number);

  const num = (h, k) => Number(h?.[k] || 0);
  const daily = days.map((day, i) => ({
    day,
    visitors: Number(uv[i] || 0),
    views: num(hashes[i], 'views'),
    landing: num(hashes[i], 'landing'),
    demo: num(hashes[i], 'demo'),
    guest: num(hashes[i], 'guest'),
    logins: num(hashes[i], 'logins'),
    signups: num(hashes[i], 'signups'),
    active: Number(au[i] || 0),
  }));
  const sources = {}, countries = {}, devices = {};
  const signupSources = {}, campaigns = {}, signupCampaigns = {};
  hashes.forEach(h => {
    addInto(sources, 'ref:', h);
    addInto(signupSources, 'su:', h);
    addInto(campaigns, 'cmp:', h);
    addInto(signupCampaigns, 'suc:', h);
    addInto(countries, 'c:', h);
    addInto(devices, 'dev:', h);
  });

  const summary = {
    updatedAt: Date.now(),
    days: n,
    totals: {
      visitors7: uv7, visitors30: uv30,
      active7: au7, active30: au30,
      visitorsPrev7: uvPrev7, activePrev7: auPrev7,
      // The set holds a '0' marker once seeded.
      accounts: Math.max(0, users - 1),
    },
    daily,
    sources, countries, devices,
    signupSources, campaigns, signupCampaigns,
    retention: await readRetention(redis),
    enabled: statsEnabled(),
  };
  await redis.set('skinroi:stats:cache', JSON.stringify(summary), { ex: CACHE_TTL_S });
  return summary;
}
