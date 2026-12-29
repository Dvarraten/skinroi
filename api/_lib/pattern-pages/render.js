// The HTML of the pattern pages: the page shell of the skin pages, with the
// numbers worked out from the pattern number. No prices here.
import { BLUE_TABLE } from '../../../src/shared/blueTable.js';
import { MAX_SEED, patternPercent } from '../../../src/shared/patternPercent.js';
import { RARITY_COLORS } from '../../../src/themes/themes.js';
import { TRACK, esc, layout } from '../skin-pages/render.js';
import { PATTERN_SKINS, patternPageUrl } from './pages.js';

const TOP = 50;
const SIDE_LABELS = { playside: 'Playside', backside: 'Backside', top: 'Top', magazine: 'Magazine' };
const steamImage = (skin, size) => `https://community.akamai.steamstatic.com/economy/image/${skin.image}/${size}`;
const percent = (n) => `${n === 100 ? 100 : n.toFixed(1)}%`;
const ASSETS = '<link rel="stylesheet" href="/pattern-tools/tools.css">\n<script type="module" src="/pattern-tools/checker.js"></script>';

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
  const worst = sorted.at(-1);
  const columns = fade ? [`${skin.name.split(' | ')[1]} %`] : rows[0].sides.map(([side]) => `${SIDE_LABELS[side]} blue`);
  const plain = skin.title.replace(' | ', ' ');
  const word = fade ? 'fade percentage' : 'blue gem percentage';
  const over = (limit) => rows.filter((r) => r.percent >= limit).length;
  const median = sorted[Math.floor(sorted.length / 2)].percent;
  const answer = fade
    ? `Pattern <strong>${best.seed}</strong> gives the fullest ${esc(plain)} (${percent(best.percent)}), pattern ${worst.seed} the least (${percent(worst.percent)}). ${over(95).toLocaleString('en-US')} of the 1,001 patterns are 95% or more.`
    : `Pattern <strong>${best.seed}</strong> is the bluest ${esc(plain)} (${percent(best.percent)} on the ${SIDE_LABELS[rows[0].sides[0][0]].toLowerCase()}). Half of all patterns are under ${percent(median)} blue, and only ${over(50)} of 1,001 reach 50%.`;
  const method = fade
    ? 'The percentage is worked out from the pattern number with the open source calculation that CSFloat and Skinport use. Buff163 measures pictures and can show another number. The lowest a fade can be is 80%.'
    : 'The percentage is the share of blue pixels, counted per pattern by the open source csgo-blue-gem-calculator. It says how much is blue, not how nice the pattern looks.';
  const path = patternPageUrl(skin);
  const trail = [['Patterns', '/patterns'], [skin.title, path]];
  const image = skin.image ? steamImage(skin, '512fx384f') : null;

  return layout({
    base,
    path,
    canonical: `/patterns/${skin.main}`,
    title: `${skin.title} pattern list by ${fade ? 'fade' : 'blue'} %`,
    description: `The ${word} of every ${plain} pattern number from 0 to 1000, with the best ${TOP} ranked. Check your own pattern.`,
    image,
    data: [trailData(base, ...trail)],
    body: `${ASSETS}
${crumbs(['Patterns', '/patterns'], [skin.title])}
<div class="top">
<section class="panel"><div class="hero">${image ? `<img src="${image}" alt="${esc(skin.title)} CS2 skin" width="512" height="384">` : ''}</div><i style="background:${RARITY_COLORS[skin.tier] || 'transparent'}"></i></section>
<div class="lead"><h1>${esc(skin.title)}<small>${fade ? 'Fade percentage' : 'Blue gem percentage'} by pattern number</small></h1>
<p>${answer}</p>
<form class="lookup" data-seed-form data-name="${esc(skin.name)}"><label>Your pattern number<input name="seed" type="number" min="0" max="1000" inputmode="numeric" required></label><button class="button strong">Check</button></form>
<p class="result" data-result aria-live="polite"></p>
<p><a href="/tools/pattern-checker">Have an inspect link? Check it</a> · <a href="/skins/${skin.slug}">${esc(plain)} prices</a></p></div>
</div>
<section class="panel"><h2>Best ${TOP} ${esc(plain)} patterns</h2>${table(sorted.slice(0, TOP), 'Pattern', columns, ranks)}</section>
<section class="panel"><details><summary>All 1,001 patterns</summary>${table(rows, 'Pattern', columns, ranks)}</details></section>
<section><h2>How the number is worked out</h2><p>${method} A higher percentage does not come with a fixed price: what a pattern sells for is up to buyer and seller, and we don't have a reliable price per pattern.</p>
${skin.sameAs.length ? `<p>The same pattern numbers give the same percentages on ${skin.sameAs.map((s) => `<a href="/patterns/${s.slug}">${esc(s.title.replace(' | ', ' '))}</a>`).join(', ')}.</p>` : ''}</section>
${TRACK}`,
  });
}

const tile = (skin) => `<a class="tile" href="/patterns/${skin.slug}"><span class="pic">${skin.image ? `<img src="${steamImage(skin, '256fx192f')}" alt="" width="256" height="192" loading="lazy">` : ''}</span><i style="background:${RARITY_COLORS[skin.tier] || 'transparent'}"></i><span class="name"><small>${esc(skin.weapon)}</small>${esc(skin.title.split(' | ')[1])}</span><span class="from">${skin.kind === 'fade' ? 'Fade %' : 'Blue %'}</span></a>`;

export function patternIndex(base) {
  const group = (kind, heading) => `<section><h2>${heading}</h2><div class="tiles">${PATTERN_SKINS.filter((s) => s.kind === kind).map(tile).join('\n')}</div></section>`;
  return layout({
    base,
    path: '/patterns',
    title: 'CS2 patterns: fade % and blue gem %',
    description: `Fade percentage and blue gem percentage for every pattern number of ${PATTERN_SKINS.length} CS2 skins.`,
    body: `${ASSETS}
<h1>CS2 skin patterns</h1>
<p class="sub">Every copy of a skin has a pattern number from 0 to 1000. On these skins it decides how much fade or blue you get. <a href="/tools/pattern-checker">Check your own with an inspect link</a>.</p>
${group('fade', 'Fade skins')}
${group('blue', 'Case Hardened and Heat Treated (blue gems)')}
${TRACK}`,
  });
}

export function checkerPage(base) {
  const trail = [['Patterns', '/patterns'], ['Pattern checker', '/tools/pattern-checker']];
  return layout({
    base,
    path: '/tools/pattern-checker',
    title: 'CS2 float and pattern checker',
    description: 'Paste a CS2 inspect link to see the float, pattern number, fade %, blue gem % and Doppler phase. It is read in your browser, without Steam sign-in.',
    data: [trailData(base, ...trail)],
    body: `${ASSETS}
${crumbs(['Patterns', '/patterns'], ['Pattern checker'])}
<h1>CS2 float and pattern checker</h1>
<p class="sub">Paste an inspect link to see the float, pattern number, fade or blue percentage and Doppler phase. The link is read in your browser: it is not sent anywhere and you don't sign in.</p>
<noscript><p class="sub">The checker needs JavaScript. The <a href="/patterns">pattern tables</a> work without it.</p></noscript>
<section class="panel tool"><h2>Inspect link</h2><form data-link-form><label class="sr" for="link">Inspect link</label><input id="link" type="text" autocomplete="off" spellcheck="false" placeholder="steam://…csgo_econ_action_preview…"><button class="button strong" disabled>Check</button></form>
<div class="result" data-link-result aria-live="polite"></div></section>
<section class="panel tool"><h2>Or pick a skin and pattern number</h2><form data-seed-form><label>Skin<select name="skin" required>${PATTERN_SKINS.map((s) => `<option value="${esc(s.name)}">${esc(s.title)}</option>`).join('')}</select></label><label>Pattern<input name="seed" type="number" min="0" max="1000" inputmode="numeric" required></label><button class="button">Check</button></form>
<p class="result" data-result aria-live="polite"></p></section>
<section><h2>Where to find the inspect link</h2><p>In your Steam inventory, open the item's menu and copy its inspect link. Market sites usually have a link or button for it too. Old links, the kind with S, A, M and D followed by numbers, carry no float and can't be read here.</p></section>
<section><h2>What the numbers mean</h2><p><strong>Float</strong> is the wear, from 0 (no wear) to 1. <strong>Pattern number</strong> (paint seed) places the finish on the weapon: on <a href="/patterns">fade and Case Hardened skins</a> it changes how the skin looks. <strong>Doppler phase</strong> is its own finish, and each phase has its own price.</p></section>
${TRACK}`,
  });
}
