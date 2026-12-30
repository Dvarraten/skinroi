// What the case, collection, sticker, charm and agent pages are about: their
// addresses, the market names they need prices for, and where a skin comes from.
// The data is items-data.js (scripts/build-item-pages.js).
import { AGENT_ROWS, CASES, CHARM_ROWS, COLLECTIONS, STICKER_ROWS, STICKER_SETS } from './items-data.js';

const bySlug = (rows) => new Map(rows.map((r) => [r.slug, r]));
const FINDERS = { case: bySlug(CASES), collection: bySlug(COLLECTIONS), stickers: bySlug(STICKER_SETS) };
const LISTS = ['cases', 'collections', 'stickers', 'charms', 'agents'];

// "cases", "case/fracture-case", "stickers/…" → what to show, or null.
export function findItemPage(page) {
  if (LISTS.includes(page)) return { kind: page };
  const [kind, slug, more] = page.split('/');
  const entry = !more && Object.hasOwn(FINDERS, kind) && FINDERS[kind].get(slug);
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
    for (const c of COLLECTIONS) for (const [skin] of c.items) add(skin, `/collections/${c.slug}`, c.title);
  }
  // A knife is in many cases; a few links say enough.
  return (sources.get(name) || []).slice(0, 4);
}

// For the sitemap. With prices, a sticker set nobody sells is left out.
export function itemPaths(prices) {
  const sold = (set) => !prices || set.items.some((i) => prices.prices[STICKER_ROWS[i][0]]);
  return [
    ...LISTS.map((l) => `/${l}`),
    ...CASES.map((c) => `/cases/${c.slug}`),
    ...COLLECTIONS.map((c) => `/collections/${c.slug}`),
    ...STICKER_SETS.filter(sold).map((s) => `/stickers/${s.slug}`),
  ];
}
