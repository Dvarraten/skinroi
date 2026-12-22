// Doppler phase helpers live in src/shared/dopplerPhase.js so the site and
// the API use the same code; this file keeps the old import path working.
import { needsPhase, phaseInName } from '../../src/shared/dopplerPhase.js';
import { DOPPLER_ICON_PAINT_INDEX } from './doppler-icons.js';

export * from '../../src/shared/dopplerPhase.js';

// Paint index of a Doppler from its Steam icon (full URL or bare icon_url
// hash), or null. Every phase has its own picture, so this works without
// inspecting the item. Only used for Doppler names.
export function paintIndexFromIcon(name, iconUrl) {
  if (!needsPhase(name) || typeof iconUrl !== 'string' || !iconUrl) return null;
  const at = iconUrl.indexOf('/economy/image/');
  const hash = (at >= 0 ? iconUrl.slice(at + 15) : iconUrl).replace(/\/.*$/, '');
  return DOPPLER_ICON_PAINT_INDEX[hash] ?? null;
}

// A portfolio item with its Doppler phase filled in from its own Steam icon,
// for items saved without one (e.g. a Glock-18 | Gamma Doppler still under
// trade protection, which the inventory backfill can't see). Only items with
// an assetid: their icon came from Steam with that very copy, while items
// added by hand carry the items.json picture of one arbitrary phase.
export function withPortfolioPhase(item) {
  if (!item?.assetid || item.paintIndex != null || phaseInName(item.itemName)) return item;
  const paintIndex = paintIndexFromIcon(item.itemName, item.iconUrl);
  return paintIndex == null ? item : { ...item, paintIndex };
}
