// Writes api/_lib/skin-pages/items-data.js: cases, collections, stickers,
// charms and agents, for the public pages at /cases, /collections, /stickers,
// /charms and /agents. Run by hand when Valve adds any of them:
//   node scripts/build-item-pages.js
// Behind a proxy: NODE_USE_ENV_PROXY=1 node scripts/build-item-pages.js
//
// The data is ByMykel/CSGO-API. Skins are kept by name only: their pictures and
// floats come from catalog.js, so run `npm run items:update` first.
const fs = require('fs');
const path = require('path');
const { slugify } = require('./build-skin-pages');

const API = 'https://raw.githubusercontent.com/ByMykel/CSGO-API/main/public/api/en';
const OUT = path.join(__dirname, '..', 'api', '_lib', 'skin-pages', 'items-data.js');
const STEAM = 'https://community.akamai.steamstatic.com/economy/image/';
// The index in RARITY_COLORS (themes.js).
const TIERS = { default: 0, common: 0, uncommon: 1, rare: 2, mythical: 3, legendary: 4, ancient: 5, contraband: 6 };
const tierOf = (rarity) => TIERS[String(rarity?.id).split('_')[1]] ?? null;
// Only the picture's id is kept when it is on Steam's own image host.
const image = (url) => (String(url || '').startsWith(STEAM) ? url.slice(STEAM.length).replace(/\/.*$/, '') : url || '');
// The source writes "2015/9/15" as well as "2015-09-15".
const date = (text) => (text ? String(text).split(/[-/]/).map((part) => part.padStart(2, '0')).join('-') : null);
const unique = (list) => [...new Set(list)];

async function read(file) {
  const r = await fetch(`${API}/${file}.json`);
  if (!r.ok) throw new Error(`${file}: HTTP ${r.status}`);
  return r.json();
}

// Gives every row its address, and stops if two would share one.
function addressed(rows, what) {
  const taken = new Set();
  return rows.map((row) => {
    const slug = slugify(row.title);
    if (!slug || taken.has(slug)) throw new Error(`Two ${what} pages would share /${slug} (${row.title})`);
    taken.add(slug);
    return { slug, ...row };
  });
}

async function main() {
  const [crates, collections, stickers, keychains, agents] = await Promise.all(
    ['crates', 'collections', 'stickers', 'keychains', 'agents'].map(read),
  );

  // Weapon cases only: terminals and souvenir packages don't open like a case.
  const cases = addressed(crates.filter((c) => c.type === 'Case' && c.market_hash_name && c.contains.length).map((c) => ({
    title: c.market_hash_name,
    date: date(c.first_sale_date),
    image: image(c.image),
    items: c.contains.map((i) => [i.name, tierOf(i.rarity)]),
    // A Doppler knife is listed once per phase.
    rare: unique((c.contains_rare || []).map((i) => i.name)),
  })), 'case').sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const caseNames = new Set(cases.map((c) => c.title));

  const skinCollections = addressed(collections
    .map((c) => ({
      title: c.name.replace(/^The /, ''),
      date: date(c.release_date),
      cases: (c.crates || []).map((k) => k.name).filter((n) => caseNames.has(n)),
      items: (c.contains || []).filter((i) => String(i.id).startsWith('skin-')).map((i) => [i.name, tierOf(i.rarity)]),
    }))
    .filter((c) => c.items.length), 'collection').sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  // A sticker's set is each capsule it drops from, else its collection, else
  // the tournament it was sold for.
  const crateDates = new Map(crates.map((c) => [c.name, date(c.first_sale_date)]));
  const sold = stickers.filter((s) => s.market_hash_name);
  const sets = new Map();
  sold.forEach((s, index) => {
    let names = (s.crates || []).map((c) => c.name);
    if (!names.length) names = (s.collections || []).map((c) => c.name);
    if (!names.length) names = [s.tournament?.name ? `${s.tournament.name} Stickers` : 'Other Stickers'];
    for (const title of unique(names)) {
      if (!sets.has(title)) sets.set(title, { title, date: crateDates.get(title) || null, items: [] });
      sets.get(title).items.push(index);
    }
  });
  // Many capsules have no date of their own. They sort by another set of the
  // same event ("Austin 2025 …"), else by the year in the name; neither is shown.
  const event = (title) => title.match(/^(.*?\b20\d\d)\b/)?.[1];
  const eventDates = new Map([...sets.values()].filter((s) => s.date && event(s.title)).map((s) => [event(s.title), s.date]));
  const order = (s) => s.date || eventDates.get(event(s.title)) || s.title.match(/\b20\d\d\b/)?.[0] || '';
  const stickerSets = addressed([...sets.values()], 'sticker set')
    .sort((a, b) => order(b).localeCompare(order(a)) || a.title.localeCompare(b.title));

  const charms = keychains.filter((c) => c.market_hash_name)
    .map((c) => [c.market_hash_name, image(c.image), tierOf(c.rarity), c.collections?.[0]?.name || 'Other charms']);
  const agentRows = agents.filter((a) => a.market_hash_name)
    .map((a) => [a.market_hash_name, image(a.image), tierOf(a.rarity), a.team?.id === 'terrorists' ? 'T' : 'CT']);

  const lines = (rows) => `[\n${rows.map((r) => JSON.stringify(r)).join(',\n')},\n]`;
  const today = new Date().toISOString().slice(0, 10);
  fs.writeFileSync(OUT, '// Generated by `node scripts/build-item-pages.js`. Do not edit.\n'
    + `export const ITEMS_READ = '${today}';\n`
    + `export const CASES = ${lines(cases)};\n`
    + `export const COLLECTIONS = ${lines(skinCollections)};\n`
    + '// [market name, picture, rarity tier]\n'
    + `export const STICKER_ROWS = ${lines(sold.map((s) => [s.market_hash_name, image(s.image), tierOf(s.rarity)]))};\n`
    + '// items: indexes in STICKER_ROWS\n'
    + `export const STICKER_SETS = ${lines(stickerSets)};\n`
    + '// [market name, picture, rarity tier, collection]\n'
    + `export const CHARM_ROWS = ${lines(charms)};\n`
    + '// [market name, picture, rarity tier, side]\n'
    + `export const AGENT_ROWS = ${lines(agentRows)};\n`);
  console.log(`[items] wrote ${cases.length} cases, ${skinCollections.length} collections, ${sold.length} stickers in ${stickerSets.length} sets, ${charms.length} charms, ${agentRows.length} agents`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
