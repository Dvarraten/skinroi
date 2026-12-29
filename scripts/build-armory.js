// Writes api/_lib/skin-pages/armory-data.js: what the Armory hands out, what it
// costs and what each reward can contain, for the public page at /armory.
// Run by hand when Valve changes the Armory (not part of items:update):
//   node scripts/build-armory.js
// Behind a proxy: NODE_USE_ENV_PROXY=1 node scripts/build-armory.js
//
// Rewards, costs and contents come from the game's own items_game.txt (the
// GameTracking mirror on GitHub); names and pictures from ByMykel/CSGO-API.
// Update HEADING, NOTICE and STALE_FROM below in the same go: they are what the
// page says about timing.
const fs = require('fs');
const path = require('path');

const GAME = 'https://raw.githubusercontent.com/SteamDatabase/GameTracking-CS2/master/game/csgo';
const API = 'https://raw.githubusercontent.com/ByMykel/CSGO-API/main/public/api/en';
const OUT = path.join(__dirname, '..', 'api', '_lib', 'skin-pages', 'armory-data.js');

const HEADING = 'Leaving in January 2027';
// From this day the page warns that the list is probably old.
const STALE_FROM = '2027-02-01';
const NOTICE = 'On 16 December 2026 Valve marked these rewards as last chance and said they will be replaced in January 2027. It has not given a day.';
const RARITY_ORDER = ['common', 'uncommon', 'rare', 'mythical', 'legendary', 'ancient'];

// Valve's KeyValues text. Blocks that appear more than once are merged.
function parseKeyValues(text) {
  const tokens = text.match(/"(?:\\.|[^"\\])*"|[{}]|\/\/[^\n]*/g);
  let i = 0;
  const block = (into) => {
    while (i < tokens.length) {
      const key = tokens[i++];
      if (key === '}') return into;
      if (key.startsWith('//')) continue;
      while (tokens[i]?.startsWith('//')) i++;
      const name = key.slice(1, -1);
      const value = tokens[i++];
      // The rewards are repeated blocks that must stay apart.
      if (value === '{' && name === 'operational_point_redeemable') (into.rewards ||= []).push(block({}));
      else if (value === '{') into[name] = block(typeof into[name] === 'object' ? into[name] : {});
      else into[name] = value.slice(1, -1);
    }
    return into;
  };
  return block({});
}

async function read(url, json = true) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return json ? r.json() : r.text();
}

async function main() {
  const [game, english, skins, stickers, keychains, crates] = await Promise.all([
    read(`${GAME}/pak01_dir/scripts/items/items_game.txt`, false).then((t) => parseKeyValues(t).items_game),
    read(`${GAME}/pak01_dir/resource/csgo_english.txt`, false),
    read(`${API}/skins.json`),
    read(`${API}/stickers.json`),
    read(`${API}/keychains.json`),
    read(`${API}/crates.json`),
  ]);
  const words = new Map();
  for (const [, key, value] of english.matchAll(/^\s*"([^"]+)"\s+"((?:\\.|[^"\\])*)"/gm)) words.set(key.toLowerCase(), value);
  const word = (token) => words.get(String(token).replace(/^#/, '').toLowerCase());

  const armory = Object.values(game.seasonaloperations).find((op) => op.redeemable_goods === 'xpshop');
  if (!armory?.rewards?.length) throw new Error('no Armory rewards in items_game.txt');

  const byName = (table) => new Map(Object.entries(table).map(([index, row]) => [row.name, index]));
  const paintKits = byName(game.paint_kits);
  const stickerKits = byName(game.sticker_kits);
  const charmKits = byName(game.keychain_definitions);
  const byIndex = (rows) => new Map(rows.map((r) => [r.def_index, r]));
  const stickerRows = byIndex(stickers);
  const charmRows = byIndex(keychains);
  const skinRows = new Map(skins.map((s) => [`${s.weapon?.id}|${s.paint_index}`, s]));
  const steamImage = (url) => String(url || '').split('/economy/image/')[1]?.split('/')[0] || '';

  const found = (row, what) => {
    if (!row) throw new Error(`not found: ${what}`);
    return row;
  };

  // "[paint_or_kit]weapon_ak47", "[name]sticker" or "[name]keychain"
  function content(entry) {
    const [, name, type] = found(entry.match(/^\[(.+)\](.+)$/), entry);
    if (type === 'sticker') {
      const row = found(stickerRows.get(stickerKits.get(name)), entry);
      return { name: row.market_hash_name, image: steamImage(row.image) };
    }
    if (type === 'keychain') {
      const row = found(charmRows.get(charmKits.get(name)), entry);
      return { name: row.market_hash_name, image: steamImage(row.image) };
    }
    const row = found(skinRows.get(`${type}|${paintKits.get(name)}`), entry);
    return { name: row.name, image: steamImage(row.image) };
  }

  // Every item of a loot list, with its rarity from the sub list's name.
  function pool(list) {
    return Object.keys(found(game.client_loot_lists[list], list)).flatMap((sub) => {
      const tier = RARITY_ORDER.indexOf(sub.slice(sub.lastIndexOf('_') + 1));
      if (tier < 0) throw new Error(`no rarity: ${sub}`);
      return Object.keys(found(game.client_loot_lists[sub], sub)).map((entry) => ({ ...content(entry), tier }));
    });
  }

  const items = armory.rewards.map((reward) => {
    const credits = Number(reward.points);
    const list = reward.item_name.replace(/^lootlist:/, '');
    if (!reward.item_name.startsWith('lootlist:')) {
      const title = found(word(reward.callout), reward.callout);
      const crate = found(crates.find((c) => c.market_hash_name === title), title);
      return { title, kind: 'case', credits, pool: [{ name: title, image: steamImage(crate.image), tier: 0 }] };
    }
    const set = game.item_sets[list];
    const kind = set ? 'collection' : list.startsWith('keychain_') ? 'charms' : 'stickers';
    const token = set ? set.name : reward.callout;
    return { title: found(word(token), token), kind, credits, pool: pool(list) };
  });

  const slug = (title) => title.toLowerCase().replace(/^the /, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const rows = items.map((item) => JSON.stringify({ slug: slug(item.title), ...item }));
  const today = new Date().toISOString().slice(0, 10);
  fs.writeFileSync(OUT, '// Generated by `node scripts/build-armory.js`. Do not edit.\n'
    + `export const ARMORY_READ = '${today}';\n`
    + `export const ARMORY_HEADING = ${JSON.stringify(HEADING)};\n`
    + `export const ARMORY_STALE_FROM = '${STALE_FROM}';\n`
    + `export const ARMORY_NOTICE = ${JSON.stringify(NOTICE)};\n`
    + `export const ARMORY = [\n${rows.join(',\n')},\n];\n`);
  console.log(`[armory] wrote ${items.length} rewards: ${items.map((i) => `${i.title} ${i.credits}cr ${i.pool.length}`).join(', ')}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
