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
import { itemPath } from './item-index.js';
import { TRACK, esc, layout, marketNames, pageHead, rowsOf, cheapest, usd } from './render.js';
import { SKINS, WEARS, marketName } from './skins.js';

// The Armory Pass in Steam's US store; the game files give its 40 credits.
const PASS_USD = 15.99;
const PASS_CREDITS = 40;
const ODDS_STEP = 5;
// No average when less than this share of all chances has a price, or less than
// TIER_ENOUGH of one rarity's: the rare items carry much of the value.
const ENOUGH = 0.9;
const TIER_ENOUGH = 0.5;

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

// { average, median, net, partial, from: [cents per item], chance: [per item] }.
// When too little of the reward has a price, partial is true and average and net
// are a minimum (what has no listing counts as $0), with no median. All three
// are null when nothing has a price. net is not rounded, so it can be compared
// with the price of a credit.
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
  const mean = (key) => outcomes.reduce((sum, o) => sum + o.p * o[key], 0);
  const covered = outcomes.reduce((sum, o) => sum + o.p, 0);
  if (covered < ENOUGH || [...tiers.values()].some((t) => t.priced < t.all * TIER_ENOUGH)) {
    if (!outcomes.length) return { average: null, median: null, net: null, partial: false, from, chance };
    return { average: Math.floor(mean('cents')), median: null, net: mean('net'), partial: true, from, chance };
  }
  // What has no price counts as the rest of its own rarity, not of the reward.
  for (const o of outcomes) o.p *= tiers.get(o.tier).all / tiers.get(o.tier).priced;
  let seen = 0;
  const median = [...outcomes].sort((a, b) => a.cents - b.cents).find((o) => (seen += o.p) >= 0.5 - 1e-9).cents;
  return { average: Math.round(mean('cents')), median, net: mean('net'), partial: false, from, chance };
}

// The picture beside a reward: its most expensive item right now, the rarest
// one when none has a price.
function face(reward, from) {
  const worth = (i) => from[i] || 0;
  return reward.pool.map((item, i) => [item, i]).sort(([a, i], [b, j]) => worth(j) - worth(i) || b.tier - a.tier)[0][0];
}
const picture = (item, size, width, height) => (item.image ? `<img src="https://community.akamai.steamstatic.com/economy/image/${item.image}/${size}" alt="${esc(item.name)}" width="${width}" height="${height}" loading="lazy">` : '');

const percent = (p) => `${p >= 0.1 ? Math.round(p * 100) : Number((p * 100).toPrecision(2))}%`;
const money = (cents, partial) => (cents == null ? '<span class="none">Too few prices</span>' : `${partial ? '<span class="none">min.</span> ' : ''}${usd(cents)}`);
const title = (reward) => reward.title.replace(/^The /, '');

function itemTile(item, from, chance, tier) {
  const skin = skinByName.get(item.name);
  const [head, ...rest] = item.name.split(' | ');
  const path = skin ? `/skins/${skin.slug}` : itemPath(item.name);
  const tag = path ? 'a' : 'div';
  return `<${tag} class="tile"${path ? ` href="${path}"` : ''}><span class="pic">${picture(item, '256fx192f', 256, 192)}</span><i style="background:${RARITY_COLORS[tier] || 'transparent'}"></i><span class="name">${rest.length ? `<small>${esc(head)}</small>${esc(rest.join(' | '))}` : esc(head)}</span><span class="from">${from ? `from ${usd(from)}` : '<span class="none">No listing</span>'}<small>${percent(chance)} chance</small></span></${tag}>`;
}

export function armoryPage(prices, base) {
  const creditCents = (PASS_USD / PASS_CREDITS) * 100;
  const rows = ARMORY.map((reward) => {
    const value = rewardValue(reward, prices);
    return { reward, value, perCredit: value.net == null ? null : value.net / reward.credits };
  });
  // Full figures first: where a minimum belongs among them isn't known.
  const rank = (r) => (r.perCredit == null ? 2 : r.value.partial ? 1 : 0);
  rows.sort((a, b) => rank(a) - rank(b) || (b.perCredit ?? 0) - (a.perCredit ?? 0));
  // A minimum may be worth more than it shows, so only full figures compete.
  const full = rows.filter((r) => rank(r) === 0);
  const best = full.length > 1 ? full[0] : null;
  const table = `<section class="panel"><h2>Value per Armory credit</h2><div class="scroll"><table class="armory">
<thead><tr><th scope="col">Reward</th><th scope="col">Per credit</th><th scope="col">Credits</th><th scope="col">Average</th><th scope="col">Typical</th></tr></thead>
<tbody>${rows.map(({ reward, value, perCredit }) => `<tr><th scope="row"><a class="reward" href="#${reward.slug}"><span class="pic">${picture(face(reward, value.from), '192fx144f', 64, 48)}</span><span><b>${esc(title(reward))}</b><small>${KIND[reward.kind]}${value.from.some((c) => !c) ? ` · ${value.from.filter(Boolean).length}/${reward.pool.length} for sale` : ''}</small></span></a></th><td data-label="Per credit"><strong>${money(perCredit == null ? null : (value.partial ? Math.floor : Math.round)(perCredit), value.partial)}</strong></td><td data-label="Credits">${reward.credits}</td><td data-label="Average">${money(value.average, value.partial)}</td><td data-label="Typical">${value.partial ? '<span class="none">–</span>' : money(value.median)}</td></tr>`).join('\n')}</tbody>
</table></div></section>`;

  const sections = rows.map(({ reward, value }) => `<section id="${reward.slug}"><h2>${esc(title(reward))}</h2>
<p class="sub">${reward.credits} ${reward.credits === 1 ? 'credit' : 'credits'} · ${reward.kind === 'case' ? 'unopened case' : `${reward.pool.length} possible items`}${value.net == null ? '' : ` · ${value.partial ? 'min. ' : ''}${usd((value.partial ? Math.floor : Math.round)(value.net / reward.credits))} per credit`}</p>
<div class="tiles" data-rows="1">${reward.pool.map((item, i) => [item, i]).sort(([a, i], [b, j]) => b.tier - a.tier || (value.from[j] || 0) - (value.from[i] || 0))
    .map(([item, i]) => itemTile(item, value.from[i], value.chance[i], reward.kind === 'case' ? null : item.tier)).join('\n')}</div></section>`).join('\n');

  return layout({
    base,
    path: '/armory',
    title: 'CS2 Armory: Rewards, Credit Costs and Value per Star',
    description: `All ${ARMORY.length} CS2 Armory rewards, their credit (star) cost and value per credit.`,
    crumbs: [{ name: 'Armory', path: '/armory' }],
    body: `${pageHead({
      title: 'CS2 Armory',
      kind: 'Rewards and value per credit (star)<span>·</span><a href="#method">How it is estimated</a>',
      prices,
      figures: [
        [`Best${full.length === rows.length ? '' : ' with enough listings'}`, best && esc(title(best.reward)), best && `#${best.reward.slug}`],
        ['Worth per credit', best && usd(Math.round(best.perCredit))],
        ['A credit costs', `about ${usd(Math.round(creditCents))}`],
      ],
      more: `<p class="note"><strong>${esc(ARMORY_HEADING)}.</strong> ${Date.now() >= Date.parse(ARMORY_STALE_FROM) ? 'This list is probably out of date.' : esc(ARMORY_NOTICE)}${prices && !best ? ' Not enough listings to compare right now.' : ''}</p>`,
    })}
${table}
${sections}
<section id="method"><h2>How it is estimated</h2>
<p>Lowest listings on ${marketNames(prices)}, after seller fees. Typical is the median. “min.” counts items or wears with no listing as $0, and is listed after the full figures.</p>
<p>Valve publishes no Armory odds we know of. We assume each rarity is ${ODDS_STEP} times rarer than the one below, and even floats.</p>
<p>Game data read <time datetime="${ARMORY_READ}">${new Date(ARMORY_READ).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' })}</time>. A $${PASS_USD} pass gives ${PASS_CREDITS} credits.</p></section>
${TRACK}`,
  });
}
