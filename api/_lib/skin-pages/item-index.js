// What the case, collection, sticker, charm and agent pages are about: their
// addresses, the market names they need prices for, and where a skin comes from.
// The data is items-data.js (scripts/build-item-pages.js).
import { itemSlug } from '../../../src/shared/itemSlug.js';
import { AGENT_ROWS, CASES, CHARM_ROWS, COLLECTIONS, STICKER_ROWS, STICKER_SETS } from './items-data.js';

const bySlug = (rows) => new Map(rows.map((r) => [r.slug, r]));

// Every sticker, charm and agent has a page of its own: /stickers/{slug}, /charms/{slug},
// /agents/{slug}. Players Steam lists under two spellings ("adreN", "AdreN ") would share an
// address, so the second gets a "-2". A sticker set has the same kind of address and goes first.
const TYPES = [['stickers', STICKER_ROWS], ['charms', CHARM_ROWS], ['agents', AGENT_ROWS]];
const taken = new Set(STICKER_SETS.map((s) => `stickers/${s.slug}`));
const ITEMS = new Map(); // "charms/lil-ava" → { type, row }
const pathOf = new Map(); // market name → "/charms/lil-ava"
for (const [type, rows] of TYPES) {
  for (const row of rows) {
    const first = `${type}/${itemSlug(row[0])}`;
    let path = first;
    for (let n = 2; taken.has(path) || ITEMS.has(path); n += 1) path = `${first}-${n}`;
    ITEMS.set(path, { type, row });
    pathOf.set(row[0], `/${path}`);
  }
}
export const itemPath = (name) => pathOf.get(name);

const setsOf = new Map(); // a sticker's market name → its sets
for (const set of STICKER_SETS) for (const i of set.items) setsOf.set(STICKER_ROWS[i][0], [...(setsOf.get(STICKER_ROWS[i][0]) || []), set]);
export const stickerSets = (name) => setsOf.get(name) || [];

const FINDERS = { case: bySlug(CASES), collection: bySlug(COLLECTIONS), stickers: bySlug(STICKER_SETS) };
const LISTS = ['cases', 'collections', 'stickers', 'charms', 'agents'];

// "cases", "case/fracture-case", "stickers/…", "charms/…" → what to show, or null.
export function findItemPage(page) {
  if (LISTS.includes(page)) return { kind: page };
  const [kind, slug, more] = page.split('/');
  const entry = !more && Object.hasOwn(FINDERS, kind) && FINDERS[kind].get(slug);
  if (!entry && ITEMS.has(page)) return { kind: 'item', entry: ITEMS.get(page) };
  return entry ? { kind: kind === 'stickers' ? 'set' : kind, entry } : null;
}

let names = null;
export function itemMarketNames() {
  names ||= new Set([...CASES.map((c) => c.title), ...[...STICKER_ROWS, ...CHARM_ROWS, ...AGENT_ROWS].map((r) => r[0])]);
  return names;
}

let sources = null;
export function skinSources(name) {
  if (!sources) {
    sources = new Map();
    const add = (skin, path, title, image) => sources.set(skin, [...(sources.get(skin) || []), { path, title, image }]);
    for (const c of CASES) for (const skin of new Set([...c.items.map((i) => i[0]), ...c.rare])) add(skin, `/cases/${c.slug}`, c.title, c.image);
    for (const c of COLLECTIONS) for (const skin of new Set(c.items.map((i) => i[0]))) add(skin, `/collections/${c.slug}`, c.title);
  }
  // A knife is in many cases; a few links say enough.
  return (sources.get(name) || []).slice(0, 4);
}

// For the sitemap. With prices, what nobody sells is left out.
export function itemPaths(prices) {
  const sold = (set) => !prices || set.items.some((i) => prices.prices[STICKER_ROWS[i][0]]);
  return [
    ...LISTS.map((l) => `/${l}`),
    ...CASES.map((c) => `/cases/${c.slug}`),
    ...COLLECTIONS.map((c) => `/collections/${c.slug}`),
    ...STICKER_SETS.filter(sold).map((s) => `/stickers/${s.slug}`),
    ...[...pathOf].filter(([name]) => !prices || prices.prices[name]).map(([, path]) => path),
  ];
}
