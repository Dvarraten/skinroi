// CSFloat as a sell market in Snipes: the cheapest CSFloat listing of the same
// item, not CSFloat's appraisal. It comes from CSMarketAPI (csmarket.js). The
// extension used to look items up on CSFloat, but those calls took room from
// the owner's CSFloat Watch, so nothing asks CSFloat for prices here any more.
//
// CSFloat's newest-listings feed (from the extension) still adds two things,
// kept 24 h per item:
//   - a listing cheaper than CSMarketAPI's price and seen after it is the
//     cheapest from then on;
//   - sales, Steam volume and Steam price, which the liquidity score needs for
//     listings from other markets too.

import { itemKey } from './normalize.js';

const TTL_S = 24 * 60 * 60;
const KEEP_LISTINGS = 3;
// The numbers are written again when they are this old, not on every feed.
const STATS_FRESH_MS = 6 * 60 * 60 * 1000;

const lowestKey = (key) => `skinroi:snipes:csfl:${key}`;

// Map(itemKey → { listings: [{ id, priceUsd, seenAt }] cheapest first, sales, steamVolume, steamPriceUsd, at })
export async function loadFeedInfo(redis, keys) {
  const out = new Map();
  if (!keys.length) return out;
  const rows = await redis.mget(...keys.map(lowestKey));
  keys.forEach((k, i) => rows[i] && out.set(k, rows[i]));
  return out;
}

// price: CSMarketAPI's CSFloat ref (or null: then there is no price, since a
// single listing from the feed doesn't say what the cheapest is).
// info: the item's entry from loadFeedInfo. excludeId: the listing being
// priced, which would otherwise be compared with itself.
export function csfloatRef(price, info, excludeId = null) {
  if (!price) return null;
  const under = (info?.listings || []).find((l) => l.id !== excludeId && l.seenAt > price.updatedAt && l.priceUsd < price.askUsd);
  const ref = { ...price, sales: info?.sales ?? null, steamVolume: info?.steamVolume ?? null };
  return under ? { ...ref, priceUsd: under.priceUsd, askUsd: under.priceUsd, updatedAt: under.seenAt } : ref;
}

// Takes over what CSFloat's newest listings say. priceOf(name) → CSMarketAPI's
// CSFloat ref. Only changed or old entries are written.
export async function mergeFeed(redis, infos, listings, priceOf, now) {
  const changed = new Map();
  for (const l of listings) {
    if (l.market !== 'csfloat') continue;
    const key = itemKey(l.name, l.phase);
    const entry = infos.get(key);
    const ask = priceOf(l)?.askUsd;
    const known = entry?.listings || [];
    const undercuts = ask > 0 && l.priceUsd < ask && !known.some((x) => x.id === l.listingId) &&
      (known.length < KEEP_LISTINGS || l.priceUsd < known.at(-1).priceUsd);
    if (!undercuts && entry && now - entry.at < STATS_FRESH_MS) continue;
    const next = {
      listings: undercuts
        ? [...known, { id: l.listingId, priceUsd: l.priceUsd, seenAt: now }].sort((a, b) => a.priceUsd - b.priceUsd).slice(0, KEEP_LISTINGS)
        : known,
      sales: l.marketInfo?.quantity ?? entry?.sales ?? null,
      steamVolume: l.marketInfo?.steamVolume ?? entry?.steamVolume ?? null,
      steamPriceUsd: l.marketInfo?.steamPriceUsd ?? entry?.steamPriceUsd ?? null,
      at: now,
    };
    infos.set(key, next);
    changed.set(key, next);
  }
  if (!changed.size) return;
  const pipe = redis.pipeline();
  for (const [key, entry] of changed) pipe.set(lowestKey(key), entry, { ex: TTL_S });
  await pipe.exec();
}
