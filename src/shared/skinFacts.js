// Rarity and float range of a skin, from the rows in public/skins.json. Shared
// by the site (utils/skinFacts.js loads the file) and the home program's
// Discord cards (worker/src/card.js), so the import keeps its .js for Node.
import { sellPriceTarget } from './dopplerPhase.js';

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
