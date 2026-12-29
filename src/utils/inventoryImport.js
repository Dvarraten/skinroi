// Import Inventory page helpers: grouping Steam inventory rows, the category
// filter, and the demo's example inventory.
import { demoImage } from './demoImages';
import { demoApplied } from './demoPortfolio';
import { PAINT_INDEX_PHASES } from '../shared/dopplerPhase';

// A tracked item's assetid can be gone from the inventory and the same copy be
// there under another: a trade hold ended, or it was added from a Trades entry,
// which can carry the sender's id. It claims the copy with its name and float,
// so that one isn't offered again. Without floats to compare, only an item
// imported while locked claims by name, and one from a trade a locked copy.
function releasedCopies(rows, items, tracked) {
  const there = new Set(rows.map((r) => String(r.assetid)));
  const claimed = new Set();
  for (const it of items) {
    if (it.sold || it.isTransaction || (!it.assetid && !it.importedOnHold) || there.has(String(it.assetid))) continue;
    const row = rows.find((r) => {
      if (tracked.has(r.assetid) || claimed.has(r.assetid) || r.name !== it.itemName) return false;
      if (it.floatValue != null && r.floatValue != null) return Math.abs(r.floatValue - it.floatValue) < 1e-6;
      return Boolean(it.importedOnHold || (it.tradeid && r.tradeHold));
    });
    if (row) claimed.add(row.assetid);
  }
  return claimed;
}

const sameCopy = (name, float, row) => row.name === name
  && (float == null || row.floatValue == null || Math.abs(row.floatValue - float) < 1e-6);

// Locked items minus those waiting on Trades, which are added there. A Trades
// entry can carry the sender's assetid, so name and float count too.
export function notWaiting(held, incoming = []) {
  const left = [...held];
  const take = (match) => {
    const i = left.findIndex(match);
    if (i >= 0) left.splice(i, 1);
    return i >= 0;
  };
  incoming.filter((e) => !take((r) => String(r.assetid) === String(e.assetid)))
    .forEach((e) => take((r) => sameCopy(e.marketHashName, e.floatValue, r)));
  return left;
}

// Same-name copies become one row, so 40 cases are one price, not 40.
// Copies with a known float stay separate, since their prices differ.
// Items already tracked by assetid are left out; items with the same name as
// an unsold tracked item are flagged, since they may be the same copy.
// `keepOrder` keeps the rows' order (the demo lists its best skins first).
// `dismissed` (Set of asset ids) leaves out copies the user dismissed.
export function groupInventory(rows, items, { keepOrder = false, dismissed = null } = {}) {
  const tracked = new Set(items.filter((i) => i.assetid).map((i) => String(i.assetid)));
  const moved = releasedCopies(rows, items, tracked);
  const unsoldNames = new Set(items.filter((i) => !i.sold && !i.isTransaction).map((i) => i.itemName));
  const groups = new Map();
  for (const r of rows) {
    if (tracked.has(r.assetid) || moved.has(r.assetid)) continue;
    if (dismissed && dismissed.has(String(r.assetid))) continue;
    const key = r.floatValue != null ? `${r.name}#${r.assetid}` : r.name;
    const g = groups.get(key);
    if (g) g.copies.push(r);
    else groups.set(key, { key, name: r.name, iconUrl: r.iconUrl, floatValue: r.floatValue ?? null, copies: [r], maybeTracked: unsoldNames.has(r.name) });
  }
  const list = [...groups.values()];
  return keepOrder ? list : list.sort((a, b) => a.name.localeCompare(b.name));
}

// How many Steam copies still need handling: not tracked by assetid, not
// dismissed, and not matched by an unsold portfolio item of the same name
// without an assetid (a manually added copy counts as handled). Drives the
// red dot on "Import Inventory" in the menu.
export function countUnhandled(rows, items, dismissed = null) {
  const loose = new Map();
  for (const i of items) {
    if (i.sold || i.isTransaction || i.assetid) continue;
    loose.set(i.itemName, (loose.get(i.itemName) || 0) + 1);
  }
  let n = 0;
  for (const g of groupInventory(rows, items, { dismissed })) {
    for (let k = 0; k < g.copies.length; k++) {
      const left = loose.get(g.name) || 0;
      if (left > 0) loose.set(g.name, left - 1);
      else n++;
    }
  }
  return n;
}

const PISTOLS = ['Glock-18', 'USP-S', 'P2000', 'P250', 'Five-SeveN', 'Tec-9', 'CZ75-Auto', 'Desert Eagle', 'Dual Berettas', 'R8 Revolver'];
const RIFLES = ['AK-47', 'M4A4', 'M4A1-S', 'AWP', 'FAMAS', 'Galil AR', 'AUG', 'SG 553', 'SSG 08', 'SCAR-20', 'G3SG1'];

// knives | gloves | rifles | pistols | other, from the market name.
export function itemCategory(name = '') {
  const bare = name.replace(/^(StatTrak™ |Souvenir )/, '');
  if (bare.startsWith('★')) return /Gloves|Hand Wraps/.test(bare) ? 'gloves' : 'knives';
  const weapon = bare.split(' | ')[0];
  if (RIFLES.includes(weapon)) return 'rifles';
  if (PISTOLS.includes(weapon)) return 'pistols';
  return 'other';
}

export const CATEGORY_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'knives', label: 'Knives' },
  { value: 'gloves', label: 'Gloves' },
  { value: 'rifles', label: 'Rifles' },
  { value: 'pistols', label: 'Pistols' },
  { value: 'other', label: 'Other' },
];

// Example inventory for the demo. The demo portfolio starts with no held
// items (buildDemoPortfolio held: false); its skins are here instead. Every row
// has a price, so the page opens with the whole inventory picked and one click
// imports it. The gloves carry the asset id of the demo's swap
// (utils/demoTrades.js), so once imported that trade finds its item. Skins
// from the incoming trades stay out: adding the trade would make a second copy.
// All images are built in (utils/demoImages.js). Same shape as
// GET /api/inventory/state?steamInventory=1 rows (iconUrl without a size
// suffix) plus `demoPrice`.
// [name, float, paint seed, demo price, asset id, days since it was bought,
//  paint index of a Ruby (415) or Emerald (568, Glock 1119)]
// (days set acquiredAt, so the imported items keep the demo's history)
const DEMO_ROWS = [
  ['★ Karambit | Doppler (Factory New)', 0.0091, 264, 4280, null, 6, 415],
  ['★ Butterfly Knife | Gamma Doppler (Factory New)', 0.0214, 547, 6150, null, 11, 568],
  ['★ Karambit | Doppler (Factory New)', 0.0123, 382, 812.4, null, 4],
  ['★ Sport Gloves | Vice (Field-Tested)', 0.2245, 611, 1188, 'demo-12', 33],
  ['AWP | Asiimov (Field-Tested)', 0.2861, 318, 104.9, null, 9],
  ['AK-47 | Vulcan (Minimal Wear)', 0.1107, 902, 231, null, 16],
  ['USP-S | Kill Confirmed (Minimal Wear)', 0.0874, 140, 61.3, null, 27],
  ['M4A1-S | Printstream (Minimal Wear)', 0.0942, 527, 168.25, null, 12],
  ['Desert Eagle | Blaze (Factory New)', 0.0281, 73, 412.75, null, 21],
  ['AK-47 | Slate (Field-Tested)', 0.2511, 806, 4.12, null, 2],
  ['★ M9 Bayonet | Doppler (Factory New)', 0.0176, 93, 2940, null, 38, 415],
  ['Glock-18 | Gamma Doppler (Factory New)', 0.0312, 701, 1165, null, 19, 1119],
  ['★ Butterfly Knife | Doppler (Factory New)', 0.0087, 418, 2080, null, 46],
  ['★ Specialist Gloves | Fade (Field-Tested)', 0.2911, 207, 497.5, null, 24],
  ['AK-47 | Asiimov (Field-Tested)', 0.2533, 90, 43.6, null, 14],
  ['AK-47 | Fuel Injector (Field-Tested)', 0.1984, 512, 44.2, null, 30],
  ['AWP | Hyper Beast (Field-Tested)', 0.2304, 33, 28.75, null, 18],
  ['M4A1-S | Player Two (Field-Tested)', 0.1987, 745, 19.9, null, 36],
  ['M4A4 | Neo-Noir (Field-Tested)', 0.2689, 128, 14.6, null, 42],
  ['Desert Eagle | Code Red (Field-Tested)', 0.3012, 871, 21.8, null, 25],
  ['USP-S | Neo-Noir (Field-Tested)', 0.2245, 356, 11.35, null, 29],
];

export function buildDemoInventory(now = Date.now()) {
  return DEMO_ROWS.map(([name, floatValue, paintSeed, demoPrice, assetid, boughtAgo, paintIndex], i) => {
    const row = {
      assetid: assetid || `demo-inv-${i + 1}`,
      name,
      iconUrl: (demoImage(name, PAINT_INDEX_PHASES[paintIndex]) || '').replace(/\/256fx256f$/, '') || null,
      tradable: true,
      type: '',
      ...demoApplied(name),
    };
    if (floatValue != null) row.floatValue = floatValue;
    if (paintSeed != null) row.paintSeed = paintSeed;
    if (paintIndex != null) row.paintIndex = paintIndex;
    if (demoPrice != null) row.demoPrice = demoPrice;
    if (boughtAgo != null) row.acquiredAt = now - boughtAgo * 24 * 60 * 60 * 1000;
    return row;
  });
}

// "Import Inventory" stays in the menu until the user has imported once or
// hides it. Per account, in localStorage; the demo always shows it.
const doneKey = (steamId) => `skinroi-import-done-${steamId}`;
export function importDone(steamId) {
  try { return !!steamId && localStorage.getItem(doneKey(steamId)) === '1'; } catch { return false; }
}
export function markImportDone(steamId) {
  try { if (steamId) localStorage.setItem(doneKey(steamId), '1'); } catch { /* ignore */ }
}
