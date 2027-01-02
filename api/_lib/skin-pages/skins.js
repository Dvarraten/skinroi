// The skins that have a public price page, from the generated catalog.js.
import { ARMORY } from './armory-data.js';
import { SKIN_ROWS } from './catalog.js';
import { PHASE_PICTURES } from './phase-pictures.js';

export const WEARS = ['Factory New', 'Minimal Wear', 'Field-Tested', 'Well-Worn', 'Battle-Scarred'];
const NO_WEAR = 1 << WEARS.length;
export const VARIANTS = ['Normal', 'StatTrak™', 'Souvenir'];
const PHASES = ['Phase 1', 'Phase 2', 'Phase 3', 'Phase 4', 'Ruby', 'Sapphire', 'Black Pearl', 'Emerald'];

// "★ Karambit | Fade" + StatTrak™ + Factory New → the name markets list it under.
export function marketName(name, variant, wear) {
  const prefix = variant === 'Normal' ? '' : `${variant} `;
  const full = name.startsWith('★ ') ? `★ ${prefix}${name.slice(2)}` : prefix + name;
  return wear ? `${full} (${wear})` : full;
}

const wearsOf = (bits) => (bits & NO_WEAR ? [null] : WEARS.filter((_, i) => bits & (1 << i)));

export const SKINS = SKIN_ROWS.map(([slug, name, weapon, weaponSlug, tier, minFloat, maxFloat, image, ...bits]) => {
  const plain = name.replace('★ ', '');
  return {
    slug,
    name,
    title: plain.includes(' | ') ? plain : `${plain} | Vanilla`,
    weapon,
    weaponSlug,
    tier,
    minFloat,
    maxFloat,
    image,
    // A Doppler's: [{ phase, image }]
    phases: PHASES.filter((p) => PHASE_PICTURES[slug]?.[p]).map((phase) => ({ phase, image: PHASE_PICTURES[slug][phase] })),
    // [{ variant, wears }], only the ones that exist
    variants: VARIANTS.map((variant, i) => ({ variant, wears: wearsOf(bits[i]) })).filter((v) => v.wears.length),
  };
});

const bySlug = new Map(SKINS.map((s) => [s.slug, s]));
export const skinBySlug = (slug) => bySlug.get(slug) || null;

const GLOVES = /Gloves|Hand Wraps/;
const KNIVES = /Knife|Bayonet|Karambit|Shadow Daggers/;
const RIFLES = ['AK-47', 'M4A4', 'M4A1-S', 'AWP', 'AUG', 'SG 553', 'FAMAS', 'Galil AR', 'SSG 08', 'SCAR-20', 'G3SG1'];
const PISTOLS = ['Desert Eagle', 'USP-S', 'Glock-18', 'P250', 'P2000', 'Five-SeveN', 'Tec-9', 'CZ75-Auto', 'Dual Berettas', 'R8 Revolver', 'Zeus x27'];
export const GROUPS = ['Knives', 'Gloves', 'Rifles', 'Pistols', 'SMGs and heavy'];
function groupOf(weapon) {
  if (GLOVES.test(weapon)) return 'Gloves';
  if (KNIVES.test(weapon)) return 'Knives';
  if (RIFLES.includes(weapon)) return 'Rifles';
  return PISTOLS.includes(weapon) ? 'Pistols' : 'SMGs and heavy';
}

export const WEAPONS = [...SKINS.reduce((map, skin) => {
  if (!map.has(skin.weaponSlug)) map.set(skin.weaponSlug, { slug: skin.weaponSlug, name: skin.weapon, group: groupOf(skin.weapon), skins: [] });
  map.get(skin.weaponSlug).skins.push(skin);
  return map;
}, new Map()).values()];
const weaponsBySlug = new Map(WEAPONS.map((w) => [w.slug, w]));
export const weaponBySlug = (slug) => weaponsBySlug.get(slug) || null;

// Finishes people search for by name, that exist on several weapons: each gets a
// page at /finishes/{slug}. A finish on one weapon only is the skin's own page.
export const FINISHES = ['Fade', 'Doppler', 'Gamma Doppler', 'Case Hardened', 'Marble Fade', 'Tiger Tooth', 'Slaughter', 'Crimson Web', 'Lore']
  .map((name) => ({ name, slug: name.toLowerCase().replace(/ /g, '-'), skins: SKINS.filter((s) => s.title.split(' | ')[1] === name) }));
export const finishBySlug = (slug) => FINISHES.find((f) => f.slug === slug) || null;
export const finishOf = (skin) => FINISHES.find((f) => f.skins.includes(skin)) || null;

// One version of a skin (its variant, Doppler phase and wear) has a page of its own at
// /skins/{skin}/{version}: "field-tested", "stattrak-field-tested", "ruby-factory-new",
// "stattrak-phase-2-minimal-wear". A knife without wear has one for StatTrak™ only
// ("stattrak"), since its skin page is already about the normal one.
export const versionSlug = (variant, wear, phase) => [variant === 'Normal' ? '' : variant.replace('™', ''), phase, wear]
  .filter(Boolean).join('-').toLowerCase().replace(/ /g, '-');
export const versionPath = (skin, variant, wear, phase) => {
  const version = versionSlug(variant, wear, phase);
  return `/skins/${skin.slug}${version ? `/${version}` : ''}`;
};
// Every version with a page: [{ variant, wear, phase }], phase null for a Doppler as a whole.
export const versionsOf = (skin) => skin.variants.flatMap(({ variant, wears }) => wears.flatMap((wear) => [null, ...skin.phases.map((p) => p.phase)]
  .map((phase) => ({ variant, wear, phase })))).filter((v) => versionSlug(v.variant, v.wear, v.phase));
// "ak-47-redline/field-tested" → { skin, variant, wear, phase }, or null.
export function versionBySlug(slug) {
  const [skinSlug, version, more] = slug.split('/');
  const skin = version && more === undefined ? skinBySlug(skinSlug) : null;
  const found = skin && versionsOf(skin).find((v) => versionSlug(v.variant, v.wear, v.phase) === version);
  return found ? { skin, ...found } : null;
}
// The address of a phase's picture (share-image.js): "karambit-doppler-ruby".
export const phasePictureSlug = (skin, phase) => `${skin.slug}-${versionSlug('Normal', null, phase)}`;

// What a version's prices are saved under: its market name, with "|Ruby" for a phase.
export const priceKey = (skin, { variant, wear, phase }) => `${marketName(skin.name, variant, wear)}${phase ? `|${phase}` : ''}`;

let names = null;
// Every market name a page shows (skins, and the Armory's case, charms and
// stickers), so the prices of everything else are dropped.
export function knownMarketNames() {
  names ||= new Set([
    ...SKINS.flatMap((s) => s.variants.flatMap(({ variant, wears }) => wears.map((w) => marketName(s.name, variant, w)))),
    ...ARMORY.filter((r) => r.kind !== 'collection').flatMap((r) => r.pool.map((i) => i.name)),
  ]);
  return names;
}

let phaseKeys = null;
// Every Doppler phase with a page, as priceKey().
export function knownPhaseKeys() {
  phaseKeys ||= new Set(SKINS.flatMap((s) => (s.phases.length ? versionsOf(s).filter((v) => v.phase).map((v) => priceKey(s, v)) : [])));
  return phaseKeys;
}
