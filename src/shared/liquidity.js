// How easily an item sells, 0–100, counted the way Pricempire's Liquidity
// Score Guide describes it, so the Snipes "Min liquidity" bar means the same
// as Ludvig's Pricempire search. Shared by the Snipes page (src/utils/snipes.js,
// the filter and the score shown) and the server prefilter
// (api/_lib/snipes/liquidity.js, which drops items under 75 before storing
// them), so both always agree.
// Plain JS with no imports: it runs both in the CRA bundle and in Node.
//
// One score per item (not per market), three parts of about a third each:
// - Listings (33): YouPin + Buff163 listings together.
//   500+ 33, 200–499 25, 100–199 18, 50–99 12, fewer 8.
// - Buy/sell gap (33): best buy order / lowest ask on YouPin or Buff163.
//   90 %+ 33, 80–89 % 25, 70–79 % 18, 60–69 % 12, lower 8.
// - Steam volume (34): Steam Community Market sales in 30 days.
//   2400+ 34, 1600–2399 28, 800–1599 20, 200–799 12, fewer 8.
//   We only get Steam's daily volume (CSFloat's feed), so 30 days = daily × 30.
//   Buff override: Steam can't sell items over $2000 and we don't always know
//   the volume, so then a buy/sell gap of 90 %+ counts as 28 and 85–89 % as 20
//   (Pricempire: "Buff override for high-tier items", only from 85 %).
// A part with no data gets the lowest step, like Pricempire, so missing data
// never lifts an item. null when nothing at all is known.

const STEAM_PRICE_CAP_USD = 2000;

const LISTING_STEPS = [[500, 33], [200, 25], [100, 18], [50, 12]];
const GAP_STEPS = [[0.9, 33], [0.8, 25], [0.7, 18], [0.6, 12]];
const VOLUME_STEPS = [[2400, 34], [1600, 28], [800, 20], [200, 12]];
const OVERRIDE_STEPS = [[0.9, 28], [0.85, 20]];
const FLOOR = 8;

const step = (value, steps, floor = FLOOR) => {
  if (value == null) return floor;
  for (const [min, points] of steps) if (value >= min) return points;
  return floor;
};

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

// The raw inputs and the points for each part. refs: { youpin, buff163, csfloat }.
export function liquidityParts(refs) {
  const books = [refs?.youpin, refs?.buff163].filter(Boolean);

  const counts = books.map((r) => num(r.count)).filter((c) => c != null);
  const listings = counts.length ? counts.reduce((a, b) => a + b, 0) : null;

  const gaps = books
    .filter((r) => num(r.bidUsd) && num(r.askUsd))
    .map((r) => r.bidUsd / r.askUsd);
  const gap = gaps.length ? Math.max(...gaps) : null;

  const daily = num(refs?.csfloat?.steamVolume);
  const steam30d = daily != null ? Math.round(daily * 30) : null;

  const prices = [refs?.youpin, refs?.buff163, refs?.csfloat].map((r) => num(r?.priceUsd)).filter((p) => p != null);
  const overSteamCap = prices.length > 0 && Math.max(...prices) >= STEAM_PRICE_CAP_USD;

  if (listings == null && gap == null && steam30d == null) return null;

  let volumePoints = step(steam30d, VOLUME_STEPS);
  let override = false;
  if (steam30d == null || overSteamCap) {
    const overridePoints = step(gap, OVERRIDE_STEPS, 0);
    if (overridePoints > volumePoints) {
      volumePoints = overridePoints;
      override = true;
    }
  }

  const points = {
    listings: step(listings, LISTING_STEPS),
    gap: step(gap, GAP_STEPS),
    volume: volumePoints,
  };
  return {
    score: points.listings + points.gap + points.volume,
    points,
    listings,
    gap,
    steam30d,
    override,
  };
}

// The 0–100 score, or null when nothing is known about the item.
export function liquidityScore(refs) {
  return liquidityParts(refs)?.score ?? null;
}
