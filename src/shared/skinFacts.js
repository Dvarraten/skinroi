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

// How good a float is for its wear: the band it is in and a step from 0 (the
// best floats) to 7. A step is 0.03 in Field-Tested (0.15-0.18 is step 0, 0.18-0.21
// step 1) and the same share of every other wear.
export const FLOAT_STEPS = 8;
export function floatStep(value) {
  const band = WEAR_BANDS.find((b) => value < b.to) || WEAR_BANDS[WEAR_BANDS.length - 1];
  const share = (value - band.from) / (band.to - band.from);
  const step = Math.floor((share * 0.23) / 0.03 + 1e-9);
  return { band: band.short, step: Math.min(FLOAT_STEPS - 1, Math.max(0, step)) };
}
// The step's colour, from green over amber to red. Takes the surface's own three
// colours (CSS variables on the site, hex on the Discord card).
export function floatColor(step, good, middle, bad) {
  const at = (step / (FLOAT_STEPS - 1)) * 2;
  const [from, to, part] = at <= 1 ? [good, middle, at] : [middle, bad, at - 1];
  return `color-mix(in oklab, ${to} ${Math.round(part * 100)}%, ${from})`;
}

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

// Skins, knives and gloves have a wear in the name and with it a float; agents,
// cases and stickers have neither.
export const hasWear = (name) => /\((?:Factory New|Minimal Wear|Field-Tested|Well-Worn|Battle-Scarred)\)$/.test(name || '');
