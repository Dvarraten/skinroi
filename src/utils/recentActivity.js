// Trades' Recent activity log: what was added to or sold from the portfolio
// through the Trades page, by hand or automatically (CSFloat auto-sync).
// A per-browser convenience (localStorage, sessionStorage in the demo), not
// portfolio data. 8 of each kind are kept for 7 days.
//
// Row: { key, kind: 'added' | 'sold', name, iconUrl, price, count, at,
//        platform?, floatValue?, auto?, itemId?, cost?, profit?, profitPercent? }
// `auto` = SkinROI did it from the user's CSFloat trade history.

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

export function onRecentChange(fn) {
  window.addEventListener(EVENT, fn);
  return () => window.removeEventListener(EVENT, fn);
}
