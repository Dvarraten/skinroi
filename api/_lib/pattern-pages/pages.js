// Which skins have a pattern page: those whose pattern number gives a
// percentage (fade and blue gem skins). Doppler phases have no page here: they
// are listed with their prices on the skin's own page.
import { BLUE_TABLE } from '../../../src/shared/blueTable.js';
import { patternKind, patternPercent } from '../../../src/shared/patternPercent.js';
import { SKINS } from '../skin-pages/skins.js';

export const PATTERN_SKINS = SKINS.filter((skin) => patternPercent(skin.name, 0, BLUE_TABLE))
  .map((skin) => ({ ...skin, kind: patternKind(skin.name) }));

// Many fade skins share one ranking. Those pages name the same main page to
// search engines (canonical) and only that one is in the sitemap, so Google
// doesn't see dozens of copies.
const MAIN = ['butterfly-knife-fade', 'karambit-fade'];
const rankingOf = (skin) => `${skin.name.split(' | ')[1]}:${Array.from({ length: 1001 }, (_, seed) => patternPercent(skin.name, seed, BLUE_TABLE).detail).join()}`;
// { main, sameAs } of a skin. Worked out when first asked for: the price pages load this
// file too, and it was a third of the time they take to start.
let rankings = null;
export function rankingInfo(skin) {
  if (!rankings) {
    rankings = new Map();
    const groups = new Map();
    for (const s of PATTERN_SKINS) {
      const key = rankingOf(s);
      groups.set(key, [...(groups.get(key) || []), s]);
    }
    for (const group of groups.values()) {
      const main = group.find((s) => MAIN.includes(s.slug)) || group[0];
      for (const s of group) rankings.set(s.slug, { main: main.slug, sameAs: group.filter((o) => o !== s) });
    }
  }
  return rankings.get(skin.slug);
}

const bySlug = new Map(PATTERN_SKINS.map((s) => [s.slug, s]));
export const patternSkinBySlug = (slug) => bySlug.get(slug) || null;

// The address of a skin's pattern page, or null when it has none.
export const patternPageUrl = (skin) => (bySlug.has(skin?.slug) ? `/patterns/${skin.slug}` : null);

export const patternPaths = () => ['/tools/pattern-checker', '/patterns', ...PATTERN_SKINS.filter((s) => rankingInfo(s).main === s.slug).map((s) => `/patterns/${s.slug}`)];
