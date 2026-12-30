// /markets and /markets/{market}: facts from
// markets-data.js, no prices, so they cost no price read.
import { MARKETS } from './markets-data.js';
import { TRACK, esc, layout, usd } from './render.js';

const EXAMPLE_USD = 100;
const ASSETS = '<link rel="stylesheet" href="/skin-pages/markets.css?v=3">';
const unknown = '<span class="none">Not confirmed</span>';
// The app's logos (src/assets/platforms), or the first letter where there is none.
const NO_LOGO = ['tradeit'];
const logo = (m) => (NO_LOGO.includes(m.slug) ? `<span class="brand" aria-hidden="true">${m.name[0]}</span>` : `<img class="brand" src="/skin-pages/markets/${m.slug}.${m.slug === 'steam' ? 'svg' : 'webp'}" alt="" width="28" height="28">`);
const domain = (m) => (m.domain === m.name.toLowerCase() ? '' : m.domain);
const text = (value) => (value ? esc(value) : unknown);
const MARKETS_CRUMB = { name: 'Marketplaces', path: '/markets' };

// What a sale at `price` USD leaves, in cents.
export const afterFee = ({ rate, high, from }, price) => Math.round(price * 100 * (1 - (from && price >= from ? high : rate)));
// The worst case of a fee that is a range.
const afterMaxFee = (calc, price) => (calc.max ? afterFee({ rate: calc.max }, price) : afterFee(calc, price));

export function marketsPage(base) {
  return layout({
    base,
    path: '/markets',
    title: 'CS2 skin marketplaces: seller fees and payouts',
    description: `Seller fee, payout and trade hold for ${MARKETS.length} CS2 (CS:GO) skin marketplaces, based on each site's own pages.`,
    crumbs: [MARKETS_CRUMB],
    body: `${ASSETS}
<h1>CS2 skin marketplaces</h1>
<p class="sub">Seller fees and payouts to buy and sell CS2 (CS:GO) skins.</p>
<section class="panel"><table class="markets">
<thead><tr><th scope="col">Marketplace</th><th scope="col">Seller fee</th><th scope="col">Payout</th></tr></thead>
<tbody>${MARKETS.map((m) => `<tr><th scope="row"><a class="market" href="/markets/${m.slug}">${logo(m)}<span><b>${esc(m.name)}</b>${domain(m) ? `<small>${esc(domain(m))}</small>` : ''}</span></a></th><td><strong>${text(m.fee)}</strong></td><td>${text(m.payout)}</td></tr>`).join('\n')}</tbody>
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
    const most = usd(afterFee(market.calc, EXAMPLE_USD));
    const amount = market.calc.max ? `${usd(afterMaxFee(market.calc, EXAMPLE_USD))} to ${most}` : most;
    rows.push([`A $${EXAMPLE_USD} sale`, `${amount} after the seller fee`]);
  }
  const short = market.name === 'Steam Community Market' ? 'Steam Market' : market.name;
  return layout({
    base,
    path: `/markets/${market.slug}`,
    title: `${short} fees, payout and trade hold (CS2)`,
    description: `${market.name}: seller fee${market.fee ? ` ${market.fee}` : ''}, payout and trade hold for CS2 skins.`,
    crumbs: [MARKETS_CRUMB, { name: market.name, path: `/markets/${market.slug}` }],
    body: `${ASSETS}
<h1 class="branded">${logo(market)}<span>${esc(market.name)} fees and payout</span></h1>
<p class="sub">From ${esc(market.name)}’s own pages, which may be out of date.</p>
<section class="panel"><table class="facts"><tbody>${rows.map(([name, value]) => `<tr><th scope="row">${name}</th><td>${value}</td></tr>`).join('\n')}</tbody></table></section>
<section><h2>Sources</h2><p>${market.sources.map(([name, url, date]) => `<a href="${esc(url)}" rel="nofollow noopener" target="_blank">${esc(name)}</a> (${date || 'undated'})`).join(' · ')}</p></section>
<p class="actions"><a class="button" href="/markets">All marketplaces</a></p>
${TRACK}`,
  });
}
