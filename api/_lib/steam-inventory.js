// Public CS2 inventory of the signed-in user, for the one-click import on
// Add item (GET /api/inventory/state?steamInventory=1).
//
// Uses Steam's public inventory endpoint, the same one anyone can open in a
// browser, so it only works when the user's inventory is public. No Buff,
// YouPin or other marketplace is involved. Steam rate-limits this endpoint
// hard, so the result is cached per user for 10 minutes and at most three
// pages (6000 items) are read per import.
//
// Steam answers 429 to most requests from Vercel, whose functions share their
// IPs with everyone else's. So the paired extension also sends the inventory
// it already reads from the user's own browser each poll (POST
// /api/extension/trades { inventory }, at most hourly unless it changed;
// saveExtensionInventory). That copy is used first while it is fresh, and as
// the fallback when Steam refuses.

import { hit } from './rate-limit.js';
import { getRedis } from './redis.js';
import { paintIndexFromIcon } from './doppler-phase.js';
import { hasWear } from '../../src/shared/skinFacts.js';

const CACHE_TTL_S = 10 * 60;
const PAGE_SIZE = 2000;
// Reads from Steam one account can set off a minute.
const READS_PER_MIN = 6;
const MAX_PAGES = 3;
const CS2_APP_ID = 730;
const STEAM_IMG = 'https://community.akamai.steamstatic.com/economy/image/';

// The extension's copy: used straight away while younger than this...
const EXT_FRESH_MS = 15 * 60 * 1000;
// ...and as a fallback when Steam refuses up to this age. An older copy is
// still good for Update inventory: an item sold since is just not listed yet,
// and one bought since is skipped as too new (the site compares purchase dates
// with the copy's fetchedAt).
const EXT_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const EXT_TTL_S = 7 * 24 * 60 * 60;

const cacheKey = (steamId) => `skinroi:steaminv:${steamId}`;
const extKey = (steamId) => `skinroi:steaminv-ext:${steamId}`;

export class SteamInventoryError extends Error {
  constructor(message, status, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

// Steam's newer responses carry float and paint seed per asset in
// asset_properties (propertyid 2 = wear float, 1 = pattern template). The item's
// inspect data is there too, as the one text that reads as such: everything about
// the copy, also where its stickers sit.
const INSPECT_DATA = /^[0-9A-F]{24,1200}$/i;
function propertiesByAsset(list) {
  const map = new Map();
  for (const entry of Array.isArray(list) ? list : []) {
    const props = {};
    for (const p of listOf(entry?.asset_properties)) {
      if (p.propertyid === 2 && p.float_value != null) props.floatValue = Number(p.float_value);
      if (p.propertyid === 1 && p.int_value != null) props.paintSeed = Number(p.int_value);
      if (typeof p.string_value === 'string' && INSPECT_DATA.test(p.string_value)) props.inspect = p.string_value;
    }
    if (entry?.assetid) map.set(String(entry.assetid), props);
  }
  return map;
}

// Stickers and charms on an item live in its description HTML:
//   <div id="sticker_info" ...><center><img src="…/stickers/x.png"><img …>
//   <br>Sticker: Name A, Name B</center></div>
// (keychain_info / "Charm: " for charms). Returns [{ name, image }] or null.
// There is one image per sticker, so the images decide how many there are.
// Some 700 names hold a comma themselves: "ropz (Gold, Champion) | Austin 2025",
// and the few without brackets that NAME_BREAK lists by what follows the comma.
const NAME_BREAK = /, (?![^()]*\))(?!I(?:'|&#0?39;)m Pro|Paper, Scissors|Scissors|My Game Is|Run(?:,|\s*$))/;

export function parseAppliedInfo(descriptions, id, label) {
  for (const d of Array.isArray(descriptions) ? descriptions : []) {
    const html = typeof d?.value === 'string' ? d.value : '';
    if (!html.includes(id)) continue;
    const images = [...html.matchAll(/<img[^>]*\ssrc="([^"]+)"/g)].map((m) => m[1]);
    const text = html.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '');
    const m = text.match(new RegExp(`${label}s?:\\s*([^\\n]+)`));
    const names = m ? m[1].split(NAME_BREAK).map((n) => n.trim()).filter(Boolean) : [];
    const count = images.length || names.length;
    if (count === 0) return null;
    const out = [];
    for (let i = 0; i < count; i++) {
      // Names line up with images only when the counts match.
      const name = names.length === images.length ? names[i] : (images.length ? null : names[i]);
      out.push({ name: name || label, image: images[i] || null });
    }
    return out;
  }
  return null;
}

// The objects in a list; the extension's copy can hold anything.
const listOf = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);

// Turns one or more raw inventory pages into slim, importable rows. Only
// marketable items are kept: medals, graffiti in use, service coins and the
// like can't be priced or sold, so they don't belong in a portfolio.
// `held`: the pages are the items on trade hold. Those are all tradeable things,
// whatever Steam says while they are locked, and are marked `tradeHold`.
// `tradedFrom`: { asset id: the sender's id for it }, from the extension; the
// row carries it as `fromAssetid`.
export function normalizeInventory(pages, { held = false, tradedFrom = null } = {}) {
  const descs = new Map();
  const props = new Map();
  for (const page of pages) {
    for (const d of listOf(page?.descriptions)) descs.set(`${d.classid}_${d.instanceid}`, d);
    for (const [k, v] of propertiesByAsset(page?.asset_properties)) props.set(k, v);
  }
  const out = [];
  for (const page of pages) {
    for (const a of listOf(page?.assets)) {
      const d = descs.get(`${a.classid}_${a.instanceid}`);
      if (!d || !(d.marketable || held) || !d.market_hash_name) continue;
      const p = props.get(String(a.assetid)) || {};
      const row = {
        assetid: String(a.assetid),
        name: d.market_hash_name,
        iconUrl: d.icon_url ? `${STEAM_IMG}${d.icon_url}` : null,
        tradable: !!d.tradable,
        type: d.type || '',
      };
      if (held) row.tradeHold = true;
      const from = tradedFrom && Object.hasOwn(tradedFrom, row.assetid) ? tradedFrom[row.assetid] : null;
      if (typeof from === 'string' && /^\d{1,32}$/.test(from)) row.fromAssetid = from;
      if (Number.isFinite(p.floatValue)) row.floatValue = p.floatValue;
      if (Number.isFinite(p.paintSeed)) row.paintSeed = p.paintSeed;
      // Doppler phase: Steam names all phases alike, but each has its own icon.
      const paintIndex = paintIndexFromIcon(d.market_hash_name, d.icon_url);
      if (paintIndex != null) row.paintIndex = paintIndex;
      const stickers = parseAppliedInfo(d.descriptions, 'sticker_info', 'Sticker');
      if (stickers) row.stickers = stickers;
      const keychains = parseAppliedInfo(d.descriptions, 'keychain_info', 'Charm');
      if (keychains) row.keychains = keychains;
      // For the item's picture (utils/itemPicture.js). A copy without stickers or a
      // StatTrak™ count has the rest in its row, so it is left out to keep the list small.
      if ((stickers || keychains || row.name.includes('StatTrak™')) && p.inspect) row.inspect = p.inspect;
      out.push(row);
    }
  }
  return out;
}

async function fetchPage(steamId, startAssetId) {
  const url = new URL(`https://steamcommunity.com/inventory/${steamId}/${CS2_APP_ID}/2`);
  url.searchParams.set('l', 'english');
  url.searchParams.set('count', String(PAGE_SIZE));
  if (startAssetId) url.searchParams.set('start_assetid', startAssetId);
  const res = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; SkinROI)', Accept: 'application/json' },
  });
  if (res.status === 403 || res.status === 401) {
    throw new SteamInventoryError(
      'Your Steam inventory is private. Set it to public in Steam (Edit profile → Privacy settings → Inventory) and try again.',
      403, 'private',
    );
  }
  if (res.status === 429) {
    throw new SteamInventoryError('Steam is rate limiting inventory requests. Try again in a few minutes.', 429, 'rate_limited');
  }
  if (!res.ok) throw new SteamInventoryError(`Steam answered HTTP ${res.status}. Try again later.`, 502, 'steam_error');
  const data = await res.json().catch(() => null);
  // Steam answers null or success:false for private inventories too.
  if (!data || data.success === false || data.success === 0) {
    throw new SteamInventoryError(
      'Steam did not return your inventory. Make sure it is public and try again.',
      403, 'private',
    );
  }
  return data;
}

// Items on trade hold are answered apart, as `held`: only Import lists them, so
// `items` means what it always has. Steam never shows them to the server, so a
// server read borrows the extension's, for this long at most.
const HELD_MAX_AGE_MS = 70 * 60 * 1000;

// One released since the list was read is already in `items`, under a new asset id.
function notListed(held, items) {
  const ids = new Set(items.map((i) => i.assetid));
  const floats = new Set(items.filter((i) => i.floatValue != null).map((i) => `${i.name}#${i.floatValue}`));
  return held.filter((i) => !ids.has(i.assetid) && !floats.has(`${i.name}#${i.floatValue}`));
}

function withHeld(result, ext) {
  const copy = fromExtension(ext, EXT_MAX_AGE_MS);
  const held = notListed(copy?.held || [], result.items);
  return held.length ? { ...result, held } : result;
}

// The extension's copy as an answer, or null when there is none or it is too
// old for the use.
function fromExtension(stored, maxAgeMs) {
  if (!stored || !Array.isArray(stored.items) || !stored.fetchedAt) return null;
  const age = Date.now() - stored.fetchedAt;
  if (age > maxAgeMs) return null;
  const { held, heldAt, ...copy } = stored;
  // The held list has its own age: it can be carried over from an earlier push.
  const current = held && Date.now() - (heldAt || 0) <= HELD_MAX_AGE_MS;
  return { ...copy, ...(current ? { held, heldAt } : {}), complete: !!stored.complete, source: 'extension' };
}

export async function loadSteamInventory(steamId, { fresh = false } = {}) {
  const redis = getRedis();
  const [cached, ext] = await Promise.all([
    fresh ? null : redis.get(cacheKey(steamId)),
    redis.get(extKey(steamId)),
  ]);
  const recentExt = fromExtension(ext, EXT_FRESH_MS);
  // A fresh extension copy wins over an older server read.
  if (recentExt && !(cached?.fetchedAt > recentExt.fetchedAt)) return recentExt;
  if (cached && Array.isArray(cached.items)) return withHeld({ ...cached, cached: true }, ext);

  const pages = [];
  let start = null;
  let complete = false;
  try {
    if (!hit(`steam-inventory:${steamId}`, READS_PER_MIN, 60_000)) {
      throw new SteamInventoryError('Too many tries. Wait a minute and try again.', 429, 'too_many');
    }
    for (let i = 0; i < MAX_PAGES; i++) {
      const page = await fetchPage(steamId, start);
      pages.push(page);
      if (!page.more_items || !page.last_assetid) { complete = true; break; }
      start = page.last_assetid;
    }
  } catch (err) {
    // Steam refused (often a 429 for Vercel's shared IPs): the extension's
    // copy from the user's own browser is better than an error.
    const fallback = fromExtension(ext, EXT_MAX_AGE_MS);
    if (fallback) return fallback;
    if (err.code === 'rate_limited') {
      err.message = 'Steam is rate limiting inventory requests from our server. Try again in a few minutes, '
        + 'or keep Chrome open with the SkinROI extension paired: it sends your inventory itself';
    }
    throw err;
  }

  const result = {
    items: normalizeInventory(pages),
    total: pages[0]?.total_inventory_count ?? null,
    fetchedAt: Date.now(),
    // False when the inventory had more than MAX_PAGES pages: then a missing
    // item may just be on a page we didn't read ("Gone from Steam" waits).
    complete,
  };
  await redis.set(cacheKey(steamId), result, { ex: CACHE_TTL_S });
  return withHeld(result, ext);
}

// Inventory pages the extension read from the user's browser
// ({ pages: [{ assets, descriptions, asset_properties, total_inventory_count }],
// complete, protected }). Normalized like a server read and kept 7 days. Returns the
// number of rows.
export async function saveExtensionInventory(steamId, payload) {
  const pages = (Array.isArray(payload?.pages) ? payload.pages : [])
    .slice(0, MAX_PAGES)
    .filter((p) => p && typeof p === 'object' && Array.isArray(p.assets));
  if (!pages.length) return 0;
  // From 0.9.5, see tradedFromIds in the extension.
  const tradedFrom = payload.tradedFrom && typeof payload.tradedFrom === 'object' ? payload.tradedFrom : null;
  const items = normalizeInventory(pages, { tradedFrom });
  const result = {
    items,
    total: Number(pages[0].total_inventory_count) || null,
    fetchedAt: Date.now(),
    complete: payload.complete === true && pages.length <= MAX_PAGES,
  };
  const redis = getRedis();
  // Extensions before 0.9.4 send no `protected`, and 0.9.4 leaves it out when
  // Steam didn't answer: then the list saved last stays, while it is recent.
  if (Array.isArray(payload.protected)) {
    const pagesHeld = payload.protected.slice(0, MAX_PAGES).filter((p) => p && typeof p === 'object' && Array.isArray(p.assets));
    result.held = notListed(normalizeInventory(pagesHeld, { held: true, tradedFrom }), items);
    result.heldAt = result.fetchedAt;
  } else {
    const before = fromExtension(await redis.get(extKey(steamId)), EXT_MAX_AGE_MS);
    if (before?.held) {
      result.held = notListed(before.held, items);
      result.heldAt = before.heldAt;
    }
  }
  // A read Steam cut short (fewer pages than the total needs) must not replace
  // a whole copy. A truly bigger inventory is always partial, so it is saved.
  if (!result.complete && result.total != null && result.total <= PAGE_SIZE * MAX_PAGES) {
    const stored = fromExtension(await redis.get(extKey(steamId)), EXT_MAX_AGE_MS);
    if (stored?.complete) return stored.items.length;
  }
  await redis.set(extKey(steamId), result, { ex: EXT_TTL_S });
  return result.items.length;
}

const DETAILS = ['floatValue', 'paintSeed', 'paintIndex', 'stickers', 'keychains'];

// A received trade entry that should have a float but has none.
export const lacksFloat = (entry) => entry.type === 'incoming' && entry.floatValue == null
  && hasWear(entry.marketHashName);

// Fills in what trade entries lack from the extension's inventory copy, which
// includes the items on trade hold. Only by asset id, never by name. Costs one
// Redis read, so call it only when some entry lacks its float.
export async function withInventoryDetails(steamId, entries) {
  const copy = fromExtension(await getRedis().get(extKey(steamId)), EXT_MAX_AGE_MS);
  if (!copy) return entries;
  const rows = [...copy.items, ...(copy.held || [])];
  const byId = new Map(rows.filter((r) => r.fromAssetid).map((r) => [r.fromAssetid, r]));
  for (const r of rows) byId.set(r.assetid, r);
  return entries.map((entry) => {
    const row = lacksFloat(entry) ? byId.get(String(entry.assetid)) : null;
    if (!row || row.name !== entry.marketHashName) return entry;
    const add = {};
    for (const k of DETAILS) if (row[k] != null && (entry[k] == null || entry[k].length === 0)) add[k] = row[k];
    return Object.keys(add).length ? { ...entry, ...add } : entry;
  });
}
