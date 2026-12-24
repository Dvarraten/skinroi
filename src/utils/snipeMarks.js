// Which Snipes deals the user has opened or hidden, per browser. Deals live
// 24 h on the server, so marks are dropped after two days.
const KEY = 'skinroi-snipes-marks';
const KEEP_MS = 48 * 60 * 60 * 1000;

export const NO_MARKS = { opened: {}, hidden: {} };

// A deal at its price: a price change makes it a new offer, so a hidden deal
// comes back when it gets cheaper (or dearer).
export const dealKey = (deal) => `${deal.id}@${Number(deal.priceUsd).toFixed(2)}`;

export function pruneMarks(marks, now = Date.now()) {
  const fresh = (map) => Object.fromEntries(Object.entries(map || {}).filter(([, at]) => now - at < KEEP_MS));
  return { opened: fresh(marks?.opened), hidden: fresh(marks?.hidden) };
}

export function loadMarks() {
  try { return pruneMarks(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch { return NO_MARKS; }
}

export function saveMarks(marks) {
  try { localStorage.setItem(KEY, JSON.stringify(marks)); } catch { /* private mode */ }
}

export function withMark(marks, kind, key, on = true, now = Date.now()) {
  const { [key]: old, ...rest } = marks[kind];
  return { ...marks, [kind]: on ? { ...rest, [key]: now } : rest };
}
