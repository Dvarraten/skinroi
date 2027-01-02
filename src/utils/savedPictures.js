// The pictures the user has made of their own copies (Create picture), kept in this browser
// and shown in the place of the standard picture. In IndexedDB, since they are too big for
// localStorage, and never on our server: that costs function time, Redis space and bandwidth.
import { useSyncExternalStore } from 'react';

const DB = 'skinroi-pictures';
const STORE = 'pictures';
// Set with the first picture, so visitors without one never get a database.
const FLAG = 'skinroi-pictures';
// About 0.3 MB each. The oldest go first.
const MAX = 300;
const SIDE_PX = 1600;
const CARD_PX = 560;

const applied = (list) => (list || []).map((s) => `${s.stickerId ?? s.name}:${s.slot ?? ''}:${s.wear || 0}`).join(',');

// Says which copy it is, and what it looked like: a scraped sticker asks for a new picture.
// The float tells copies apart; without one only the item's own id does.
export function pictureKey(item) {
  const copy = typeof item.floatValue === 'number' ? item.floatValue : `id ${item.id}`;
  return [item.itemName, copy, item.paintSeed ?? '', item.paintIndex ?? '', applied(item.stickers), applied(item.keychains)].join('|');
}

// ── In memory, for the components ───────────────────────────────────────────

const pictures = new Map(); // key → record. A record is under each of its keys.
const listeners = new Set();
const changed = () => listeners.forEach((l) => l());
const put = (record) => record.keys.forEach((key) => pictures.set(key, record));

let loading = null;
// Resolves when what this browser has is in memory.
export function loadPictures() {
  if (!loading) {
    loading = (hasFlag() ? inStore('readonly', (s) => s.getAll()) : Promise.resolve([]))
      // One made while this was loading is newer.
      .then((list) => { list.forEach((r) => { if (!r.keys.some((k) => pictures.has(k))) put(r); }); if (list.length) changed(); })
      .catch(() => {});
  }
  return loading;
}

function subscribe(listener) {
  listeners.add(listener);
  loadPictures();
  return () => listeners.delete(listener);
}

export const pictureOf = (item) => pictures.get(pictureKey(item)) || null;
export const useSavedPicture = (item) => useSyncExternalStore(subscribe, () => pictureOf(item));

const urls = new WeakMap(); // blob → address, for as long as the page is open
export function blobUrl(blob) {
  if (!urls.has(blob)) urls.set(blob, URL.createObjectURL(blob));
  return urls.get(blob);
}

// ── Saving ──────────────────────────────────────────────────────────────────

// Smaller and as WebP (Safari answers with PNG). Whole, since the 3D view's mark is part of it.
// `turn` is in radians.
function shrink(image, longest, turn = 0) {
  const [cos, sin] = [Math.abs(Math.cos(turn)), Math.abs(Math.sin(turn))];
  const width = image.width * cos + image.height * sin;
  const height = image.width * sin + image.height * cos;
  const k = Math.min(1, longest / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * k);
  canvas.height = Math.round(height * k);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate(turn);
  ctx.drawImage(image, (-image.width * k) / 2, (-image.height * k) / 2, image.width * k, image.height * k);
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('no image'))), 'image/webp', 0.9);
  });
}

// `saved` is the item as the portfolio has it, `item` with what Steam added: the next sync
// writes that to the portfolio, and the picture has to be found before and after.
export async function savePicture(saved, item, [front, back], note) {
  // The 3D view stands a knife on end, tiny on a card: there it lies slanted, as in Steam's pictures.
  const slant = front.height > front.width * 1.8 ? -Math.PI / 3.6 : 0;
  const [card, large, behind] = await Promise.all([shrink(front, CARD_PX, slant), shrink(front, SIDE_PX), shrink(back, SIDE_PX)]);
  const { floatValue, paintSeed, paintIndex } = item;
  await keepPicture({
    keys: [...new Set([pictureKey(saved), pictureKey(item)])],
    card, front: large, back: behind, note, facts: { floatValue, paintSeed, paintIndex }, at: Date.now(),
    // The demo saves nothing.
    ...(saved.demo ? { demo: true } : {}),
  });
}

export async function keepPicture(record) {
  const old = new Set(record.keys.map((k) => pictures.get(k)).filter((r) => r && r !== record));
  for (const r of old) await removePicture(r);
  put(record);
  changed();
  if (record.demo) return;
  try {
    localStorage.setItem(FLAG, '1');
    await inStore('readwrite', (s) => s.put(record));
    const kept = [...new Set(pictures.values())].filter((r) => !r.demo).sort((a, b) => b.at - a.at);
    for (const r of kept.slice(MAX)) await removePicture(r);
  } catch { /* private mode or a full disk: there until the page closes */ }
}

export async function removePicture(record) {
  record.keys.forEach((key) => { if (pictures.get(key) === record) pictures.delete(key); });
  changed();
  if (!record.demo) await inStore('readwrite', (s) => s.delete(record.at)).catch(() => {});
}

// Account deleted: nothing of it stays in the browser.
export function forgetPictures() {
  try { window.indexedDB?.deleteDatabase(DB); } catch { /* private mode */ }
}

function hasFlag() {
  try { return localStorage.getItem(FLAG) === '1'; } catch { return false; }
}

// One request in a connection of its own: an open one would hold up forgetPictures.
function inStore(mode, ask) {
  return new Promise((resolve, reject) => {
    const open = window.indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE, { keyPath: 'at' });
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction(STORE, mode);
      const request = ask(tx.objectStore(STORE));
      tx.oncomplete = () => { db.close(); resolve(request.result); };
      tx.onabort = () => { db.close(); reject(tx.error); };
    };
  });
}
