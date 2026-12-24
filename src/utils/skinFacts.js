// Rarity and float range per skin, from public/skins.json (18 KB
// zipped, written by scripts/build-skin-facts.js). Loaded once, when the first
// card asks for it.
import { useEffect, useState } from 'react';
import { sellPriceTarget } from '../shared/dopplerPhase';

// Index = the tier number in skins.json, and in RARITY_COLORS (themes.js).
export const RARITIES = [
  'Consumer Grade', 'Industrial Grade', 'Mil-Spec', 'Restricted', 'Classified', 'Covert', 'Contraband', 'Rare Special Item',
];

// The game's wear names and where each one ends on the 0–1 float scale.
export const WEAR_BANDS = [
  { short: 'FN', from: 0, to: 0.07 },
  { short: 'MW', from: 0.07, to: 0.15 },
  { short: 'FT', from: 0.15, to: 0.38 },
  { short: 'WW', from: 0.38, to: 0.45 },
  { short: 'BS', from: 0.45, to: 1 },
];

// "StatTrak™ AK-47 | Redline (Field-Tested)" → "AK-47 | Redline". A Doppler
// phase in the name goes too: every phase shares one row.
export function skinName(itemName) {
  return sellPriceTarget({ itemName }).name
    .replace(/StatTrak™ |Souvenir /g, '')
    .replace(/ \((?:Factory New|Minimal Wear|Field-Tested|Well-Worn|Battle-Scarred)\)$/, '');
}

export function skinFacts(table, itemName) {
  const row = table?.[skinName(itemName)];
  if (!row) return null;
  const [tier, minFloat = null, maxFloat = null] = row;
  return { tier, rarity: RARITIES[tier], minFloat, maxFloat };
}

let table = null;
let loading = null;

function loadTable() {
  loading = loading || fetch(`${process.env.PUBLIC_URL || ''}/skins.json`)
    .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
    .then((data) => { table = data; return data; })
    // Offline: the next card that mounts tries again.
    .catch(() => { loading = null; return null; });
  return loading;
}

export function useSkinFacts(itemName) {
  const [, setLoaded] = useState(!!table);
  useEffect(() => {
    if (table) return undefined;
    let alive = true;
    loadTable().then((data) => { if (alive && data) setLoaded(true); });
    return () => { alive = false; };
  }, []);
  return skinFacts(table, itemName);
}
