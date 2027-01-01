// Sticker and charm images for item cards. The extension (CSFloat inspect)
// gives each sticker as { stickerId, name, wear, slot }; Steam import gives
// { name, image }. Images for ids come from public/stickers/, written by
// `npm run stickers:update` (scripts/fetch-stickers.js), loaded lazily and
// only for the shard a sticker lives in.
import { useEffect, useState } from 'react';

export const STICKER_SHARDS = 32; // keep in sync with scripts/fetch-stickers.js
const ECON = 'https://community.akamai.steamstatic.com/economy/image/';

const files = new Map(); // file name -> Promise<{ [defIndex]: { n, i } }>
const loaded = new Map(); // file name -> resolved table, for synchronous reads

function loadFile(file) {
  if (!files.has(file)) {
    files.set(file, fetch(`/stickers/${file}.json`)
      .then((r) => (r.ok ? r.json() : {}))
      .catch(() => ({}))
      .then((table) => { loaded.set(file, table); return table; }));
  }
  return files.get(file);
}

const fileFor = (id, charm) => (charm ? 'k' : `s${id % STICKER_SHARDS}`);

// A stored image is either a full URL or a bare Steam economy-CDN hash
// (sized by the CDN: 64 px on the card, bigger in the hover preview).
export function stickerImageUrl(image, size = 64) {
  if (!image) return null;
  if (/^https?:\/\//.test(image)) return image;
  return `${ECON}${image}/${size}fx${size}f`;
}

function hasId(s) {
  return s && Number.isFinite(Number(s.stickerId)) && !s.image;
}

// The stickers (or charms) that are really there. Items saved before 2027 can
// hold extra rows with no image, id or name beside the real ones, from sticker
// names with a comma in them ("ropz (Gold, Champion)") being read as two.
export function realApplied(list) {
  const rows = (Array.isArray(list) ? list : []).filter(Boolean);
  if (!rows.some((s) => s.image)) return rows;
  return rows.filter((s) => s.image || s.stickerId != null || (s.name && !/^(Sticker|Charm)$/.test(s.name)));
}

// Turns an item's stickers + keychains into display rows:
// [{ key, kind: 'sticker' | 'charm', name, src, srcLarge, wear }]. Rows whose image
// isn't known yet have src null; the hook re-renders once the file loads.
export function useStickerRows(stickers, keychains) {
  const list = [
    ...realApplied(stickers).map((s) => ({ s, charm: false })),
    ...realApplied(keychains).map((s) => ({ s, charm: true })),
  ];
  const needed = [...new Set(list.filter(({ s }) => hasId(s)).map(({ s, charm }) => fileFor(Number(s.stickerId), charm)))];
  const neededKey = needed.join(',');
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!neededKey) return undefined;
    const missing = neededKey.split(',').filter((f) => !loaded.has(f));
    if (missing.length === 0) return undefined;
    let alive = true;
    Promise.all(missing.map(loadFile)).then(() => { if (alive) setTick((t) => t + 1); });
    return () => { alive = false; };
  }, [neededKey]);

  return list.map(({ s, charm }, i) => {
    let entry = null;
    if (hasId(s)) {
      const id = Number(s.stickerId);
      entry = loaded.get(fileFor(id, charm))?.[id] || null;
    }
    return {
      key: `${charm ? 'k' : 's'}${s?.slot ?? i}-${s?.stickerId ?? s?.name ?? i}`,
      kind: charm ? 'charm' : 'sticker',
      name: s?.name || entry?.n || (charm ? 'Charm' : 'Sticker'),
      src: stickerImageUrl(s?.image || entry?.i),
      srcLarge: stickerImageUrl(s?.image || entry?.i, 192),
      wear: typeof s?.wear === 'number' && s.wear > 0 ? s.wear : 0,
    };
  });
}

// The game's ids for stickers or charms that came from Steam, which only names them.
// Every file has to be read for that, so only on a click. Unknown ones get null.
export async function withStickerIds(list, charm = false) {
  const named = (Array.isArray(list) ? list : []).map((s) => ({ ...s, stickerId: s?.stickerId == null ? null : Number(s.stickerId) }));
  if (named.every((s) => Number.isFinite(s.stickerId) && s.stickerId !== null)) return named;
  const names = charm ? ['k'] : Array.from({ length: STICKER_SHARDS }, (_, i) => `s${i}`);
  const ids = new Map();
  for (const table of await Promise.all(names.map(loadFile))) {
    for (const [id, { n }] of Object.entries(table)) ids.set(n, Number(id));
  }
  return named.map((s) => (s.stickerId === null ? { ...s, stickerId: ids.get(s.name) ?? null } : s));
}
