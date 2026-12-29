// Which skins have a pattern page: those whose pattern number gives a
// percentage (fade and blue gem skins). Doppler phases have no page here: they
// are listed with their prices on the skin's own page.
import { BLUE_TABLE } from '../../../src/shared/blueTable.js';
import { patternKind, patternPercent } from '../../../src/shared/patternPercent.js';
import { SKINS } from '../skin-pages/skins.js';

export const PATTERN_SKINS = SKINS.filter((skin) => patternPercent(skin.name, 0, BLUE_TABLE))
  .map((skin) => ({ ...skin, kind: patternKind(skin.name) }));

const bySlug = new Map(PATTERN_SKINS.map((s) => [s.slug, s]));
export const patternSkinBySlug = (slug) => bySlug.get(slug) || null;

// The address of a skin's pattern page, or null when it has none.
export const patternPageUrl = (skin) => (bySlug.has(skin?.slug) ? `/patterns/${skin.slug}` : null);

export const patternPaths = () => ['/tools/pattern-checker', '/patterns', ...PATTERN_SKINS.map((s) => `/patterns/${s.slug}`)];
