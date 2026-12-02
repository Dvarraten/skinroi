// Doppler phase helpers live in src/shared/dopplerPhase.js so the site and
// the API use the same code; this file keeps the old import path working.
import { needsPhase } from '../../src/shared/dopplerPhase.js';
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
