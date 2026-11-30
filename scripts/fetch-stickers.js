// Pulls every CS2 sticker and charm image from ByMykel/CSGO-API and writes
// small lookup files to public/stickers/, so item cards can show the actual
// stickers (the extension only gives us sticker ids and names).
//
// Run with:  npm run stickers:update
//
// Output (all keyed by the game's def_index, the `stickerId` CSFloat inspect
// returns):
//   public/stickers/s{n}.json  stickers whose def_index % SHARDS === n
//   public/stickers/k.json     charms
// Each value is { n: name without the "Sticker | " prefix, i: image }, where an
// image on Steam's economy CDN is stored as just its hash (the app adds the
// prefix back). Shards keep each file small: a card only loads the shard(s)
// its stickers live in.

const fs = require('fs');
const path = require('path');

const BASE_URL = 'https://raw.githubusercontent.com/ByMykel/CSGO-API/main/public/api/en';
const OUT_DIR = path.join(__dirname, '..', 'public', 'stickers');
const SHARDS = 32; // keep in sync with STICKER_SHARDS in src/utils/stickers.js
const ECON = 'https://community.akamai.steamstatic.com/economy/image/';

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
  return res.json();
}

function slim(entry, prefix) {
  const name = String(entry.name || '').replace(prefix, '');
  let image = entry.image || '';
  if (image.startsWith(ECON)) image = image.slice(ECON.length);
  return { n: name, i: image };
}

(async () => {
  const [stickers, charms] = await Promise.all([
    fetchJson(`${BASE_URL}/stickers.json`),
    fetchJson(`${BASE_URL}/keychains.json`),
  ]);
  const shards = Array.from({ length: SHARDS }, () => ({}));
  for (const s of stickers) {
    const id = Number(s.def_index);
    if (!Number.isFinite(id) || !s.image) continue;
    shards[id % SHARDS][id] = slim(s, /^Sticker \| /);
  }
  const k = {};
  for (const c of charms) {
    const id = Number(c.def_index);
    if (!Number.isFinite(id) || !c.image) continue;
    k[id] = slim(c, /^Charm \| /);
  }
  fs.rmSync(OUT_DIR, { recursive: true, force: true });
  fs.mkdirSync(OUT_DIR, { recursive: true });
  shards.forEach((m, n) => fs.writeFileSync(path.join(OUT_DIR, `s${n}.json`), JSON.stringify(m)));
  fs.writeFileSync(path.join(OUT_DIR, 'k.json'), JSON.stringify(k));
  console.log(`[stickers] ${stickers.length} stickers in ${SHARDS} shards, ${charms.length} charms → ${OUT_DIR}`);
})().catch((err) => {
  console.error('[stickers] fatal:', err);
  process.exit(1);
});
