// Every item's latest prices from CSMarketAPI, kept up to date by sweep.js and read
// by Portfolio, Compare markets, Snipes and the public pages.
//
//   skinroi:csm:all:{s0..s3,i0,i1}   hash: name, or name|phase → one packed record.
//                                    s = skins, i = cases, stickers, charms, agents
//   skinroi:csm:plan   (main database) what the key's plan allows, and each market's
//                                    item address; written by the sweep
//
// The records are in the backup database when there is one, as the price history: about
// 10 MB, and the main database's bandwidth is what keeps the portfolios reachable.
//
// A record is text, since JSON would be three times as large:
//   "{main},{full}|{market};{market};…"   markets in CODES' order, empty = nothing for sale
//   market = "cents,listings,read,bid cents,bids,sold 24 h", empty ones at the end left out
// Times are minutes since EPOCH in base 36.
import { backupClient } from '../backup.js';
import { getRedis } from '../redis.js';
import { needsPhase } from '../doppler-phase.js';
import { CODES, MARKET_INFO } from './markets.js';

const EPOCH = Date.UTC(2026, 11, 1);
export const toMinutes = (ms) => Math.max(0, Math.round((ms - EPOCH) / 60000));
export const fromMinutes = (min) => EPOCH + min * 60000;
const time = (ms) => toMinutes(ms).toString(36);
const readTime = (text) => fromMinutes(parseInt(text, 36) || 0);

export const PLAN_KEY = 'skinroi:csm:plan';
export const KEEP_S = 14 * 86400;
// A price CSMarketAPI has not confirmed for this long is not shown.
export const DROP_MS = 10 * 86400_000;
const SKIN_SHARDS = 4;
const ITEM_SHARDS = 2;
export const SHARDS = { s: SKIN_SHARDS, i: ITEM_SHARDS };

export const storeDb = () => backupClient() || getRedis();
export const shardKey = (shard) => `skinroi:csm:all:${shard}`;

export function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

const PHASE = /\|(Phase [1-4]|Ruby|Sapphire|Black Pearl|Emerald)$/;
export function splitKey(key) {
  const phase = key.match(PHASE)?.[1] || null;
  return { name: phase ? key.slice(0, -phase.length - 1) : key, phase };
}

// Skins, knives and gloves end in a wear or start with a star; the rest are items.
export function shardOf(key) {
  const { name } = splitKey(key);
  const skin = name.startsWith('★') || /\((?:Factory New|Minimal Wear|Field-Tested|Well-Worn|Battle-Scarred)\)$/.test(name);
  return skin ? `s${hash(name) % SKIN_SHARDS}` : `i${hash(name) % ITEM_SHARDS}`;
}

// rows: { CODE: { ask, listings, at, bid, bids, sold } }, prices in cents.
export function packRecord({ main, full, rows }) {
  const text = CODES.map((code) => {
    const r = rows[code];
    return r ? [r.ask, r.listings || 0, time(r.at), r.bid || '', r.bids || '', r.sold ?? ''].join(',').replace(/,+$/, '') : '';
  }).join(';').replace(/;+$/, '');
  return `${time(main)},${time(full)}|${text}`;
}

export function unpackRecord(text) {
  const [head, body] = String(text).split('|');
  if (body === undefined) return null;
  const [main, full] = head.split(',').map(readTime);
  const rows = {};
  body.split(';').forEach((part, i) => {
    const [ask, listings, at, bid, bids, sold] = part.split(',');
    if (!(Number(ask) > 0) || !CODES[i]) return;
    rows[CODES[i]] = { ask: Number(ask), listings: Number(listings), at: readTime(at), bid: Number(bid) || null, bids: Number(bids) || null, sold: sold ? Number(sold) : null };
  });
  return { main, full, rows };
}

// CSMarketAPI's answer → rows for a record. With a phase, a market that doesn't split
// phases is left out: its price is for any of them.
export function rowsFromAnswer(body, phase, now) {
  const cents = (v) => { const n = Math.round(Number(v) * 100); return n > 0 ? n : null; };
  const count = (v) => Math.max(0, Math.trunc(Number(v)) || 0);
  const rows = {};
  for (const l of Array.isArray(body?.listings) ? body.listings : []) {
    const ask = cents(l?.ask_price);
    if (!MARKET_INFO[l?.market] || !ask || l.available === false || (phase && l.phase !== phase)) continue;
    rows[l.market] = {
      ask,
      listings: count(l.listings),
      at: Math.min(Date.parse(l.timestamp) || now, now),
      bid: cents(l.bid_price),
      bids: count(l.bid_volume) || null,
      sold: l.volume_24h == null ? null : count(l.volume_24h),
    };
  }
  return rows;
}

// ── Reading ─────────────────────────────────────────────────────────────────

let plan = { at: 0, value: null };
const PLAN_WARM_MS = 5 * 60_000;

// { pro, daily, links } as the sweep last saw it, or null when it has never run.
export async function loadPlan(redis = getRedis(), now = Date.now()) {
  if (now - plan.at > PLAN_WARM_MS) plan = { at: now, value: (await redis.get(PLAN_KEY)) || null };
  return plan.value;
}
export async function savePlan(redis, value, now) {
  await redis.set(PLAN_KEY, value, { ex: 2 * 86400 });
  plan = { at: now, value };
}
export const isPro = async (redis, now) => Boolean((await loadPlan(redis, now))?.pro);

const WARM_MS = 5 * 60_000;
const MAX_WARM = 6000;
const warm = new Map(); // key → { at, record }

// Map(key → record) for the keys that have one. Nothing is read without Pro. A
// database that doesn't answer gives an empty map: every caller has other prices.
export async function loadRecords(keys, now = Date.now()) {
  const out = new Map();
  try {
    if (!keys.length || !(await isPro(getRedis(), now))) return out;
    const missing = new Map();
    for (const key of new Set(keys)) {
      const held = warm.get(key);
      if (held && now - held.at < WARM_MS) {
        if (held.record) out.set(key, held.record);
        continue;
      }
      const shard = shardOf(key);
      missing.set(shard, [...(missing.get(shard) || []), key]);
    }
    if (warm.size > MAX_WARM) warm.clear();
    const db = storeDb();
    await Promise.all([...missing].map(async ([shard, names]) => {
      const found = (await db.hmget(shardKey(shard), ...names)) || {};
      for (const name of names) {
        const record = found[name] ? unpackRecord(found[name]) : null;
        warm.set(name, { at: now, record });
        if (record) out.set(name, record);
      }
    }));
  } catch (err) {
    console.warn('[csm] saved prices unavailable:', err?.message);
  }
  return out;
}

export function marketLink(links, code, name) {
  const template = links?.[code];
  return template ? template.replace('{name}', encodeURIComponent(name)) : null;
}

// A record as Compare markets' rows (market-prices.js normalizeListings).
export function recordRows(record, name, phase, links, now = Date.now()) {
  const anyPhase = needsPhase(name) && !phase;
  return Object.entries(record.rows).filter(([, r]) => now - r.at < DROP_MS).map(([code, r]) => ({
    market: MARKET_INFO[code].id,
    label: MARKET_INFO[code].label,
    askUsd: r.ask / 100,
    bidUsd: r.bid ? r.bid / 100 : null,
    listings: r.listings,
    bidVolume: r.bids,
    volume24h: r.sold,
    link: marketLink(links, code, name),
    at: r.at,
    available: true,
    ...(anyPhase ? { anyPhase: true } : {}),
  })).sort((a, b) => a.askUsd - b.askUsd || a.label.localeCompare(b.label));
}

// YouPin, Buff163 and Steam from the saved records, where they are newer than `refs`
// has them (Snipes' SteamDT prices, slower and gone while SteamDT is down).
export function newestBooks(refs, record) {
  const out = { ...refs };
  for (const [id, code] of [['youpin', 'YOUPIN'], ['buff163', 'BUFF163'], ['steam', 'STEAMCOMMUNITY']]) {
    const ref = recordRef(record, code);
    if (!ref || (out[id] && (out[id].updatedAt || 0) >= ref.updatedAt)) continue;
    out[id] = id === 'steam' ? { ...ref, volume: ref.volume24h ?? out[id]?.volume ?? null } : { ...out[id], ...ref };
  }
  return out;
}

// One market of a record as a Snipes price ({ priceUsd, askUsd, … }), or null.
export function recordRef(record, code) {
  const r = record?.rows[code];
  if (!r) return null;
  return {
    priceUsd: r.ask / 100,
    askUsd: r.ask / 100,
    bidUsd: r.bid ? r.bid / 100 : null,
    count: r.listings,
    bidCount: r.bids,
    volume24h: r.sold,
    updatedAt: r.at,
  };
}

export function resetCsmForTests() {
  plan = { at: 0, value: null };
  warm.clear();
}
