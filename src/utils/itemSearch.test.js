import { matchesItem, buildSearchIndex, searchItems, normalize, thumbUrl } from './itemSearch';

// A small items.json in the same shape as public/items.json.
const item = (fullName, { weapon = null, finish = null, exterior = null, stattrak = false, souvenir = false } = {}) => [
  fullName, { 'full-name': fullName, weapon, finish, exterior, stattrak, souvenir, image: `https://x/economy/image/${fullName.length}` },
];
const WEARS = ['Factory New', 'Minimal Wear', 'Field-Tested', 'Well-Worn', 'Battle-Scarred'];
const skin = (weapon, finish, { star = false, wears = WEARS } = {}) => wears.flatMap((w) => [
  item(`${star ? '★ ' : ''}${weapon} | ${finish} (${w})`, { weapon, finish, exterior: w }),
  item(`${star ? '★ StatTrak™' : 'StatTrak™'} ${weapon} | ${finish} (${w})`, { weapon, finish, exterior: w, stattrak: true }),
]);
const DATA = Object.fromEntries([
  ...skin('AK-47', 'Redline', { wears: WEARS.slice(1) }),
  ...skin('AK-47', 'Slate'),
  ...skin('M4A1-S', 'Printstream'),
  ...skin('Desert Eagle', 'Blaze', { wears: WEARS.slice(0, 2) }),
  ...skin('Karambit', 'Doppler', { star: true, wears: WEARS.slice(0, 2) }),
  ...skin('Karambit', 'Marble Fade', { star: true, wears: WEARS.slice(0, 2) }),
  ...skin('Butterfly Knife', 'Fade', { star: true, wears: WEARS.slice(0, 2) }),
  ...skin('AWP', 'Silk Tiger'),
  item('Souvenir AWP | Dragon Lore (Factory New)', { weapon: 'AWP', finish: 'Dragon Lore', exterior: 'Factory New', souvenir: true }),
  item('AWP | Dragon Lore (Factory New)', { weapon: 'AWP', finish: 'Dragon Lore', exterior: 'Factory New' }),
  item('★ Sport Gloves | Vice (Field-Tested)', { weapon: 'Sport Gloves', finish: 'Vice', exterior: 'Field-Tested' }),
  item('★ Karambit', { weapon: 'Karambit' }),
  item('Charm | Baby Karat T'),
]);
const index = buildSearchIndex(DATA);
const names = (q, n = 3) => searchItems(index, q, n).map((e) => e.name);

test('short forms in any order', () => {
  expect(names('ak redline ft', 1)).toEqual(['AK-47 | Redline (Field-Tested)']);
  expect(names('redline ak ft', 1)).toEqual(['AK-47 | Redline (Field-Tested)']);
  expect(names('ak47 redl ft', 1)).toEqual(['AK-47 | Redline (Field-Tested)']);
  expect(names('AK-47 | Redline (Field-Tested)', 1)).toEqual(['AK-47 | Redline (Field-Tested)']);
  expect(names('m4a1s print fn', 1)).toEqual(['M4A1-S | Printstream (Factory New)']);
  expect(names('deagle blaze mw', 1)).toEqual(['Desert Eagle | Blaze (Minimal Wear)']);
  expect(names('bfk fade fn', 1)).toEqual(['★ Butterfly Knife | Fade (Factory New)']);
  expect(names('mf kara mw', 1)).toEqual(['★ Karambit | Marble Fade (Minimal Wear)']);
  expect(names('gloves vice', 1)).toEqual(['★ Sport Gloves | Vice (Field-Tested)']);
});

test('every word has to match', () => {
  expect(names('ak redline fn')).toEqual([]); // no Factory New Redline
  expect(names('zzz')).toEqual([]);
  expect(names('')).toEqual([]);
});

test('wears come in order, normal copies before StatTrak', () => {
  expect(names('ak redline', 5)).toEqual([
    'AK-47 | Redline (Minimal Wear)', 'AK-47 | Redline (Field-Tested)',
    'AK-47 | Redline (Well-Worn)', 'AK-47 | Redline (Battle-Scarred)',
    'StatTrak™ AK-47 | Redline (Minimal Wear)',
  ]);
});

test('st asks for StatTrak, souvenir for Souvenir', () => {
  expect(names('st ak redline ft', 1)).toEqual(['StatTrak™ AK-47 | Redline (Field-Tested)']);
  expect(names('awp dragon', 1)).toEqual(['AWP | Dragon Lore (Factory New)']);
  expect(names('souvenir awp dragon', 1)).toEqual(['Souvenir AWP | Dragon Lore (Factory New)']);
  // "st" is StatTrak, not the initials of Silk Tiger
  expect(searchItems(index, 'st awp', 1)[0].stattrak).toBe(true);
});

test('Doppler phases are their own results', () => {
  expect(names('kara dop fn', 1)).toEqual(['★ Karambit | Doppler (Factory New)']);
  expect(names('kara dop p2 fn', 1)).toEqual(['★ Karambit | Doppler Phase 2 (Factory New)']);
  expect(names('kara ruby mw', 1)).toEqual(['★ Karambit | Doppler Ruby (Minimal Wear)']);
  expect(names('kara bp fn', 1)).toEqual(['★ Karambit | Doppler Black Pearl (Factory New)']);
});

test('a match on the weapon ranks first', () => {
  expect(names('kara', 1)).toEqual(['★ Karambit']);
});

test('normalize and thumbUrl', () => {
  expect(normalize('★ StatTrak™ M4A1-S | Printstream')).toBe('stattrak m4a1 s printstream');
  expect(thumbUrl('https://x/economy/image/abc')).toBe('https://x/economy/image/abc/96fx96f');
  expect(thumbUrl('https://x/other.png')).toBe('https://x/other.png');
});

test('matchesItem filters a list with the same short forms', () => {
  const ak = 'AK-47 | Redline (Field-Tested)';
  expect(matchesItem('', ak)).toBe(true);
  expect(matchesItem('ak red ft', ak)).toBe(true);
  expect(matchesItem('ft ak47', ak)).toBe(true);
  expect(matchesItem('AK-47 | Redline (Field-Tested)', ak)).toBe(true);
  expect(matchesItem('ak red fn', ak)).toBe(false);
  expect(matchesItem('st ak', ak)).toBe(false);
  expect(matchesItem('st ak', 'StatTrak™ AK-47 | Redline (Field-Tested)')).toBe(true);
  expect(matchesItem('bfk fade', '★ Butterfly Knife | Fade (Factory New)')).toBe(true);
  expect(matchesItem('knife', '★ Karambit | Doppler (Factory New)')).toBe(true);
  expect(matchesItem('gloves', '★ Karambit | Doppler (Factory New)')).toBe(false);
  expect(matchesItem('kara p2', '★ Karambit | Doppler (Factory New)', { phase: 'Phase 2' })).toBe(true);
  expect(matchesItem('kara ruby', '★ Karambit | Doppler (Factory New)', { phase: 'Phase 2' })).toBe(false);
  expect(matchesItem('661', 'AK-47 | Case Hardened (Minimal Wear)', { extra: ['', 661] })).toBe(true);
  expect(matchesItem('ak flip', ak, { extra: ['Quick flip'] })).toBe(true);
});
