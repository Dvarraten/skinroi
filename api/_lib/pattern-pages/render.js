// The HTML of the pattern pages: the page shell of the skin pages, with the
// numbers worked out from the pattern number. No prices here.
import { BLUE_TABLE } from '../../../src/shared/blueTable.js';
import { MAX_SEED, patternPercent } from '../../../src/shared/patternPercent.js';
import { encodeInspectItem } from '../../../src/shared/inspectLink.js';
import { RARITY_COLORS } from '../../../src/themes/themes.js';
import { TRACK, cardRow, esc, fromPrice, layout, pageHead, rarity, summaryPanel, topWith, usd } from '../skin-pages/render.js';
import { shareImages } from '../skin-pages/share-image.js';
import { SKINS } from '../skin-pages/skins.js';
import { PATTERN_SKINS, patternPageUrl, rankingInfo } from './pages.js';

const TOP = 50;
const SIDE_LABELS = { playside: 'Playside', backside: 'Backside', top: 'Top', magazine: 'Magazine' };
const steamImage = (skin, size) => `https://community.akamai.steamstatic.com/economy/image/${skin.image}/${size}`;
const percent = (n) => `${n === 100 ? 100 : n.toFixed(1)}%`;
const ASSETS = '<link rel="stylesheet" href="/pattern-tools/tools.css?v=7">\n<script type="module" src="/pattern-tools/checker.js?v=5"></script>';

const crumbs = (...trail) => `<nav class="crumbs" aria-label="Breadcrumb">${trail.map(([name, path]) => (path ? `<a href="${path}">${esc(name)}</a>` : `<span aria-current="page">${esc(name)}</span>`)).join('<i>/</i>')}</nav>`;
const trailData = (base, ...trail) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: trail.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${base}${path}` })),
});

// Every pattern number of a skin: { seed, percent, sides } (sides only for blue).
export function patternRows(skin) {
  const weapon = skin.name.split(' | ')[0].replace('★ ', '');
  const finish = skin.name.split(' | ')[1];
  const sides = skin.kind === 'blue' ? Object.entries(BLUE_TABLE[finish][weapon]) : [];
  return Array.from({ length: MAX_SEED + 1 }, (_, seed) => ({
    seed,
    percent: patternPercent(skin.name, seed, BLUE_TABLE).percent,
    sides: sides.map(([side, row]) => [side, parseInt(row.substr(seed * 2, 2), 36) / 10]),
  }));
}

function table(rows, first, columns, ranks) {
  const head = [...(ranks ? ['Rank'] : []), first, ...columns];
  return `<div class="scroll"><table class="dense"><thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>
${rows.map((r) => `<tr>${ranks ? `<td>${ranks.get(r.seed)}</td>` : ''}<th scope="row">${r.seed}</th>${(r.sides.length ? r.sides.map(([, v]) => v) : [r.percent]).map((v) => `<td>${percent(v)}</td>`).join('')}</tr>`).join('\n')}
</tbody></table></div>`;
}

export function patternPage(skin, base) {
  const rows = patternRows(skin);
  const fade = skin.kind === 'fade';
  const sorted = [...rows].sort((a, b) => b.percent - a.percent || a.seed - b.seed);
  const ranks = new Map(sorted.map((r, i) => [r.seed, i + 1]));
  const [best] = sorted;
  const columns = fade ? [`${skin.name.split(' | ')[1]} %`] : rows[0].sides.map(([side]) => `${SIDE_LABELS[side]} blue`);
  const plain = skin.title.replace(' | ', ' ');
  const word = fade ? 'fade percentage' : 'blue gem percentage';
  const limit = fade ? 95 : 50;
  const over = rows.filter((r) => r.percent >= limit).length;
  const method = fade
    ? 'Calculated from the pattern number, as CSFloat and Skinport do it. Buff163 can differ.'
    : 'Share of blue pixels per pattern (csgo-blue-gem-calculator).';
  const path = patternPageUrl(skin);
  const trail = [['Patterns', '/patterns'], [skin.title, path]];
  const image = skin.image ? steamImage(skin, '512fx384f') : null;

  return layout({
    base,
    path,
    sub: `/patterns#${skin.kind}`,
    canonical: `/patterns/${rankingInfo(skin).main}`,
    title: `${plain} Pattern List - ${fade ? 'Fade % for Every Seed' : 'Blue Gem %'}`,
    description: `The ${word} of every ${plain} pattern number from 0 to 1000, with the best ${TOP} ranked. Check your own pattern and see it in 3D. Free, no sign-in.`,
    image: image && shareImages(base, skin.slug),
    data: [trailData(base, ...trail)],
    body: `${ASSETS}
${crumbs(['Patterns', '/patterns'], [skin.title])}
${topWith(image, `${skin.title} CS2 skin`, skin.tier, summaryPanel({
      title: skin.title,
      kind: `${rarity(skin.tier)}${fade ? 'Fade percentage' : 'Blue gem percentage'} by pattern number`,
      prices: true,
      figures: [
        ['Best pattern', `#${best.seed}`],
        [fade ? 'Its fade' : `Its ${SIDE_LABELS[rows[0].sides[0][0]].toLowerCase()} blue`, percent(best.percent)],
        [`At ${limit}% or more`, over.toLocaleString('en-US')],
      ],
      more: `<div><form class="lookup" data-seed-form data-name="${esc(skin.name)}"><label>Your pattern number<input name="seed" type="number" min="0" max="1000" inputmode="numeric" required></label><button class="button strong">Check</button></form>
<div class="result" data-result aria-live="polite"></div></div>${cardRow([
    { path: `/skins/${skin.slug}`, title: `${plain} prices`, kind: 'Prices', icon: '/skins' },
    { path: '/tools/pattern-checker', title: 'Check an inspect link', kind: 'Pattern Checker', icon: '/tools/pattern-checker' },
  ])}`,
    }))}
<section class="panel"><h2>Best ${TOP} ${esc(plain)} patterns</h2>${table(sorted.slice(0, TOP), 'Pattern', columns, ranks)}</section>
<section class="panel"><details><summary>All 1,001 patterns</summary>${table(rows, 'Pattern', columns, ranks)}</details></section>
<section><p class="note">${method} A higher % has no fixed price.</p>
${rankingInfo(skin).sameAs.length ? `<details class="same"><summary>${rankingInfo(skin).sameAs.length} skins with the same ranking</summary><p>${rankingInfo(skin).sameAs.map((s) => `<a href="/patterns/${s.slug}">${esc(s.title.replace(' | ', ' '))}</a>`).join(', ')}</p></details>` : ''}</section>
${TRACK}`,
  });
}

// The pattern with the most fade or blue, the lowest number of those that tie.
const bestPattern = (skin) => patternRows(skin).reduce((a, b) => (b.percent > a.percent ? b : a));

const tile = ({ skin, cents }) => {
  const best = bestPattern(skin);
  const top = `#${best.seed} is best, ${percent(best.percent)}`;
  return `<a class="tile" href="/patterns/${skin.slug}"><span class="pic">${skin.image ? `<img src="${steamImage(skin, '256fx192f')}" alt="" width="256" height="192" loading="lazy">` : ''}</span><i style="background:${RARITY_COLORS[skin.tier] || 'transparent'}"></i><span class="name"><small>${esc(skin.weapon)}</small>${esc(skin.title.split(' | ')[1])}</span><span class="from">${cents ? `from ${usd(cents)}` : ''}<small>${top}</small></span></a>`;
};

// The most expensive skin first; without prices, the order of the skin list.
export function patternIndex(base, prices) {
  const skins = PATTERN_SKINS.map((skin) => ({ skin, cents: fromPrice(skin, prices) })).sort((a, b) => (b.cents || 0) - (a.cents || 0));
  const group = (kind, heading) => `<section id="${kind}"><h2>${heading}</h2><div class="tiles">${skins.filter((s) => s.skin.kind === kind).map(tile).join('\n')}</div></section>`;
  return layout({
    base,
    path: '/patterns',
    title: 'CS2 patterns: fade % and blue gem %',
    description: `Fade percentage and blue gem percentage for every pattern number of ${PATTERN_SKINS.length} CS2 skins.`,
    body: `${ASSETS}
${pageHead({
      title: 'CS2 skin patterns',
      kind: 'The pattern number decides how much fade or blue you get',
      figures: [['Fade skins', skins.filter((s) => s.skin.kind === 'fade').length, '#fade'], ['Blue gem skins', skins.filter((s) => s.skin.kind === 'blue').length, '#blue'], ['Pattern numbers', '0–1000']],
      cards: [{ path: '/tools/pattern-checker', title: 'Check your own pattern', kind: 'Pattern Checker', icon: '/tools/pattern-checker' }],
    })}
${group('fade', 'Fade skins')}
${group('blue', 'Case Hardened and Heat Treated (blue gems)')}
${TRACK}`,
  });
}

// What the checker can be tried with: made-up items with real patterns. [slug, weapon id, paint, pattern, float, text]
export const EXAMPLES = [
  ['karambit-fade', 507, 38, 412, 0.0123, 'Fade'],
  ['karambit-case-hardened', 507, 44, 387, 0.05, 'Blue gem'],
  ['awp-dragon-lore', 9, 344, 210, 0.1652, 'Float'],
];

const exampleCards = () => `<div class="cards examples" data-examples>${EXAMPLES.map(([slug, defIndex, paintIndex, seed, float, text]) => {
  const skin = SKINS.find((s) => s.slug === slug);
  return `<button type="button" data-example="${encodeInspectItem({ defIndex, paintIndex, seed, float })}" disabled><img src="${steamImage(skin, '96fx72f')}" alt="" width="48" height="36"><span><small>Example: ${text}</small>${esc(skin.title.replace(' | ', ' '))}</span></button>`;
}).join('')}</div>`;

export function checkerPage(base) {
  const trail = [['Patterns', '/patterns'], ['Pattern checker', '/tools/pattern-checker']];
  return layout({
    base,
    path: '/tools/pattern-checker',
    title: 'CS2 Float and Pattern Checker - Fade %, Blue Gem and 3D',
    description: 'Paste a CS2 inspect link to see the float, pattern number, fade %, blue gem % and Doppler phase. See your item in 3D, without Steam sign-in.',
    data: [trailData(base, ...trail)],
    body: `<link rel="stylesheet" href="/skin-pages/float-preview.css">
${ASSETS}
${crumbs(['Patterns', '/patterns'], ['Pattern checker'])}
${pageHead({
      title: 'CS2 float and pattern checker',
      kind: 'Float, pattern, fade/blue % and your item in 3D',
      more: `<fieldset class="switch"><legend class="sr">Check by</legend><label><input type="radio" name="by" value="link" checked autocomplete="off">Inspect link</label><label><input type="radio" name="by" value="pick" autocomplete="off">Pick a skin</label></fieldset>
<form data-link-form><div class="field"><label for="link">Inspect link, from the item's menu in your Steam inventory</label><input id="link" type="text" autocomplete="off" spellcheck="false" placeholder="steam://…csgo_econ_action_preview…"></div><button class="button strong" disabled>Check</button></form>
<form data-pick-form autocomplete="off"><div class="pick"><label for="pick-skin">Skin</label><input id="pick-skin" type="search" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="pick-list" spellcheck="false" placeholder="karambit fade"><div id="pick-list" role="listbox" aria-label="Skins" hidden></div></div><label>Pattern<input name="seed" type="number" min="0" max="1000" inputmode="numeric" placeholder="0–1000"></label><label>Float<input name="float" type="text" inputmode="decimal" placeholder="0.01"></label><label class="check"><input name="stattrak" type="checkbox">StatTrak™</label><button class="button strong" disabled>Check</button></form>
<p class="message" data-message role="status"></p>
<noscript><p class="note">The checker needs JavaScript. The <a href="/patterns">pattern tables</a> work without it.</p></noscript>
${exampleCards()}`,
    })}
<div data-item></div>
${TRACK}`,
  });
}
