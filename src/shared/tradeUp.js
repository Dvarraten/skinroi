// Trade up contracts: which skins can go in, what can come out, how likely each
// is and which float it gets. Used by the public calculator, both on the server
// and in the browser (scripts/copy-pattern-lib.js), so nothing here may need either.
//
// The rules, and where they come from (checked 2026-12-29):
//  - Ten skins of one rarity give one of the next, five Covert give a knife or
//    gloves. StatTrak™ can't be mixed with others. Souvenir counts as a normal
//    skin, also among the five Covert. From "recipes" in the game's items_game.txt.
//  - Every skin that goes in is one ticket for its collection. The collection's
//    skins of the next rarity share those tickets equally.
//  - The float: each skin's place in its own float range (0 to 1), averaged, and
//    put into the range of the skin that comes out. Valve has never published it;
//    players measured it after the update of 22 October 2025. Before that the raw
//    floats were averaged, and old guides still say so.
//  - Not known: how a contract picks between knives, and between Doppler phases.
//    Here every knife finish is equally likely, and a Doppler is worth its
//    cheapest phase.

export const WEAR_NAMES = ['Factory New', 'Minimal Wear', 'Field-Tested', 'Well-Worn', 'Battle-Scarred'];
const WEAR_ENDS = [0.07, 0.15, 0.38, 0.45, 1];
const WEAR_STARTS = [0, ...WEAR_ENDS.slice(0, -1)];
export const COVERT = 5;
export const RARE = 7;

// A skin's highest float belongs to its last wear, also where the next one would start.
export function wearOf(float, skin) {
  if (skin && float >= skin.max) return wearsOf(skin).at(-1).wear;
  const i = WEAR_ENDS.findIndex((end) => float < end);
  return i < 0 ? WEAR_ENDS.length - 1 : i;
}
export const contractSize = (tier) => (tier === COVERT ? 5 : 10);

// The wears a skin can have, best first: [{ wear, from, to }].
export function wearsOf(skin) {
  if (skin.min == null) return [];
  return WEAR_ENDS.map((end, wear) => ({ wear, from: Math.max(WEAR_STARTS[wear], skin.min), to: Math.min(end, skin.max) }))
    .filter(({ from, to }) => to > from);
}

// `data` is what the server sends (api/_lib/trade-up/data.js):
//   skins: [[slug, name, tier, min, max, normal, statTrak, souvenir], …]
//     each kind: 0 (doesn't exist) or [price, after fees, …] in cents, a pair per
//     wear (one pair for knives without wear), 0 where nothing is for sale
//   sets:  [[collection, case, [[skin, tickets], …], index in pools], …]
//   pools: [[skin, …], …]
export function openCatalog(data) {
  const skins = data.skins.map(([slug, name, tier, min, max, normal, statTrak, souvenir]) => ({
    slug, name, tier, min, max, set: null, prices: { normal, statTrak, souvenir },
  }));
  const pools = data.pools.map((pool) => pool.map((i) => ({ skin: skins[i], tickets: 1 })));
  const sets = data.sets.map(([name, crate, rows, pool]) => {
    const set = { name, crate, items: rows.map(([i, tickets]) => ({ skin: skins[i], tickets })), rare: pool == null ? [] : pools[pool] };
    for (const { skin } of set.items) skin.set = set;
    return set;
  });
  return { skins, sets, bySlug: new Map(skins.map((s) => [s.slug, s])) };
}

// What a skin can turn into: [{ skin, tickets }]. Empty when it can't be used.
export function resultsOf(skin, statTrak = false) {
  if (!skin.set || skin.tier > COVERT || (statTrak && !skin.prices.statTrak)) return [];
  const next = skin.tier === COVERT ? skin.set.rare : skin.set.items.filter((r) => r.skin.tier === skin.tier + 1);
  // Gloves have no StatTrak™, so StatTrak™ skins from glove cases lead nowhere.
  return statTrak ? next.filter((r) => r.skin.prices.statTrak) : next;
}

// { price, net } in cents; null where nothing is for sale.
export function priceOf(skin, kind, float) {
  const row = skin.prices[kind];
  const at = skin.min == null ? 0 : wearOf(float, skin) * 2;
  return row && row[at] ? { price: row[at], net: row[at + 1] } : { price: null, net: null };
}

// Why an input can't be used as it is, or null.
export function inputProblem(input, tier, statTrak) {
  const { skin, float, count } = input;
  if (skin.tier !== tier) return 'rarity';
  if (!resultsOf(skin, statTrak).length) return 'no-result';
  if (statTrak && input.souvenir) return 'mixed';
  if (!Number.isFinite(float) || float < skin.min || float > skin.max) return 'float';
  if (!Number.isInteger(count) || count < 1) return 'count';
  return null;
}

// inputs: [{ skin, float, count, souvenir, price }], price in cents when the
// visitor typed their own. Null when the inputs don't make a whole contract.
export function evaluate(inputs, statTrak = false) {
  if (!inputs.length) return null;
  const { tier } = inputs[0].skin;
  const size = contractSize(tier);
  if (inputs.some((i) => inputProblem(i, tier, statTrak)) || inputs.reduce((n, i) => n + i.count, 0) !== size) return null;

  // The average place in the float range: 0 is as good as the skins can be, 1 as worn.
  const average = inputs.reduce((sum, i) => sum + i.count * ((i.float - i.skin.min) / (i.skin.max - i.skin.min)), 0) / size;

  const paid = inputs.map((i) => i.price ?? priceOf(i.skin, inputKind(i, statTrak), i.float).price);
  const cost = paid.some((p) => p == null) ? null : paid.reduce((sum, p, n) => sum + p * inputs[n].count, 0);

  const chances = new Map();
  for (const { skin, count } of inputs) {
    const results = resultsOf(skin, statTrak);
    const all = results.reduce((n, r) => n + r.tickets, 0);
    for (const r of results) chances.set(r.skin, (chances.get(r.skin) || 0) + (count / size) * (r.tickets / all));
  }
  const outcomes = [...chances].map(([skin, chance]) => {
    const float = skin.min == null ? null : skin.min + average * (skin.max - skin.min);
    return { skin, chance, float, wear: float == null ? null : wearOf(float, skin), ...priceOf(skin, statTrak ? 'statTrak' : 'normal', float) };
  });

  const total = (pick) => outcomes.reduce((sum, o) => sum + o.chance * pick(o), 0);
  return {
    tier,
    size,
    average,
    cost,
    outcomes,
    // An outcome nobody sells counts as $0: with `unpriced` over 0 these are minimums.
    unpriced: total((o) => (o.price == null ? 1 : 0)),
    value: total((o) => o.price ?? 0),
    net: total((o) => o.net ?? 0),
  };
}
export const inputKind = (input, statTrak) => (statTrak ? 'statTrak' : input.souvenir ? 'souvenir' : 'normal');

// How likely the skin is worth more than the contract cost, after fees or before.
export const aheadChance = ({ outcomes, cost }, afterFees = true) => (cost == null ? null
  : outcomes.reduce((sum, o) => sum + ((afterFees ? o.net : o.price) > cost ? o.chance : 0), 0));

// The average place in the float range the inputs must stay under for the skin
// to come out in this wear, or null when it can't. 1 or more: always.
export function averageFor(skin, wear) {
  const range = wearsOf(skin).find((w) => w.wear === wear);
  return range ? (range.to - skin.min) / (skin.max - skin.min) : null;
}

// ── The address of a contract ───────────────────────────────────────────────
//
// It goes after the # in the address, so a shared contract is no new page for
// the server, the CDN or Google:
//   #st=1&i=ak-47-redline,0.2123,9;awp-asiimov,0.3,1,s,12050
// slug, float, count, then "s" for Souvenir and a price of one's own in cents.

export function contractToHash(inputs, statTrak) {
  if (!inputs.length) return '';
  const rows = inputs.map((i) => {
    const row = [i.skin.slug, i.float, i.count, i.souvenir ? 's' : '', i.price ?? ''];
    while (row.at(-1) === '') row.pop();
    return row.join(',');
  });
  return `#${statTrak ? 'st=1&' : ''}i=${rows.join(';')}`;
}

// Reads such an address. What it can't use is left out, since anyone can type one.
export function contractFromHash(hash, catalog) {
  let params;
  try {
    params = new URLSearchParams(String(hash).replace(/^#/, ''));
  } catch {
    return { inputs: [], statTrak: false };
  }
  const statTrak = params.get('st') === '1';
  const inputs = [];
  let left = 10;
  for (const row of (params.get('i') || '').split(';').slice(0, 10)) {
    const [slug, float, count, souvenir, price] = row.split(',');
    const skin = catalog.bySlug.get(slug);
    if (!skin) continue;
    const input = {
      skin,
      float: float ? Number(float) : NaN,
      count: Number(count),
      souvenir: souvenir === 's' && !statTrak && Boolean(skin.prices.souvenir),
      price: /^\d{1,9}$/.test(price || '') ? Number(price) : null,
    };
    left = Math.min(left, contractSize(skin.tier));
    const used = inputs.reduce((n, i) => n + i.count, 0);
    if (inputProblem(input, inputs[0]?.skin.tier ?? skin.tier, statTrak) || used + input.count > left) continue;
    inputs.push(input);
  }
  return { inputs, statTrak };
}
