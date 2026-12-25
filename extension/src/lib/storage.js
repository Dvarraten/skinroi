// Thin promise-based wrapper around chrome.storage.local. All state the
// extension persists (pairing secret, caches, activity log) flows through here.

import { STORAGE_KEYS, DEFAULT_BASE_URL, isAllowedBaseUrl } from './config.js';

export function get(keys) {
  return new Promise((resolve) => chrome.storage.local.get(keys, resolve));
}

export function set(obj) {
  return new Promise((resolve) => chrome.storage.local.set(obj, resolve));
}

export function remove(keys) {
  return new Promise((resolve) => chrome.storage.local.remove(keys, resolve));
}

export async function getPairing() {
  const data = await get([
    STORAGE_KEYS.BASE_URL,
    STORAGE_KEYS.SECRET,
    STORAGE_KEYS.STEAM_ID,
    STORAGE_KEYS.PAIRED_AT,
  ]);
  return {
    baseUrl: isAllowedBaseUrl(data[STORAGE_KEYS.BASE_URL]) ? data[STORAGE_KEYS.BASE_URL] : DEFAULT_BASE_URL,
    secret: data[STORAGE_KEYS.SECRET] || null,
    steamId: data[STORAGE_KEYS.STEAM_ID] || null,
    pairedAt: data[STORAGE_KEYS.PAIRED_AT] || null,
  };
}

export async function savePairing({ secret, steamId }) {
  await set({
    [STORAGE_KEYS.SECRET]: secret,
    [STORAGE_KEYS.STEAM_ID]: steamId,
    [STORAGE_KEYS.PAIRED_AT]: Date.now(),
  });
}

export async function clearPairing() {
  await remove([
    STORAGE_KEYS.SECRET,
    STORAGE_KEYS.STEAM_ID,
    STORAGE_KEYS.PAIRED_AT,
    STORAGE_KEYS.INV_PUSH,
    STORAGE_KEYS.TRADE_STATUS,
    STORAGE_KEYS.RECENT_TRADES,
    STORAGE_KEYS.SNIPES_FEEDER,
  ]);
}

// Does SkinROI want CSFloat's newest listings from this extension (Snipes)?
// Each trades push says so; false until one has.
export async function getSnipesFeeder() {
  const data = await get([STORAGE_KEYS.SNIPES_FEEDER]);
  return data[STORAGE_KEYS.SNIPES_FEEDER] === true;
}

export async function saveSnipesFeeder(value) {
  if ((await getSnipesFeeder()) !== value) await set({ [STORAGE_KEYS.SNIPES_FEEDER]: value });
}

export async function setBaseUrl(url) {
  await set({ [STORAGE_KEYS.BASE_URL]: url });
}

// Persistent description cache: classid_instanceid → { market_hash_name, icon_url }.
// Steam's trade-offer API is stingy with descriptions, and outgoing trade
// items disappear from inventory before we can look them up. Caching every
// desc we ever see (from offers and inventory) means once we've held an
// item type once, we can name it in outgoing trades forever.
const DESC_CACHE_MAX = 5000;

export async function getDescCache() {
  const data = await get([STORAGE_KEYS.DESC_CACHE]);
  const raw = data[STORAGE_KEYS.DESC_CACHE];
  return raw && typeof raw === 'object' ? raw : {};
}

export async function saveDescCache(map) {
  // Trim to keep chrome.storage.local size manageable. Descriptions never
  // change, so eviction order doesn't matter much.
  const entries = Object.entries(map);
  const trimmed =
    entries.length > DESC_CACHE_MAX
      ? Object.fromEntries(entries.slice(-DESC_CACHE_MAX))
      : map;
  await set({ [STORAGE_KEYS.DESC_CACHE]: trimmed });
}

// Persistent inspect cache: assetid → { floatValue, paintSeed, paintIndex,
// defIndex, stickers, keychains }. A specific asset's inspect data never
// changes, so cached entries are permanently valid. Trimmed to a max size
// (FIFO by insertion order — recent trades stay hot).
const INSPECT_CACHE_MAX = 3000;

export async function getInspectCache() {
  const data = await get([STORAGE_KEYS.INSPECT_CACHE]);
  const raw = data[STORAGE_KEYS.INSPECT_CACHE];
  return raw && typeof raw === 'object' ? raw : {};
}

export async function saveInspectCache(map) {
  const entries = Object.entries(map);
  const trimmed =
    entries.length > INSPECT_CACHE_MAX
      ? Object.fromEntries(entries.slice(-INSPECT_CACHE_MAX))
      : map;
  await set({ [STORAGE_KEYS.INSPECT_CACHE]: trimmed });
}

const ACTIVITY_MAX = 50;

export async function pushActivity(entry) {
  const data = await get([STORAGE_KEYS.ACTIVITY_LOG]);
  const existing = Array.isArray(data[STORAGE_KEYS.ACTIVITY_LOG])
    ? data[STORAGE_KEYS.ACTIVITY_LOG]
    : [];
  const next = [{ ...entry, at: Date.now() }, ...existing].slice(0, ACTIVITY_MAX);
  await set({ [STORAGE_KEYS.ACTIVITY_LOG]: next });
}

export async function getActivity() {
  const data = await get([STORAGE_KEYS.ACTIVITY_LOG]);
  return Array.isArray(data[STORAGE_KEYS.ACTIVITY_LOG]) ? data[STORAGE_KEYS.ACTIVITY_LOG] : [];
}

// Items from the latest trades the backend took in (push answer's newItems),
// newest first, for the popup's Recent trades. Kept apart from the activity
// log so errors and notes don't push them out.
const RECENT_TRADES_MAX = 30;
const tradeKey = (i) => `${i.type}:${i.assetid}`;

export async function addRecentTrades(newItems) {
  const fresh = (Array.isArray(newItems) ? newItems : []).filter((i) => i && i.assetid && i.type);
  if (fresh.length === 0) return;
  const now = Date.now();
  const rows = fresh.map((i) => ({ ...i, at: now }));
  const keys = new Set(rows.map(tradeKey));
  const old = await getRecentTrades();
  const next = [...rows, ...old.filter((r) => !keys.has(tradeKey(r)))].slice(0, RECENT_TRADES_MAX);
  await set({ [STORAGE_KEYS.RECENT_TRADES]: next });
}

export async function getRecentTrades() {
  const data = await get([STORAGE_KEYS.RECENT_TRADES]);
  return Array.isArray(data[STORAGE_KEYS.RECENT_TRADES]) ? data[STORAGE_KEYS.RECENT_TRADES] : [];
}

// Last answer about what became of those items: { at, results, summary }.
export async function getTradeStatusCache() {
  const data = await get([STORAGE_KEYS.TRADE_STATUS]);
  return data[STORAGE_KEYS.TRADE_STATUS] || null;
}

export async function saveTradeStatusCache(value) {
  await set({ [STORAGE_KEYS.TRADE_STATUS]: { ...value, at: Date.now() } });
}

export async function getVerboseLogging() {
  const data = await get([STORAGE_KEYS.VERBOSE_LOGGING]);
  return Boolean(data[STORAGE_KEYS.VERBOSE_LOGGING]);
}

export async function setVerboseLogging(val) {
  await set({ [STORAGE_KEYS.VERBOSE_LOGGING]: !!val });
}

// Outcome of the latest Steam poll, for the popup's status line:
// { at, ok, reason } where reason is runPoll's `skipped` value when it failed.
export async function saveLastPoll(result) {
  const reason = result?.skipped || null;
  await set({ [STORAGE_KEYS.LAST_POLL]: { at: Date.now(), ok: !reason, reason } });
}

export async function getLastPoll() {
  const data = await get([STORAGE_KEYS.LAST_POLL]);
  const raw = data[STORAGE_KEYS.LAST_POLL];
  return raw && typeof raw === 'object' ? raw : null;
}

// Last inventory push to SkinROI: { fp, at } (fingerprint of the asset ids).
export async function getInventoryPush() {
  const data = await get([STORAGE_KEYS.INV_PUSH]);
  const raw = data[STORAGE_KEYS.INV_PUSH];
  return raw && typeof raw === 'object' ? raw : null;
}

export async function saveInventoryPush(fp) {
  await set({ [STORAGE_KEYS.INV_PUSH]: { fp, at: Date.now() } });
}
