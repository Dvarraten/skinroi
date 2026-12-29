// The two pages about the portfolio: /portfolio-tracker describes the app, which
// Google can't read (it is all JavaScript), and /tools/inventory-value prices a
// pasted inventory in the browser (public/skin-pages/inventory.js). Neither the
// server nor the page asks Steam for an inventory.
import { layout } from './render.js';

const ASSETS = '<link rel="stylesheet" href="/skin-pages/inventory.css">';

// The landing page's screenshots of the demo (made-up data), in the theme's and screen's version.
const shot = (name, alt) => ['', '-light'].map((theme) => `<picture class="shot${theme ? ' on-light' : ' on-dark'}"><source media="(max-width: 640px)" srcset="/landing/${name}-phone${theme}.webp" width="780" height="1200"><img src="/landing/${name}${theme}.webp" alt="${alt}" width="2880" height="1640" loading="lazy"></picture>`).join('');

const FEATURES = [
  ['portfolio', 'Every skin, buy price and value', 'What you paid, what it sells for now and the difference.', 'SkinROI portfolio with CS2 skins and their prices'],
  ['trades', 'Trades filled in for you', 'The browser extension for Chrome and Firefox picks up your Steam trades.', 'SkinROI list of incoming and outgoing Steam trades'],
  ['analytics', 'Profit over time', 'Profit after fees by month, marketplace and item. Export to a spreadsheet.', 'SkinROI profit charts'],
];

export function trackerPage(base) {
  return layout({
    base,
    path: '/portfolio-tracker',
    title: 'CS2 portfolio tracker: profit and loss on your skins',
    description: 'Free CS2 (CS:GO) skin portfolio and inventory tracker. Save what you paid, follow the value and see your profit after marketplace fees.',
    image: `${base}/share-1.png`,
    body: `${ASSETS}
<div class="intro"><h1>CS2 portfolio tracker</h1>
<p class="sub">A free CS2 (CS:GO) investment tracker: what you paid, what it's worth and what you've made. No account needed to start.</p>
<p class="actions"><a class="button strong" href="/?utm_source=portfolio-tracker">Start tracking</a><a class="button" href="/tools/inventory-value">Check inventory value</a></p></div>
${FEATURES.map(([file, heading, text, alt]) => `<section><h2>${heading}</h2><p class="sub">${text}</p>${shot(file, alt)}</section>`).join('\n')}
<p class="note">Pictures show example data.</p>
<section class="panel track"><div><h2>See your own numbers</h2><p>Import your inventory once and add what you paid.</p></div><a class="button strong" href="/?utm_source=portfolio-tracker">Open SkinROI</a></section>`,
  });
}

export function inventoryPage(base) {
  return layout({
    base,
    path: '/tools/inventory-value',
    title: 'CS2 inventory value calculator - no sign-in',
    description: 'See what your CS2 (CS:GO) inventory is worth: skins, cases and stickers at the lowest listing on Skinport and White.market. No sign-in.',
    image: `${base}/share-1.png`,
    body: `${ASSETS}
<div class="intro"><h1>CS2 inventory value</h1>
<p class="sub">No sign-in. Your pasted inventory is read in your browser and never sent to us.</p></div>
<noscript><p class="sub">This tool needs JavaScript.</p></noscript>
<section class="panel tool"><h2>1. Open your inventory data</h2>
<form data-id-form><label for="steamid">Steam profile link or Steam ID</label><div class="row"><input id="steamid" type="text" autocomplete="off" spellcheck="false" placeholder="7656119…"><button class="button" disabled>Make link</button></div></form>
<p data-link aria-live="polite"></p>
<p class="note">Can't find it? Your Steam ID is shown at the top of <a href="https://store.steampowered.com/account/" rel="noopener" target="_blank">your account page</a>.</p></section>
<section class="panel tool"><h2>2. Paste it here</h2>
<p class="note">On that page, select all and copy (in Firefox, press Copy at the top). A computer is easiest.</p>
<label class="sr" for="paste">Inventory data</label><textarea id="paste" rows="3" spellcheck="false" placeholder="Paste here"></textarea>
<div class="row"><label class="button file">Choose a saved file<input type="file" accept=".json,.txt,application/json,text/plain"></label><button type="button" class="button" data-clear hidden>Start over</button></div>
<p data-status role="status"></p></section>
<div data-result></div>
<p class="note">Skinport and White.market only. Float, pattern and stickers add nothing to the price. Items in storage units or under trade protection may be missing.</p>
<section class="panel track"><div><h2>Want your profit too?</h2><p>Save what you paid and follow it over time. Free.</p></div><a class="button strong" href="/?utm_source=inventory-value">Track your skins</a></section>
<script type="module" src="/skin-pages/inventory.js"></script>`,
  });
}
