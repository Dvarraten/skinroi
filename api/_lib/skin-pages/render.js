// The HTML of the public skin pages. Plain strings, no React: search engines and
// visitors get the finished page, with the prices in it. The look is in
// public/skin-pages/page.css (the site's Dark and Light colours).
import { needsPhase } from '../../../src/shared/dopplerPhase.js';
import { RARITIES, WEAR_BANDS } from '../../../src/shared/skinFacts.js';
import { RARITY_COLORS } from '../../../src/themes/themes.js';
import { FINISHES, GROUPS, SKINS, WEAPONS, WEARS, finishOf, marketName, versionPath, weaponBySlug } from './skins.js';
import { MARKETS } from './markets-data.js';
import { SHOP_IDS } from '../../../src/shared/marketShops.js';
import { MARKET_INFO } from '../csm/markets.js';
import { csmLink } from '../csm/public.js';
import { LANDING_LINK, SIGN_IN_LINK } from '../../../src/shared/siteMenus.js';
import { patternPageUrl, patternPaths } from '../pattern-pages/pages.js';
import { itemPaths, skinSources } from './item-index.js';
import { ICONS, STEAM } from './icons.js';
import { anchor, sidebar, tabBar } from './sidebar.js';
import { floatPreview } from './float-preview.js';
import { trendPanel } from './trend.js';
import { shareImages } from './share-image.js';

export const MARKET = {
  skinport: {
    label: 'Skinport',
    // Skinport's own address for an item: its name without other than a-z and 0-9.
    link: (name, phase) => `https://skinport.com/item/${dashed(name.replace(/™/g, ''))}${phase ? `+${dashed(phase)}` : ''}`,
  },
  whitemarket: {
    label: 'White.market',
    link: (name, phase) => `https://white.market/item?appId=730&nameHash=${encodeURIComponent(name)}${phase ? `&csgoPhase=${phase.toUpperCase().replace(/^PHASE /, 'PHASE').replace(' ', '_')}` : ''}`,
  },
  lisskins: {
    label: 'LIS-SKINS',
    // Read off the addresses in their file: spaces and | ( ) : ? become one dash, other
    // signs stay (28 of 27,940 differ).
    link: (name, phase) => `https://lis-skins.com/market/csgo/${encodeURIComponent((phase ? name.replace('Doppler', `Doppler ${phase}`) : name)
      .toLowerCase().replace(/™|龍王/g, '').replace(/[\s|():?-]+/g, '-').replace(/^-+|-+$/g, '')).replace(/'/g, '%27')}/`,
  },
  dmarket: {
    label: 'DMarket',
    link: (name) => `https://dmarket.com/ingame-items/item-list/csgo-skins?title=${encodeURIComponent(name)}`,
  },
  skins: {
    label: 'Skins.com',
    // One address per skin, with the phase but not the wear or StatTrak™ (from their
    // sitemap). A Doppler as a whole has none.
    link: (name, phase) => (!phase && needsPhase(name) ? 'https://skins.com/market' : `https://skins.com/item/${`${name.replace(/ \([^)]*\)$/, '').replace(/^(★ )?(StatTrak™|Souvenir) /, '')} ${phase || ''}`
      .toLowerCase().replace(/[^a-z0-9_\s-]/g, '').trim().replace(/\s+/g, '-')}`),
  },
};
// The markets whose prices only come from CSMarketAPI. 
for (const { id, label } of Object.values(MARKET_INFO)) {
  MARKET[id] ||= {
    label,
    link: (name) => csmLink(id, name),
  };
}
const MANY_MARKETS = 6; // columns in a table, and names in a sentence
const PHASES = ['Ruby', 'Sapphire', 'Black Pearl', 'Emerald', 'Phase 1', 'Phase 2', 'Phase 3', 'Phase 4'];
const RELATED = 6;

const dashed = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
export const esc = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
// Keeps "AK-47" and "M4A1-S" on one line. Takes escaped text.
export const nb = (html) => html.replace(/\b[A-Z][A-Za-z0-9]*-(?:\d+|S)\b/g, '<span class="nb">$&</span>');
export const usd = (cents) => `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const plural = (n, word) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`;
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
<link rel="stylesheet" href="/skin-pages/page.css?v=16">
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

// Every version of a skin with a price: [{ variant, wear, name, rows, best }].
export function offers(skin, prices, variants = skin.variants) {
  return variants.flatMap(({ variant, wears }) => wears.map((wear) => {
    const name = marketName(skin.name, variant, wear);
    const rows = rowsOf(prices, name);
    return { variant, wear, name, rows, best: cheapest(rows) };
  }));
}
export const lowest = (all) => all.filter((o) => o.best).reduce((a, b) => (!a || b.best.cents < a.best.cents ? b : a), null);
export const fromPrice = (skin, prices) => lowest(offers(skin, prices, skin.variants.slice(0, 1)))?.best.cents ?? null;

const marketHead = (m) => `<img src="/skin-pages/${m}.webp" alt="" width="24" height="24">${MARKET[m].label}`;
const outLink = (href, text) => (!href ? text : `<a href="${esc(href)}" rel="nofollow noopener" target="_blank">${text}</a>`);

// The markets a table with a column each has room for: the ones that are cheapest most
// often, then the ones that have the most.
function columns(offered, markets) {
  if (markets.length <= MANY_MARKETS) return markets;
  const score = (m) => offered.reduce((n, o) => n + (o.best?.market === m ? 100 : 0) + (o.rows.some((r) => r.market === m) ? 1 : 0), 0);
  return markets.map((m) => [score(m), m]).sort((a, b) => b[0] - a[0]).slice(0, MANY_MARKETS).map(([, m]) => m);
}

// One row per wear or phase: the lowest price, then every market's. With `href` (each
// row has a page of its own) phones only show the lowest.
function priceTable(caption, first, offered, all, label, href) {
  const markets = columns(offered, all);
  return `<section class="panel"><h2>${esc(caption)}</h2><div class="scroll"><table class="prices${href ? ' linked' : ''}">
<thead><tr><th scope="col">${first}</th><th scope="col">Lowest</th>${markets.map((m) => `<th scope="col">${marketHead(m)}</th>`).join('')}</tr></thead>
<tbody>${offered.map((o) => `<tr><th scope="row">${href ? `<a href="${href(o)}">${esc(label(o))}</a>` : esc(label(o))}</th><td>${o.best ? `<strong>${usd(o.best.cents)}</strong><small>${marketMark(o.best.market)}</small>` : '<span class="none">No listing</span>'}</td>${markets.map((m) => {
    const hit = o.rows.find((r) => r.market === m);
    return hit ? `<td>${outLink(MARKET[m].link(o.name, o.phase), usd(hit.cents))}</td>` : '<td class="none">–</td>';
  }).join('')}</tr>`).join('\n')}</tbody>
</table></div></section>`;
}

// One item on every market that has it, cheapest first. A long list starts short (page.js).
export function marketTable(caption, offer) {
  const rows = [...offer.rows].sort((a, b) => a.cents - b.cents);
  const low = cheapest(rows);
  return `<section class="panel"><h2>${esc(caption)}</h2><table class="markets">
<thead><tr><th scope="col">Market</th><th scope="col">Price</th><th scope="col">Listings</th></tr></thead>
<tbody${rows.length > 12 ? ' data-first="10"' : ''}>${rows.map((r) => `<tr${r === low && rows.length > 1 ? ' class="low"' : ''}><th scope="row">${outLink(MARKET[r.market].link(offer.name), marketHead(r.market))}</th><td><strong>${usd(r.cents)}</strong>${r === low && rows.length > 1 ? '<em>Lowest</em>' : ''}</td><td>${r.listings ? r.listings.toLocaleString('en-US') : '<span class="none">–</span>'}</td></tr>`).join('\n')}</tbody>
</table></section>`;
}

// What a share of the cost gained or lost is, as a coloured pill: "-38%". `least` = it may be more.
export const roi = (share, least = false) => `<b class="roi ${share >= 0 ? 'up' : share >= -0.25 ? 'mid' : 'down'}">${least ? 'min. ' : ''}${share > 0 ? '+' : ''}${Math.round(share * 100)}%</b>`;

// Each phase in the cheapest of these wears.
function phaseOffers(skin, prices, variant = skin.variants[0].variant, wears = skin.variants[0].wears) {
  if (!/\bDoppler\b/.test(skin.name)) return [];
  return PHASES.map((phase) => {
    const all = wears.map((wear) => {
      const name = marketName(skin.name, variant, wear);
      const rows = rowsOf(prices, `${name}|${phase}`);
      return { phase, wear, name, rows, best: cheapest(rows) };
    });
    return lowest(all);
  }).filter(Boolean);
}

const phaseNote = (skin) => (/\bDoppler\b/.test(skin.name) ? 'Every phase together.' : '');
// The chart on a skin's page: any version with a price, the one on top first.
const skinTrend = (skin, all, best) => trendPanel(
  all.filter((o) => o.best).map((o) => ({ name: o.name, label: [o.variant === 'Normal' ? '' : o.variant, o.wear].filter(Boolean).join(' ') || 'No wear' })),
  { open: best?.name, note: phaseNote(skin) },
);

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

// The cheapest normal version of every wear, what each step up costs, and one
// sentence on what that means right now. Empty with fewer than two priced wears.
function wearGuide(skin, plain, all) {
  // A Doppler's price per wear is its cheapest phase, so wears don't compare.
  if (skin.minFloat == null || /\bDoppler\b/.test(skin.name)) return '';
  const rows = all.filter((o) => o.variant === skin.variants[0].variant && o.best)
    .map((o) => ({ wear: o.wear, cents: o.best.cents, band: WEAR_BANDS[WEARS.indexOf(o.wear)] }));
  if (rows.length < 2) return '';
  // rows go from the least worn to the most worn.
  const steps = rows.slice(0, -1).map((r, i) => ({ better: r, worse: rows[i + 1], more: r.cents - rows[i + 1].cents }));
  const percent = (s) => `${Math.round((s.more / s.worse.cents) * 100)}%`;
  const bargain = steps.filter((s) => s.more <= 0).sort((a, b) => a.more - b.more)[0];
  const smallest = [...steps].sort((a, b) => a.more / a.worse.cents - b.more / b.worse.cents)[0];
  let verdict;
  if (bargain) {
    verdict = `${bargain.better.wear} is ${bargain.more ? `${usd(-bargain.more)} cheaper than` : 'the same price as'} ${bargain.worse.wear} right now.`;
  } else {
    verdict = `Smallest step up: ${smallest.worse.wear} to ${smallest.better.wear}, +${usd(smallest.more)} (${percent(smallest)}).`;
  }
  const float = (v) => Math.round(v * 100) / 100;
  return `<section class="panel guide"><h2>Which wear to buy?</h2><p class="verdict">${esc(verdict)} Normal versions only.</p><div class="scroll"><table>
<thead><tr><th scope="col">Wear</th><th scope="col">Float</th><th scope="col">Lowest price</th><th scope="col">Step up</th></tr></thead>
<tbody>${rows.map((r, i) => {
    const step = steps[i];
    return `<tr><th scope="row">${r.wear}</th><td>${float(Math.max(r.band.from, skin.minFloat))}–${float(Math.min(r.band.to, skin.maxFloat))}</td><td>${usd(r.cents)}</td><td>${step ? `${step.more < 0 ? '-' : '+'}${usd(Math.abs(step.more))}<small>${percent(step)}</small>` : ''}</td></tr>`;
  }).join('\n')}</tbody>
</table></div></section>`;
}

function floatBar(skin, { from, to } = { from: skin.minFloat, to: skin.maxFloat }) {
  if (skin.minFloat == null) return '';
  const pct = (v) => `${Math.round(v * 1000) / 10}%`;
  return `<div class="float" aria-hidden="true"><div><span style="left:${pct(from)};width:${pct(to - from)}"></span></div>${WEAR_BANDS.map((b) => `<b style="left:${pct((b.from + b.to) / 2)}">${b.short}</b>`).join('')}</div>`;
}

// The skin's picture, with the slider that turns it into the 3D view at a float.
const picture = (skin, image, preview) => `<section class="panel"><div class="hero">${image ? `<img src="${image}" alt="${esc(skin.title)} CS2 skin" width="512" height="384" fetchpriority="high">` : ''}</div><i style="background:${RARITY_COLORS[skin.tier] || 'transparent'}"></i>${preview}</section>`;

export const tile = (skin, prices) => {
  const from = fromPrice(skin, prices);
  const statTrak = skin.variants.some((v) => v.variant === 'StatTrak™');
  return `<a class="tile" href="/skins/${skin.slug}" data-name="${esc(skin.title.toLowerCase().replace(' | ', ' '))}" data-price="${from ? from / 100 : ''}" data-tier="${skin.tier ?? ''}"${statTrak ? ' data-stattrak' : ''}><span class="pic">${skin.image ? `<img src="${steamImage(skin, '256fx192f')}" alt="" width="256" height="192" loading="lazy">` : ''}</span><i style="background:${RARITY_COLORS[skin.tier] || 'transparent'}"></i><span class="name"><small>${esc(skin.title.split(' | ')[0])}</small>${esc(skin.title.split(' | ')[1])}</span><span class="from">${from ? `from ${usd(from)}` : '<span class="none">No listing</span>'}</span></a>`;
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

// The panel beside a picture. price: { label, cents, market, name (at the market), version }.
export function summaryPanel({ title, kind, price, prices, figures, more = '' }) {
  const market = price?.market && MARKET[price.market];
  const href = market && market.link(price.name);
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

// Beside a skin's picture. `best` is an offer with a price; `rows` every price the figures count.
function summary({ skin, title, sub, prices, best, float, rows, more }) {
  const version = best && [best.variant === 'Normal' ? '' : best.variant, best.wear || ''].filter(Boolean).join(' ');
  return summaryPanel({
    title,
    kind: `${rarity(skin.tier)}${esc(sub)}`,
    price: best ? { cents: best.best.cents, market: best.best.market, name: best.name, version } : null,
    prices,
    figures: best && [
      ['Float', float ? `${float.from} – ${float.to}` : 'None'],
      ['Markets', new Set(rows.map((r) => r.market)).size],
      ['Listings', rows.reduce((n, r) => n + (r.listings || 0), 0).toLocaleString('en-US')],
    ],
    more,
  });
}

// One product for Google: one version, priced across the markets. A price range across
// wears or StatTrak™ is not allowed (public-pages.md).
const product = (skin, offer, image) => ({
  '@context': 'https://schema.org',
  '@type': 'Product',
  name: offer.name,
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

export function skinPage(skin, prices, base) {
  const all = offers(skin, prices);
  const best = lowest(all);
  const markets = Object.keys(MARKET).filter((m) => all.some((o) => o.rows.some((r) => r.market === m)));
  const labels = markets.map((m) => MARKET[m].label);
  const kinds = ['every wear', ...skin.variants.slice(1).map((v) => v.variant).filter((v) => all.some((o) => o.variant === v && o.best))];
  const many = manyMarkets(labels.length);
  const share = shareImages(base, skin.slug);
  const plain = skin.title.replace(' | ', ' ');
  const phases = phaseOffers(skin, prices);
  const phaseMarkets = markets.filter((m) => phases.some((o) => o.rows.some((r) => r.market === m)));
  const image = skin.image ? steamImage(skin, '512fx384f') : null;
  const preview = floatPreview(skin);

  const body = `<div class="top">
${picture(skin, image, preview)}
${summary({
    skin,
    title: skin.title,
    sub: 'CS2 (CS:GO) skin',
    prices,
    best,
    float: skin.minFloat == null ? null : { from: skin.minFloat, to: skin.maxFloat },
    rows: all.flatMap((o) => o.rows),
    more: `${preview ? '' : floatBar(skin)}${linkCards(skin, plain)}`,
  })}
</div>
${skinTrend(skin, all, best)}
${phases.length ? priceTable(`${plain} price by phase`, 'Phase', phases, phaseMarkets, (o) => `${o.phase} (${o.wear})`, (o) => `${versionPath(skin, 'Normal', o.wear)}#phases`) : ''}
${markets.length ? skin.variants.filter(({ variant }) => all.some((o) => o.variant === variant && o.best)).map(({ variant }) => {
    const offered = all.filter((o) => o.variant === variant);
    const title = `${variant === 'Normal' ? '' : `${variant} `}${plain} price`;
    return skin.minFloat == null
      ? marketTable(title, offered[0])
      : priceTable(`${title} by wear`, 'Wear', offered, markets, (o) => o.wear, (o) => versionPath(skin, variant, o.wear));
  }).join('\n') : ''}
${wearGuide(skin, plain, all)}
${TRACK}
<section><h2>More ${esc(skin.weapon)} skins</h2><div class="tiles">${related(skin, prices).map((s) => tile(s, prices)).join('\n')}</div><p><a href="/skins/${skin.weaponSlug}">All ${esc(skin.weapon)} skins and prices</a></p></section>`;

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
    body,
  });
}

// The other wears and kinds of the skin, with their price: how you get from one to the next.
const versionLinks = (skin, all, open) => skin.variants.map(({ variant }) => {
  const shown = all.filter((o) => o.variant === variant && (o.best || o === open));
  return shown.length ? `<nav class="versions" aria-label="${variant} wears"><span>${variant}</span>${shown.map((o) => `<a href="${versionPath(skin, variant, o.wear)}"${o === open ? ' aria-current="page"' : ''}>${o.wear}<small>${o.best ? usd(o.best.cents) : 'No listing'}</small></a>`).join('')}</nav>` : '';
}).join('\n');

// One wear of a skin, StatTrak™ and Souvenir apart: /skins/ak-47-redline/field-tested.
export function versionPage({ skin, variant, wear }, prices, base) {
  const all = offers(skin, prices);
  const offer = all.find((o) => o.variant === variant && o.wear === wear);
  const { best } = offer;
  const many = manyMarkets(offer.rows.length);
  const share = shareImages(base, skin.slug);
  const kind = variant === 'Normal' ? '' : `${variant} `;
  const plain = `${kind}${skin.title.replace(' | ', ' ')}`;
  const { from, to, short } = WEAR_BANDS[WEARS.indexOf(wear)];
  const float = { from: Math.max(from, skin.minFloat), to: Math.min(to, skin.maxFloat) };
  const image = skin.image ? steamImage(skin, '512fx384f') : null;
  const path = versionPath(skin, variant, wear);
  const preview = floatPreview(skin, { variant, wear });
  const phases = phaseOffers(skin, prices, variant, [wear]);
  const phaseMarkets = Object.keys(MARKET).filter((m) => phases.some((o) => o.rows.some((r) => r.market === m)));
  return layout({
    base,
    path,
    sub: groupAnchor(weaponBySlug(skin.weaponSlug)),
    // A version nobody sells has nothing the skin's own page doesn't say.
    index: !allRead(prices) || Boolean(best && image),
    title: fitTitle(
      many && `${plain} (${wear}) Price - ${many} CS2 Markets`,
      many && `${plain} (${short}) Price - ${many} CS2 Markets`,
      `${plain} (${wear}) Price in CS2`,
      `${plain} (${wear}) CS2 Price`,
      `${plain} (${short}) Price in CS2`,
      `${plain} (${short})`,
    ),
    description: best
      ? `${plain} (${wear}) from ${usd(best.cents)} on ${MARKET[best.market].label}. Compare ${plural(offer.rows.length, 'market')}${preview ? ' and see the float you want in 3D' : ''}. Free, no sign-in.`
      : `${plain} (${wear}) in CS2: float range, other wears and prices.`,
    image: image && share,
    crumbs: [
      { name: skin.weapon, path: `/skins/${skin.weaponSlug}` },
      { name: skin.title, path: `/skins/${skin.slug}` },
      { name: `${kind}${wear}`, path },
    ],
    data: best && image ? [product(skin, offer, share)] : [],
    body: `<div class="top">
${picture(skin, image, preview)}
${summary({
    skin,
    title: plain,
    sub: `${wear}, CS2 (CS:GO) skin`,
    prices,
    best: best && offer,
    float,
    rows: offer.rows,
    more: `${preview ? '' : floatBar(skin, float)}<div class="kinds">${versionLinks(skin, all, offer)}</div>`,
  })}
</div>
${best ? trendPanel([{ name: offer.name }], { note: phaseNote(skin) }) : ''}
${best ? marketTable(`${plain} (${wear}) price by market`, offer) : ''}
${phases.length ? `<div id="phases">${priceTable('Price by phase', 'Phase', phases, phaseMarkets, (o) => o.phase)}</div>` : ''}
${TRACK}
<section><h2>More ${esc(skin.weapon)} skins</h2><div class="tiles">${related(skin, prices).map((s) => tile(s, prices)).join('\n')}</div><p><a href="/skins/${skin.slug}">All ${esc(skin.title.replace(' | ', ' '))} prices</a> · <a href="/skins/${skin.weaponSlug}">All ${esc(skin.weapon)} skins and prices</a></p></section>`,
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
    description: `Compare prices for ${SKINS.length.toLocaleString('en-US')} CS2 skins${markets > 1 ? ` on ${markets} markets` : ''}: every knife, glove and gun in every wear. See the float you want in 3D. Free, no sign-in.`,
    body: `${pageHead({
      title: 'CS2 skin prices',
      kind: 'Lowest price for every wear, on every market',
      prices,
      figures: [['Skins', SKINS.length.toLocaleString('en-US')], ['Types', WEAPONS.length], ['Finishes', FINISHES.length, '#finishes']],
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
  const versions = prices ? listed.flatMap((s) => offers(s, prices).filter((o) => o.wear && o.best).map((o) => versionPath(s, o.variant, o.wear))) : [];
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
