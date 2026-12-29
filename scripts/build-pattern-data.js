// Writes public/pattern-tools/skins.json: what the pattern checker needs to name
// the skin in an inspect link, one row per finish of a weapon:
//
//   [weapon id, paint index, name, slug of its /skins page, lowest float, highest float]
//
// Runs as part of `npm run items:update`, or on its own:
//   node scripts/build-pattern-data.js
const fs = require('fs');
const path = require('path');
const { slugify } = require('./build-skin-pages');

const OUT = path.join(__dirname, '..', 'public', 'pattern-tools', 'skins.json');
const SOURCE = 'https://raw.githubusercontent.com/ByMykel/CSGO-API/main/public/api/en/skins_not_grouped.json';

function writePatternData(skins) {
  const rows = new Map();
  for (const item of skins) {
    const defIndex = Number(item.weapon?.weapon_id);
    const paintIndex = Number(item.paint_index || 0);
    const full = item.name || item.market_hash_name || '';
    // "Genuine" is the P250 | X-Ray's first run, without a page of its own.
    if (!defIndex || !full || full.startsWith('Genuine ')) continue;
    const suffix = item.wear ? ` (${item.wear.name})` : '';
    const name = (full.endsWith(suffix) ? full.slice(0, full.length - suffix.length) : full).replace(/StatTrak™ |Souvenir /g, '');
    const slug = slugify(name) + (name.includes(' | ') ? '' : '-vanilla');
    rows.set(`${defIndex}:${paintIndex}`, [defIndex, paintIndex, name, slug, item.min_float ?? null, item.max_float ?? null]);
  }
  const sorted = [...rows.values()].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  fs.writeFileSync(OUT, JSON.stringify(sorted));
  console.log(`[items] wrote public/pattern-tools/skins.json with ${sorted.length} finishes`);
}

module.exports = { writePatternData };

if (require.main === module) {
  fetch(SOURCE).then((res) => {
    if (!res.ok) throw new Error(`HTTP ${res.status} from ${SOURCE}`);
    return res.json();
  }).then(writePatternData).catch((err) => {
    console.error('[items] fatal:', err);
    process.exit(1);
  });
}
