// The HTML of the trade up calculator: the shell of the skin pages, the frame
// of the tool (public/trade-up/trade-up.js fills it) and what search engines
// should read without running it, with the knife and glove contracts worked out.
import { aheadChance, contractToHash, evaluate, openCatalog, priceOf, wearsOf, WEAR_NAMES, COVERT } from '../../../src/shared/tradeUp.js';
import { RARITY_COLORS } from '../../../src/themes/themes.js';
import { TRACK, esc, layout, marketNames, pageHead, roi, usd } from '../skin-pages/render.js';
import { skinBySlug } from '../skin-pages/skins.js';
import { tradeUpData } from './data.js';

const PATH = '/tools/trade-up-calculator';
const TITLE = 'CS2 Trade-Up Calculator - Odds, Float and Expected Value';
const DESCRIPTION = 'CS2 trade up calculator: odds for every result, output float, cost and average value at current lowest listings. Knives and gloves too.';

// The cheapest way into a case's knives or gloves: five of one Covert skin, in
// the middle of the wear where it is cheapest.
function cheapestContract(set) {
  let best = null;
  for (const { skin } of set.items.filter((r) => r.skin.tier === COVERT)) {
    for (const { wear, from, to } of wearsOf(skin)) {
      const float = Number(((from + to) / 2).toFixed(6));
      const { price } = priceOf(skin, 'normal', float);
      if (price && (!best || price < best.price)) best = { skin, wear, float, price };
    }
  }
  return best;
}

export function caseRows(prices) {
  const { sets } = openCatalog(tradeUpData(prices));
  // face: the most expensive result, which is the row's picture.
  return sets.filter((set) => set.rare.length).flatMap((set) => {
    const best = cheapestContract(set);
    if (!best) return [];
    const inputs = [{ skin: best.skin, float: best.float, count: 5, souvenir: false, price: null }];
    const result = evaluate(inputs);
    if (!result) return [];
    return [{
      crate: set.crate || set.name,
      skin: best.skin,
      wear: best.wear,
      hash: contractToHash(inputs, false),
      face: result.outcomes.reduce((a, b) => ((b.price ?? 0) > (a.price ?? 0) ? b : a)).skin,
      cost: result.cost,
      net: result.net,
      share: result.net / result.cost,
      ahead: aheadChance(result),
      minimum: result.unpriced > 0,
    }];
  }).sort((a, b) => a.minimum - b.minimum || b.share - a.share);
}

function caseTable(prices) {
  const rows = prices ? caseRows(prices) : [];
  if (!rows.length) return '';
  const min = (row) => (row.minimum ? 'min. ' : '');
  return `<section class="panel"><h2>Knife and glove trade ups</h2><table class="cases">
<thead><tr><th scope="col">Case and contract</th><th scope="col">Cost</th><th scope="col">Average back</th><th scope="col">Average ROI</th><th scope="col">Profit chance</th></tr></thead>
<tbody data-first="12">${rows.map((r) => `<tr><th scope="row"><a href="${esc(r.hash)}" data-contract><img src="https://community.akamai.steamstatic.com/economy/image/${skinBySlug(r.face.slug).image}/128fx96f" alt="" width="64" height="48" loading="lazy"><span><strong>${esc(r.crate)}</strong><small>5 × ${esc(r.skin.name)} (${WEAR_NAMES[r.wear]})</small></span></a></th><td data-label="Cost">${usd(r.cost)}</td><td data-label="Average back">${min(r)}${usd(r.net)}</td><td data-label="Average ROI">${roi(r.share - 1, r.minimum)}</td><td data-label="Profit chance">${min(r)}${Math.round(r.ahead * 100)}%<i class="tu-bar"><i style="width:${Math.round(r.ahead * 100)}%"></i></i></td></tr>`).join('\n')}</tbody>
</table></section>
<p class="note">Lowest listings on ${marketNames(prices)}. Average ROI is after seller fees and over many contracts; one contract gives one item. Five copies can cost more than the lowest listing.</p>`;
}

// [rarity whose colour it has, heading, text]
const HOW = [
  [3, '10 skins give 1', 'Ten skins of one rarity give one skin of the next rarity.'],
  [7, 'Knife or gloves', 'Five Covert skins give a knife or gloves from the case of one of them.'],
  [2, 'Your odds', 'Each skin you put in is one ticket for its collection. That collection\'s next-rarity skins share it equally.'],
  [4, 'Float', 'Average (float − min) ÷ (max − min) of the inputs, then min + average × (max − min) of the result. Valve has not published the float formula or the odds; both come from players\' tests and guides.'],
  [6, 'StatTrak™ and Souvenir', 'StatTrak™ can\'t be mixed with other skins and gives StatTrak™ (never gloves). Souvenir counts as a normal skin, and the result is normal.'],
  [5, 'Not known', 'How a knife finish or Doppler phase is picked. We count every finish as equally likely and a Doppler at its cheapest phase.'],
];

// The rarities from the bottom up, with how many of one give the next. trade-up.js marks
// the step the contract is on.
const STEPS = [[0, 'Consumer'], [1, 'Industrial'], [2, 'Mil-Spec'], [3, 'Restricted'], [4, 'Classified'], [COVERT, 'Covert'], [7, 'Knife or gloves']];
const LADDER = `<ol class="tu-ladder">${STEPS.map(([tier, name]) => `<li data-tier="${tier}" style="--rarity:${RARITY_COLORS[tier]}"><strong>${name}</strong><small>${tier === 7 ? 'The top' : `${tier === COVERT ? 5 : 10} give 1`}</small></li>`).join('')}</ol>`;

const TOOL = `<section class="panel tu-tool" aria-label="Your contract" data-tool>
<div class="tu-head"><div class="tu-type" role="group" aria-label="Type"><button type="button" data-st="0" aria-pressed="true" disabled>Normal</button><button type="button" data-st="1" aria-pressed="false" disabled>StatTrak™</button></div>
<p class="tu-status" data-status aria-live="polite">Loading skins…</p></div>
<div class="tu-slots" data-slots aria-hidden="true">${'<i></i>'.repeat(10)}</div>
<div class="tu-search"><label for="tu-q">Add a skin</label><input id="tu-q" type="search" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="tu-list" autocomplete="off" spellcheck="false" placeholder="ak redline" disabled><div id="tu-list" role="listbox" aria-label="Skins" hidden></div></div>
<p class="tu-notice" data-notice role="status"></p>
<div class="tu-error" data-error hidden><p>The skins could not be loaded.</p><button type="button" class="button" data-retry>Try again</button></div>
<ol class="tu-rows" data-rows></ol>
</section>
<div data-result hidden>
<section class="panel"><h2>Result</h2>
<dl class="tu-stats"><div><dt>Cost</dt><dd data-cost></dd></div><div><dt>Average result</dt><dd data-value></dd></div><div data-tone><dt>Difference</dt><dd data-diff></dd></div><div><dt>Profit chance</dt><dd data-ahead></dd><i class="tu-bar"><i data-ahead-bar></i></i></div></dl>
<div class="tu-notes"><label class="tu-check"><input type="checkbox" data-fees checked>After seller fees</label>
<p data-need></p><p data-low></p><p data-unpriced></p><p data-average></p></div></section>
<section class="panel"><h2>Outcomes</h2><ul class="tu-outcomes" data-outcomes></ul><button type="button" class="button tu-more" data-more hidden></button></section>
</div>
<div class="tu-actions" data-actions hidden><button type="button" class="button strong" data-copy>Copy link</button><button type="button" class="button" data-clear>Clear</button><input type="text" readonly aria-label="Address of this contract" data-address hidden></div>`;

export function tradeUpPage(prices, base) {
  const trail = [['Skin prices', '/skins'], ['Trade-up calculator', PATH]];
  return layout({
    base,
    path: PATH,
    title: TITLE,
    description: DESCRIPTION,
    data: [{
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: trail.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${base}${path}` })),
    }],
    body: `<link rel="stylesheet" href="/trade-up/trade-up.css?v=6">
<script type="module" src="/trade-up/trade-up.js?v=3"></script>
<nav class="crumbs" aria-label="Breadcrumb"><a href="/skins">Skin prices</a><i>/</i><span aria-current="page">Trade-up calculator</span></nav>
${pageHead({ title: 'CS2 trade up calculator', kind: 'Trade ten skins for one of the next rarity, or five Covert for a knife or gloves' })}
${LADDER}
<noscript><p class="sub">The calculator needs JavaScript.</p></noscript>
<div id="trade-up" data-rarity="${RARITY_COLORS.join(',')}">
${TOOL}
</div>
${caseTable(prices)}
<section class="panel tu-how"><h2>How trade ups work</h2><ul>${HOW.map(([tier, name, text]) => `<li style="--rarity:${RARITY_COLORS[tier]}"><h3>${name}</h3><p>${esc(text)}</p></li>`).join('')}</ul></section>
${TRACK}`,
  });
}
