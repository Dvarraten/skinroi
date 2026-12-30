// Fills in float, paint seed, Doppler phase (paint index), stickers and charms
// on portfolio items that were
// added without them (by hand, CSV, or from a trade the extension
// couldn't inspect), using the user's Steam inventory, including the items on
// trade hold when the extension has sent them.
//
// An item is matched to an inventory copy by its Steam assetid, or the id the
// sender had for it (`fromAssetid`): an item added from Trades can carry that
// one, and Steam gives it another when the trade hold ends. An item without an
// id, or whose id is gone after a trade, is only matched by name when that is
// certain: one unsold item of that name is without a copy, and one copy of it
// is without an item.
// Fields an item already has are never overwritten.


import { needsPhase, phaseInName } from '../shared/dopplerPhase';
import { lacksPattern } from '../shared/patternPercent';

const isActive = (it) => it && !it.sold && !it.isTransaction && it.itemName;

// An item still lacks details when it has no float yet, is a Doppler with
// no known phase, or a Fade / Case Hardened / Heat Treated without its seed. Items that can't have a float (cases, stickers, agents)
// simply never find one in the inventory.
export const lacksPhase = (it) => needsPhase(it.itemName) && it.paintIndex == null && !phaseInName(it.itemName);
export const needsDetails = (it) => isActive(it) && (typeof it.floatValue !== 'number' || lacksPhase(it) || lacksPattern(it.itemName, it.paintSeed));

export function patchFrom(item, row) {
  const patch = {};
  if (typeof item.floatValue !== 'number' && Number.isFinite(row.floatValue)) patch.floatValue = row.floatValue;
  if (typeof item.paintSeed !== 'number' && Number.isFinite(row.paintSeed)) patch.paintSeed = row.paintSeed;
  if (item.paintIndex == null && Number.isInteger(row.paintIndex)) patch.paintIndex = row.paintIndex;
  if (!item.stickers?.length && Array.isArray(row.stickers) && row.stickers.length) patch.stickers = row.stickers;
  if (!item.keychains?.length && Array.isArray(row.keychains) && row.keychains.length) patch.keychains = row.keychains;
  return Object.keys(patch).length ? patch : null;
}

// Returns Map(itemId → patch) with only the fields to add.
export function planDetailBackfill(items = [], rows = []) {
  const patches = new Map();
  const byAsset = new Map();
  for (const r of rows) if (r?.fromAssetid != null) byAsset.set(String(r.fromAssetid), r);
  for (const r of rows) if (r?.assetid != null) byAsset.set(String(r.assetid), r);
  const copyOf = (it) => {
    const row = it.assetid != null ? byAsset.get(String(it.assetid)) : null;
    return row && row.name === it.itemName ? row : null;
  };

  // Inventory copies already owned by a portfolio item (by id, or by name and
  // float when its id has changed) are off the table for name matching, even if
  // that item needs nothing.
  const claimed = new Set();
  const placed = new Set(); // items with a copy
  const claim = (it, row) => { claimed.add(String(row.assetid)); placed.add(it); };
  for (const it of items) {
    const row = isActive(it) && copyOf(it);
    if (row) claim(it, row);
  }
  for (const it of items) {
    if (!isActive(it) || placed.has(it) || typeof it.floatValue !== 'number') continue;
    const row = rows.find((r) => r.name === it.itemName && !claimed.has(String(r.assetid))
      && Number.isFinite(r.floatValue) && Math.abs(r.floatValue - it.floatValue) < 1e-6);
    if (row) claim(it, row);
  }

  const nameCandidates = new Map(); // lower name → items without a copy needing details
  for (const it of items) {
    if (!needsDetails(it)) continue;
    const row = copyOf(it);
    if (row) {
      const patch = patchFrom(it, row);
      if (patch) patches.set(it.id, patch);
      continue;
    }
    // One with an id that is gone may have left; from a trade it has a new id.
    if (it.assetid != null && !(it.tradeid || it.importedOnHold)) continue;
    if (it.inStorage || it.syncDismissed) continue;
    const key = it.itemName.toLowerCase();
    if (!nameCandidates.has(key)) nameCandidates.set(key, []);
    nameCandidates.get(key).push(it);
  }

  if (nameCandidates.size === 0) return patches;

  // Count unsold same-name items without a copy, whether or not they need
  // details: two copies of a name means we can't tell which one is which.
  const holdersByName = new Map();
  for (const it of items) {
    if (!isActive(it) || placed.has(it)) continue;
    const key = it.itemName.toLowerCase();
    holdersByName.set(key, (holdersByName.get(key) || 0) + 1);
  }
  const freeRowsByName = new Map();
  for (const r of rows) {
    if (!r?.name || claimed.has(String(r.assetid))) continue;
    const key = r.name.toLowerCase();
    if (!freeRowsByName.has(key)) freeRowsByName.set(key, []);
    freeRowsByName.get(key).push(r);
  }

  for (const [key, list] of nameCandidates) {
    const free = freeRowsByName.get(key) || [];
    if (list.length !== 1 || holdersByName.get(key) !== 1 || free.length !== 1) continue;
    const patch = patchFrom(list[0], free[0]);
    if (patch) patches.set(list[0].id, patch);
  }
  return patches;
}

export function applyDetailPatches(items, patches) {
  if (!patches.size) return items;
  return items.map((it) => (patches.has(it.id) ? { ...it, ...patches.get(it.id) } : it));
}

