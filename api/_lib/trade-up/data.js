// What the trade up calculator works on: every skin of a collection and every
// knife and pair of gloves, with today's lowest price per wear. The shape is
// described at openCatalog in src/shared/tradeUp.js.
import { getPlatformFee } from '../../../src/utils/platformFees.js';
import { cheapest, rowsOf } from '../skin-pages/render.js';
import { WEARS, marketName, skinBySlug } from '../skin-pages/skins.js';
import { RARE_POOLS, SETS } from './sets.js';

const NOTHING = [0, 0];

// [price, after fees] of the lowest listing, in cents. The fee is that
// market's own: the same price is what one could sell for there.
function pricePair(prices, name) {
  const best = cheapest(rowsOf(prices, name));
  if (!best) return NOTHING;
  return [best.cents, Math.round(best.cents * (1 - getPlatformFee(best.market, undefined, best.cents / 100)))];
}

function priceRow(skin, variant, prices) {
  const version = skin.variants.find((v) => v.variant === variant);
  if (!version) return 0;
  if (skin.minFloat == null) return pricePair(prices, marketName(skin.name, variant, null));
  return WEARS.flatMap((wear) => (version.wears.includes(wear) ? pricePair(prices, marketName(skin.name, variant, wear)) : NOTHING));
}

export function tradeUpData(prices) {
  const index = new Map();
  const skins = [];
  const at = (slug) => {
    if (!index.has(slug)) {
      const skin = skinBySlug(slug);
      if (!skin) throw new Error(`${slug} is not in the catalogue: run npm run items:update`);
      index.set(slug, skins.length);
      skins.push([slug, skin.title, skin.tier, skin.minFloat, skin.maxFloat,
        ...['Normal', 'StatTrak™', 'Souvenir'].map((variant) => priceRow(skin, variant, prices))]);
    }
    return index.get(slug);
  };
  return {
    at: prices ? Math.min(...Object.values(prices.at)) : null,
    skins,
    sets: SETS.map(([name, crate, rows, pool]) => [name, crate, rows.map((r) => (Array.isArray(r) ? [at(r[0]), r[1]] : [at(r), 1])), pool]),
    pools: RARE_POOLS.map((pool) => pool.map(at)),
  };
}

// Skin pictures by slug: { slug: Steam image name }.
export function tradeUpImages() {
  const slugs = new Set([...SETS.flatMap(([, , rows]) => rows.map((r) => (Array.isArray(r) ? r[0] : r))), ...RARE_POOLS.flat()]);
  return Object.fromEntries([...slugs].map((slug) => [slug, skinBySlug(slug).image]));
}
