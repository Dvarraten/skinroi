// The public Armory page (/armory): what each reward costs, what it can give,
// and what that is worth per credit. The rewards are in armory-data.js, the
// prices are the ones the skin pages show.
//
// The value is an estimate with two assumptions, both said on the page: Valve
// publishes no Armory odds, so each rarity is taken to be five times rarer than
// the one below (its published ratio for cases), and a skin's float is taken to
// be equally likely anywhere in its range.
import { getPlatformFee } from '../../../src/utils/platformFees.js';
import { WEAR_BANDS } from '../../../src/shared/skinFacts.js';
import { RARITY_COLORS } from '../../../src/themes/themes.js';
import { ARMORY, ARMORY_HEADING, ARMORY_NOTICE, ARMORY_READ, ARMORY_STALE_FROM } from './armory-data.js';
import { TRACK, esc, layout, readAt, rowsOf, cheapest, usd } from './render.js';
import { SKINS, WEARS, marketName } from './skins.js';

// The Armory Pass in Steam's US store; the game files give its 40 credits.
const PASS_USD = 15.99;
const PASS_CREDITS = 40;
const ODDS_STEP = 5;
// No average when less than this share of all chances has a price, or less than
// TIER_ENOUGH of one rarity's: the rare items carry much of the value.
const ENOUGH = 0.9;
const TIER_ENOUGH = 0.5;
// A difference smaller than this against the price of a credit is no difference.
const SAME = 0.05;

const KIND = { collection: 'Skin collection', charms: 'Charms', stickers: 'Stickers', case: 'Case' };
const skinByName = new Map(SKINS.map((s) => [s.name, s]));

// How likely each rarity is, then each item of it.
function chances(pool) {
  const tiers = [...new Set(pool.map((i) => i.tier))].sort((a, b) => a - b);
  const weight = (tier) => ODDS_STEP ** -tiers.indexOf(tier);
  const total = tiers.reduce((sum, t) => sum + weight(t), 0);
  return pool.map((item) => weight(item.tier) / total / pool.filter((i) => i.tier === item.tier).length);
}

const offer = (prices, name) => {
  const best = cheapest(rowsOf(prices, name));
  return best && { cents: best.cents, net: best.cents * (1 - getPlatformFee(best.market, undefined, best.cents / 100)) };
};

// The versions one redeem can give of an item, as [chance within it, price].
function versions(item, prices) {
  const skin = skinByName.get(item.name);
  if (!skin) return [[1, offer(prices, item.name)]];
  const { minFloat: min, maxFloat: max } = skin;
  return WEARS.map((wear, i) => {
    const share = (Math.min(max, WEAR_BANDS[i].to) - Math.max(min, WEAR_BANDS[i].from)) / (max - min);
    return [share, share > 0 ? offer(prices, marketName(skin.name, 'Normal', wear)) : null];
  }).filter(([share]) => share > 0);
}

// { average, median, net, from: [cents per item], chance: [per item] }; the
// first three are null when too little of the reward has a price. net is not
// rounded, so it can be compared with the price of a credit.
export function rewardValue(reward, prices) {
  const chance = chances(reward.pool);
  const outcomes = [];
  const tiers = new Map(); // rarity -> { all, priced } chances
  const from = reward.pool.map((item, i) => {
    const all = versions(item, prices);
    const tier = tiers.get(item.tier) || { all: 0, priced: 0 };
    tiers.set(item.tier, tier);
    tier.all += chance[i];
    for (const [share, price] of all) {
      if (!price) continue;
      outcomes.push({ p: chance[i] * share, tier: item.tier, ...price });
      tier.priced += chance[i] * share;
    }
    const listed = all.filter(([, price]) => price).map(([, price]) => price.cents);
    return listed.length ? Math.min(...listed) : null;
  });
  const covered = outcomes.reduce((sum, o) => sum + o.p, 0);
  if (covered < ENOUGH || [...tiers.values()].some((t) => t.priced < t.all * TIER_ENOUGH)) {
    return { average: null, median: null, net: null, from, chance };
  }
  // What has no price counts as the rest of its own rarity, not of the reward.
  for (const o of outcomes) o.p *= tiers.get(o.tier).all / tiers.get(o.tier).priced;
  const mean = (key) => outcomes.reduce((sum, o) => sum + o.p * o[key], 0);
  let seen = 0;
  const median = [...outcomes].sort((a, b) => a.cents - b.cents).find((o) => (seen += o.p) >= 0.5 - 1e-9).cents;
  return { average: Math.round(mean('cents')), median, net: mean('net'), from, chance };
}

const percent = (p) => `${p >= 0.1 ? Math.round(p * 100) : Number((p * 100).toPrecision(2))}%`;
const money = (cents) => (cents == null ? '<span class="none">Too few prices</span>' : usd(cents));
const title = (reward) => reward.title.replace(/^The /, '');

function itemTile(item, from, chance, tier) {
  const skin = skinByName.get(item.name);
  const [head, ...rest] = item.name.split(' | ');
  const tag = skin ? 'a' : 'div';
  return `<${tag} class="tile"${skin ? ` href="/skins/${skin.slug}"` : ''}><span class="pic">${item.image ? `<img src="https://community.akamai.steamstatic.com/economy/image/${item.image}/256fx192f" alt="${esc(item.name)}" width="256" height="192" loading="lazy">` : ''}</span><i style="background:${RARITY_COLORS[tier] || 'transparent'}"></i><span class="name">${rest.length ? `<small>${esc(head)}</small>${esc(rest.join(' | '))}` : esc(head)}</span><span class="from">${from ? `from ${usd(from)}` : 'No listing'}<small>${percent(chance)} chance</small></span></${tag}>`;
}

export function armoryPage(prices, base) {
  const creditCents = (PASS_USD / PASS_CREDITS) * 100;
  const rows = ARMORY.map((reward) => {
    const value = rewardValue(reward, prices);
    return { reward, value, perCredit: value.net == null ? null : value.net / reward.credits };
  }).sort((a, b) => (b.perCredit ?? -1) - (a.perCredit ?? -1));
  const priced = rows.filter((r) => r.perCredit != null).length;
  const best = priced > 1 ? rows[0] : null;
  const ratio = best ? best.perCredit / creditCents : 0;
  const verdict = Math.abs(ratio - 1) <= SAME ? 'about the same as' : ratio > 1 ? 'more than' : 'less than';

  const answer = best
    ? `${priced === rows.length ? 'Right now the best average return is' : `Of the ${priced} rewards with enough listings, the best average return is`} <strong><a href="#${best.reward.slug}">${esc(title(best.reward))}</a></strong>: about ${usd(Math.round(best.perCredit))} per credit after seller fees. A credit from a ${usd(PASS_USD * 100)} Armory Pass costs about ${usd(Math.round(creditCents))}, so on average that is ${verdict} you pay for it. These are estimates from asking prices and <a href="#method">assumed odds</a>.`
    : prices ? 'There are not enough listings to compare the rewards right now.' : 'The prices could not be loaded just now. Try again in a few minutes.';

  const table = `<section class="panel"><h2>Value per Armory credit</h2><div class="scroll"><table class="armory">
<thead><tr><th scope="col">Reward</th><th scope="col">Per credit</th><th scope="col">Credits</th><th scope="col">Average item</th><th scope="col">Typical item</th></tr></thead>
<tbody>${rows.map(({ reward, value, perCredit }) => `<tr><th scope="row"><a href="#${reward.slug}">${esc(title(reward))}</a><small>${KIND[reward.kind]}</small></th><td><strong>${money(perCredit == null ? null : Math.round(perCredit))}</strong></td><td>${reward.credits}</td><td>${money(value.average)}</td><td>${money(value.median)}</td></tr>`).join('\n')}</tbody>
</table></div></section>`;

  const sections = rows.map(({ reward, value }) => `<section id="${reward.slug}"><h2>${esc(title(reward))}</h2>
<p class="sub">${reward.credits} ${reward.credits === 1 ? 'credit' : 'credits'} for ${reward.kind === 'case' ? 'one unopened case' : `one random item of ${reward.pool.length}`}.</p>
<div class="tiles">${reward.pool.map((item, i) => [item, i]).sort(([a, i], [b, j]) => b.tier - a.tier || (value.from[j] || 0) - (value.from[i] || 0))
    .map(([item, i]) => itemTile(item, value.from[i], value.chance[i], reward.kind === 'case' ? null : item.tier)).join('\n')}</div></section>`).join('\n');

  return layout({
    base,
    path: '/armory',
    title: 'CS2 Armory: Rewards, Credit Costs and Value per Star',
    description: `All ${ARMORY.length} CS2 Armory rewards with their cost in credits (stars), every item they can give and what each is worth on average.`,
    crumbs: [{ name: 'Armory', path: '/armory' }],
    body: `<h1>CS2 Armory<small>Rewards, credit costs and value per credit (star)</small></h1>
<p class="sub">${answer}</p>
<section class="panel notice"><h2>${esc(ARMORY_HEADING)}</h2><p>${Date.now() >= Date.parse(ARMORY_STALE_FROM) ? '<strong>Valve has probably changed the Armory since this list was read.</strong> ' : ''}${esc(ARMORY_NOTICE)} Items you already own stay yours and can still be traded.</p></section>
${table}
${prices ? `<p class="note">Lowest listings, read ${readAt(prices)}.</p>` : ''}
${sections}
<section id="method"><h2>How the value is worked out</h2>
<p>Price is the lowest listing on Skinport or White.market. "Average item" weighs every item by its chance, "Typical item" is the middle outcome (half of all redeems give less), and "Per credit" is the average after the market's seller fee, divided by the credits.</p>
<p>Valve has not published odds for the Armory that we know of. We assume each rarity is ${ODDS_STEP} times rarer than the one below, as with cases, and that a skin's float is equally likely anywhere in its range. Rare items often have only a few listings, so one of them can move an average a lot. Treat the figures as estimates, not a promise of what you will get or sell for.</p>
<p>Rewards, costs and contents were read from the game's files on <time datetime="${ARMORY_READ}">${new Date(ARMORY_READ).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' })}</time>. One Armory Pass gives up to ${PASS_CREDITS} credits.</p></section>
${TRACK}`,
  });
}
