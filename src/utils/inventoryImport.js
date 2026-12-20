// Import inventory page helpers: grouping Steam inventory rows, the category
// filter, and the demo's example inventory.
import { demoImage } from './demoImages';

// Same-name copies become one row, so 40 cases are one price, not 40.
// Copies with a known float stay separate, since their prices differ.
// Items already tracked by assetid are left out; items with the same name as
// an unsold tracked item are flagged, since they may be the same copy.
export function groupInventory(rows, items) {
  const tracked = new Set(items.filter((i) => i.assetid).map((i) => String(i.assetid)));
  const unsoldNames = new Set(items.filter((i) => !i.sold && !i.isTransaction).map((i) => i.itemName));
  const groups = new Map();
  for (const r of rows) {
    if (tracked.has(r.assetid)) continue;
    const key = r.floatValue != null ? `${r.name}#${r.assetid}` : r.name;
    const g = groups.get(key);
    if (g) g.copies.push(r);
    else groups.set(key, { key, name: r.name, iconUrl: r.iconUrl, floatValue: r.floatValue ?? null, copies: [r], maybeTracked: unsoldNames.has(r.name) });
  }
  return [...groups.values()].sort((a, b) => a.name.localeCompare(b.name));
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

// Example inventory for the demo: skins the demo portfolio doesn't hold, all
// with built-in images (utils/demoImages.js). Same shape as the rows of
// GET /api/inventory/state?steamInventory=1 (iconUrl without a size suffix).
const DEMO_ROWS = [
  ['★ Butterfly Knife | Doppler (Factory New)', 0.0087, 418],
  ['★ Skeleton Knife | Case Hardened (Field-Tested)', 0.2196, 661],
  ['★ Specialist Gloves | Fade (Field-Tested)', 0.2911, 207],
  ['AK-47 | Asiimov (Field-Tested)', 0.2533, 90],
  ['AK-47 | Fuel Injector (Field-Tested)', 0.1984, 512],
  ['AWP | Hyper Beast (Field-Tested)', 0.2304, 33],
  ['M4A1-S | Player Two (Field-Tested)', 0.1987, 745],
  ['M4A4 | Neo-Noir (Field-Tested)', 0.2689, 128],
  ['Desert Eagle | Code Red (Field-Tested)', 0.3012, 871],
  ['USP-S | Neo-Noir (Field-Tested)', null, null],
  ['USP-S | Neo-Noir (Field-Tested)', null, null],
];

export function buildDemoInventory() {
  return DEMO_ROWS.map(([name, floatValue, paintSeed], i) => {
    const row = { assetid: `demo-inv-${i + 1}`, name, iconUrl: (demoImage(name) || '').replace(/\/256fx256f$/, '') || null, tradable: true, type: '' };
    if (floatValue != null) row.floatValue = floatValue;
    if (paintSeed != null) row.paintSeed = paintSeed;
    return row;
  });
}

// "Import inventory" stays in the menu until the user has imported once or
// hides it. Per account, in localStorage; the demo always shows it.
const doneKey = (steamId) => `skinroi-import-done-${steamId}`;
export function importDone(steamId) {
  try { return !!steamId && localStorage.getItem(doneKey(steamId)) === '1'; } catch { return false; }
}
export function markImportDone(steamId) {
  try { if (steamId) localStorage.setItem(doneKey(steamId), '1'); } catch { /* ignore */ }
}
