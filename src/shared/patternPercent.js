// How good a pattern is, from the paint seed: fade % for Fade, Amber Fade and
// Acid Fade skins, blue % for Case Hardened and Heat Treated. Shared by the
// site (components/PatternChip.jsx), the API (popup status) and the program at
// home (Discord messages). Plain JS with no imports: it runs both in the CRA
// bundle and in Node. Blue needs the table in blueTable.js passed in, so the
// site can load it only when a blue item is on screen.
//
// Fade is worked out, not looked up: Valve's random number generator turns the
// seed into the pattern's rotation and offset, and the worst seed of a weapon
// counts as 80 %, the best as 100 %. Ported from csgo-fade-percentage-calculator
// 2.0.0 (MIT, © chescos), which CSFloat, Skinport and DMarket's numbers follow.
// Buff163 measures pictures instead, so it can show another number.
// Gloves are placed differently and have no known percentage: null.

const KINDS = {
  Fade: 'fade', 'Amber Fade': 'fade', 'Acid Fade': 'fade',
  'Case Hardened': 'blue', 'Heat Treated': 'blue',
};
export const PATTERN_LABELS = { fade: 'Fade', blue: 'Blue' };
export const MAX_SEED = 1000;

// "★ StatTrak™ Karambit | Fade (Factory New)" → { weapon: 'Karambit', finish: 'Fade' }
function parse(name) {
  const [left, right] = String(name || '').split(' | ');
  if (!right) return null;
  return {
    weapon: left.replace(/^★\s*/, '').replace(/^(StatTrak™|Souvenir)\s*/, '').trim(),
    finish: right.replace(/\s*\([^)]*\)\s*$/, '').trim(),
  };
}

const isGlove = (weapon) => /Gloves|Hand Wraps/.test(weapon);

// 'fade' | 'blue' | null (another skin, or gloves).
export function patternKind(name) {
  const p = parse(name);
  return p && !isGlove(p.weapon) ? KINDS[p.finish] || null : null;
}

const validSeed = (seed) => Number.isInteger(seed) && seed >= 0 && seed <= MAX_SEED;

// An item whose percentage can't be shown only because its seed isn't known.
export const lacksPattern = (name, seed) => !!patternKind(name) && !validSeed(seed);

// ── Fade ────────────────────────────────────────────────────────────────────

// Valve's CUniformRandomStream (ran1): the first three floats (0–1) of a seed.
function firstFloats(seed) {
  const IM = 2147483647;
  const step = (x) => {
    const k = Math.floor(x / 127773);
    const n = 16807 * (x - k * 127773) - 2836 * k;
    return n < 0 ? n + IM : n;
  };
  const table = [];
  let x = Math.max(1, seed);
  for (let j = 39; j >= 0; j -= 1) {
    x = step(x);
    if (j < 32) table[j] = x;
  }
  let y = table[0];
  return [0, 1, 2].map(() => {
    x = step(x);
    const j = Math.floor(y / (1 + (IM - 1) / 32));
    y = table[j];
    table[j] = x;
    return Math.min(y / IM, 1 - 1.2e-7);
  });
}

// The parts of each skin's paint kit that move with the seed: [from, to].
// Without x or rotate that part is fixed. `reversed`: a low value is the best.
const ROTATE = [-55, -65];
const FADES = {
  Fade: {
    AWP: { rotate: ROTATE, reversed: true },
    Karambit: { rotate: ROTATE, reversed: true },
    'Talon Knife': { rotate: ROTATE, reversed: true },
    MP7: { x: [-0.9, -0.3], rotate: ROTATE, reversed: true },
    'M4A1-S': { x: [-0.14, 0.05] },
    ...Object.fromEntries([
      'Bayonet', 'Bowie Knife', 'Butterfly Knife', 'Classic Knife', 'Falchion Knife', 'Flip Knife', 'Glock-18',
      'Gut Knife', 'Huntsman Knife', 'Kukri Knife', 'M9 Bayonet', 'MAC-10', 'Navaja Knife', 'Nomad Knife',
      'Paracord Knife', 'R8 Revolver', 'Shadow Daggers', 'Skeleton Knife', 'Stiletto Knife', 'Survival Knife',
      'UMP-45', 'Ursus Knife',
    ].map((w) => [w, { rotate: ROTATE }])),
  },
  'Amber Fade': Object.fromEntries(
    ['AUG', 'Galil AR', 'MAC-10', 'P2000', 'R8 Revolver', 'Sawed-Off'].map((w) => [w, { rotate: ROTATE }]),
  ),
  'Acid Fade': { 'SSG 08': { x: [-2.4, -2.1], rotate: ROTATE, reversed: true } },
};

const fadeCache = new Map(); // paint kit → percentage per seed

function fadeTable(kit) {
  if (!fadeCache.has(kit)) {
    const between = (f, [from, to]) => f * (to - from) + from;
    const raw = Array.from({ length: MAX_SEED + 1 }, (_, seed) => {
      const [x, , rotate] = firstFloats(seed);
      return (kit.x ? between(x, kit.x) : 1) * (kit.rotate ? between(rotate, kit.rotate) : 1);
    });
    const [lo, hi] = [Math.min(...raw), Math.max(...raw)];
    const [worst, best] = kit.reversed ? [hi, lo] : [lo, hi];
    fadeCache.set(kit, raw.map((v) => 80 + 20 * ((v - worst) / (best - worst))));
  }
  return fadeCache.get(kit);
}

// ── Blue ────────────────────────────────────────────────────────────────────

const SIDES = { playside: 'Playside', backside: 'Backside', top: 'Top', magazine: 'Magazine' };

// Two base-36 characters per seed: tenths of a percent.
const readBlue = (row, seed) => parseInt(row.substr(seed * 2, 2), 36) / 10;

// 100 only when it really is the best one: 99.96 is not a 100 % fade.
const oneDecimal = (n) => Math.min(Math.round(n * 10) / 10, n < 100 ? 99.9 : 100);
const show = (n) => (n === 100 ? '100%' : `${n.toFixed(1)}%`);

// → { kind, percent, text: "Fade 96.4%", detail: "Playside 97.7%, backside 12.0%" }
// or null when it isn't such a skin or the seed (or blue table) is missing.
// Blue also has `sides`: [["Playside", 97.7], …].
// `percent` for blue is the side people price by: the playside, on the AK-47
// the top of the gun.
export function patternPercent(name, seed, blueTable = null) {
  const kind = patternKind(name);
  if (!kind || !validSeed(seed)) return null;
  const { weapon, finish } = parse(name);
  if (kind === 'fade') {
    const kit = FADES[finish][weapon];
    if (!kit) return null;
    const percent = oneDecimal(fadeTable(kit)[seed]);
    return { kind, percent, text: `Fade ${show(percent)}`, detail: `${finish} ${show(percent)} (worst 80%, best 100%)` };
  }
  const sides = blueTable?.[finish]?.[weapon];
  if (!sides) return null;
  const values = Object.entries(sides).map(([side, row]) => [side, readBlue(row, seed)]);
  const percent = values[0][1];
  const parts = values.map(([side, v], i) => `${i ? SIDES[side].toLowerCase() : SIDES[side]} ${show(v)}`);
  return { kind, percent, text: `Blue ${show(percent)}`, detail: `${parts.join(', ')} blue`, sides: values.map(([side, v]) => [SIDES[side], v]) };
}
