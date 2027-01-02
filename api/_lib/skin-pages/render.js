// The HTML of the public skin pages. Plain strings, no React: search engines and
// visitors get the finished page, with the prices in it. The look is in
// public/skin-pages/page.css (the site's Dark and Light colours).
import { RARITIES, WEAR_BANDS } from '../../../src/shared/skinFacts.js';
import { RARITY_COLORS } from '../../../src/themes/themes.js';
import { FINISHES, GROUPS, SKINS, WEAPONS, WEARS, finishOf, marketName, phasePictureSlug, priceKey, versionPath, versionsOf, weaponBySlug } from './skins.js';
import { MARKETS } from './markets-data.js';
import { MARKET } from './market-links.js';
import { SHOP_IDS } from '../../../src/shared/marketShops.js';
import { LANDING_LINK, SIGN_IN_LINK } from '../../../src/shared/siteMenus.js';
import { patternPageUrl, patternPaths } from '../pattern-pages/pages.js';
import { itemPaths, skinSources } from './item-index.js';
import { ICONS, STEAM } from './icons.js';
import { anchor, sidebar, tabBar } from './sidebar.js';
import { floatPreview } from './float-preview.js';
import { trendPanel } from './trend.js';
import { shareImages } from './share-image.js';

export { MARKET };
const MANY_MARKETS = 6; // names in a sentence
const RELATED = 12;

export const esc = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
// Keeps "AK-47" and "M4A1-S" on one line. Takes escaped text.
export const nb = (html) => html.replace(/\b[A-Z][A-Za-z0-9]*-(?:\d+|S)\b/g, '<span class="nb">$&</span>');
// Made once: toLocaleString with options builds a new formatter on every call, which was
// two thirds of the work of a page when a crawler read them all.
const DOLLARS = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const WHOLE = new Intl.NumberFormat('en-US');
export const num = (n) => WHOLE.format(n);
export const usd = (cents) => `$${DOLLARS.format(cents / 100)}`;
const plural = (n, word) => `${num(n)} ${word}${n === 1 ? '' : 's'}`;
const list = (words, last = 'and') => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} ${last} ${words.at(-1)}`);
// "Skinport, White.market and LIS-SKINS": the markets these prices are from.
// "35 markets" when there are too many to name.
const nameMarkets = (ids, last) => (ids.length > MANY_MARKETS ? `${ids.length} markets` : list(ids.map((m) => MARKET[m].label), last));
export const marketNames = (prices, last) => nameMarkets(Object.keys(MARKET).filter((m) => prices?.at[m]), last);
const steamImage = (skin, size) => `https://community.akamai.steamstatic.com/economy/image/${skin.image}/${size}`;
// Data for search engines sits in a <script>, so "</script>" may not appear in it.
const jsonLd = (data) => `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;

// `image`: an address, or { square, wide } from shareImages().
// `sub`: the sidebar button this page belongs to, when it has none of its own (sidebar.js).
export function layout({ base, path, sub, canonical = path, title, description, image, crumbs = [], data = [], body, index = true }) {
  const url = `${base}${canonical}`;
  const trail = [{ name: 'Skin prices', path: '/skins' }, ...crumbs];
  const ld = crumbs.length ? [{
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: `${base}${c.path}` })),
  }, ...data] : data;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${index ? `<link rel="canonical" href="${esc(url)}">\n<meta name="robots" content="max-image-preview:large">` : '<meta name="robots" content="noindex, follow">'}
<meta property="og:site_name" content="SkinROI">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(url)}">
${image ? `<meta property="og:image" content="${esc(image.square || image)}">\n<meta name="twitter:card" content="summary_large_image">\n<meta name="twitter:image" content="${esc(image.wide || image)}">` : ''}
<link rel="icon" type="image/png" sizes="96x96" href="/icons/favicon-96.png">
<link rel="icon" type="image/svg+xml" sizes="any" href="/skinroi-icon.svg">
<link rel="preconnect" href="https://community.akamai.steamstatic.com">
<link rel="preload" href="/skin-pages/hanken-grotesk.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/skin-pages/page.css?v=17">
<script src="/skin-pages/page.js?v=11"></script>
${ld.map(jsonLd).join('\n')}
</head>
<body>
${sidebar({ path, sub, name: crumbs.at(-1)?.name })}
<div class="sheet">
<main class="wrap">
${crumbs.length ? `<nav class="crumbs" aria-label="Breadcrumb">${trail.map((c, i) => (i === trail.length - 1 ? `<span aria-current="page">${esc(c.name)}</span>` : `<a href="${c.path}">${esc(c.name)}</a>`)).join('<i>/</i>')}</nav>` : ''}
${body}
</main>
<footer><div class="wrap"><span>© ${new Date().getUTCFullYear()} SkinROI</span><span>Not affiliated with Valve, Steam or any marketplace.</span><a href="/portfolio-tracker">Portfolio tracker</a><a href="/privacy">Privacy and Cookies</a></div></footer>
</div>
${tabBar()}
</body>
</html>
`;
}

// Only for visitors who have not signed in (.guest in page.css).
export const TRACK = `<section class="panel track guest"><div><h2>Own CS2 skins?</h2><p>Track what you paid and what you have made. Free.</p></div><div class="pills"><a class="button" href="${esc(LANDING_LINK)}">See how it works</a><a class="button strong" href="${esc(SIGN_IN_LINK)}" rel="nofollow">${STEAM}Sign in with Steam</a></div></section>`;

// ── Prices ──────────────────────────────────────────────────────────────────

export const rowsOf = (prices, key) => Object.entries(prices?.prices[key] || {})
  .filter(([market]) => MARKET[market])
  .map(([market, row]) => ({ market, cents: row[0], listings: row[1], row }));

// A shop's or trade site's price only counts when no market has the item.
export const cheapest = (rows) => {
  const markets = rows.filter((r) => !SHOP_IDS.has(r.market));
  return (markets.length ? markets : rows).reduce((a, b) => (!a || b.cents < a.cents ? b : a), null);
};

// What is worked out from one read of the prices, kept as long as those prices are: every
// page also shows a dozen neighbours, picked among all skins of the weapon.
const kept = (work) => {
  const byPrices = new WeakMap();
  return (prices, item) => {
    if (!prices) return work(prices, item);
    if (!byPrices.has(prices)) byPrices.set(prices, new Map());
    const known = byPrices.get(prices);
    if (!known.has(item)) known.set(item, work(prices, item));
    return known.get(item);
  };
};
// The cheapest listing of a market name: { market, cents, listings, row }, or null.
export const bestOf = kept((prices, name) => cheapest(rowsOf(prices, name)));

// Every version of a skin, or of one Doppler phase: [{ variant, wear, phase, name, rows, best }].
export function offers(skin, prices, variants = skin.variants, phase = null) {
  return variants.flatMap(({ variant, wears }) => wears.map((wear) => {
    const name = marketName(skin.name, variant, wear);
    const rows = rowsOf(prices, phase ? `${name}|${phase}` : name);
    return { variant, wear, phase, name, rows, best: cheapest(rows) };
  }));
}
export const lowest = (all) => all.filter((o) => o.best).reduce((a, b) => (!a || b.best.cents < a.best.cents ? b : a), null);
const normalBest = kept((prices, skin) => lowest(offers(skin, prices, skin.variants.slice(0, 1)))?.best || null);
// A skin's cheapest normal version, in cents.
export const fromPrice = (skin, prices) => normalBest(prices, skin)?.cents ?? null;

const marketHead = (m) => `<img src="/skin-pages/${m}.webp" alt="" width="24" height="24">${MARKET[m].label}`;
const outLink = (href, text) => (!href ? text : `<a href="${esc(href)}" rel="nofollow noopener" target="_blank">${text}</a>`);

// One item on every market that has it, cheapest first. A long list starts short (page.js).
export function marketTable(caption, offer) {
  const rows = [...offer.rows].sort((a, b) => a.cents - b.cents);
  const low = cheapest(rows);
  return `<section class="panel"><h2>${esc(caption)}</h2><table class="markets">
<thead><tr><th scope="col">Market</th><th scope="col">Price</th><th scope="col">Listings</th></tr></thead>
<tbody${rows.length > 12 ? ' data-first="10"' : ''}>${rows.map((r) => `<tr${r === low && rows.length > 1 ? ' class="low"' : ''}><th scope="row">${outLink(MARKET[r.market].link(offer.name, offer.phase), marketHead(r.market))}</th><td><strong>${usd(r.cents)}</strong>${r === low && rows.length > 1 ? '<em>Lowest</em>' : ''}</td><td>${r.listings ? num(r.listings) : '<span class="none">–</span>'}</td></tr>`).join('\n')}</tbody>
</table></section>`;
}

// What a share of the cost gained or lost is, as a coloured pill: "-38%". `least` = it may be more.
export const roi = (share, least = false) => `<b class="roi ${share >= 0 ? 'up' : share >= -0.25 ? 'mid' : 'down'}">${least ? 'min. ' : ''}${share > 0 ? '+' : ''}${Math.round(share * 100)}%</b>`;

// "StatTrak™ Ruby Factory New": what tells a version from the skin's others.
const versionName = ({ variant, wear, phase }) => [variant === 'Normal' ? '' : variant, phase, wear].filter(Boolean).join(' ');

// The market a price is from: its logo and name.
export const marketMark = (market) => `<img class="mark" src="/skin-pages/${market}.webp" alt="" width="18" height="18">${MARKET[market].label}`;

// ── Pages ───────────────────────────────────────────────────────────────────

function wearText(skin) {
  if (skin.minFloat == null) return 'No wear.';
  const wears = new Set(skin.variants.flatMap((v) => v.wears));
  const missing = ['Factory New', 'Minimal Wear', 'Field-Tested', 'Well-Worn', 'Battle-Scarred'].filter((w) => !wears.has(w));
  return `Float ${skin.minFloat} to ${skin.maxFloat}${missing.length ? `, no ${list(missing).replace(/ and ([^,]*)$/, ' or $1')}` : ''}.`;
}

// A title of at most 60 characters (longer ones are cut or rewritten by Google):
// the first that fits, the fullest one first.
const fitTitle = (...titles) => titles.find((t) => t && t.length <= 60) || titles.at(-1);

// "30+" for 31 to 39 markets, so a title stays the same from day to day. '' below ten.
const manyMarkets = (n) => (n < 10 ? '' : `${Math.floor(n / 10) * 10}+`);

function floatBar(float) {
  if (!float) return '';
  const { from, to } = float;
  const pct = (v) => `${Math.round(v * 1000) / 10}%`;
  return `<div class="float" aria-hidden="true"><div><span style="left:${pct(from)};width:${pct(to - from)}"></span></div>${WEAR_BANDS.map((b) => `<b style="left:${pct((b.from + b.to) / 2)}">${b.short}</b>`).join('')}</div>`;
}

// `market`: says where the price is from too.
export const tile = (skin, prices, { market = false } = {}) => {
  const best = normalBest(prices, skin);
  const from = best?.cents;
  const statTrak = skin.variants.some((v) => v.variant === 'StatTrak™');
  return `<a class="tile" href="/skins/${skin.slug}" data-name="${esc(skin.title.toLowerCase().replace(' | ', ' '))}" data-price="${from ? from / 100 : ''}" data-tier="${skin.tier ?? ''}"${statTrak ? ' data-stattrak' : ''}><span class="pic">${skin.image ? `<img src="${steamImage(skin, '256fx192f')}" alt="" width="256" height="192" loading="lazy">` : ''}</span><i style="background:${RARITY_COLORS[skin.tier] || 'transparent'}"></i><span class="name"><small>${esc(skin.title.split(' | ')[0])}</small>${esc(skin.title.split(' | ')[1])}</span><span class="from">${from ? `from ${usd(from)}${market ? `<small>${marketMark(best.market)}</small>` : ''}` : '<span class="none">No listing</span>'}</span></a>`;
};

// Same weapon, closest in price first.
function related(skin, prices) {
  const own = fromPrice(skin, prices);
  const others = weaponBySlug(skin.weaponSlug).skins.filter((s) => s !== skin);
  if (!own) return others.slice(0, RELATED);
  const away = (s) => { const p = fromPrice(s, prices); return p ? Math.abs(Math.log(p / own)) : Infinity; };
  return others.map((s) => [away(s), s]).sort((a, b) => a[0] - b[0]).slice(0, RELATED).map(([, s]) => s);
}

// ── The top of a page ───────────────────────────────────────────────────────
// Facts are figures and cards in a panel, never loose sentences (the owner's wish).

const svg = (icon) => `<i><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[icon]}</svg></i>`;

// Small cards that lead somewhere: { path, title, kind, image or icon }. `image` is a Steam picture.
export const cardRow = (cards) => (cards.length ? `<div class="cards">${cards.map((c) => `<a href="${esc(c.path)}"${c.path.startsWith('http') ? ' rel="nofollow noopener" target="_blank"' : ''}>${c.image
  ? `<img src="${esc(c.image.startsWith('https://') ? c.image : steamImage(c, '96fx72f'))}" alt="" width="48" height="36">`
  : svg(c.icon)}<span><small>${c.kind}</small>${esc(c.title)}</span></a>`).join('')}</div>` : '');

// Figures as [name, HTML value, address]; one without a value is left out.
const stats = (figures) => {
  const known = (figures || []).filter(([, value]) => value);
  return known.length ? `<dl class="stats">${known.map(([name, value, href]) => `<div><dt>${name}</dt><dd>${href ? `<a href="${href}">${value}</a>` : value}</dd></div>`).join('')}</dl>` : '';
};

const NO_PRICES = 'Prices could not be loaded. Try again soon.';
export const rarity = (tier) => (RARITIES[tier] ? `<i class="dot" style="background:${RARITY_COLORS[tier]}"></i>${RARITIES[tier]}<span>·</span>` : '');

// The top of a list or a tool: its name to the left, its figures to the right.
// `kind` and `title` are HTML; `prices` null says that they could not be read.
export const pageHead = ({ title, kind, figures, cards = [], more = '', prices }) => `<header class="panel head"><div><h1>${title}</h1>
${kind ? `<p class="kind">${kind}</p>` : ''}</div>
${stats(figures)}${prices === null ? `<p class="note">${NO_PRICES}</p>` : ''}${cardRow(cards)}${more}</header>`;

// The panel beside a picture. price: { label, cents, market, name and phase (at the market), version }.
export function summaryPanel({ title, kind, price, prices, figures, more = '' }) {
  const market = price?.market && MARKET[price.market];
  const href = market && market.link(price.name, price.phase);
  return `<section class="panel summary"><div><h1>${nb(esc(title))}</h1>
<p class="kind">${kind}</p></div>
${price ? `<div class="price"><p><small>${price.label || 'Lowest price'}</small><strong>${usd(price.cents)}</strong>${market ? `<span>${marketMark(price.market)}${price.version ? `<small>${esc(price.version)}</small>` : ''}</span>` : ''}</p>${href ? `<a class="button strong" href="${esc(href)}" rel="nofollow noopener" target="_blank">Open on ${market.label}</a>` : ''}</div>`
    : price === null || !prices ? `<p class="price">${prices ? 'Not for sale on the markets we check.' : NO_PRICES}</p>` : ''}
${stats(figures)}
${more}</section>`;
}

// A picture beside its summary.
export const topWith = (image, alt, tier, panel, preview = '') => `<div class="top${preview ? '' : ' still'}">
<section class="panel"><div class="hero">${image ? `<img src="${esc(image)}" alt="${esc(alt)}" width="512" height="384" fetchpriority="high">` : ''}</div>${tier ? `<i style="background:${RARITY_COLORS[tier] || 'transparent'}"></i>` : ''}${preview}</section>
${panel}
</div>`;

// Sorting and filtering on the page itself (page.js shows the form). Nothing
// here has an address of its own, so search engines only see the whole list.
function filters(skins) {
  const tiers = [...new Set(skins.map((s) => s.tier))].filter((t) => RARITIES[t]).sort((a, b) => b - a);
  return `<form class="filters" hidden>
<label>Search<input type="search" name="q" placeholder="Name" autocomplete="off"></label>
<label>Highest price (USD)<input type="number" name="max" min="0" inputmode="decimal"></label>
${tiers.length > 1 ? `<label>Rarity<select name="tier"><option value="">All</option>${tiers.map((t) => `<option value="${t}">${RARITIES[t]}</option>`).join('')}</select></label>` : ''}
<label>Sort<select name="sort"><option value="high">Price, high to low</option><option value="low">Price, low to high</option><option value="name">Name</option></select></label>
${skins.some((s) => s.variants.some((v) => v.variant === 'StatTrak™')) ? '<label class="check"><input type="checkbox" name="stattrak">Comes as StatTrak™</label>' : ''}
<p class="note" role="status"></p>
</form>`;
}

// A list page: a weapon's skins, or one finish across weapons.
function listPage({ base, path, sub, name, heading, skins, prices, crumbs, title }) {
  const byPrice = skins.map((s) => [fromPrice(s, prices) ?? -1, s]).sort((a, b) => b[0] - a[0]).map(([, s]) => s);
  const priced = byPrice.filter((s) => fromPrice(s, prices));
  const low = priced.at(-1);
  return layout({
    base,
    path,
    sub,
    title,
    image: priced[0]?.image ? shareImages(base, priced[0].slug) : null,
    description: `All ${skins.length} ${name} skins in CS2${low ? `, from ${usd(fromPrice(low, prices))} to ${usd(fromPrice(priced[0], prices))}` : ''}. Filter by budget and rarity, then compare every wear and market. Free, no sign-in.`,
    crumbs,
    body: `${pageHead({
      title: nb(esc(heading)),
      kind: 'CS2 (CS:GO) skins with their lowest price',
      prices,
      figures: [['Skins', skins.length], ['Cheapest', low && usd(fromPrice(low, prices)), low && `/skins/${low.slug}`], ['Most expensive', low && usd(fromPrice(priced[0], prices)), low && `/skins/${priced[0].slug}`]],
    })}
${filters(skins)}
<div class="tiles" data-list data-first="60">${byPrice.map((s) => tile(s, prices)).join('\n')}</div>
${prices ? `<p class="note">Lowest price, no StatTrak™ or Souvenir.</p>` : ''}
${TRACK}`,
  });
}

// The cases and collections a skin comes from, and the other pages about it: small cards.
function linkCards(skin, plain) {
  const finish = finishOf(skin);
  const cards = [
    ...skinSources(skin.name).map((s) => ({ ...s, icon: '/collections', kind: s.image ? 'Case' : 'Collection' })),
    finish && { path: `/finishes/${finish.slug}`, title: `All ${finish.name} skins`, icon: '/skins', kind: 'Finish' },
    patternPageUrl(skin) && { path: patternPageUrl(skin), title: `${plain} patterns`, icon: '/patterns', kind: 'Patterns' },
  ].filter(Boolean);
  return cardRow(cards);
}

// One product for Google: one version, priced across the markets. A price range across
// wears or StatTrak™ is not allowed (public-pages.md).
const product = (skin, offer, image) => ({
  '@context': 'https://schema.org',
  '@type': 'Product',
  name: offer.phase ? offer.name.replace('Doppler', `Doppler ${offer.phase}`) : offer.name,
  image: [image.square, image.wide],
  category: `Counter-Strike 2 ${skin.weapon} skin`,
  description: `${skin.title.replace(' | ', ' ')}${RARITIES[skin.tier] ? `, ${RARITIES[skin.tier]}` : ''}. ${wearText(skin)}`,
  offers: {
    '@type': 'AggregateOffer',
    priceCurrency: 'USD',
    lowPrice: (offer.best.cents / 100).toFixed(2),
    highPrice: (Math.max(...offer.rows.map((r) => r.cents)) / 100).toFixed(2),
    offerCount: Math.max(1, offer.rows.reduce((n, r) => n + r.listings, 0)),
  },
});

const groupAnchor = (weapon) => `/skins#${anchor(weapon.group)}`;

// The skin's other versions with their price: how you get from one to the next. A row of
// phases for a Doppler, then the wears of each kind. `open` is null on the skin's own page.
function versionLinks(skin, prices, open) {
  const isOpen = (o) => Boolean(open) && o.variant === open.variant && o.wear === open.wear;
  const link = (o, label, image) => `<a href="${versionPath(skin, o.variant, o.wear, o.phase)}"${isOpen(o) && o.phase === open.phase ? ' aria-current="page"' : ''}>${image ? `<img src="${steamImage({ image }, '96fx72f')}" alt="" width="32" height="24">` : ''}<b>${label}<small>${o.best ? usd(o.best.cents) : 'No listing'}</small></b></a>`;
  const row = (name, links, kind = '') => (links.length ? `<nav class="versions${kind}" aria-label="${name}"><span>${name}</span>${links.join('')}</nav>` : '');
  const phases = skin.phases.map(({ phase, image }) => {
    const all = offers(skin, prices, open ? skin.variants : skin.variants.slice(0, 1), phase);
    const o = open ? all.find(isOpen) : lowest(all);
    return o && (o.best || phase === open?.phase) ? link(o, phase, image) : '';
  }).filter(Boolean);
  return [
    row('Phase', phases, ' phases'),
    ...skin.variants.map((v) => row(v.variant, offers(skin, prices, [v], open?.phase)
      .filter((o) => o.best || isOpen(o)).map((o) => link(o, o.wear || 'No wear')))),
  ].filter(Boolean).join('\n');
}

// Every price page of a skin, built like a sticker's, charm's or agent's (items.js; the
// owner's wish): picture and facts, price trend, one list of markets, more of the same.
// `shown` is the version whose markets are listed, `counted` the prices the figures count.
function priceBody({ skin, title, sub, prices, shown, open = null, counted, float, image, preview, trend }) {
  const best = shown?.best;
  const plain = skin.title.replace(' | ', ' ');
  return `${topWith(image, `${title} CS2 skin`, skin.tier, summaryPanel({
    title,
    kind: `${rarity(skin.tier)}${esc(sub)}`,
    price: best ? { cents: best.cents, market: best.market, name: shown.name, phase: shown.phase, version: open ? '' : versionName(shown) } : null,
    prices,
    figures: best && [
      ['Float', float ? `${float.from} – ${float.to}` : 'None'],
      ['Markets', new Set(counted.map((r) => r.market)).size],
      ['Listings', num(counted.reduce((n, r) => n + (r.listings || 0), 0))],
    ],
    more: `${preview ? '' : floatBar(float)}<div class="kinds">${versionLinks(skin, prices, open)}</div>
${linkCards(skin, plain)}`,
  }), preview)}
${best ? trend : ''}
${best ? marketTable(open || !versionName(shown) ? 'Price by market' : `Price by market (${versionName(shown)})`, shown) : ''}
<section><h2>More ${esc(skin.weapon)} skins</h2><div class="tiles">${related(skin, prices).map((s) => tile(s, prices, { market: true })).join('\n')}</div><p>${open && versionName(open) ? `<a href="/skins/${skin.slug}">All ${esc(plain)} prices</a> · ` : ''}<a href="/skins/${skin.weaponSlug}">All ${esc(skin.weapon)} skins and prices</a></p></section>
${TRACK}`;
}

const phaseNote = (skin) => (skin.phases.length ? 'Every phase together.' : '');

export function skinPage(skin, prices, base) {
  const every = offers(skin, prices);
  // Without wear this is the normal version's own page, and StatTrak™ has another.
  const open = skin.minFloat == null && every[0].best ? every[0] : null;
  const all = open ? [open] : every;
  const best = lowest(all);
  const labels = Object.keys(MARKET).filter((m) => all.some((o) => o.rows.some((r) => r.market === m)));
  const kinds = [skin.phases.length ? 'every phase and wear' : 'every wear', ...skin.variants.slice(1).map((v) => v.variant).filter((v) => all.some((o) => o.variant === v && o.best))];
  const many = manyMarkets(labels.length);
  const share = shareImages(base, skin.slug);
  const plain = skin.title.replace(' | ', ' ');
  const image = skin.image ? steamImage(skin, '512fx384f') : null;
  const preview = floatPreview(skin);

  return layout({
    base,
    path: `/skins/${skin.slug}`,
    sub: groupAnchor(weaponBySlug(skin.weaponSlug)),
    // Without a price there is little here that other pages don't have. When the
    // prices themselves are missing, say nothing about the page.
    index: !allRead(prices) || Boolean(best && image),
    title: fitTitle(
      many && skin.minFloat != null && `${plain} Price in CS2 - Every Wear, ${many} Markets`,
      many && `${plain} Price - Compare ${many} CS2 Markets`,
      many && `${plain} Price - ${many} CS2 Markets`,
      skin.minFloat != null && `${plain} Price in CS2 - Every Wear Compared`,
      `${plain} Price in CS2`,
    ),
    description: best
      ? `${plain} from ${usd(best.best.cents)} on ${MARKET[best.best.market].label}. Compare ${skin.minFloat == null ? 'the price' : list(kinds)} on ${plural(labels.length, 'market')}${preview ? ' and see any float in 3D' : ''}. Free, no sign-in.`
      : `${plain} in CS2: rarity, float range, wears and prices.`,
    image: image && share,
    crumbs: [{ name: skin.weapon, path: `/skins/${skin.weaponSlug}` }, { name: skin.title, path: `/skins/${skin.slug}` }],
    data: best && image ? [product(skin, best, share)] : [],
    body: priceBody({
      skin,
      title: skin.title,
      sub: 'CS2 (CS:GO) skin',
      prices,
      shown: best,
      open,
      counted: all.flatMap((o) => o.rows),
      float: skin.minFloat == null ? null : { from: skin.minFloat, to: skin.maxFloat },
      image,
      preview,
      // Any version with a price, the one on top first.
      trend: trendPanel(all.filter((o) => o.best).map((o) => ({ name: o.name, label: versionName(o) || 'No wear' })), { open: best?.name, note: phaseNote(skin) }),
    }),
  });
}

// One version of a skin: a wear, with StatTrak™, Souvenir and each Doppler phase apart
// (/skins/ak-47-redline/field-tested, /skins/karambit-doppler/ruby-factory-new).
export function versionPage({ skin, variant, wear, phase }, prices, base) {
  const offer = offers(skin, prices, skin.variants, phase).find((o) => o.variant === variant && o.wear === wear);
  const { best } = offer;
  const many = manyMarkets(offer.rows.length);
  const share = shareImages(base, phase ? phasePictureSlug(skin, phase) : skin.slug);
  const title = `${variant === 'Normal' ? '' : `${variant} `}${skin.title}${phase ? ` ${phase}` : ''}`;
  const plain = title.replace(' | ', ' ');
  const band = wear && WEAR_BANDS[WEARS.indexOf(wear)];
  const full = wear ? `${plain} (${wear})` : plain;
  const short = wear ? `${plain} (${band.short})` : plain;
  const float = wear && { from: Math.max(band.from, skin.minFloat), to: Math.min(band.to, skin.maxFloat) };
  const pictured = phase ? skin.phases.find((p) => p.phase === phase) : skin;
  const image = pictured.image ? steamImage(pictured, '512fx384f') : null;
  const path = versionPath(skin, variant, wear, phase);
  const preview = floatPreview(skin, { variant, wear, phase });
  return layout({
    base,
    path,
    sub: groupAnchor(weaponBySlug(skin.weaponSlug)),
    // A version nobody sells has nothing the skin's own page doesn't say.
    index: !allRead(prices) || Boolean(best && image),
    title: fitTitle(
      many && `${full} Price - ${many} CS2 Markets`,
      many && `${short} Price - ${many} CS2 Markets`,
      `${full} Price in CS2`,
      `${full} CS2 Price`,
      `${short} Price in CS2`,
      short,
    ),
    description: best
      ? `${full} from ${usd(best.cents)} on ${MARKET[best.market].label}. Compare ${plural(offer.rows.length, 'market')}${preview ? ' and see the float you want in 3D' : ''}. Free, no sign-in.`
      : `${full} in CS2: float range, other wears and prices.`,
    image: image && share,
    crumbs: [
      { name: skin.weapon, path: `/skins/${skin.weaponSlug}` },
      { name: skin.title, path: `/skins/${skin.slug}` },
      { name: versionName(offer), path },
    ],
    data: best && image ? [product(skin, offer, share)] : [],
    body: priceBody({
      skin,
      title,
      sub: `${wear ? `${wear}, ` : ''}CS2 (CS:GO) skin`,
      prices,
      shown: offer,
      open: offer,
      counted: offer.rows,
      float,
      image,
      preview,
      trend: trendPanel([{ name: phase ? `${offer.name}|${phase}` : offer.name }], { note: phase ? '' : phaseNote(skin) }),
    }),
  });
}

export function weaponPage(weapon, prices, base) {
  return listPage({
    base,
    path: `/skins/${weapon.slug}`,
    sub: groupAnchor(weapon),
    name: weapon.name,
    heading: `All ${weapon.name} skins in CS2`,
    title: fitTitle(`All ${weapon.skins.length} ${weapon.name} Skins in CS2 With Prices`, `${weapon.name} Skins in CS2 - Prices`),
    skins: weapon.skins,
    prices,
    crumbs: [{ name: weapon.name, path: `/skins/${weapon.slug}` }],
  });
}

export function finishPage(finish, prices, base) {
  return listPage({
    base,
    path: `/finishes/${finish.slug}`,
    sub: '/skins#finishes',
    name: finish.name,
    heading: `All ${finish.name} skins in CS2`,
    title: fitTitle(`All ${finish.skins.length} ${finish.name} Skins in CS2 With Prices`, `${finish.name} Skins in CS2 - Prices`),
    skins: finish.skins,
    prices,
    crumbs: [{ name: `${finish.name} finish`, path: `/finishes/${finish.slug}` }],
  });
}

export function startPage(prices, base) {
  const markets = Object.keys(MARKET).filter((m) => prices?.at[m]).length;
  return layout({
    base,
    path: '/skins',
    title: manyMarkets(markets) ? `CS2 Skin Prices - Compare ${manyMarkets(markets)} Markets` : 'CS2 Skin Prices - Every Knife, Glove and Gun',
    description: `Compare prices for ${num(SKINS.length)} CS2 skins${markets > 1 ? ` on ${markets} markets` : ''}: every knife, glove and gun in every wear. See the float you want in 3D. Free, no sign-in.`,
    body: `${pageHead({
      title: 'CS2 skin prices',
      kind: 'Lowest price for every wear, on every market',
      prices,
      figures: [['Skins', num(SKINS.length)], ['Types', WEAPONS.length], ['Finishes', FINISHES.length, '#finishes']],
      cards: [
        { path: '/best', title: 'Cheapest and most expensive', kind: 'Lists', icon: '/best' },
        { path: '/loadouts', title: 'Loadouts by color', kind: 'Sets', icon: '/loadouts' },
        { path: '/cases', title: 'Cases and their ROI', kind: 'Cases', icon: '/cases' },
      ],
    })}
${GROUPS.map((group) => `<section id="${anchor(group)}"><h2>${group}</h2><div class="weapons">${WEAPONS.filter((w) => w.group === group).map((w) => {
    const face = w.skins.reduce((a, b) => ((fromPrice(b, prices) || 0) > (fromPrice(a, prices) || 0) ? b : a));
    return `<a class="weapon" href="/skins/${w.slug}"><span class="pic"><img src="${steamImage(face, '128fx96f')}" alt="" width="128" height="96" loading="lazy"></span><span>${esc(w.name)}<small>${plural(w.skins.length, 'skin')}</small></span></a>`;
  }).join('\n')}</div></section>`).join('\n')}
<section id="finishes"><h2>Finishes</h2><p class="pills">${FINISHES.map((f) => `<a class="button" href="/finishes/${f.slug}">${esc(f.name)}</a>`).join('')}</p></section>
${TRACK}`,
  });
}

export function missingPage(base) {
  return layout({
    base,
    path: '/skins',
    index: false,
    title: 'Skin not found · SkinROI',
    description: 'There is no skin at this address.',
    body: pageHead({ title: 'No skin here', kind: 'Wrong address, or the skin was renamed.', more: '<p class="actions"><a class="button strong" href="/skins">See all skins</a></p>' }),
  });
}

// A skin counts as unsold only when the prices of the markets that are always there
// were read: one that is down would otherwise drop the skins only it lists. The
// others may be blocked or without a key for long, so they are not waited for.
const STEADY = ['skinport', 'whitemarket'];
export const allRead = (prices) => Boolean(prices) && STEADY.every((m) => prices.at[m]);

// Skins nobody sells are noindex (skinPage), so they are left out here too.
export function sitemap(base, prices, itemPrices, more = []) {
  const listed = allRead(prices) ? SKINS.filter((s) => lowest(offers(s, prices))) : SKINS;
  // Of the versions only the ones for sale, also when a market is missing: with every
  // combination that may exist there would be thousands of empty pages.
  const versions = prices ? listed.flatMap((s) => versionsOf(s).filter((v) => cheapest(rowsOf(prices, priceKey(s, v)))).map((v) => versionPath(s, v.variant, v.wear, v.phase))) : [];
  const paths = [
    '/', '/skins', '/armory', '/portfolio-tracker', '/markets', '/tools/trade-up-calculator',
    ...MARKETS.map((m) => `/markets/${m.slug}`),
    ...itemPaths(allRead(itemPrices) ? itemPrices : null),
    ...patternPaths(),
    ...WEAPONS.map((w) => `/skins/${w.slug}`),
    ...FINISHES.map((f) => `/finishes/${f.slug}`),
    ...listed.map((s) => `/skins/${s.slug}`),
    ...versions,
    ...more,
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths.map((p) => `<url><loc>${esc(base + p)}</loc></url>`).join('\n')}\n</urlset>\n`;
}
