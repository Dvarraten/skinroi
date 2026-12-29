// Price lists (/best/…) and complete loadouts (/loadouts/…). Every list is
// worked out from the prices the skin pages show, when the page is built.
//
// "Price" is the lowest listing of an item on Skinport or White.market, in
// whichever wear is cheapest, without StatTrak™ or Souvenir.
import { RARITY_COLORS } from '../../../src/themes/themes.js';
import { COLORS, GLOVE_COLORS, GUN_COLORS, KNIFE_FINISHES } from './colors.js';
import { TRACK, allRead, cheapest, esc, layout, readAt, rowsOf, usd } from './render.js';
import { SKINS, WEAPONS, marketName } from './skins.js';

const MARKET_LABEL = { skinport: 'Skinport', whitemarket: 'White.market' };
const ROWS = 30;
const MIN_ROWS = 3; // a shorter list is noindex
const BASIS = 'Lowest listing on Skinport or White.market, cheapest wear, no StatTrak™ or Souvenir.';

const steamImage = (skin, size) => `https://community.akamai.steamstatic.com/economy/image/${skin.image}/${size}`;
const cap = (word) => word[0].toUpperCase() + word.slice(1);
const finishName = (skin) => skin.title.split(' | ')[1];
const weaponGroup = new Map(WEAPONS.map((w) => [w.slug, w.group]));
const isKnife = (s) => weaponGroup.get(s.weaponSlug) === 'Knives';
const isGlove = (s) => weaponGroup.get(s.weaponSlug) === 'Gloves';
const isGun = (s) => !isKnife(s) && !isGlove(s);
const hasColor = (color) => {
  const gloves = new Set(GLOVE_COLORS[color]);
  const guns = new Set(Object.entries(GUN_COLORS[color]).flatMap(([weapon, finishes]) => finishes.split(', ').map((f) => `${weapon} | ${f}`)));
  return {
    knife: (s) => isKnife(s) && KNIFE_FINISHES[color].includes(finishName(s)),
    glove: (s) => gloves.has(s.title),
    gun: (s) => guns.has(s.title),
  };
};

// The cheapest normal version of a skin that is for sale: { skin, cents, wear, market }.
function offerOf(skin, prices) {
  const normal = skin.variants.find((v) => v.variant === 'Normal');
  let found = null;
  for (const wear of normal?.wears || []) {
    const best = cheapest(rowsOf(prices, marketName(skin.name, 'Normal', wear)));
    if (best && (!found || best.cents < found.cents)) found = { skin, cents: best.cents, wear, market: best.market };
  }
  return found;
}
const offersFor = (prices) => SKINS.map((s) => offerOf(s, prices)).filter(Boolean);

// ── The lists ───────────────────────────────────────────────────────────────

const low = (a, b) => a.cents - b.cents;
const high = (a, b) => b.cents - a.cents;
// The cheapest of each weapon, so one knife type can't fill the whole list.
const perWeapon = (offers) => [...offers.sort(low).reduce((map, o) => (map.has(o.skin.weaponSlug) ? map : map.set(o.skin.weaponSlug, o)), new Map()).values()];

const list = (slug, group, name, filter, extra = {}) => ({ slug, group, name, filter, sort: low, ...extra });
// The priciest first: from the cheapest up, every limit would show the same rows.
const under = (slug, group, name, filter, dollars) => list(slug, group, name, (o) => filter(o.skin) && o.cents < dollars * 100, { sort: high });

const TOP_GUNS = ['ak-47', 'awp', 'm4a4', 'm4a1-s', 'usp-s', 'glock-18', 'desert-eagle'];

export const LISTS = [
  list('cheapest-knives', 'Knives', 'Cheapest CS2 knives', (o) => isKnife(o.skin), { pick: perWeapon, note: 'The cheapest of every knife type.' }),
  list('cheapest-vanilla-knives', 'Knives', 'Cheapest CS2 vanilla knives', (o) => isKnife(o.skin) && finishName(o.skin) === 'Vanilla'),
  list('cheapest-doppler-knives', 'Knives', 'Cheapest CS2 Doppler knives', (o) => isKnife(o.skin) && finishName(o.skin) === 'Doppler', { note: 'The price is the cheapest phase.' }),
  under('knives-under-100', 'Knives', 'CS2 knives under $100', isKnife, 100),
  under('knives-under-200', 'Knives', 'CS2 knives under $200', isKnife, 200),
  list('most-expensive-knives', 'Knives', 'Most expensive CS2 knives', (o) => isKnife(o.skin), { sort: high, note: 'Ranked by the lowest asking price, not by sales.' }),
  ...WEAPONS.filter((w) => w.group === 'Knives').map((w) => list(`cheapest-${w.slug}`, 'Knives', `Cheapest ${w.name} skins in CS2`, (o) => o.skin.weaponSlug === w.slug)),

  list('cheapest-gloves', 'Gloves', 'Cheapest CS2 gloves', (o) => isGlove(o.skin)),
  under('gloves-under-50', 'Gloves', 'CS2 gloves under $50', isGlove, 50),
  under('gloves-under-100', 'Gloves', 'CS2 gloves under $100', isGlove, 100),
  under('gloves-under-200', 'Gloves', 'CS2 gloves under $200', isGlove, 200),
  list('most-expensive-gloves', 'Gloves', 'Most expensive CS2 gloves', (o) => isGlove(o.skin), { sort: high, note: 'Ranked by the lowest asking price, not by sales.' }),
  // A list needs a few gloves to be one.
  ...COLORS.filter((c) => GLOVE_COLORS[c].length >= MIN_ROWS).map((c) => { const has = hasColor(c); return list(`cheapest-${c}-gloves`, 'Gloves', `Cheapest ${c} gloves in CS2`, (o) => has.glove(o.skin), { note: 'Colours are our own pick.' }); }),

  list('cheapest-covert-skins', 'Weapon skins', 'Cheapest Covert (red) skins in CS2', (o) => isGun(o.skin) && o.skin.tier === 5),
  under('skins-under-1', 'Weapon skins', 'CS2 skins under $1', isGun, 1),
  under('skins-under-5', 'Weapon skins', 'CS2 skins under $5', isGun, 5),
  under('skins-under-10', 'Weapon skins', 'CS2 skins under $10', isGun, 10),
  list('most-expensive-skins', 'Weapon skins', 'Most expensive CS2 weapon skins', (o) => isGun(o.skin), { sort: high, note: 'Ranked by the lowest asking price, not by sales.' }),
  ...TOP_GUNS.map((slug) => WEAPONS.find((w) => w.slug === slug)).map((w) => list(`cheapest-${w.slug}-skins`, 'Weapon skins', `Cheapest ${w.name} skins in CS2`, (o) => o.skin.weaponSlug === w.slug)),
  ...COLORS.map((c) => { const has = hasColor(c); return list(`cheapest-${c}-skins`, 'Weapon skins', `Cheap ${c} skins for your main guns`, (o) => has.gun(o.skin), { note: 'Only AK-47, M4, AWP, Desert Eagle, USP-S and Glock-18. Colours are our own pick.' }); }),
];
const bySlug = new Map(LISTS.map((l) => [l.slug, l]));
export const listBySlug = (slug) => bySlug.get(slug) || null;

function matches(entry, offers) {
  const found = offers.filter(entry.filter);
  return (entry.pick ? entry.pick(found) : found).sort(entry.sort);
}
export const listRows = (entry, offers) => matches(entry, offers).slice(0, ROWS);

// The most expensive item of a group, for the picture that links to it.
const face = (rows) => rows.reduce((a, b) => (!a || b.cents > a.cents ? b : a), null)?.skin;

const picture = (skin) => (skin?.image ? `<img src="${steamImage(skin, '128fx96f')}" alt="" width="128" height="96" loading="lazy">` : '');
const groupLink = (href, name, skin, small) => `<a class="weapon" href="${href}"><span class="pic">${picture(skin)}</span><span>${esc(name.replace(/ in CS2$/, '').replace(' CS2', ''))}${small ? `<small>${small}</small>` : ''}</span></a>`;

const offerTile = ({ skin, cents, wear, market }) => `<a class="tile" href="/skins/${skin.slug}"><span class="pic">${skin.image ? `<img src="${steamImage(skin, '256fx192f')}" alt="" width="256" height="192" loading="lazy">` : ''}</span><i style="background:${RARITY_COLORS[skin.tier] || 'transparent'}"></i><span class="name"><small>${esc(skin.title.split(' | ')[0])}</small>${esc(finishName(skin))}</span><span class="from">${usd(cents)}<small>${wear ? `${wear}, ` : ''}${MARKET_LABEL[market]}</small></span></a>`;

const stamp = (prices) => (prices ? ` Read ${readAt(prices)}.` : '');
const unavailable = '<p>Prices could not be loaded. Try again soon.</p>';

// ── List pages ──────────────────────────────────────────────────────────────

const listTitle = (entry) => [`${entry.name} - Ranked by Price`, `${entry.name} - Price List`, entry.name].find((t) => t.length <= 60) || entry.name;

export function listPageFor(entry, prices, base) {
  const offers = offersFor(prices);
  const all = matches(entry, offers);
  const rows = all.slice(0, ROWS);
  const first = rows[0];
  // The lists after this one in its group, so every list gets links.
  const group = LISTS.filter((l) => l.group === entry.group);
  const at = group.indexOf(entry);
  const others = [...group.slice(at + 1), ...group.slice(0, at)]
    .map((l) => [l, listRows(l, offers)]).filter(([, r]) => r.length >= MIN_ROWS).slice(0, 8);
  const answer = first
    ? `<strong>${esc(first.skin.title)}</strong> is ${entry.sort === low ? 'the cheapest' : 'the priciest'}: ${usd(first.cents)} on ${MARKET_LABEL[first.market]}${first.wear ? ` (${first.wear})` : ''}.`
    : prices ? 'Nothing for sale right now.' : '';
  return layout({
    base,
    path: `/best/${entry.slug}`,
    index: !allRead(prices) || rows.length >= MIN_ROWS,
    title: listTitle(entry),
    description: first ? `${entry.name}: ${first.skin.title} at ${usd(first.cents)}. ${all.length > rows.length ? `Top ${rows.length} of ${all.length}` : `${rows.length} skins`}, ranked by current price.` : `${entry.name}, ranked by current price.`,
    image: face(rows)?.image ? steamImage(face(rows), '512fx384f') : null,
    crumbs: [{ name: 'Best and cheapest', path: '/best' }, { name: entry.name, path: `/best/${entry.slug}` }],
    body: `<h1>${esc(entry.name)}</h1>
${answer ? `<p class="sub">${answer}</p>` : ''}
${prices ? '' : unavailable}
<div class="tiles">${rows.map(offerTile).join('\n')}</div>
<p class="note">${all.length > rows.length ? `Top ${rows.length} of ${all.length}. ` : ''}${BASIS}${entry.note ? ` ${entry.note}` : ''}${stamp(prices)}</p>
${others.length ? `<section><h2>More ${entry.group.toLowerCase()} lists</h2><div class="weapons">${others.map(([l, r]) => groupLink(`/best/${l.slug}`, l.name, face(r))).join('\n')}</div></section>` : ''}
${TRACK}`,
  });
}

export function bestPage(prices, base) {
  const offers = offersFor(prices);
  const shown = LISTS.map((l) => [l, listRows(l, offers)]).filter(([, r]) => !prices || r.length >= MIN_ROWS);
  return layout({
    base,
    path: '/best',
    title: 'Cheapest CS2 Knives, Gloves and Skins - Price Lists',
    description: 'CS2 price lists: the cheapest knife of every type, cheapest gloves, skins under $1, $5 and $10, and the most expensive skins.',
    crumbs: [{ name: 'Best and cheapest', path: '/best' }],
    body: `<h1>Cheapest and most expensive CS2 skins</h1>
<p class="sub">Lists made from current prices. <a href="/loadouts">Complete loadouts</a></p>
${['Knives', 'Gloves', 'Weapon skins'].map((group) => `<section><h2>${group}</h2><div class="weapons">${shown.filter(([l]) => l.group === group).map(([l, r]) => groupLink(`/best/${l.slug}`, l.name, face(r))).join('\n')}</div></section>`).join('\n')}
<p class="note">${BASIS}${stamp(prices)}</p>
${TRACK}`,
  });
}

// ── Loadouts ────────────────────────────────────────────────────────────────

// share: how much of a budget the slot aims for.
export const SLOTS = [
  { name: 'Knife', share: 0.45, match: (s, has) => has.knife(s), any: isKnife },
  { name: 'Gloves', share: 0.25, match: (s, has) => has.glove(s), any: isGlove },
  { name: 'AK-47', share: 0.08, weapons: ['ak-47'] },
  { name: 'M4', share: 0.07, weapons: ['m4a4', 'm4a1-s'] },
  { name: 'AWP', share: 0.11, weapons: ['awp'] },
  { name: 'Desert Eagle', share: 0.015, weapons: ['desert-eagle'] },
  { name: 'USP-S', share: 0.015, weapons: ['usp-s'] },
  { name: 'Glock-18', share: 0.01, weapons: ['glock-18'] },
];

export const LOADOUTS = ['cheap', ...COLORS].map((color) => ({
  slug: color,
  color: color === 'cheap' ? null : color,
  name: color === 'cheap' ? 'Cheapest CS2 loadout' : `${cap(color)} CS2 loadout`,
}));
export const loadoutBySlug = (slug) => LOADOUTS.find((l) => l.slug === slug) || null;

export const BUDGETS = [
  { id: 'cheapest', name: 'Cheapest', dollars: 0 },
  { id: 'under-500', name: 'Under $500', dollars: 500 },
  { id: 'under-1500', name: 'Under $1,500', dollars: 1500 },
];

// What each slot can hold, cheapest first.
function slotOffers(loadout, offers) {
  const has = loadout.color && hasColor(loadout.color);
  return SLOTS.map((slot) => offers.filter((o) => {
    if (slot.weapons) return slot.weapons.includes(o.skin.weaponSlug) && (!has || has.gun(o.skin));
    return has ? slot.match(o.skin, has) : slot.any(o.skin);
  }).sort(low));
}

const total = (picks) => picks.reduce((sum, o) => sum + (o?.cents || 0), 0);

// One skin per slot, spending as much of the budget as fits: first each slot's
// share, then down where that went over, then up with what is left. Null when
// even the cheapest set costs more. Budget 0 is the cheapest set.
export function pickLoadout(slots, budget) {
  const picks = slots.map((s) => s[0] || null);
  if (!budget) return picks;
  if (total(picks) > budget) return null;
  slots.forEach((options, i) => {
    picks[i] = options.filter((o) => o.cents <= budget * SLOTS[i].share).at(-1) || options[0] || null;
  });
  while (total(picks) > budget) {
    let dearest = -1;
    picks.forEach((o, i) => {
      if (o && slots[i].indexOf(o) > 0 && (dearest < 0 || o.cents > picks[dearest].cents)) dearest = i;
    });
    picks[dearest] = slots[dearest][slots[dearest].indexOf(picks[dearest]) - 1];
  }
  slots.forEach((options, i) => {
    if (!picks[i]) return;
    const room = budget - total(picks) + picks[i].cents;
    picks[i] = options.filter((o) => o.cents <= room).at(-1);
  });
  return picks;
}

export function loadoutSets(loadout, offers) {
  const slots = slotOffers(loadout, offers);
  const sets = [];
  for (const budget of BUDGETS) {
    const picks = pickLoadout(slots, budget.dollars * 100);
    if (!picks || !picks.some(Boolean)) continue;
    const key = picks.map((o) => o?.skin.slug).join();
    if (!sets.some((s) => s.key === key)) sets.push({ ...budget, key, picks, total: total(picks) });
  }
  return sets;
}

const itemCount = (picks) => picks.filter(Boolean).length;
const complete = (set) => itemCount(set.picks) === SLOTS.length;

function loadoutTable(set) {
  const count = itemCount(set.picks);
  return `<section class="panel loadout" id="${set.id}"><h2>${set.name}: ${usd(set.total)}${complete(set) ? '' : ` <small>${count} of ${SLOTS.length} items</small>`}</h2><div class="tiles">${set.picks.map((o, i) => (o ? offerTile(o) : `<div class="tile"><span class="name"><small>${SLOTS[i].name}</small>No listing</span></div>`)).join('\n')}</div></section>`;
}

const loadoutTitle = (l) => (l.color ? `CS2 ${cap(l.color)} Loadout - Skins With Total Price` : 'Cheapest CS2 Loadout - Full Set With Total Price');

export function loadoutPage(loadout, prices, base) {
  const offers = offersFor(prices);
  const sets = loadoutSets(loadout, offers);
  const first = sets[0];
  const best = first && face(first.picks.filter(Boolean));
  return layout({
    base,
    path: `/loadouts/${loadout.slug}`,
    index: !allRead(prices) || Boolean(first && complete(first)),
    title: loadoutTitle(loadout),
    description: first && complete(first) ? `${loadout.name}: knife, gloves and six guns from ${usd(first.total)}, with the current price of every skin.` : `${loadout.name} with the price of every skin.`,
    image: best?.image ? steamImage(best, '512fx384f') : null,
    crumbs: [{ name: 'Loadouts', path: '/loadouts' }, { name: loadout.name, path: `/loadouts/${loadout.slug}` }],
    body: `<h1>${esc(loadout.name)}</h1>
<p class="sub">${first ? `Knife, gloves and six guns${complete(first) ? ` from <strong>${usd(first.total)}</strong>` : ''}.` : ''}</p>
${prices ? '' : unavailable}
${sets.map(loadoutTable).join('\n')}
<p class="note">${BASIS}${loadout.color ? ' Colours are our own pick.' : ''}${stamp(prices)}</p>
<section><h2>Other loadouts</h2><p>${LOADOUTS.filter((l) => l !== loadout).map((l) => `<a href="/loadouts/${l.slug}">${esc(l.color ? cap(l.color) : 'Cheapest')}</a>`).join(' · ')}</p></section>
${TRACK}`,
  });
}

export function loadoutsPage(prices, base) {
  const offers = offersFor(prices);
  return layout({
    base,
    path: '/loadouts',
    title: 'CS2 Loadouts by Colour and Budget - With Total Price',
    description: 'Complete CS2 loadouts by colour: knife, gloves and six guns with a real total from current prices.',
    crumbs: [{ name: 'Loadouts', path: '/loadouts' }],
    body: `<h1>CS2 loadouts</h1>
<p class="sub">Knife, gloves and six guns, by colour and budget. <a href="/best">Price lists</a></p>
<div class="weapons">${LOADOUTS.map((l) => {
    const sets = loadoutSets(l, offers);
    const best = face(sets.flatMap((s) => s.picks.filter(Boolean)));
    const first = sets[0];
    return groupLink(`/loadouts/${l.slug}`, l.name, best, first && complete(first) ? `from ${usd(first.total)}` : '');
  }).join('\n')}</div>
<p class="note">${BASIS}${stamp(prices)}</p>
${TRACK}`,
  });
}

// For the sitemap: lists and loadouts too thin to index are left out.
export function listPaths(prices) {
  const read = allRead(prices);
  const offers = read ? offersFor(prices) : [];
  return [
    '/best',
    ...LISTS.filter((l) => !read || listRows(l, offers).length >= MIN_ROWS).map((l) => `/best/${l.slug}`),
    '/loadouts',
    ...LOADOUTS.filter((l) => { if (!read) return true; const [first] = loadoutSets(l, offers); return first && complete(first); }).map((l) => `/loadouts/${l.slug}`),
  ];
}
