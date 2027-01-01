// /portfolio-tracker describes the app, which Google can't read (it is all
// JavaScript). Its button signs in through Steam and lands on Import Inventory,
// which shows what the inventory is worth.
import { EXTENSION_STORES } from '../../../src/shared/extensionStores.js';
import { layout, pageHead } from './render.js';

const ASSETS = '<link rel="stylesheet" href="/skin-pages/tracker.css?v=2">';

// The landing page's screenshots of the demo (made-up data), in the theme's and screen's version.
const shot = (name, alt) => ['', '-light'].map((theme) => `<picture class="shot${theme ? ' on-light' : ' on-dark'}"><source media="(max-width: 640px)" srcset="/landing/${name}-phone${theme}.webp" width="780" height="1200"><img src="/landing/${name}${theme}.webp" alt="${alt}" width="2880" height="1640" loading="lazy"></picture>`).join('');

const FEATURES = [
  ['portfolio', 'Every skin, buy price and value', 'What you paid, what it sells for now and the difference.', 'SkinROI portfolio with CS2 skins and their prices'],
  ['trades', 'Trades filled in for you', `The browser extension for <a href="${EXTENSION_STORES.chrome.url}" rel="noopener" target="_blank">Chrome</a> and <a href="${EXTENSION_STORES.firefox.url}" rel="noopener" target="_blank">Firefox</a> picks up your Steam trades.`, 'SkinROI list of incoming and outgoing Steam trades'],
  ['analytics', 'Profit over time', 'Profit after fees by month, marketplace and item. Export to a spreadsheet.', 'SkinROI profit charts'],
];

// Comes back to Import Inventory after Steam (api/auth/steam.js).
const SIGN_IN = '/api/auth/steam?next=/import&amp;src=portfolio-tracker';

export function trackerPage(base) {
  return layout({
    base,
    path: '/portfolio-tracker',
    title: 'CS2 inventory value and portfolio tracker',
    description: 'See what your CS2 (CS:GO) inventory is worth, then save what you paid and follow your profit after marketplace fees. Free.',
    image: `${base}/share-1.png`,
    body: `${ASSETS}
${pageHead({ title: 'CS2 inventory value and portfolio tracker', kind: 'What your CS2 (CS:GO) inventory is worth, what you paid and what you\'ve made. Free.', more: `<p class="actions"><a class="button strong" href="${SIGN_IN}">Sign in through Steam</a><a class="button" href="/?landing=1&amp;utm_source=portfolio-tracker">Try without signing in</a></p>
<p class="note">Your Steam inventory has to be public.</p>` })}
${FEATURES.map(([file, heading, text, alt]) => `<section><h2>${heading}</h2><p class="sub">${text}</p>${shot(file, alt)}</section>`).join('\n')}
<p class="note">Pictures show example data.</p>
<section class="panel track"><div><h2>See your own numbers</h2><p>Import your inventory once and add what you paid.</p></div><a class="button strong" href="${SIGN_IN}">Sign in through Steam</a></section>`,
  });
}
