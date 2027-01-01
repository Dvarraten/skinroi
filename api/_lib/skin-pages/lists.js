// Price lists (/best/…) and complete loadouts (/loadouts/…). Every list is
// worked out from the prices the skin pages show, when the page is built.
//
// "Price" is the lowest listing of an item on the markets in prices.js, in
// whichever wear is cheapest, without StatTrak™ or Souvenir.
import { RARITY_COLORS } from '../../../src/themes/themes.js';
import { COLORS, GLOVE_COLORS, GUN_COLORS, KNIFE_FINISHES } from './colors.js';
import { WEAR_BANDS } from '../../../src/shared/skinFacts.js';
import { TRACK, allRead, cardRow, cheapest, esc, layout, marketMark, marketNames, nb, pageHead, rarity, rowsOf, summaryPanel, topWith, usd } from './render.js';
import { shareImages } from './share-image.js';
import { anchor } from './sidebar.js';
import { SKINS, WEAPONS, WEARS, marketName, versionPath } from './skins.js';

const ROWS = 30;
const MIN_ROWS = 3; // a shorter list is noindex
const basis = (prices) => `Lowest listing${prices ? ` on ${marketNames(prices, 'or')}` : ''}, cheapest wear, no StatTrak™ or Souvenir.`;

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

// One weapon's cheapest. /skins/{weapon} has all its skins, so this page stays
// short and adds what that one hasn't: the cheapest in every wear.
const ofWeapon = (weapon, group, slug, name) => list(slug, group, name, (o) => o.skin.weaponSlug === weapon.slug, { weapon, rows: 10 });

const TOP_GUNS = ['ak-47', 'awp', 'm4a4', 'm4a1-s', 'usp-s', 'glock-18', 'desert-eagle'];

export const LISTS = [
  list('cheapest-knives', 'Knives', 'Cheapest CS2 knives', (o) => isKnife(o.skin), { pick: perWeapon, note: 'The cheapest of every knife type.' }),
  list('cheapest-vanilla-knives', 'Knives', 'Cheapest CS2 vanilla knives', (o) => isKnife(o.skin) && finishName(o.skin) === 'Vanilla'),
  list('cheapest-doppler-knives', 'Knives', 'Cheapest CS2 Doppler knives', (o) => isKnife(o.skin) && finishName(o.skin) === 'Doppler', { note: 'The price is the cheapest phase.' }),
  under('knives-under-100', 'Knives', 'CS2 knives under $100', isKnife, 100),
  under('knives-under-200', 'Knives', 'CS2 knives under $200', isKnife, 200),
  list('most-expensive-knives', 'Knives', 'Most expensive CS2 knives', (o) => isKnife(o.skin), { sort: high, note: 'Ranked by the lowest asking price, not by sales.' }),
  ...WEAPONS.filter((w) => w.group === 'Knives').map((w) => ofWeapon(w, 'Knives', `cheapest-${w.slug}`, `Cheapest ${w.name} in CS2`)),

  list('cheapest-gloves', 'Gloves', 'Cheapest CS2 gloves', (o) => isGlove(o.skin)),
  under('gloves-under-50', 'Gloves', 'CS2 gloves under $50', isGlove, 50),
  under('gloves-under-100', 'Gloves', 'CS2 gloves under $100', isGlove, 100),
  under('gloves-under-200', 'Gloves', 'CS2 gloves under $200', isGlove, 200),
  list('most-expensive-gloves', 'Gloves', 'Most expensive CS2 gloves', (o) => isGlove(o.skin), { sort: high, note: 'Ranked by the lowest asking price, not by sales.' }),
  // A list needs a few gloves to be one.
  ...COLORS.filter((c) => GLOVE_COLORS[c].length >= MIN_ROWS).map((c) => { const has = hasColor(c); return list(`cheapest-${c}-gloves`, 'Gloves', `Cheapest ${c} gloves in CS2`, (o) => has.glove(o.skin), { note: 'Colors are our own pick.' }); }),

  list('cheapest-covert-skins', 'Weapon skins', 'Cheapest Covert (red) skins in CS2', (o) => isGun(o.skin) && o.skin.tier === 5),
  under('skins-under-1', 'Weapon skins', 'CS2 skins under $1', isGun, 1),
  under('skins-under-5', 'Weapon skins', 'CS2 skins under $5', isGun, 5),
  under('skins-under-10', 'Weapon skins', 'CS2 skins under $10', isGun, 10),
  list('most-expensive-skins', 'Weapon skins', 'Most expensive CS2 weapon skins', (o) => isGun(o.skin), { sort: high, note: 'Ranked by the lowest asking price, not by sales.' }),
  ...TOP_GUNS.map((slug) => WEAPONS.find((w) => w.slug === slug)).map((w) => ofWeapon(w, 'Weapon skins', `cheapest-${w.slug}-skins`, `Cheapest ${w.name} skins in CS2`)),
  ...COLORS.map((c) => { const has = hasColor(c); return list(`cheapest-${c}-skins`, 'Weapon skins', `Cheap ${c} skins for your main guns`, (o) => has.gun(o.skin), { title: `Cheap ${cap(c)} CS2 Skins - ${GUN_COLORS[c].AWP ? 'AK-47, M4, AWP and More' : 'AK-47, M4 and Glock-18'}`, note: 'Only AK-47, M4, AWP, Desert Eagle, USP-S and Glock-18. Colors are our own pick.' }); }),
];
const bySlug = new Map(LISTS.map((l) => [l.slug, l]));
export const listBySlug = (slug) => bySlug.get(slug) || null;

function matches(entry, offers) {
  const found = offers.filter(entry.filter);
  return (entry.pick ? entry.pick(found) : found).sort(entry.sort);
}
export const listRows = (entry, offers) => matches(entry, offers).slice(0, entry.rows || ROWS);

// The most expensive item of a group, for the picture that links to it.
const face = (rows) => rows.reduce((a, b) => (!a || b.cents > a.cents ? b : a), null)?.skin;

const picture = (skin) => (skin?.image ? `<img src="${steamImage(skin, '128fx96f')}" alt="" width="128" height="96" loading="lazy">` : '');
const groupLink = (href, name, skin, small) => `<a class="weapon" href="${href}"><span class="pic">${picture(skin)}</span><span>${nb(esc(cap(name.replace(/ in CS2$/, '').replace(' for your main guns', '').replace(/ ?CS2 ?/, ' ').trim())))}${small ? `<small>${small}</small>` : ''}</span></a>`;

const offerTile = ({ skin, cents, wear, market }) => `<a class="tile" href="${versionPath(skin, 'Normal', wear)}"><span class="pic">${skin.image ? `<img src="${steamImage(skin, '256fx192f')}" alt="" width="256" height="192" loading="lazy">` : ''}</span><i style="background:${RARITY_COLORS[skin.tier] || 'transparent'}"></i><span class="name"><small>${esc(skin.title.split(' | ')[0])}</small>${esc(finishName(skin))}</span><span class="from">${usd(cents)}<small>${wear ? `<abbr title="${wear}">${WEAR_BANDS[WEARS.indexOf(wear)].short}</abbr> · ` : ''}${marketMark(market)}</small></span></a>`;

// ── List pages ──────────────────────────────────────────────────────────────

// The cheapest skin of one weapon in each wear.
function byWear(weapon, prices) {
  const found = WEARS.map((wear) => weapon.skins.reduce((best, skin) => {
    if (!skin.variants.find((v) => v.variant === 'Normal')?.wears.includes(wear)) return best;
    const offer = cheapest(rowsOf(prices, marketName(skin.name, 'Normal', wear)));
    return offer && (!best || offer.cents < best.cents) ? { skin, wear, cents: offer.cents, market: offer.market } : best;
  }, null)).filter(Boolean);
  if (!found.length) return '';
  return `<section class="panel guide"><h2>Cheapest ${esc(weapon.name)} in each wear</h2><div class="scroll"><table>
<thead><tr><th scope="col">Wear</th><th scope="col">Skin</th><th scope="col">Price</th></tr></thead>
<tbody>${found.map((o) => `<tr><th scope="row"><abbr title="${o.wear}">${WEAR_BANDS[WEARS.indexOf(o.wear)].short}</abbr></th><td><a href="${versionPath(o.skin, 'Normal', o.wear)}">${esc(finishName(o.skin))}</a></td><td><strong>${usd(o.cents)}</strong><small>${marketMark(o.market)}</small></td></tr>`).join('\n')}</tbody>
</table></div></section>`;
}

const listTitle = (entry) => entry.title || (entry.weapon ? [`${entry.name} - ${entry.rows} Lowest Prices`, `${entry.name} - Lowest Prices`, entry.name] : [`${entry.name} - Ranked by Price`, `${entry.name} - Price List`, entry.name]).find((t) => t.length <= 60) || entry.name;

export function listPageFor(entry, prices, base) {
  const offers = offersFor(prices);
  const all = matches(entry, offers);
  const rows = all.slice(0, entry.rows || ROWS);
  const first = rows[0];
  // The lists after this one in its group, so every list gets links.
  const group = LISTS.filter((l) => l.group === entry.group);
  const at = group.indexOf(entry);
  const others = [...group.slice(at + 1), ...group.slice(0, at)]
    .map((l) => [l, listRows(l, offers)]).filter(([, r]) => r.length >= MIN_ROWS).slice(0, 8);
  return layout({
    base,
    path: `/best/${entry.slug}`,
    sub: `/best#${anchor(entry.group)}`,
    index: !allRead(prices) || rows.length >= MIN_ROWS,
    title: listTitle(entry),
    description: first ? `${entry.name}: ${first.skin.title} at ${usd(first.cents)}. ${all.length > rows.length ? `Top ${rows.length} of ${all.length}` : `${rows.length} skins`}, ranked by current price.` : `${entry.name}, ranked by current price.`,
    image: face(rows)?.image ? shareImages(base, face(rows).slug) : null,
    crumbs: [{ name: 'Best and cheapest', path: '/best' }, { name: entry.name, path: `/best/${entry.slug}` }],
    body: `${first ? topWith(first.skin.image && steamImage(first.skin, '512fx384f'), first.skin.title, first.skin.tier, summaryPanel({
      title: entry.name,
      kind: `${rarity(first.skin.tier)}${esc(first.skin.title)}`,
      price: { label: entry.sort === low ? 'Cheapest' : 'Most expensive', cents: first.cents, market: first.market, name: marketName(first.skin.name, 'Normal', first.wear), version: first.wear },
      prices,
      figures: [['Skins that fit', all.length.toLocaleString('en-US')], [`Number ${rows.length}`, rows.length > 1 && usd(rows.at(-1).cents)]],
      more: cardRow([
        { path: versionPath(first.skin, 'Normal', first.wear), title: first.skin.title, kind: 'In the picture', image: first.skin.image, icon: '/skins' },
        entry.weapon && { path: `/skins/${entry.weapon.slug}`, title: `All ${entry.weapon.name} skins`, kind: 'Prices', icon: '/skins' },
      ].filter(Boolean)),
    })) : pageHead({ title: nb(esc(entry.name)), kind: prices && 'Nothing for sale right now.', prices })}
<div class="tiles">${rows.map(offerTile).join('\n')}</div>
${entry.weapon ? byWear(entry.weapon, prices) : ''}
<p class="note">${all.length > rows.length ? `Top ${rows.length} of ${all.length}. ` : ''}${basis(prices)}${entry.note ? ` ${entry.note}` : ''}</p>
${others.length ? `<section><h2>More ${entry.group === 'Weapon skins' ? 'weapon skin' : entry.group === 'Gloves' ? 'glove' : 'knife'} lists</h2><div class="weapons">${others.map(([l, r]) => groupLink(`/best/${l.slug}`, l.name, face(r))).join('\n')}</div></section>` : ''}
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
    body: `${pageHead({
      title: 'Cheapest and most expensive CS2 skins',
      kind: 'Lists made from current prices',
      prices,
      figures: [['Knives', isKnife], ['Gloves', isGlove]].map(([name, is]) => {
        const first = offers.filter((o) => is(o.skin)).sort(low)[0];
        return [`${name} from`, first && usd(first.cents), first && `/best/cheapest-${name.toLowerCase()}`];
      }),
      cards: [{ path: '/loadouts', title: 'Loadouts by color and budget', kind: 'Knife, gloves and guns', icon: '/loadouts' }],
    })}
${['Knives', 'Gloves', 'Weapon skins'].map((group) => {
    const all = shown.filter(([l]) => l.group === group);
    const links = (rows) => rows.map(([l, r]) => groupLink(`/best/${l.slug}`, l.name, face(r))).join('\n');
    // One list per weapon: only its name is said.
    const byWeapon = all.filter(([l]) => l.weapon).map(([l, r]) => groupLink(`/best/${l.slug}`, l.weapon.name, face(r))).join('\n');
    return `<section id="${anchor(group)}"><h2>${group}</h2><div class="weapons">${links(all.filter(([l]) => !l.weapon))}</div>${byWeapon ? `<h3>Cheapest by ${group === 'Knives' ? 'knife' : 'weapon'}</h3><div class="weapons short">${byWeapon}</div>` : ''}</section>`;
  }).join('\n')}
<p class="note">${basis(prices)}</p>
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
  { id: 'most-expensive', name: 'Most expensive', dollars: Infinity },
];

// The slots a colour has any skin for.
export function slotsOf(loadout) {
  const has = loadout.color && hasColor(loadout.color);
  return has ? SLOTS.filter((slot) => !slot.weapons || SKINS.some((s) => slot.weapons.includes(s.weaponSlug) && has.gun(s))) : SLOTS;
}

// What each slot can hold, cheapest first.
function slotOffers(loadout, offers) {
  const has = loadout.color && hasColor(loadout.color);
  return slotsOf(loadout).map((slot) => offers.filter((o) => {
    if (slot.weapons) return slot.weapons.includes(o.skin.weaponSlug) && (!has || has.gun(o.skin));
    return has ? slot.match(o.skin, has) : slot.any(o.skin);
  }).sort(low));
}

const total = (picks) => picks.reduce((sum, o) => sum + (o?.cents || 0), 0);

// One skin per slot, spending as much of the budget as fits: first each slot's
// share, then down where that went over, then up with what is left. Null when
// even the cheapest set costs more. Budget 0 is the cheapest set.
export function pickLoadout(slots, budget, shares = SLOTS.map((s) => s.share)) {
  const picks = slots.map((s) => s[0] || null);
  if (!budget) return picks;
  if (total(picks) > budget) return null;
  slots.forEach((options, i) => {
    picks[i] = options.filter((o) => o.cents <= budget * shares[i]).at(-1) || options[0] || null;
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
  const names = slotsOf(loadout);
  const sets = [];
  for (const budget of BUDGETS) {
    const picks = pickLoadout(slots, budget.dollars * 100, names.map((s) => s.share));
    if (!picks || !picks.some(Boolean)) continue;
    const key = picks.map((o) => o?.skin.slug).join();
    if (!sets.some((s) => s.key === key)) sets.push({ ...budget, key, picks, names, total: total(picks) });
  }
  return sets;
}

const itemCount = (picks) => picks.filter(Boolean).length;
const complete = (set) => itemCount(set.picks) === set.picks.length;
const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six'];
const gunCount = (slots) => `${NUMBERS[slots.length - 2]} guns`; // all but knife and gloves

function loadoutTable(set) {
  const count = itemCount(set.picks);
  return `<section class="panel loadout" id="${set.id}"><h2>${set.name}: ${usd(set.total)}${complete(set) ? '' : ` <small>${count} of ${set.picks.length} items</small>`}</h2><div class="tiles">${set.picks.map((o, i) => (o ? offerTile(o) : `<div class="tile"><span class="name"><small>${set.names[i].name}</small>No listing</span></div>`)).join('\n')}</div></section>`;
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
    description: first && complete(first) ? `${loadout.name}: knife, gloves and ${gunCount(first.names)} from ${usd(first.total)}, with the current price of every skin.` : `${loadout.name} with the price of every skin.`,
    image: best?.image ? shareImages(base, best.slug) : null,
    crumbs: [{ name: 'Loadouts', path: '/loadouts' }, { name: loadout.name, path: `/loadouts/${loadout.slug}` }],
    body: `${pageHead({
      title: esc(loadout.name),
      kind: first ? `Knife, gloves and ${gunCount(first.names)}` : '',
      prices,
      figures: sets.map((s) => [s.name, usd(s.total), `#${s.id}`]),
    })}
${sets.map(loadoutTable).join('\n')}
<p class="note">${basis(prices)}${loadout.color ? ' Colors are our own pick.' : ''}</p>
<section><h2>Other loadouts</h2><p class="pills">${LOADOUTS.filter((l) => l !== loadout).map((l) => `<a class="button" href="/loadouts/${l.slug}">${esc(l.color ? cap(l.color) : 'Cheapest')}</a>`).join('')}</p></section>
${TRACK}`,
  });
}

export function loadoutsPage(prices, base) {
  const offers = offersFor(prices);
  const [cheapest] = loadoutSets(LOADOUTS[0], offers);
  return layout({
    base,
    path: '/loadouts',
    title: 'CS2 Loadouts by Color and Budget - With Total Price',
    description: 'Complete CS2 loadouts by color: knife, gloves and guns with a real total from current prices.',
    crumbs: [{ name: 'Loadouts', path: '/loadouts' }],
    body: `${pageHead({
      title: 'CS2 loadouts',
      kind: 'Knife, gloves and guns, by color and budget',
      prices,
      figures: [['Loadouts', LOADOUTS.length], ['Cheapest', cheapest && complete(cheapest) && usd(cheapest.total), '/loadouts/cheap']],
      cards: [{ path: '/best', title: 'Cheapest and most expensive', kind: 'Lists', icon: '/best' }],
    })}
<div class="sets">${LOADOUTS.map((l) => {
    const sets = loadoutSets(l, offers);
    const first = sets[0];
    // The pictures are the most expensive set (the owner's wish), except for the cheapest loadout.
    const shown = l.color ? sets.at(-1) : first;
    const pictures = shown?.picks.filter(Boolean).slice(0, 4) || [];
    const price = first && complete(first) ? `from ${usd(first.total)}` : '';
    return `<a class="tile set" href="/loadouts/${l.slug}"><span class="pics">${pictures.map((o) => `<span class="pic">${picture(o.skin)}</span>`).join('')}</span><span class="name">${esc(l.name.replace(' CS2', ''))}</span><span class="from">${shown && shown !== first ? `${usd(shown.total)}<small>${price}</small>` : price}</span></a>`;
  }).join('\n')}</div>
<p class="note">${basis(prices)}</p>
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
