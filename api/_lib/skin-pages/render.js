// The HTML of the public skin pages. Plain strings, no React: search engines and
// visitors get the finished page, with the prices in it. The look is in
// public/skin-pages/page.css (the site's Dark and Light colours).
import { getPlatformFee } from '../../../src/utils/platformFees.js';
import { RARITIES, WEAR_BANDS } from '../../../src/shared/skinFacts.js';
import { RARITY_COLORS } from '../../../src/themes/themes.js';
import { FINISHES, GROUPS, SKINS, WEAPONS, WEARS, finishOf, marketName, weaponBySlug } from './skins.js';
import { MARKETS } from './markets-data.js';
import { SITE_MENUS } from '../../../src/shared/siteMenus.js';
import { patternPageUrl, patternPaths } from '../pattern-pages/pages.js';
import { itemPaths, skinSources } from './item-index.js';

export const MARKET = {
  skinport: {
    label: 'Skinport',
    home: 'https://skinport.com',
    // Skinport's own address for an item: its name without other than a-z and 0-9.
    link: (name, phase) => `https://skinport.com/item/${dashed(name.replace(/™/g, ''))}${phase ? `+${dashed(phase)}` : ''}`,
  },
  whitemarket: { label: 'White.market', home: 'https://white.market', link: (name, phase, row) => row[2] || null },
};
const PHASES = ['Ruby', 'Sapphire', 'Black Pearl', 'Emerald', 'Phase 1', 'Phase 2', 'Phase 3', 'Phase 4'];
const RELATED = 6;

const dashed = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
export const esc = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const usd = (cents) => `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const plural = (n, word) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`;
const list = (words) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);
const steamImage = (skin, size) => `https://community.akamai.steamstatic.com/economy/image/${skin.image}/${size}`;
// Data for search engines sits in a <script>, so "</script>" may not appear in it.
const jsonLd = (data) => `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;

const LOGO = '<svg viewBox="0 0 48 48" width="24" height="24" aria-hidden="true"><mask id="s"><rect width="48" height="48" fill="white"/><path d="M32.5 15.5H21.25a5.25 5.25 0 0 0 0 10.5h5.5a5.25 5.25 0 0 1 0 10.5H15.5" fill="none" stroke="black" stroke-width="4.6" stroke-linecap="round"/></mask><rect x="3" y="3" width="42" height="42" rx="11" fill="currentColor" mask="url(#s)"/></svg>';

// The header's menus are the sidebar's (shared/siteMenus.js). Every link is in the
// HTML, open or not, so Google follows them all.
// <details> opens without a script; one name keeps only one open.
const menus = (path) => SITE_MENUS.map(({ heading, links }) => `<details name="menu"><summary>${heading}</summary><ul>${links.map(({ href, label }) => `<li><a href="${href}"${href === path ? ' aria-current="page"' : ''}>${label}</a></li>`).join('')}</ul></details>`).join('');

export function layout({ base, path, canonical = path, title, description, image, crumbs = [], data = [], body, index = true }) {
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
${index ? `<link rel="canonical" href="${esc(url)}">` : '<meta name="robots" content="noindex, follow">'}
<meta property="og:site_name" content="SkinROI">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(url)}">
${image ? `<meta property="og:image" content="${esc(image)}">\n<meta name="twitter:card" content="summary_large_image">` : ''}
<link rel="icon" type="image/svg+xml" href="/skinroi-icon.svg">
<link rel="preload" href="/skin-pages/hanken-grotesk.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/skin-pages/page.css?v=5">
<script src="/skin-pages/page.js?v=5"></script>
${ld.map(jsonLd).join('\n')}
</head>
<body>
<header><div class="wrap bar">
<a class="logo" href="/" aria-label="SkinROI home">${LOGO}<span>skin<b>roi</b></span></a>
<nav aria-label="Main">${menus(path)}<a class="button" href="/?utm_source=skin-page">Track your skins</a></nav>
</div></header>
<main class="wrap">
${crumbs.length ? `<nav class="crumbs" aria-label="Breadcrumb">${trail.map((c, i) => (i === trail.length - 1 ? `<span aria-current="page">${esc(c.name)}</span>` : `<a href="${c.path}">${esc(c.name)}</a>`)).join('<i>/</i>')}</nav>` : ''}
${body}
</main>
<footer><div class="wrap"><span>© ${new Date().getUTCFullYear()} SkinROI</span><span>Not affiliated with Valve, Steam or any marketplace.</span><a href="/portfolio-tracker">Portfolio tracker</a><a href="/privacy">Privacy and Cookies</a></div></footer>
</body>
</html>
`;
}

export const TRACK = `<section class="panel track"><div><h2>Own CS2 skins?</h2><p>Track what you paid and what you have made. Free.</p></div><a class="button strong" href="/?utm_source=skin-page">Try SkinROI</a></section>`;

// ── Prices ──────────────────────────────────────────────────────────────────

export const rowsOf = (prices, key) => Object.entries(prices?.prices[key] || {})
  .filter(([market]) => MARKET[market])
  .map(([market, row]) => ({ market, cents: row[0], listings: row[1], row }));

export const cheapest = (rows) => rows.reduce((a, b) => (!a || b.cents < a.cents ? b : a), null);

// Every version of a skin with a price: [{ variant, wear, name, rows, best }].
export function offers(skin, prices, variants = skin.variants) {
  return variants.flatMap(({ variant, wears }) => wears.map((wear) => {
    const name = marketName(skin.name, variant, wear);
    const rows = rowsOf(prices, name);
    return { variant, wear, name, rows, best: cheapest(rows) };
  }));
}
export const lowest = (all) => all.filter((o) => o.best).reduce((a, b) => (!a || b.best.cents < a.best.cents ? b : a), null);
const fromPrice = (skin, prices) => lowest(offers(skin, prices, skin.variants.slice(0, 1)))?.best.cents ?? null;

export function readAt(prices) {
  const oldest = Math.min(...Object.values(prices.at));
  const text = new Date(oldest).toLocaleString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  return `<time datetime="${new Date(oldest).toISOString()}">${text} UTC</time>`;
}

function priceCell(market, offer, phase) {
  const hit = offer.rows.find((r) => r.market === market);
  if (!hit) return '<td class="none">No listing</td>';
  const net = Math.round(hit.cents * (1 - getPlatformFee(market, undefined, hit.cents / 100)));
  const link = MARKET[market].link(offer.name, phase, hit.row);
  const price = `<strong>${usd(hit.cents)}</strong>`;
  const best = offer.rows.length > 1 && hit === offer.best;
  return `<td${best ? ' class="best"' : ''}>${link ? `<a href="${esc(link)}" rel="nofollow noopener" target="_blank">${price}</a>` : price}${best ? '<em>Lowest</em>' : ''}<small>${hit.listings ? `${plural(hit.listings, 'listing')}, ` : ''}${usd(net)} to the seller</small></td>`;
}

export function priceTable(caption, first, offered, markets, label) {
  return `<section class="panel"><h2>${esc(caption)}</h2><div class="scroll"><table>
<thead><tr><th scope="col">${first}</th>${markets.map((m) => `<th scope="col"><img src="/skin-pages/${m}.webp" alt="" width="16" height="16">${MARKET[m].label}</th>`).join('')}</tr></thead>
<tbody>${offered.map((o) => `<tr><th scope="row">${esc(label(o))}</th>${markets.map((m) => priceCell(m, o, o.phase)).join('')}</tr>`).join('\n')}</tbody>
</table></div></section>`;
}

function phaseOffers(skin, prices) {
  if (!/\bDoppler\b/.test(skin.name)) return [];
  return PHASES.map((phase) => {
    // The cheapest wear of the phase, without StatTrak™.
    const all = skin.variants[0].wears.map((wear) => {
      const name = marketName(skin.name, 'Normal', wear);
      const rows = rowsOf(prices, `${name}|${phase}`);
      return { phase, wear, name, rows, best: cheapest(rows) };
    });
    return lowest(all);
  }).filter(Boolean);
}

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

function floatBar(skin) {
  if (skin.minFloat == null) return '';
  const pct = (v) => `${Math.round(v * 1000) / 10}%`;
  return `<div class="float" aria-hidden="true"><div><span style="left:${pct(skin.minFloat)};width:${pct(skin.maxFloat - skin.minFloat)}"></span></div>${WEAR_BANDS.map((b) => `<b style="left:${pct((b.from + b.to) / 2)}">${b.short}</b>`).join('')}</div>`;
}

export const tile = (skin, prices) => {
  const from = fromPrice(skin, prices);
  const statTrak = skin.variants.some((v) => v.variant === 'StatTrak™');
  return `<a class="tile" href="/skins/${skin.slug}" data-name="${esc(skin.title.toLowerCase().replace(' | ', ' '))}" data-price="${from ? from / 100 : ''}" data-tier="${skin.tier ?? ''}"${statTrak ? ' data-stattrak' : ''}><span class="pic">${skin.image ? `<img src="${steamImage(skin, '256fx192f')}" alt="" width="256" height="192" loading="lazy">` : ''}</span><i style="background:${RARITY_COLORS[skin.tier] || 'transparent'}"></i><span class="name"><small>${esc(skin.title.split(' | ')[0])}</small>${esc(skin.title.split(' | ')[1])}</span><span class="from">${from ? `from ${usd(from)}` : 'No listing'}</span></a>`;
};

// Same weapon, closest in price first.
function related(skin, prices) {
  const own = fromPrice(skin, prices);
  const others = weaponBySlug(skin.weaponSlug).skins.filter((s) => s !== skin);
  if (!own) return others.slice(0, RELATED);
  const away = (s) => { const p = fromPrice(s, prices); return p ? Math.abs(Math.log(p / own)) : Infinity; };
  return others.map((s) => [away(s), s]).sort((a, b) => a[0] - b[0]).slice(0, RELATED).map(([, s]) => s);
}

// Sorting and filtering on the page itself (page.js shows the form). Nothing
// here has an address of its own, so search engines only see the whole list.
function filters(skins) {
  const tiers = [...new Set(skins.map((s) => s.tier))].filter((t) => RARITIES[t]).sort((a, b) => b - a);
  return `<form class="filters" hidden>
<label>Search<input type="search" name="q" autocomplete="off"></label>
<label>Highest price (USD)<input type="number" name="max" min="0" inputmode="decimal"></label>
${tiers.length > 1 ? `<label>Rarity<select name="tier"><option value="">All</option>${tiers.map((t) => `<option value="${t}">${RARITIES[t]}</option>`).join('')}</select></label>` : ''}
<label>Sort<select name="sort"><option value="high">Price, high to low</option><option value="low">Price, low to high</option><option value="name">Name</option></select></label>
${skins.some((s) => s.variants.some((v) => v.variant === 'StatTrak™')) ? '<label class="check"><input type="checkbox" name="stattrak">Comes as StatTrak™</label>' : ''}
<p class="note" role="status"></p>
</form>`;
}

// A list page: a weapon's skins, or one finish across weapons.
function listPage({ base, path, name, heading, skins, prices, crumbs, title }) {
  const byPrice = skins.map((s) => [fromPrice(s, prices) ?? -1, s]).sort((a, b) => b[0] - a[0]).map(([, s]) => s);
  const priced = byPrice.filter((s) => fromPrice(s, prices));
  const low = priced.at(-1);
  return layout({
    base,
    path,
    title,
    description: `All ${skins.length} ${name} skins in CS2 with their lowest price${low ? `, from ${usd(fromPrice(low, prices))}` : ''}. Open one to compare wears and markets.`,
    crumbs,
    body: `<h1>${esc(heading)}</h1>
<p class="sub">${plural(skins.length, 'CS2 (CS:GO) skin')}${low ? `, ${usd(fromPrice(low, prices))} to ${usd(fromPrice(priced[0], prices))}` : ''}.</p>
${filters(skins)}
<div class="tiles">${byPrice.map((s) => tile(s, prices)).join('\n')}</div>
${prices ? `<p class="note">Lowest price, no StatTrak™ or Souvenir. Read ${readAt(prices)}.</p>` : ''}
${TRACK}`,
  });
}

// The case and collection a skin comes from.
function sourceLinks(skin) {
  const links = skinSources(skin.name).map((s) => `<a href="${s.path}">${esc(s.title)}</a>`);
  return links.length ? `<p>From ${list(links)}.</p>` : '';
}

export function skinPage(skin, prices, base) {
  const all = offers(skin, prices);
  const best = lowest(all);
  const markets = Object.keys(MARKET).filter((m) => all.some((o) => o.rows.some((r) => r.market === m)));
  const labels = markets.map((m) => MARKET[m].label);
  const rarity = RARITIES[skin.tier];
  const extras = skin.variants.slice(1).map((v) => v.variant);
  const plain = skin.title.replace(' | ', ' ');
  const versionOf = (o) => [o.variant === 'Normal' ? '' : o.variant, o.wear || ''].filter(Boolean).join(' ');
  const version = best && versionOf(best);
  const answer = best
    ? `From <strong>${usd(best.best.cents)}</strong> on ${MARKET[best.best.market].label}${version ? ` (${esc(version)})` : ''}.`
    : prices ? 'Not for sale on the markets we check.' : 'Prices could not be loaded. Try again soon.';
  const phases = phaseOffers(skin, prices);
  const phaseMarkets = markets.filter((m) => phases.some((o) => o.rows.some((r) => r.market === m)));
  const image = skin.image ? steamImage(skin, '512fx384f') : null;
  const finish = finishOf(skin);

  const body = `<div class="top">
<section class="panel"><div class="hero">${image ? `<img src="${image}" alt="${esc(skin.title)} CS2 skin" width="512" height="384">` : ''}</div><i style="background:${RARITY_COLORS[skin.tier] || 'transparent'}"></i></section>
<div class="lead"><h1>${esc(skin.title)}<small>CS2 (CS:GO) skin prices${skin.minFloat == null ? '' : ' by wear'}</small></h1>
<p>${answer}</p>
<p>${rarity ? `${rarity}. ` : ''}${esc(wearText(skin))}</p>
${floatBar(skin)}
${prices ? `<p class="note">Read ${readAt(prices)}. "To the seller" is after fees.</p>` : ''}
${sourceLinks(skin)}
${finish ? `<p><a href="/finishes/${finish.slug}">All ${esc(finish.name)} skins and prices</a></p>` : ''}
${patternPageUrl(skin) ? `<p><a href="${patternPageUrl(skin)}">${esc(plain)} patterns</a></p>` : ''}</div>
</div>
${phases.length ? priceTable(`${plain} price by phase`, 'Phase', phases, phaseMarkets, (o) => `${o.phase} (${o.wear})`) : ''}
${markets.length ? skin.variants.filter(({ variant }) => all.some((o) => o.variant === variant && o.best)).map(({ variant }) => priceTable(
    variant === 'Normal' ? `${plain} price${skin.minFloat == null ? '' : ' by wear'}` : `${variant} ${plain} price`,
    skin.minFloat == null ? 'Version' : 'Wear', all.filter((o) => o.variant === variant), markets, (o) => o.wear || 'Vanilla',
  )).join('\n') : ''}
${wearGuide(skin, plain, all)}
${TRACK}
<section><h2>More ${esc(skin.weapon)} skins</h2><div class="tiles">${related(skin, prices).map((s) => tile(s, prices)).join('\n')}</div><p><a href="/skins/${skin.weaponSlug}">All ${esc(skin.weapon)} skins and prices</a></p></section>`;

  return layout({
    base,
    path: `/skins/${skin.slug}`,
    // Without a price there is little here that other pages don't have. When the
    // prices themselves are missing, say nothing about the page.
    index: !allRead(prices) || Boolean(best && image),
    title: fitTitle(
      skin.minFloat != null && extras.includes('StatTrak™') && `${plain} - CS2 Skin Prices by Wear and StatTrak`,
      skin.minFloat != null && extras.includes('StatTrak™') && `${plain} - CS2 Prices by Wear and StatTrak`,
      skin.minFloat != null && `${plain} - CS2 Skin Price for Every Wear`,
      skin.minFloat != null && `${plain} - CS2 Price for Every Wear`,
      skin.minFloat != null && `${plain} - CS2 Prices by Wear`,
      `${plain} - CS2 Price on Skin Markets`,
      `${plain} price in CS2`,
    ),
    description: best
      ? `${plain} from ${usd(best.best.cents)}. Lowest price for every wear${extras.length ? ` and ${list(extras)}` : ''} on ${list(labels)}, and what the seller gets after fees.`
      : `${plain} in CS2: rarity, float range, wears and prices.`,
    image,
    crumbs: [{ name: skin.weapon, path: `/skins/${skin.weaponSlug}` }, { name: skin.title, path: `/skins/${skin.slug}` }],
    // One product: the cheapest version, priced across the markets. Google does
    // not allow a price range across wears or StatTrak™ (public-pages.md).
    data: best && image ? [{
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: best.name,
      image,
      category: `Counter-Strike 2 ${skin.weapon} skin`,
      description: `${plain}${rarity ? `, ${rarity}` : ''}. ${wearText(skin)}`,
      offers: {
        '@type': 'AggregateOffer',
        priceCurrency: 'USD',
        lowPrice: (best.best.cents / 100).toFixed(2),
        highPrice: (Math.max(...best.rows.map((r) => r.cents)) / 100).toFixed(2),
        offerCount: Math.max(1, best.rows.reduce((n, r) => n + r.listings, 0)),
      },
    }] : [],
    body,
  });
}

export function weaponPage(weapon, prices, base) {
  return listPage({
    base,
    path: `/skins/${weapon.slug}`,
    name: weapon.name,
    heading: `All ${weapon.name} skins in CS2`,
    title: fitTitle(`All ${weapon.name} Skins in CS2 - Prices and Wear`, `${weapon.name} Skins in CS2 - Prices`),
    skins: weapon.skins,
    prices,
    crumbs: [{ name: weapon.name, path: `/skins/${weapon.slug}` }],
  });
}

export function finishPage(finish, prices, base) {
  return listPage({
    base,
    path: `/finishes/${finish.slug}`,
    name: finish.name,
    heading: `All ${finish.name} skins in CS2`,
    title: fitTitle(`All ${finish.name} Skins in CS2 - Prices for Every Weapon`, `${finish.name} Skins in CS2 - Prices`),
    skins: finish.skins,
    prices,
    crumbs: [{ name: `${finish.name} finish`, path: `/finishes/${finish.slug}` }],
  });
}

export function startPage(prices, base) {
  return layout({
    base,
    path: '/skins',
    title: 'CS2 skin prices for every weapon, knife and glove',
    description: `Prices for ${SKINS.length} CS2 skins: the lowest listing for every wear, StatTrak™ and Doppler phase, and what a seller gets after fees.`,
    body: `<h1>CS2 skin prices</h1>
<p class="sub">Lowest price per wear, and what you get after fees.</p>
${GROUPS.map((group) => `<section><h2>${group}</h2><div class="weapons">${WEAPONS.filter((w) => w.group === group).map((w) => {
    const face = w.skins.reduce((a, b) => ((fromPrice(b, prices) || 0) > (fromPrice(a, prices) || 0) ? b : a));
    return `<a class="weapon" href="/skins/${w.slug}"><span class="pic"><img src="${steamImage(face, '128fx96f')}" alt="" width="128" height="96" loading="lazy"></span><span>${esc(w.name)}<small>${plural(w.skins.length, 'skin')}</small></span></a>`;
  }).join('\n')}</div></section>`).join('\n')}
<section><h2>Lists</h2><p><a href="/best">Cheapest and most expensive skins</a> · <a href="/loadouts">Loadouts by color</a></p></section>
<section><h2>Finishes</h2><p>${FINISHES.map((f) => `<a href="/finishes/${f.slug}">${esc(f.name)}</a>`).join(' · ')}</p></section>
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
    body: '<h1>No skin here</h1><p class="sub">Wrong address, or the skin was renamed.</p><p><a class="button strong" href="/skins">See all skins</a></p>',
  });
}

// A skin counts as unsold only when every market's prices are there: one that is
// down would otherwise drop the skins only it lists.
export const allRead = (prices) => Boolean(prices) && Object.keys(MARKET).every((m) => prices.at[m]);

// Skins nobody sells are noindex (skinPage), so they are left out here too.
export function sitemap(base, prices, itemPrices, more = []) {
  const listed = allRead(prices) ? SKINS.filter((s) => lowest(offers(s, prices))) : SKINS;
  const paths = [
    '/', '/skins', '/armory', '/portfolio-tracker', '/markets', '/tools/fee-calculator', '/tools/trade-up-calculator',
    ...MARKETS.map((m) => `/markets/${m.slug}`),
    ...itemPaths(allRead(itemPrices) ? itemPrices : null),
    ...patternPaths(),
    ...WEAPONS.map((w) => `/skins/${w.slug}`),
    ...FINISHES.map((f) => `/finishes/${f.slug}`),
    ...listed.map((s) => `/skins/${s.slug}`),
    ...more,
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths.map((p) => `<url><loc>${esc(base + p)}</loc></url>`).join('\n')}\n</urlset>\n`;
}
