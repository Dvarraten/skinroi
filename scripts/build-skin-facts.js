// Writes public/skins.json from public/items.json: one short row per skin
// (wear, StatTrak™ and Souvenir share it), so cards can show rarity and the
// float range without downloading the 12 MB items.json.
//
//   "AK-47 | Redline": [5, 0.1, 0.7]   → [rarity tier, lowest float, highest float]
//
// Runs at the end of `npm run items:update`, or on its own:
//   node scripts/build-skin-facts.js
const fs = require('fs');
const path = require('path');

const PUBLIC = path.join(__dirname, '..', 'public');

// Tier numbers are the index in RARITIES (src/utils/skinFacts.js).
const TIERS = {
  'Consumer Grade': 0,
  'Industrial Grade': 1,
  'Mil-Spec Grade': 2, 'High Grade': 2, Distinguished: 2,
  Restricted: 3, Remarkable: 3, Exceptional: 3,
  Classified: 4, Exotic: 4, Superior: 4,
  Covert: 5, Extraordinary: 5, Master: 5,
  Contraband: 6,
};
const GOLD = 7; // knives and gloves

// The tier number of an items.json row, undefined when it has no known rarity.
const tierOf = (item) => (item.name.startsWith('★') ? GOLD : TIERS[item.rarity]);

function buildSkinFacts(items) {
  const out = {};
  for (const item of Object.values(items)) {
    const name = item.name.replace(/StatTrak™ |Souvenir /g, '');
    const tier = tierOf(item);
    if (tier === undefined || out[name]) continue;
    out[name] = [tier, ...(item['float-caps'] || [])];
  }
  return out;
}

function writeSkinFacts(items) {
  const facts = buildSkinFacts(items);
  fs.writeFileSync(path.join(PUBLIC, 'skins.json'), JSON.stringify(facts));
  console.log(`[items] wrote public/skins.json with ${Object.keys(facts).length} skins`);
}

module.exports = { tierOf, writeSkinFacts };

if (require.main === module) {
  writeSkinFacts(JSON.parse(fs.readFileSync(path.join(PUBLIC, 'items.json'), 'utf8')));
}
