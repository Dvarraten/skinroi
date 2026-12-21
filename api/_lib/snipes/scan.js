// Snipes scanner: takes the newest listings from each marketplace, prices
// them against YouPin / Buff163 / CSFloat and keeps the ones listed below
// what another market pays. It also adds "item deals": an item's lowest ask
// on YouPin or Buff163 when another market pays enough more for it.
//
// Two ways listings come in:
// - Server-fetched sources (DMarket): GET /api/snipes calls ensureFresh(),
//   which rescans when the last scan is older than SCAN_INTERVAL_MS.
// - Pushed sources (CSFloat): the browser extension fetches listings from
//   the user's own IP and POSTs them to POST /api/snipes → ingestListings().
// Both paths share one Redis lock so they never overwrite each other's deals.

import { getRedis } from '../redis.js';
import { fetchDmarketListings, loadDmarketRefs } from './dmarket.js';
import { loadCsmarketRefs, snipeMarketIds } from './csmarket.js';
import { getReferencePrices, referenceProvider } from './reference.js';
import { itemKey, needsPhase } from './normalize.js';
import {
  filterLiquid, hasBookData, isLiquidEnough, isThinMarket, liquidityScore, loadIlliquid, markIlliquid,
} from './liquidity.js';
import {
  csfloatRef, loadLowest, mergeFeedListings, needsRecheck, queueLookups, storeLookups, takeLookups,
} from './csfloat-lowest.js';

const DEALS_KEY = 'skinroi:snipes:deals';
const META_KEY = 'skinroi:snipes:meta';
const LOCK_KEY = 'skinroi:snipes:lock';

// Each scan reads and rewrites the whole deal list (several hundred KB), so
// this is the main lever on Redis bandwidth. DMarket is the only source the
// server fetches itself; CSFloat arrives from the extension every 5 min.
const SCAN_INTERVAL_MS = 90 * 1000;
// A deal stays up to 24 h (SNIPES_DEAL_TTL_HOURS) so the page never opens
// empty. Every round re-prices kept deals with the latest cached prices and
// drops the ones no longer under them, and a listing seen again is updated.
const dealTtlMs = () => (Number(process.env.SNIPES_DEAL_TTL_HOURS) > 0 ? Number(process.env.SNIPES_DEAL_TTL_HOURS) : 24) * 60 * 60 * 1000;
// Every write of the deal list costs its full size in Upstash bandwidth (the
// free plan's 10 GB/month ran out at 500), so keep it short.
const MAX_DEALS = 250;
// Server keeps anything at least this far under the best sell price
// (before fees; SNIPES_MIN_DISCOUNT_PCT, default 2). Fees, ROI and the exact
// liquidity bar are filtered in the browser.
const minDiscount = () => {
  const pct = Number(process.env.SNIPES_MIN_DISCOUNT_PCT);
  return (Number.isFinite(pct) && pct >= 0 && pct < 100 && process.env.SNIPES_MIN_DISCOUNT_PCT !== '' ? pct : 2) / 100;
};

// Sources the server fetches itself. After a 429 a source pauses for
// RATE_LIMIT_PAUSE_MS so we don't keep making it worse.
const SOURCES = {
  dmarket: fetchDmarketListings,
};
const RATE_LIMIT_PAUSE_MS = 15 * 60 * 1000;

// Markets an item can be sold on. CSFloat's price is the cheapest CSFloat
// listing of the same item (see csfloat-lowest.js); DMarket's is its lowest
// ask from DMarket's aggregated prices (dmarket.js). With a CSMarketAPI key,
// Skinport, Market.CSGO, Waxpeer and White.market are added (csmarket.js).
// The Steam Market price rides along on every deal (refs.steam) for the page
// to compare with and offer as a sell market, but never makes a deal by
// itself: Steam is almost always 20-40 % over the other markets, and its
// money can't be cashed out, so counting it would fill the 250-deal list
// with Steam-only "deals".
const BASE_SELL_MARKETS = ['youpin', 'buff163', 'csfloat', 'dmarket'];
const sellMarkets = () => [...BASE_SELL_MARKETS, ...snipeMarketIds()];
// Item deals link to a search on the market (same links BetterFloat uses).
const SEARCH_URLS = {
  youpin: (name) => `https://youpin898.com/market/csgo?gameId=730&search=${encodeURIComponent(name)}`,
  buff163: (name) => `https://buff.163.com/market/csgo#tab=selling&page_num=1&search=${encodeURIComponent(name)}`,
};

export function minPriceCents() {
  return parseInt(process.env.SNIPES_MIN_PRICE_CENTS || '200', 10);
}

// The last deal list this warm instance read or wrote, tagged with the
// meta.updatedAt it belongs to. Reading the small meta key first and reusing
// this when it matches saves re-downloading the whole list on most pushes.
let dealsCache = { updatedAt: null, deals: [] };

async function readDeals(redis) {
  const meta = (await redis.get(META_KEY)) || null;
  if (meta?.updatedAt && dealsCache.updatedAt === meta.updatedAt) {
    return { deals: dealsCache.deals, meta };
  }
  const raw = await redis.get(DEALS_KEY);
  const deals = Array.isArray(raw) ? raw : [];
  if (meta?.updatedAt) dealsCache = { updatedAt: meta.updatedAt, deals };
  return { deals, meta };
}

export async function loadSnipes() {
  return readDeals(getRedis());
}

// Meta only (small): the page polls with ?since=<meta.updatedAt> and the big
// deal list is only read when it changed since.
export async function loadSnipesMeta() {
  return (await getRedis().get(META_KEY)) || null;
}

// Rescans when the last scan is old. Returns true when it scanned (the deal
// list changed), false when the meta read showed it was still fresh.
export async function ensureFresh() {
  const redis = getRedis();
  const meta = await redis.get(META_KEY);
  if (meta?.lastScan && Date.now() - meta.lastScan < SCAN_INTERVAL_MS) return false;
  const gotLock = await redis.set(LOCK_KEY, Date.now(), { nx: true, ex: 25 });
  if (!gotLock) return false;
  try {
    await scan(redis);
  } finally {
    await redis.del(LOCK_KEY);
  }
  return true;
}

// Listings pushed by the extension. The answer also names items whose
// cheapest CSFloat listing the extension should look up next.
// When DMarket is due (last scan older than SCAN_INTERVAL_MS) it is fetched
// in the same round, so Snipes keeps scanning DMarket while nobody has the
// page open (the extension or the home worker pushes every few minutes),
// and the big deal list is still written only once.
export async function ingestListings(source, listings) {
  return withLock(async (redis, now) => {
    const meta = await redis.get(META_KEY);
    let all = listings;
    let serverSources = {};
    let metaPatch = {};
    if (!meta?.lastScan || now - meta.lastScan >= SCAN_INTERVAL_MS) {
      const fetched = await fetchServerSources(meta?.sources, now);
      all = [...listings, ...fetched.listings];
      serverSources = fetched.sources;
      metaPatch = { lastScan: now };
    }
    const { want, ...result } = await priceAndStore(redis, all, now, {
      ...serverSources,
      [source]: { ok: true, count: listings.length, lastRun: now, via: 'extension' },
    }, metaPatch, { fromFeed: true });
    return { ...result, csfloatLookups: await takeLookups(redis, now, want) };
  });
}

// Cheapest CSFloat listings the extension looked up: [{ name, rows }]. The
// listings that were waiting on those items are priced again.
export async function ingestCsfloatLowest(entries) {
  return withLock(async (redis, now) => {
    const { names, pending } = await storeLookups(redis, entries, now);
    // Nothing was waiting on these items: the deal list doesn't change, so
    // skip reading and rewriting it.
    if (!pending.length) return { stored: names.length, matched: 0 };
    const result = await priceAndStore(redis, pending, now, {});
    return { stored: names.length, matched: result.matched };
  });
}

// Pushes wait briefly for a running scan so the two don't race on the deals key.
async function withLock(fn) {
  const redis = getRedis();
  let gotLock = false;
  for (let i = 0; i < 8 && !gotLock; i++) {
    gotLock = await redis.set(LOCK_KEY, Date.now(), { nx: true, ex: 25 });
    if (!gotLock) await new Promise((r) => setTimeout(r, 1000));
  }
  if (!gotLock) throw Object.assign(new Error('scan in progress, try again'), { expose: true });
  try {
    return await fn(redis, Date.now());
  } finally {
    await redis.del(LOCK_KEY);
  }
}

// Fetches the sources the server reads itself (DMarket), skipping paused
// ones. Returns their listings and status per source.
async function fetchServerSources(prevSources = {}, now = Date.now()) {
  const sources = {};
  const due = [];
  for (const name of Object.keys(SOURCES)) {
    const prev = prevSources?.[name] || {};
    if (prev.pausedUntil && now < prev.pausedUntil) sources[name] = prev;
    else due.push(name);
  }

  const results = await Promise.allSettled(
    due.map((n) => SOURCES[n]({ minPriceCents: minPriceCents() })),
  );
  const listings = [];
  results.forEach((r, i) => {
    const name = due[i];
    if (r.status === 'fulfilled') {
      sources[name] = { ok: true, count: r.value.length, lastRun: now };
      listings.push(...r.value);
    } else {
      const error = r.reason?.message || String(r.reason);
      const pausedUntil = r.reason?.status === 429 ? now + RATE_LIMIT_PAUSE_MS : null;
      sources[name] = { ok: false, error, lastRun: now, pausedUntil };
      console.warn(`[snipes] ${name} failed:`, error);
    }
  });
  return { listings, sources };
}

async function scan(redis) {
  const now = Date.now();
  const { listings, sources } = await fetchServerSources((await redis.get(META_KEY))?.sources, now);
  await priceAndStore(redis, listings, now, sources, { lastScan: now }, { fromFeed: true });
}

// Prices listings, merges the ones under reference into the deal list and
// updates meta. sourcePatch replaces those sources' status; others are kept.
// fromFeed: the listings are fresh from a market feed (not re-priced ones
// waiting on a CSFloat lookup), so CSFloat ones can lower the known cheapest.
async function priceAndStore(redis, listings, now, sourcePatch, metaPatch = {}, { fromFeed = false } = {}) {
  // Dopplers without a known phase can't be priced safely — drop them. Items
  // that rarely sell are dropped too, before they cost a SteamDT batch slot
  // or a CSFloat lookup (see liquidity.js).
  const { kept: liquid, skipped } = filterLiquid(listings);
  const phased = liquid.filter((l) => !needsPhase(l.name) || l.phase);
  // Items that scored under the bar in the last 24 h cost nothing more.
  const illiquid = await loadIlliquid(redis, [...new Set(phased.map((l) => itemKey(l.name, l.phase)))]);
  const priceable = phased.filter((l) => !illiquid.has(itemKey(l.name, l.phase)));
  if (phased.length > priceable.length) skipped.illiquid24h = phased.length - priceable.length;
  const wanted = priceable.map((l) => ({ name: l.name, phase: l.phase, key: itemKey(l.name, l.phase) }));

  const { deals: previous, meta: prevMeta } = await readDeals(redis);
  const ttl = dealTtlMs();
  const byId = new Map(
    (Array.isArray(previous) ? previous : [])
      .filter((d) => now - d.seenAt < ttl)
      .map((d) => [d.id, d]),
  );
  // Kept deals' items are priced again too, from the caches (and refreshed
  // when their entry is old and the source's gate is free).
  const keptWanted = [...byId.values()].map((d) => ({ name: d.name, phase: d.phase || null, key: itemKey(d.name, d.phase) }));
  const allWanted = [...new Map([...wanted, ...keptWanted].map((w) => [w.key, w])).values()];

  let refError = null;
  let refs = new Map();
  if (allWanted.length) {
    try {
      refs = await getReferencePrices(redis, allWanted);
      refError = refs.warning || null;
    } catch (e) {
      refError = e.message;
      console.warn('[snipes] reference prices failed:', e.message);
    }
  }

  // DMarket's lowest ask per item, as one more market to sell on.
  const dmNames = [...new Set(allWanted.filter((w) => !needsPhase(w.name)).map((w) => w.name))];
  const dm = await loadDmarketRefs(redis, dmNames).catch((e) => ({ refs: new Map(), warning: `DMarket prices: ${e.message}` }));
  if (dm.warning && !refError) refError = dm.warning;

  // More markets from CSMarketAPI. It costs credits per item, so only the
  // items whose cheapest listing here is closest to what they sell for are
  // looked up (csmarket.js caps the number per round and per day).
  const csmItems = new Map();
  for (const l of priceable) {
    if (needsPhase(l.name) || !(l.priceUsd > 0)) continue;
    const key = itemKey(l.name, l.phase);
    const base = { ...refs.get(key), dmarket: dmarketRef(dm.refs.get(l.name), refs.get(key) || {}) };
    const priority = bestSellPrice(base) / l.priceUsd;
    if (!(priority >= (csmItems.get(l.name) || 0))) continue;
    csmItems.set(l.name, priority);
  }
  for (const w of keptWanted) if (!needsPhase(w.name) && !csmItems.has(w.name)) csmItems.set(w.name, 0);
  const csm = await loadCsmarketRefs(redis, [...csmItems].map(([name, priority]) => ({ name, priority })))
    .catch((e) => ({ refs: new Map(), warning: `CSMarketAPI: ${e.message}` }));
  if (csm.warning && !refError) refError = csm.warning;


  // Cheapest CSFloat listings for the items in this batch, plus the items of
  // kept deals so their CSFloat price stays current.
  const keys = new Set(wanted.map((w) => w.key));
  for (const d of byId.values()) keys.add(itemKey(d.name, d.phase));
  const lowest = await loadLowest(redis, [...keys]);
  if (fromFeed) await mergeFeedListings(redis, lowest, priceable);

  const fresh = [];
  const items = new Map();
  const lookups = new Map();
  const newlyIlliquid = new Map();
  for (const l of priceable) {
    const key = itemKey(l.name, l.phase);
    const base = { youpin: null, buff163: null, ...refs.get(key) };
    base.dmarket = needsPhase(l.name) ? null : dmarketRef(dm.refs.get(l.name), base);
    base.steam = needsPhase(l.name) ? null : steamRef(l, lowest.get(key), base.steam, now);
    if (!needsPhase(l.name)) Object.assign(base, csm.refs.get(l.name) || {});
    // Only very liquid items are kept (liquidity.js). CSFloat's sales and
    // Steam volume come from the cached lookup, else from the feed listing.
    const csfloatStats = {
      sales: lowest.get(key)?.sales ?? l.marketInfo?.quantity ?? null,
      steamVolume: lowest.get(key)?.steamVolume ?? l.marketInfo?.steamVolume ?? null,
    };
    const stats = { ...base, csfloat: csfloatStats };
    if (!isLiquidEnough(stats)) {
      skipped.liquidity = (skipped.liquidity || 0) + 1;
      if (hasBookData(stats)) newlyIlliquid.set(key, liquidityScore(stats));
      continue;
    }
    if (!items.has(key)) {
      items.set(key, { name: l.name, refs: { ...base, csfloat: withStats(csfloatRef(lowest.get(key)), csfloatStats) }, image: l.image });
    }
    // Looked up when CSFloat's cheapest is unknown, or over an hour old and
    // this item is in play again (it may have sold); the result is kept 24 h.
    const stale = !lowest.has(key) || needsRecheck(lowest.get(key), now);
    if (stale && !needsPhase(l.name) && !isThinMarket(base)) addLookup(lookups, key, l, base);
    const ref = { ...base, csfloat: withStats(csfloatRef(lowest.get(key), l.market === 'csfloat' ? l.listingId : null), csfloatStats) };
    // A deal needs a market that is both liquid and has a price to sell at.
    // One waiting on its CSFloat lookup is priced again when that answers.
    if (!isLiquidEnough(ref)) continue;
    const best = bestSellPrice(ref);
    if (!best || l.priceUsd > best * (1 - minDiscount())) continue;
    fresh.push({ ...l, refs: ref, seenAt: now });
  }
  await markIlliquid(redis, newlyIlliquid);
  const { deals: found, checkedIds } = itemDeals(items, now);
  fresh.push(...found);
  // Only items that could sell above what they cost are worth a lookup.
  const candidates = [...lookups.values()].map(lookupCandidate).filter((c) => c.priority > 1 + minDiscount());
  const want = await queueLookups(redis, candidates, now);

  // Kept deals get the latest price of every market (an older one stays when
  // a source has nothing new), and go when they are no longer a deal.
  for (const [id, d] of byId) {
    const r = repriceKept(d, {
      ref: refs.get(itemKey(d.name, d.phase)),
      dm: dm.refs,
      csm: csm.refs,
      lowest: lowest.get(itemKey(d.name, d.phase)),
    });
    if (r) byId.set(id, r);
    else byId.delete(id);
  }
  // An item deal re-checked this round that no longer qualifies is gone, and
  // so is any kept deal that isn't liquid enough (e.g. from before the bar).
  for (const id of checkedIds) byId.delete(id);
  for (const [id, d] of byId) if (!isLiquidEnough(d.refs)) byId.delete(id);
  // Merge with earlier finds: keep first-seen time, refresh price/ref data.
  for (const d of fresh) {
    const old = byId.get(d.id);
    byId.set(d.id, old ? { ...d, seenAt: old.seenAt } : d);
  }
  const deals = [...byId.values()]
    .sort((a, b) => b.seenAt - a.seenAt)
    .slice(0, MAX_DEALS)
    .map(slimDeal);

  const meta = {
    ...(prevMeta || {}),
    ...metaPatch,
    sources: { ...keptSources(prevMeta?.sources), ...sourcePatch },
    refProvider: referenceProvider(),
    refError,
    // Lets GET /api/snipes?since= skip re-reading an unchanged deal list.
    updatedAt: now,
    // Listings dropped as illiquid in the latest feed batch, per reason
    // (souvenir, wear, non-skin, container, volume, liquidity).
    ...(fromFeed ? { skipped } : {}),
  };
  await redis.mset({ [DEALS_KEY]: deals, [META_KEY]: meta });
  dealsCache = { updatedAt: now, deals };
  return { checked: listings.length, priced: priceable.length, matched: fresh.length, want };
}

// A kept deal with the newest prices: { ...deal } or null once it no longer
// sells at least minDiscount() over its price. Item deals follow their
// market's current lowest ask.
function repriceKept(d, { ref, dm, csm, lowest }) {
  const refs = { ...d.refs };
  const phased = needsPhase(d.name);
  if (ref?.youpin) refs.youpin = ref.youpin;
  if (ref?.buff163) refs.buff163 = ref.buff163;
  if (!phased) {
    if (dm.get(d.name)) refs.dmarket = dmarketRef(dm.get(d.name), refs);
    for (const [m, r] of Object.entries(csm.get(d.name) || {})) if (r) refs[m] = r;
  }
  refs.csfloat = withStats(csfloatRef(lowest, d.market === 'csfloat' ? d.listingId : null), d.refs?.csfloat);
  if (d.itemLevel) {
    const ask = refs[d.market]?.askUsd;
    if (!ask || ask > bestSellPrice(refs, d.market) * (1 - minDiscount())) return null;
    return { ...d, priceUsd: ask, refs };
  }
  const best = bestSellPrice(refs);
  if (!best || d.priceUsd > best * (1 - minDiscount())) return null;
  return { ...d, refs };
}

// Null fields in the per-market refs (avg7dUsd, bidUsd, change7d, ...) are
// dropped before storing; the page reads them with ?? / && so missing = null.
function slimDeal(d) {
  if (!d.refs) return d;
  const refs = {};
  for (const [m, r] of Object.entries(d.refs)) {
    refs[m] = r ? Object.fromEntries(Object.entries(r).filter(([, v]) => v != null)) : null;
  }
  return { ...d, refs };
}

// Keeps CSFloat's sales and Steam volume on the CSFloat ref (the liquidity
// score needs Steam volume) even while the item has no CSFloat price yet;
// a ref without priceUsd is never used as a sell price.
function withStats(ref, stats) {
  const sales = ref?.sales ?? stats?.sales ?? null;
  const steamVolume = ref?.steamVolume ?? stats?.steamVolume ?? null;
  if (ref) return { ...ref, sales, steamVolume };
  return sales == null && steamVolume == null ? null : { sales, steamVolume };
}

// DMarket's aggregated prices are read as dollars. If they come back a
// hundred times what YouPin / Buff163 ask, they were cents.
export function dmarketRef(ref, base) {
  if (!ref) return null;
  const other = base.youpin?.askUsd || base.buff163?.askUsd;
  if (!other || ref.askUsd < other * 20) return ref;
  const c = (v) => (v == null ? v : Math.round(v) / 100);
  return { ...ref, priceUsd: c(ref.priceUsd), askUsd: c(ref.askUsd), bidUsd: c(ref.bidUsd) };
}

// The Steam Community Market price: CSFloat's copy of it (from this feed
// listing, else the item's cached CSFloat lookup), else SteamDT's. Steam has
// no Doppler phases, so the caller skips phased items.
export function steamRef(listing, lowest, steamDt, now) {
  const fromFeed = listing?.marketInfo?.steamPriceUsd;
  const price = fromFeed || lowest?.steamPriceUsd;
  const volume = listing?.marketInfo?.steamVolume ?? lowest?.steamVolume ?? null;
  if (!(price > 0)) return steamDt ? { ...steamDt, volume: steamDt.volume ?? volume } : null;
  const usd = Math.round(price * 100) / 100;
  return { priceUsd: usd, askUsd: usd, volume, updatedAt: fromFeed ? now : lowest?.at ?? now };
}

function bestSellPrice(refs, except) {
  return Math.max(0, ...sellMarkets().filter((m) => m !== except).map((m) => refs[m]?.priceUsd || 0));
}

// Collects, per item with no known CSFloat price, its cheapest listings and
// CSFloat's appraisal (from CSFloat's own feed) to rank the lookup.
function addLookup(lookups, key, listing, base) {
  const c = lookups.get(key) || { name: listing.name, appraisal: 0, base, listings: [] };
  if (listing.market === 'csfloat' && listing.csfloatValueUsd) {
    c.appraisal = Math.max(c.appraisal, listing.csfloatValueUsd);
  }
  c.listings.push(listing);
  lookups.set(key, c);
}

// Items most likely to sell well above what they can be bought for go first:
// CSFloat's appraisal over the cheapest buy price, or, without an appraisal,
// a slightly discounted YouPin / Buff163 price instead.
function lookupCandidate({ name, appraisal, base, listings }) {
  const asks = [...listings.map((l) => l.priceUsd), base.youpin?.askUsd, base.buff163?.askUsd].filter((p) => p > 0);
  const cheapest = Math.min(...asks);
  const value = appraisal || 0.9 * bestSellPrice(base);
  return { name, priority: value / cheapest, listings };
}

// YouPin, Buff163 and the CSMarketAPI markets have no listing feed here, so
// buying there means paying the item's lowest ask. One deal per item and
// market when another market pays enough more. Dopplers are skipped: SteamDT
// doesn't split phases.
function itemDeals(items, now) {
  const deals = [];
  const checkedIds = [];
  for (const { name, refs, image } of items.values()) {
    if (needsPhase(name) || !isLiquidEnough(refs)) continue;
    for (const market of ['youpin', 'buff163', ...snipeMarketIds()]) {
      const ask = refs[market]?.askUsd;
      const url = SEARCH_URLS[market]?.(name) || refs[market]?.url;
      if (!ask || !url) continue;
      const id = `${market}:${name}`;
      checkedIds.push(id);
      if (ask > bestSellPrice(refs, market) * (1 - minDiscount())) continue;
      deals.push({
        id,
        market,
        listingId: null,
        name,
        phase: null,
        priceUsd: ask,
        float: null,
        paintSeed: null,
        stickers: [],
        stickerValueUsd: 0,
        tradeLocked: false,
        image,
        url,
        listedAt: null,
        marketInfo: {},
        itemLevel: true,
        refs,
        seenAt: now,
      });
    }
  }
  return { deals, checkedIds };
}

// Drop stale status for sources the server no longer fetches itself (e.g. an
// old CSFloat rate-limit entry from before the extension took over).
function keptSources(sources = {}) {
  return Object.fromEntries(
    Object.entries(sources).filter(([name, v]) => name in SOURCES || v?.via === 'extension'),
  );
}
