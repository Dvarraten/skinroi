// Trades' Recent activity log: what was added to or sold from the portfolio
// through the Trades page, by hand or automatically (CSFloat auto-sync).
// A per-browser convenience (localStorage, sessionStorage in the demo), not
// portfolio data. 8 of each kind are kept for 7 days.
//
// Row: { key, kind: 'added' | 'sold', name, iconUrl, price, count, at,
//        platform?, floatValue?, paintIndex?, paintSeed?, auto?, itemId?, cost?, profit?, profitPercent?, swap? }
// `auto` = SkinROI did it from the user's CSFloat trade history.

import { cameInSwap } from './swaps';

const KEY = 'skinroi-trades-recent';
const EVENT = 'skinroi-recent-activity';
export const RECENT_MAX = 8; // per kind
const KEEP_MS = 7 * 24 * 60 * 60 * 1000;

function store() {
  try {
    return sessionStorage.getItem('skinroi-demo') === '1' ? sessionStorage : localStorage;
  } catch { return null; }
}

// Newest first, at most RECENT_MAX of each kind.
export function keepPerKind(rows) {
  const n = { added: 0, sold: 0 };
  return rows.filter((r) => (n[r.kind] = (n[r.kind] || 0) + 1) <= RECENT_MAX);
}

export function loadRecent() {
  try {
    const rows = JSON.parse(store()?.getItem(KEY) || '[]');
    const cutoff = Date.now() - KEEP_MS;
    return Array.isArray(rows) ? keepPerKind(rows.filter((r) => r && r.at > cutoff)) : [];
  } catch { return []; }
}

// Adds rows (newest first) and tells any open Recent activity list.
export function logRecent(newRows) {
  const list = (Array.isArray(newRows) ? newRows : [newRows]).map((r) => ({ at: Date.now(), ...r }));
  const keys = new Set(list.map((r) => r.key));
  const next = keepPerKind([...list, ...loadRecent().filter((r) => !keys.has(r.key))]);
  try { store()?.setItem(KEY, JSON.stringify(next)); } catch { /* ignore */ }
  try { window.dispatchEvent(new Event(EVENT)); } catch { /* ignore */ }
  return next;
}

// Takes a row out again (Undo on Trades).
export function removeRecent(key) {
  try { store()?.setItem(KEY, JSON.stringify(loadRecent().filter((r) => r.key !== key))); } catch { /* ignore */ }
  try { window.dispatchEvent(new Event(EVENT)); } catch { /* ignore */ }
}

export function onRecentChange(fn) {
  window.addEventListener(EVENT, fn);
  return () => window.removeEventListener(EVENT, fn);
}

// When an item was put in the portfolio: addItemDirect ids are Date.now() at
// the add. Falls back to the trade time.
function addedTime(item, now) {
  const id = Number(item.id);
  if (id > 1e12 && id <= now + 60_000) return id;
  return typeof item.acquiredAt === 'number' ? item.acquiredAt : null;
}

const close = (a, b) => Math.abs(a - b) < 10 * 60 * 1000;

// Rows read from the portfolio itself, so the list doesn't depend on this
// browser having been open when it happened (the log above is per browser,
// and CSFloat auto-sync only started logging on 2026-12-20). Added: items
// from a Trades card or auto-sync (`addedVia`, not 'steam-import'), and older ones that came in
// through a trade (trade time + Steam assetid; Steam import and the Add
// page set no trade time). Sold: items sold from Trades or auto-sync.
export function portfolioRecentRows(items, now = Date.now()) {
  const cutoff = now - KEEP_MS;
  const rows = [];
  for (const it of items || []) {
    if (!it || !it.itemName) continue;
    const fromTrade = it.addedVia !== 'steam-import'
      && (it.addedVia || (typeof it.acquiredAt === 'number' && it.assetid));
    const at = fromTrade ? addedTime(it, now) : null;
    if (at && at > cutoff) {
      rows.push({
        key: `item-in-${it.id}`, kind: 'added', name: it.itemName, iconUrl: it.iconUrl || null,
        price: it.purchasePrice, count: 1, at, platform: it.platform,
        floatValue: typeof it.floatValue === 'number' ? it.floatValue : undefined,
        paintIndex: it.paintIndex, paintSeed: it.paintSeed,
        auto: it.addedVia === 'csfloat-auto' || undefined, assetid: it.assetid,
        swap: cameInSwap(it) || undefined,
      });
    }
    if (it.sold && it.soldVia && typeof it.soldAt === 'number' && it.soldAt > cutoff) {
      rows.push({
        key: `item-out-${it.id}`, kind: 'sold', name: it.itemName, iconUrl: it.iconUrl || null,
        price: it.salePrice, count: 1, at: it.soldAt, platform: it.soldPlatform || it.platform,
        floatValue: typeof it.floatValue === 'number' ? it.floatValue : undefined,
        paintIndex: it.paintIndex, paintSeed: it.paintSeed,
        auto: it.soldVia === 'csfloat-auto' || undefined, itemId: it.id, swap: it.swap || undefined,
      });
    }
  }
  return rows;
}

// The log plus portfolio rows it doesn't already have, newest first. A log
// row covers a portfolio row with the same item id (sold), assetid, or the
// same name logged within 10 minutes (a Trades add of several copies is one
// log row). Log rows win: they carry the add's count and the ⚡ mark.
export function mergeRecent(logRows, items, now = Date.now()) {
  const covered = (row) => logRows.some((l) => {
    if (l.kind !== row.kind) return false;
    if (row.kind === 'sold') return l.itemId === row.itemId;
    if (row.assetid && (l.key === `auto-in-${row.assetid}` || String(l.key).startsWith(`in-${row.assetid}-`))) return true;
    return l.name === row.name && close(l.at, row.at);
  });
  const extra = portfolioRecentRows(items, now).filter((r) => !covered(r));
  return keepPerKind([...logRows, ...extra].sort((a, b) => b.at - a.at));
}
