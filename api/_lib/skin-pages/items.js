// The public pages for cases, collections, stickers, charms and agents. A link
// to a case, collection or sticker set shows its most expensive item.
//
// What a case gives back is an estimate, said so on the page: the odds are the
// ones Valve published for China, and a skin's float is taken to be equally
// likely anywhere in its range.
import { getPlatformFee } from '../../../src/utils/platformFees.js';
import { RARITIES, WEAR_BANDS } from '../../../src/shared/skinFacts.js';
import { RARITY_COLORS } from '../../../src/themes/themes.js';
import { AGENT_ROWS, CASES, CHARM_ROWS, COLLECTIONS, STICKER_ROWS, STICKER_SETS } from './items-data.js';
import {
  MARKET, TRACK, allRead, cardRow, cheapest, esc, layout, lowest, marketMark, marketNames, marketTable, offers, pageHead, roi, rowsOf, summaryPanel, tile, topWith, usd,
} from './render.js';
import { itemPath, stickerSets } from './item-index.js';
import { itemPreview } from './item-preview.js';
import { shareImages } from './share-image.js';
import { SKINS, WEARS, marketName } from './skins.js';
import { trendPanel } from './trend.js';

const KEY_CENTS = 249;
// The five chances of a case, by rarity tier (7 = knife or gloves).
const ODDS = { 2: 0.7992, 3: 0.1598, 4: 0.032, 5: 0.0064, 7: 0.0026 };
const STATTRAK = 0.1;
// No estimate when less than this share of all chances has a price.
const ENOUGH = 0.9;
const skinByName = new Map(SKINS.map((s) => [s.name, s]));
const caseByTitle = new Map(CASES.map((c) => [c.title, c]));

const src = (image, size) => (image.startsWith('https://') ? image : `https://community.akamai.steamstatic.com/economy/image/${image}/${size}`);
const img = (image, alt, size, width, height) => (image ? `<img src="${esc(src(image, size))}" alt="${esc(alt)}" width="${width}" height="${height}" loading="lazy">` : '');
const count = (n, word) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`;
const day = (date) => (date ? new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' }) : '');
const percent = (p) => `${p >= 0.1 ? Math.round(p * 100) : Number((p * 100).toPrecision(2))}%`;
const NOT_DATED = '&nbsp;'; // keeps the names of a row level
const money = (cents) => (cents == null ? '<span class="none">No price</span>' : usd(cents));

const priceOf = (prices, name) => cheapest(rowsOf(prices, name));
// A skin's cheapest normal version, in cents.
const skinFrom = (skin, prices) => lowest(offers(skin, prices, skin.variants.slice(0, 1)))?.best.cents ?? null;

// The most expensive of some skins: { skin, cents }. The rarest when none has a price.
function topSkin(names, prices) {
  const all = names.map((n) => skinByName.get(n)).filter(Boolean).map((skin) => ({ skin, cents: skinFrom(skin, prices) }));
  return all.sort((a, b) => (b.cents || 0) - (a.cents || 0) || (b.skin.tier ?? 0) - (a.skin.tier ?? 0))[0];
}

// ── What a case gives back ──────────────────────────────────────────────────

// Each version one opening can give: [{ p, cents, net }], and the share of p
// that had a price, per rarity.
export function caseValue(box, prices) {
  const groups = [...box.items.reduce((map, [name, tier]) => map.set(tier, [...(map.get(tier) || []), name]), new Map())];
  if (box.rare.length) groups.push([7, box.rare]);
  const total = groups.reduce((sum, [tier]) => sum + ODDS[tier], 0);
  const outcomes = [];
  let covered = 0;
  for (const [tier, names] of groups) {
    const chance = ODDS[tier] / total;
    const priced = [];
    let share = 0;
    for (const name of names) {
      const skin = skinByName.get(name);
      if (!skin) continue;
      for (const { variant, wears } of skin.variants) {
        if (variant === 'Souvenir') continue;
        const kinds = skin.variants.some((v) => v.variant === 'StatTrak™');
        const ofVariant = variant === 'StatTrak™' ? STATTRAK : kinds ? 1 - STATTRAK : 1;
        for (const wear of wears) {
          let ofWear = 1;
          if (wear) {
            const band = WEAR_BANDS[WEARS.indexOf(wear)];
            ofWear = Math.max(0, Math.min(skin.maxFloat, band.to) - Math.max(skin.minFloat, band.from)) / (skin.maxFloat - skin.minFloat);
          }
          const p = ofVariant * ofWear / names.length;
          const best = p > 0 && priceOf(prices, marketName(skin.name, variant, wear));
          if (!best) continue;
          share += p;
          priced.push({ p: chance * p, cents: best.cents, net: best.cents * (1 - getPlatformFee(best.market, undefined, best.cents / 100)) });
        }
      }
    }
    if (share < 0.5) return null;
    // What has no price counts as the rest of its own rarity.
    for (const o of priced) outcomes.push({ ...o, p: o.p / share });
    covered += chance * share;
  }
  if (covered < ENOUGH) return null;
  const own = priceOf(prices, box.title);
  if (!own) return null;
  const cost = own.cents + KEY_CENTS;
  outcomes.sort((a, b) => a.net - b.net);
  let seen = 0;
  return {
    cost,
    average: Math.round(outcomes.reduce((sum, o) => sum + o.p * o.net, 0)),
    typical: Math.round(outcomes.find((o) => (seen += o.p) >= 0.5 - 1e-9).net),
    back: outcomes.reduce((sum, o) => sum + (o.net >= cost ? o.p : 0), 0),
  };
}

// "Gloves", "Kukri Knife" or "5 knife types".
function rareKind(box) {
  const kinds = [...new Set(box.rare.map((n) => skinByName.get(n)?.weapon).filter(Boolean))];
  if (kinds.every((k) => /Gloves|Hand Wraps/.test(k))) return 'Gloves';
  return kinds.length === 1 ? kinds[0] : `${kinds.length} knife types`;
}

// ── Parts ───────────────────────────────────────────────────────────────────

// A tile that leads to a case, collection or sticker set.
const setTile = ({ href, title, image, alt, small, line, top }) => `<a class="tile" href="${href}" data-name="${esc(title.toLowerCase())}" data-price="${top ? top / 100 : ''}"><span class="pic">${img(image, alt, '256fx192f', 256, 192)}</span><span class="name"><small>${esc(small) || NOT_DATED}</small>${esc(title)}</span><span class="from">${line}</span></a>`;

// A sticker, charm or agent.
function itemTile({ name, image, tier, label, small, search = `${label} ${small}` }, prices) {
  const best = priceOf(prices, name);
  return `<a class="tile" href="${itemPath(name)}" data-name="${esc(search.toLowerCase())}" data-price="${best ? best.cents / 100 : ''}"><span class="pic">${img(image, name, '256fx192f', 256, 192)}</span><i style="background:${RARITY_COLORS[tier] || 'transparent'}"></i><span class="name"><small>${esc(small)}</small>${esc(label)}</span><span class="from">${best ? `from ${usd(best.cents)}<small>${marketMark(best.market)}</small>` : '<span class="none">No listing</span>'}</span></a>`;
}

const filters = (noun, sorts) => `<form class="filters" data-noun="${noun}" hidden>
<label>Search<input type="search" name="q" placeholder="Name" autocomplete="off"></label>
<label>Sort<select name="sort">${sorts.map(([value, text]) => `<option value="${value}">${text}</option>`).join('')}</select></label>
<p class="note" role="status"></p>
</form>`;
// Sets by the item in their picture, whose price isn't said.
const BY_TOP = [['high', 'Most expensive item'], ['name', 'Name']];
const BY_PRICE = [['high', 'Price, high to low'], ['low', 'Price, low to high'], ['name', 'Name']];
const byCents = (get) => (a, b) => (get(b) ?? -1) - (get(a) ?? -1);
const readNote = (prices) => (prices ? `<p class="note">Lowest listings on ${marketNames(prices)}.</p>` : '');
const cap = (word) => word[0].toUpperCase() + word.slice(1);
// Without a single price there is little here; without prices at all, say nothing.
const indexed = (prices, priced) => !allRead(prices) || priced;

function itemsLayout({ base, path, title, description, crumbs, body, image, index }) {
  // A title may be a list: the first that fits in 60 characters.
  const fits = [title].flat().find((t) => t.length <= 60) || [title].flat().at(-1).split(' - ')[0].slice(0, 60);
  return layout({ base, path, title: fits, description, crumbs, image, index, body: `${body}\n${TRACK}` });
}

// ── Cases ───────────────────────────────────────────────────────────────────

function casesPage(prices, base) {
  const rows = CASES.map((box) => {
    const names = [...box.items.map((i) => i[0]), ...box.rare];
    return { box, top: topSkin(names, prices), value: prices && caseValue(box, prices), own: priceOf(prices, box.title) };
  });
  const best = rows.filter((r) => r.value).sort((a, b) => b.value.average / b.value.cost - a.value.average / a.value.cost)[0];
  return itemsLayout({
    base,
    path: '/cases',
    title: 'CS2 Cases - Prices, Knives, Gloves and Return',
    description: `All ${CASES.length} CS2 weapon cases by release date: price, knives or gloves inside and what an opening gives back.`,
    crumbs: [{ name: 'Cases', path: '/cases' }],
    body: `${pageHead({
      title: 'CS2 cases',
      kind: 'Price and what one opening gives back<span>·</span><a href="#method">How it is estimated</a>',
      prices,
      figures: [['Cases', CASES.length], ['Key', usd(KEY_CENTS)], ['Best average ROI', best && roi(best.value.average / best.value.cost - 1), best && `/cases/${best.box.slug}`]],
    })}
${filters('cases', [['', 'Newest'], ['back', 'Average ROI'], ['chance', 'Profit chance'], ...BY_PRICE])}
<div class="panel"><div class="scroll"><table class="armory">
<thead><tr><th scope="col">Case</th><th scope="col">Price</th><th scope="col">Average ROI</th><th scope="col">Typical back</th><th scope="col">Profit chance</th></tr></thead>
<tbody data-list>${rows.map(({ box, top, value, own }) => `<tr data-name="${esc(`${box.title} ${rareKind(box)}`.toLowerCase())}" data-price="${own ? own.cents / 100 : ''}" data-back="${value ? value.average / value.cost : ''}" data-chance="${value?.back ?? ''}"><th scope="row"><a class="reward" href="/cases/${box.slug}"><span class="pic">${img(top?.skin.image || box.image, top?.skin.title || box.title, '128fx96f', 64, 48)}</span><span><b>${esc(box.title)}</b><small>${esc(rareKind(box))} · ${day(box.date)}</small></span></a></th><td data-label="Price"><strong>${money(own?.cents)}</strong></td><td data-label="Average ROI">${value ? roi(value.average / value.cost - 1) : '<span class="none">No price</span>'}</td><td data-label="Typical back">${money(value?.typical)}</td><td data-label="Profit chance">${value ? percent(value.back) : '<span class="none">No price</span>'}</td></tr>`).join('\n')}</tbody>
</table></div></div>
${readNote(prices)}
<section id="method"><h2>How it is estimated</h2>
<p>Odds Valve published for China: 79.92%, 15.98%, 3.2%, 0.64% and 0.26% for a knife or gloves. 10% StatTrak™, even floats.</p>
<p>Average ROI is what an opening gives back on average, after seller fees, compared with the case and key: -40% means $6 back for every $10. Typical back is the median. A Doppler counts as its cheapest phase.</p></section>`,
  });
}

function casePage(box, prices, base) {
  const own = priceOf(prices, box.title);
  const value = prices && caseValue(box, prices);
  const names = [...box.items.map((i) => i[0]), ...box.rare];
  const top = topSkin(names, prices);
  const tiers = [...new Set(box.items.map((i) => i[1]))].sort((a, b) => b - a);
  const odds = [...tiers, ...(box.rare.length ? [7] : [])];
  const total = odds.reduce((sum, t) => sum + ODDS[t], 0);
  const tiles = (list) => list.map((n) => skinByName.get(n)).filter(Boolean)
    .sort(byCents((s) => skinFrom(s, prices))).map((s) => tile(s, prices)).join('\n');
  const inCollections = COLLECTIONS.filter((c) => c.cases.includes(box.title));
  return itemsLayout({
    base,
    path: `/cases/${box.slug}`,
    title: [`${box.title} - CS2 Drop Odds, Contents and Price`, `${box.title} - CS2 Odds and Price`],
    description: `${box.title}${own ? ` from ${usd(own.cents)}` : ''}: all ${box.items.length} skins, ${rareKind(box).toLowerCase()}, drop odds and what an opening gives back.`,
    crumbs: [{ name: 'Cases', path: '/cases' }, { name: box.title, path: `/cases/${box.slug}` }],
    image: box.image && shareImages(base, box.slug),
    index: indexed(prices, Boolean(own)),
    body: `${topWith(src(box.image, '512fx384f'), box.title, null, summaryPanel({
      title: box.title,
      kind: `CS2 case<span>·</span>Released ${day(box.date)}`,
      price: own ? { cents: own.cents, market: own.market, name: box.title } : null,
      prices,
      figures: value && [['Case and key', usd(value.cost)], ['Average ROI', roi(value.average / value.cost - 1), '/cases#method'], ['Typical back', usd(value.typical)], ['Profit chance', percent(value.back)]],
      more: cardRow([
        ...inCollections.map((c) => ({ path: `/collections/${c.slug}`, title: c.title, kind: 'Collection', icon: '/collections' })),
        top?.cents && { path: `/skins/${top.skin.slug}`, title: `${top.skin.title}, from ${usd(top.cents)}`, kind: 'Most expensive', image: top.skin.image, icon: '/skins' },
      ].filter(Boolean)),
    }))}
${own ? trendPanel([{ name: box.title }]) : ''}
${own ? marketTable('Case price', { name: box.title, rows: rowsOf(prices, box.title), best: own }) : ''}
<section class="panel"><h2>Drop odds</h2><div class="scroll"><table>
<thead><tr><th scope="col">Rarity</th><th scope="col">Chance</th><th scope="col">Skins</th></tr></thead>
<tbody>${odds.map((t) => `<tr><th scope="row"><i class="dot" style="background:${RARITY_COLORS[t]}"></i>${t === 7 ? (rareKind(box) === 'Gloves' ? 'Gloves' : 'Knife') : RARITIES[t]}</th><td>${((ODDS[t] / total) * 100).toFixed(2)}%</td><td>${t === 7 ? box.rare.length : box.items.filter((i) => i[1] === t).length}</td></tr>`).join('\n')}</tbody>
</table></div></section>
<section><h2>Skins</h2><div class="tiles">${tiles(box.items.map((i) => i[0]))}</div></section>
${box.rare.length ? `<section><h2>${esc(rareKind(box) === 'Gloves' ? 'Gloves' : 'Knives')}</h2><div class="tiles">${tiles(box.rare)}</div></section>` : ''}
${readNote(prices)}`,
  });
}

// ── Collections ─────────────────────────────────────────────────────────────

function collectionsPage(prices, base) {
  return itemsLayout({
    base,
    path: '/collections',
    title: 'CS2 Collections - All Skins and Prices',
    description: `All ${COLLECTIONS.length} CS2 skin collections with their skins and lowest prices.`,
    crumbs: [{ name: 'Collections', path: '/collections' }],
    body: `${pageHead({
      title: 'CS2 collections',
      kind: 'Every collection with its skins and prices',
      prices,
      figures: [['Collections', COLLECTIONS.length], ['Newest', esc(COLLECTIONS[0].title.replace(/^The | Collection$/g, '')), `/collections/${COLLECTIONS[0].slug}`], ['Released', day(COLLECTIONS[0].date)]],
    })}
${filters('collections', [['', 'Newest'], ...BY_TOP])}
<div class="tiles" data-list data-first="60">${COLLECTIONS.map((c) => {
    const top = topSkin(c.items.map((i) => i[0]), prices);
    return setTile({ href: `/collections/${c.slug}`, title: c.title, image: top?.skin.image || '', alt: top?.skin.title || c.title, small: day(c.date), top: top?.cents, line: `<small>${count(c.items.length, 'skin')}</small>` });
  }).join('\n')}</div>
${readNote(prices)}`,
  });
}

function collectionPage(collection, prices, base) {
  const skins = collection.items.map((i) => skinByName.get(i[0])).filter(Boolean);
  const from = new Map(skins.map((s) => [s, skinFrom(s, prices)]));
  const sorted = [...skins].sort((a, b) => (b.tier ?? 0) - (a.tier ?? 0) || (from.get(b) ?? -1) - (from.get(a) ?? -1));
  const priced = skins.filter((s) => from.get(s));
  const top = topSkin(collection.items.map((i) => i[0]), prices);
  const boxes = collection.cases.map((n) => caseByTitle.get(n));
  const cheap = [...priced].sort((a, b) => from.get(a) - from.get(b))[0];
  return itemsLayout({
    base,
    path: `/collections/${collection.slug}`,
    title: `${collection.title} - CS2 Skins and Prices`,
    description: `All ${skins.length} skins in the CS2 ${collection.title}, by rarity, with their lowest prices.`,
    crumbs: [{ name: 'Collections', path: '/collections' }, { name: collection.title, path: `/collections/${collection.slug}` }],
    image: top?.skin.image ? shareImages(base, top.skin.slug) : null,
    index: indexed(prices, priced.length > 0),
    body: `${topWith(top?.skin.image && src(top.skin.image, '512fx384f'), top?.skin.title, top?.skin.tier, summaryPanel({
      title: collection.title,
      kind: `CS2 collection${collection.date ? `<span>·</span>Released ${day(collection.date)}` : ''}`,
      price: priced.length === skins.length && skins.length ? { label: 'One of each skin', cents: priced.reduce((sum, s) => sum + from.get(s), 0) } : undefined,
      prices,
      figures: [['Skins', skins.length], ['Cheapest', cheap && usd(from.get(cheap)), cheap && `/skins/${cheap.slug}`], ['Priciest', top?.cents && usd(top.cents), top && `/skins/${top.skin.slug}`]],
      more: cardRow([
        ...boxes.map((b) => ({ path: `/cases/${b.slug}`, title: b.title, kind: 'Drops from', image: b.image, icon: '/cases' })),
        top && { path: `/skins/${top.skin.slug}`, title: top.skin.title, kind: 'In the picture', image: top.skin.image, icon: '/skins' },
      ].filter(Boolean)),
    }))}
<div class="tiles">${sorted.map((s) => tile(s, prices)).join('\n')}</div>
${readNote(prices)}`,
  });
}

// ── Stickers, charms and agents ─────────────────────────────────────────────

// "br0 (Gold, Ranked) | Cologne 2026" as a name and a line above it. The event is
// left out where every sticker of the page has it.
function stickerText(name, event) {
  const [first, ...rest] = stickerLabel(name).split(' | ');
  const [, label, finish] = first.match(/^(.+?) \(([^()]+)\)$/) || [null, first, ''];
  const others = rest.join(' | ');
  return { label, small: [finish, others === event ? '' : others].filter(Boolean).join(' · ') || 'Sticker' };
}
const eventOf = (name) => stickerLabel(name).split(' | ').slice(1).join(' | ');
const stickerLabel = (name) => name.replace(/^Sticker \| /, '');

function topSticker(set, prices) {
  const rows = set.items.map((i) => ({ row: STICKER_ROWS[i], cents: priceOf(prices, STICKER_ROWS[i][0])?.cents }));
  return rows.reduce((a, b) => (!a || (b.cents || 0) > (a.cents || 0) || (!a.cents && !b.cents && b.row[2] > a.row[2]) ? b : a), null);
}

function stickersPage(prices, base) {
  return itemsLayout({
    base,
    path: '/stickers',
    title: 'CS2 Stickers - Capsules and Prices',
    description: `${STICKER_ROWS.length.toLocaleString('en-US')} CS2 stickers by capsule and collection, with their lowest prices.`,
    crumbs: [{ name: 'Stickers', path: '/stickers' }],
    body: `${pageHead({
      title: 'CS2 stickers',
      kind: 'By capsule and collection',
      prices,
      figures: [['Stickers', STICKER_ROWS.length.toLocaleString('en-US')], ['Capsules and collections', STICKER_SETS.length]],
    })}
${filters('sets', [['', 'Newest'], ...BY_TOP])}
<div class="tiles" data-list data-first="60">${STICKER_SETS.map((set) => {
    const top = topSticker(set, prices);
    return setTile({ href: `/stickers/${set.slug}`, title: set.title, image: top.row[1], alt: top.row[0], small: day(set.date), top: top.cents, line: `<small>${count(set.items.length, 'sticker')}</small>` });
  }).join('\n')}</div>
${readNote(prices)}`,
  });
}

function setPage(set, prices, base) {
  const rows = set.items.map((i) => STICKER_ROWS[i]).sort(byCents(([name]) => priceOf(prices, name)?.cents));
  const priced = rows.filter(([name]) => priceOf(prices, name)).length;
  const event = rows.every(([name]) => eventOf(name) === eventOf(rows[0][0])) ? eventOf(rows[0][0]) : null;
  const top = topSticker(set, prices);
  const dear = priceOf(prices, top.row[0]);
  const cheap = priced ? priceOf(prices, rows[priced - 1][0]).cents : null;
  return itemsLayout({
    base,
    path: `/stickers/${set.slug}`,
    title: `${set.title} - CS2 Sticker Prices`,
    description: `All ${rows.length} stickers in ${set.title} and their lowest prices.`,
    crumbs: [{ name: 'Stickers', path: '/stickers' }, { name: set.title, path: `/stickers/${set.slug}` }],
    image: top.row[1] ? src(top.row[1], '512fx384f') : null,
    index: indexed(prices, priced > 0),
    body: `${topWith(top.row[1] && src(top.row[1], '512fx384f'), top.row[0], top.row[2], summaryPanel({
      title: set.title,
      kind: `CS2 stickers${set.date ? `<span>·</span>Released ${day(set.date)}` : ''}`,
      price: dear ? { label: 'Most expensive', cents: dear.cents, market: dear.market, name: top.row[0], version: stickerLabel(top.row[0]) } : undefined,
      prices,
      figures: [['Stickers', rows.length.toLocaleString('en-US')], ['For sale', prices && priced.toLocaleString('en-US')], ['Cheapest', cheap && usd(cheap)]],
    }))}
${filters('stickers', BY_PRICE)}
<div class="tiles" data-list data-first="60">${rows.map(([name, image, tier]) => itemTile({ name, image, tier, ...stickerText(name, event), search: stickerLabel(name) }, prices)).join('\n')}</div>
${readNote(prices)}`,
  });
}

function flatPage({ base, prices, kind, title, description, items }) {
  const sorted = [...items].sort(byCents((i) => priceOf(prices, i.name)?.cents));
  const cents = sorted.map((i) => priceOf(prices, i.name)?.cents).filter(Boolean);
  return itemsLayout({
    base,
    path: `/${kind}`,
    title,
    description,
    crumbs: [{ name: kind === 'charms' ? 'Charms' : 'Agents', path: `/${kind}` }],
    body: `${pageHead({
      title: `CS2 ${kind}`,
      kind: `Every ${kind.slice(0, -1)} with its lowest price`,
      prices,
      figures: [[cap(kind), items.length], ['Cheapest', cents.length && usd(cents.at(-1))], ['Most expensive', cents.length && usd(cents[0])]],
    })}
${filters(kind, BY_PRICE)}
<div class="tiles" data-list data-first="60">${sorted.map((i) => itemTile(i, prices)).join('\n')}</div>
${readNote(prices)}`,
  });
}

const charm = ([name, image, tier, collection]) => ({ name, image, tier, label: name.replace(/^Charm \| /, ''), small: collection.replace(/( Charm)? Collection$/, '') });
// "Name | Group": the group and the side go above the name.
const agent = ([name, image, tier, side]) => {
  const [who, group = ''] = name.split(' | ');
  return { name, image, tier, label: who, small: `${side} · ${group}` };
};

// ── One sticker, charm or agent ─────────────────────────────────────────────

const RELATED = 12;
const GRADES = { 0: 'Base Grade', 2: 'High Grade', 3: 'Remarkable', 4: 'Exotic', 5: 'Extraordinary', 6: 'Contraband' };
const AGENT_GRADES = { 2: 'Distinguished', 3: 'Exceptional', 4: 'Superior', 5: 'Master' };
const NOUNS = { stickers: 'sticker', charms: 'charm', agents: 'agent' };

// What is left of it in the same set, closest in price first.
function relatedRows(rows, name, prices) {
  const own = priceOf(prices, name)?.cents;
  const away = (row) => {
    const cents = priceOf(prices, row[0])?.cents;
    return own && cents ? Math.abs(Math.log(cents / own)) : Infinity;
  };
  return rows.filter((r) => r[0] !== name).map((r) => [away(r), r]).sort((a, b) => (a[0] === b[0] ? 0 : a[0] - b[0])).slice(0, RELATED).map(([, r]) => r);
}

// Per kind: how to show a row, the rest of its set, and what the set is called.
function about(type, row) {
  const [name] = row;
  if (type === 'charms') {
    return { ...charm(row), id: row[4], varies: row[5], tile: charm, others: CHARM_ROWS.filter((r) => r[3] === row[3]), set: row[3], all: '/charms', cards: [] };
  }
  if (type === 'agents') {
    const group = name.split(' | ')[1];
    return { ...agent(row), id: row[4], tile: agent, others: AGENT_ROWS.filter((r) => r[0].split(' | ')[1] === group), set: group || 'Agents', all: '/agents', cards: [] };
  }
  const sets = stickerSets(name);
  return {
    ...stickerText(name),
    image: row[1],
    tier: row[2],
    id: row[3],
    tile: (r) => ({ name: r[0], image: r[1], tier: r[2], ...stickerText(r[0]) }),
    others: sets[0].items.map((i) => STICKER_ROWS[i]),
    set: sets[0].title,
    all: `/stickers/${sets[0].slug}`,
    cards: sets.slice(0, 4).map((set) => ({ path: `/stickers/${set.slug}`, title: set.title, kind: 'Found in', icon: '/stickers' })),
  };
}

function singlePage({ type, row }, prices, base) {
  const [name] = row;
  const noun = NOUNS[type];
  const it = about(type, row);
  const rows = rowsOf(prices, name);
  const best = cheapest(rows);
  const path = itemPath(name);
  // "ZywOo (Gold) | Paris 2023", "Lil' Ava Charm", "Sir Bloody Miami Darryl | The Professionals".
  const plain = name.replace(/^(?:Sticker|Charm) \| /, '').replace(/\s+/g, ' ').trim();
  const spoken = `${plain.replace(/ \| /g, ' ')}${type === 'agents' ? '' : ` ${noun}`}`;
  const grade = (type === 'agents' ? AGENT_GRADES : GRADES)[it.tier];
  const side = type === 'agents' && { T: 'Terrorist', CT: 'Counter-Terrorist' }[row[3]];
  const image = it.image && src(it.image, '512fx384f');
  const others = relatedRows(it.others, name, prices);
  const Noun = cap(noun);
  return itemsLayout({
    base,
    path,
    title: [
      `${plain.replace(/ \| /g, ' ')} ${Noun} - CS2 Price and Trend`, `${plain.replace(/ \| /g, ' ')} - CS2 ${Noun} Price`,
      `${plain.replace(/ \| /g, ' ')} CS2 Price`, plain.replace(/ \| /g, ' '),
    ],
    description: best
      ? `${spoken} from ${usd(best.cents)} on ${MARKET[best.market].label}. Price on ${rows.length === 1 ? 'the market that has it' : `${rows.length} markets`}, price trend and 3D view.`
      : `${spoken} in CS2: price, price trend and 3D view.`,
    crumbs: [
      { name: cap(type), path: `/${type}` },
      ...(type === 'stickers' ? [{ name: it.set, path: it.all }] : []),
      { name: plain, path },
    ],
    image,
    index: indexed(prices, Boolean(best && image)),
    body: `${topWith(image, name, it.tier, summaryPanel({
      title: plain,
      kind: `${grade ? `<i class="dot" style="background:${RARITY_COLORS[it.tier]}"></i>${grade}<span>·</span>` : ''}${side ? `${side}, ` : ''}CS2 ${noun}`,
      price: best ? { cents: best.cents, market: best.market, name } : null,
      prices,
      figures: best && [
        ['Markets', rows.length],
        ['Listings', rows.reduce((n, r) => n + (r.listings || 0), 0).toLocaleString('en-US')],
      ],
      more: cardRow([
        ...it.cards,
        ...(type === 'stickers' ? [] : [{ path: `/${type}`, title: it.set, kind: type === 'charms' ? 'Collection' : 'Group', icon: `/${type}` }]),
      ]),
    }), itemPreview(type, it.id, it.varies))}
${best ? trendPanel([{ name }]) : ''}
${best ? marketTable('Price by market', { name, rows }) : ''}
${others.length ? `<section><h2>More from ${esc(it.set)}</h2><div class="tiles">${others.map((r) => itemTile(it.tile(r), prices)).join('\n')}</div><p><a href="${it.all}">${type === 'stickers' ? `All ${it.others.length.toLocaleString('en-US')} stickers in ${esc(it.set)}` : `All ${type} and prices`}</a></p></section>` : ''}`,
  });
}

export function itemPage({ kind, entry }, prices, base) {
  if (kind === 'cases') return casesPage(prices, base);
  if (kind === 'case') return casePage(entry, prices, base);
  if (kind === 'collections') return collectionsPage(prices, base);
  if (kind === 'collection') return collectionPage(entry, prices, base);
  if (kind === 'stickers') return stickersPage(prices, base);
  if (kind === 'set') return setPage(entry, prices, base);
  if (kind === 'item') return singlePage(entry, prices, base);
  if (kind === 'charms') {
    return flatPage({ base, prices, kind, items: CHARM_ROWS.map(charm), title: 'CS2 Charms - All Charms and Prices', description: `All ${CHARM_ROWS.length} CS2 charms with their lowest prices.` });
  }
  return flatPage({ base, prices, kind, items: AGENT_ROWS.map(agent), title: 'CS2 Agents - All Agent Skins and Prices', description: `All ${AGENT_ROWS.length} CS2 agents with their lowest prices.` });
}
