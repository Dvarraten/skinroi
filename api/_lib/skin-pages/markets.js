// /markets, /markets/{market} and /tools/fee-calculator: facts from
// markets-data.js, no prices, so they cost no price read.
import { MARKETS, MARKETS_CHECKED } from './markets-data.js';
import { TRACK, esc, layout, usd } from './render.js';

const EXAMPLE_USD = 100;
const ASSETS = '<link rel="stylesheet" href="/skin-pages/markets.css">';
const CHECKED = new Date(MARKETS_CHECKED).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' });
const unknown = '<span class="none">Not confirmed</span>';
const text = (value) => (value ? esc(value) : unknown);
const MARKETS_CRUMB = { name: 'Marketplaces', path: '/markets' };

// What a sale at `price` USD leaves, in cents.
export const afterFee = ({ rate, high, from }, price) => Math.round(price * 100 * (1 - (from && price >= from ? high : rate)));

export function marketsPage(base) {
  return layout({
    base,
    path: '/markets',
    title: 'CS2 skin marketplaces: seller fees and payouts',
    description: `Seller fee, payout and trade hold for ${MARKETS.length} CS2 (CS:GO) skin marketplaces, based on each site's own pages.`,
    crumbs: [MARKETS_CRUMB],
    body: `${ASSETS}
<h1>CS2 skin marketplaces</h1>
<p class="sub">Seller fees and payouts to buy and sell CS2 (CS:GO) skins. Last reviewed ${CHECKED}.</p>
<p class="sub"><a href="/tools/fee-calculator">Fee calculator</a></p>
<section class="panel"><table class="markets">
<thead><tr><th scope="col">Marketplace</th><th scope="col">Seller fee</th><th scope="col">Payout</th></tr></thead>
<tbody>${MARKETS.map((m) => `<tr><th scope="row"><a href="/markets/${m.slug}">${esc(m.name)}</a><small>${esc(m.domain)}</small></th><td>${text(m.fee)}</td><td>${text(m.payout)}</td></tr>`).join('\n')}</tbody>
</table></section>
<p class="note">Fees change. Check the site before you sell.</p>
${TRACK}`,
  });
}

export function marketPage(market, base) {
  const rows = [
    ['Website', `<a href="https://${market.domain}" rel="nofollow noopener" target="_blank">${esc(market.domain)}</a>`],
    ['Seller fee', `${text(market.fee)}${market.feeNote ? `<small>${esc(market.feeNote)}</small>` : ''}`],
    ['Trade hold', text(market.hold)],
    ['Payout', text(market.payout)],
    ['Payout fee', text(market.payoutFee)],
  ];
  if (market.calc) {
    rows.push([`A $${EXAMPLE_USD} sale`, `${usd(afterFee(market.calc, EXAMPLE_USD))} after the seller fee`]);
  }
  const short = market.name === 'Steam Community Market' ? 'Steam Market' : market.name;
  return layout({
    base,
    path: `/markets/${market.slug}`,
    title: `${short} fees, payout and trade hold (CS2)`,
    description: `${market.name}: seller fee${market.fee ? ` ${market.fee}` : ''}, payout and trade hold for CS2 skins. Last reviewed ${CHECKED}.`,
    crumbs: [MARKETS_CRUMB, { name: market.name, path: `/markets/${market.slug}` }],
    body: `${ASSETS}
<h1>${esc(market.name)} fees and payout</h1>
<p class="sub">Based on ${esc(market.name)}’s own pages, some of them old. Last reviewed ${CHECKED}.</p>
<section class="panel"><table class="facts"><tbody>${rows.map(([name, value]) => `<tr><th scope="row">${name}</th><td>${value}</td></tr>`).join('\n')}</tbody></table></section>
<section><h2>Sources</h2><p>${market.sources.map(([name, url]) => `<a href="${esc(url)}" rel="nofollow noopener" target="_blank">${esc(name)}</a>`).join(' · ')}</p></section>
<section><h2>Compare</h2><p><a href="/tools/fee-calculator">Fee calculator</a> · <a href="/markets">All marketplaces</a></p></section>
${TRACK}`,
  });
}

export function feeCalculatorPage(base) {
  const rows = MARKETS.filter((m) => m.calc)
    .map((market) => ({ market, cents: afterFee(market.calc, EXAMPLE_USD) }))
    .sort((a, b) => b.cents - a.cents);
  const percent = (rate) => `${Math.round(rate * 1000) / 10}%`;
  const left = MARKETS.filter((m) => !m.calc).map((m) => `<a href="/markets/${m.slug}">${esc(m.name)}</a>`);
  return layout({
    base,
    path: '/tools/fee-calculator',
    title: 'CS2 fee calculator: what you get when you sell a skin',
    description: `Enter a sale price and see what you get after the seller fee on ${rows.length} CS2 marketplaces, Steam included.`,
    crumbs: [MARKETS_CRUMB, { name: 'Fee calculator', path: '/tools/fee-calculator' }],
    body: `${ASSETS}
<script src="/skin-pages/fees.js" defer></script>
<h1>CS2 fee calculator</h1>
<p class="sub">What you get after the seller fee.</p>
<form class="fees" id="fees" hidden>
<label>Sale price (USD)<input type="number" name="price" min="0" step="any" inputmode="decimal" value="${EXAMPLE_USD}"></label>
<label>You paid (optional)<input type="number" name="cost" min="0" step="any" inputmode="decimal"></label>
</form>
<section class="panel"><table class="calc">
<thead><tr><th scope="col">Marketplace</th><th scope="col">Fee</th><th scope="col">You get</th><th scope="col" class="profit" hidden>Profit</th></tr></thead>
<tbody>${rows.map(({ market: m, cents }) => `<tr data-rate="${m.calc.rate}"${m.calc.from ? ` data-high="${m.calc.high}" data-from="${m.calc.from}"` : ''}><th scope="row"><a href="/markets/${m.slug}">${esc(m.name)}</a>${m.calc.note ? `<small>${esc(m.calc.note)}</small>` : ''}</th><td class="fee">${percent(m.calc.rate)}</td><td><strong class="get">${usd(cents)}</strong></td><td class="profit" hidden></td></tr>`).join('\n')}</tbody>
</table></section>
<p class="note">Payout and minimum fees are not included. Last reviewed ${CHECKED}.</p>
<p class="note">Not listed, no fixed fee confirmed: ${left.join(', ')}.</p>
${TRACK}`,
  });
}
