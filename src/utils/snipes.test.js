import {
  CSMARKET_MARKETS, DEFAULT_SNIPE_FILTERS, evaluateDeal, liquidityParts, liquidityScore, migrateFilters, passesFilters, selectSnipes,
} from "./snipes";

const NOW = 1_800_000_000_000;

const ref = (over = {}) => ({
  priceUsd: 100, askUsd: 100, bidUsd: 96, count: 300, liquidity: 9,
  change7d: 1, updatedAt: NOW, ...over,
});

const deal = (over = {}) => ({
  id: "csfloat:1", market: "csfloat", name: "AK-47 | Redline (Field-Tested)",
  phase: null, priceUsd: 80, stickers: [], tradeLocked: false, seenAt: NOW,
  refs: { youpin: ref(), buff163: ref({ priceUsd: 90 }) }, ...over,
});

const f = (over = {}) => ({ ...DEFAULT_SNIPE_FILTERS, ...over });
const passes = (d, filters = f()) => passesFilters(evaluateDeal(d, filters), filters, { now: NOW });

test("prefers YouPin and nets out the sell fee", () => {
  const e = evaluateDeal(deal(), f());
  expect(e.refMarket).toBe("youpin");
  // 100 * (1 - 1%) - 80 = 19
  expect(e.profitUsd).toBeCloseTo(19);
  expect(e.roi).toBeCloseTo(19 / 80);
});

test("falls back to Buff163 when YouPin has no price", () => {
  const e = evaluateDeal(deal({ refs: { youpin: null, buff163: ref({ priceUsd: 90 }) } }), f());
  expect(e.refMarket).toBe("buff163");
  expect(e.profitUsd).toBeCloseTo(90 * 0.985 - 80);
});

// Busy market: 500+ listings (33), 96% gap (33), 60 Steam sales/day = 1800 in 30 days (28).
const busy = (over = {}) => deal({
  refs: {
    youpin: ref({ count: 300, bidUsd: 96, askUsd: 100 }),
    buff163: ref({ priceUsd: 90, count: 250 }),
    csfloat: { steamVolume: 60 },
    ...over,
  },
});

test("hides illiquid items", () => {
  expect(passes(busy())).toBe(true);
  expect(passes(busy({ youpin: ref({ count: 3 }), buff163: null }), f({ minLiquidity: 75 }))).toBe(false);
});

test("liquidity score follows Pricempire's steps", () => {
  expect(liquidityScore(busy().refs)).toBe(94);
  // Pricempire's own example: AK-47 Redline, 850 listings, 92.5% gap, 2800 sold in 30 days.
  expect(liquidityScore({ youpin: ref({ count: 850, bidUsd: 92.5, askUsd: 100 }), csfloat: { steamVolume: 2800 / 30 } })).toBe(100);
  // Thin item: everything on the lowest step.
  expect(liquidityScore({ youpin: ref({ count: 2, bidUsd: 50, askUsd: 100 }), csfloat: { steamVolume: 0 } })).toBe(24);
  // Missing parts get the lowest step, never re-weighted up.
  expect(liquidityScore({ youpin: ref({ count: 600, bidUsd: null }) })).toBe(33 + 8 + 8);
  expect(liquidityScore({ csfloat: { priceUsd: 100 } })).toBe(null);
});

test("Buff override counts a tight gap as volume when Steam can't tell", () => {
  // Over Steam's $2000 cap: Steam says 0 sold, gap 91% -> 28 instead of 8.
  const glove = { buff163: ref({ priceUsd: 2500, askUsd: 2500, bidUsd: 2275, count: 28 }), csfloat: { steamVolume: 0 } };
  expect(liquidityParts(glove)).toMatchObject({ override: true, points: { listings: 8, gap: 33, volume: 28 } });
  // Gap under 85%: no override (Pricempire's Souvenir Dragon Lore example).
  const lore = { buff163: ref({ priceUsd: 5000, askUsd: 5000, bidUsd: 3250, count: 2 }), csfloat: { steamVolume: 0 } };
  expect(liquidityParts(lore)).toMatchObject({ override: false, score: 8 + 12 + 8 });
  // Cheap item with known low Steam volume: Steam's number stands.
  expect(liquidityParts({ youpin: ref({ bidUsd: 95, askUsd: 100 }), csfloat: { steamVolume: 1 } }).override).toBe(false);
  // Unknown Steam volume: the gap stands in for it.
  expect(liquidityParts({ youpin: ref({ count: 300, bidUsd: 95, askUsd: 100 }) }).points.volume).toBe(28);
});

test("hides unknown liquidity unless asked not to", () => {
  const none = deal({ refs: { youpin: ref({ count: null, bidUsd: null }) } });
  expect(passes(none)).toBe(false);
  expect(passes(none, f({ hideUnknownLiquidity: false }))).toBe(true);
});

test("sells where it pays most", () => {
  const d = busy({ csfloat: { priceUsd: 120, steamVolume: 60 } });
  expect(evaluateDeal(d, f()).refMarket).toBe("youpin");
  const both = evaluateDeal(d, f({ sellMarkets: ["youpin", "csfloat"] }));
  expect(both.refMarket).toBe("csfloat");
  expect(both.profitUsd).toBeCloseTo(120 * 0.98 - 80);
  expect(both.liquidity.score).toBe(94);
});

test("a YouPin lowest ask is never sold back on YouPin", () => {
  const d = { ...busy(), id: "youpin:x", market: "youpin", itemLevel: true };
  expect(evaluateDeal(d, f()).refMarket).toBe("buff163");
  expect(passes(d)).toBe(true); // every buy market is on by default
  expect(passes(d, f({ buyMarkets: ["csfloat"] }))).toBe(false);
});

test("old saved filters keep their buy markets and lose the old liquidity fields", () => {
  const m = migrateFilters({ markets: ["dmarket"], reference: "youpin", minListings: 20, minBidAsk: 85, minLiquidity: 0, minRoi: 8 });
  const reset = { minRoi: 2, minProfit: 0, minLiquidity: 40, maxAgeMin: 1440 };
  expect(m).toEqual({ buyMarkets: ["dmarket", ...CSMARKET_MARKETS], ...reset, version: DEFAULT_SNIPE_FILTERS.version });
  expect(migrateFilters(null)).toBe(null);
});

test("older filters get the new defaults and lose the extra buy cost", () => {
  expect(migrateFilters({ version: 4, minLiquidity: 75, minRoi: 8, minProfit: 1, maxAgeMin: 30, buyFee: 10, hideSouvenir: false }))
    .toEqual({ version: DEFAULT_SNIPE_FILTERS.version, buyMarkets: DEFAULT_SNIPE_FILTERS.buyMarkets, minRoi: 2, minProfit: 0, minLiquidity: 40, maxAgeMin: 1440, hideSouvenir: false });
});

test("version 5 filters keep their choices and get the new buy markets", () => {
  expect(migrateFilters({ version: 5, buyMarkets: ["csfloat"], sellMarkets: ["youpin"], minRoi: 8 }))
    .toEqual({ version: DEFAULT_SNIPE_FILTERS.version, buyMarkets: ["csfloat", ...CSMARKET_MARKETS], sellMarkets: ["youpin"], minRoi: 8 });
});

test("hides volatile, stale, old and unprofitable deals", () => {
  expect(passes(deal({ refs: { youpin: ref({ change7d: -30 }) } }))).toBe(false);
  expect(passes(deal({ refs: { youpin: ref({ updatedAt: NOW - 5 * 3600_000 }) } }))).toBe(false);
  expect(passes(deal({ seenAt: NOW - 60 * 60_000 }), f({ maxAgeMin: 30 }))).toBe(false);
  expect(passes(deal({ priceUsd: 98 }))).toBe(false);
});

test("market, search and type filters", () => {
  expect(passes(deal(), f({ buyMarkets: ["dmarket"] }))).toBe(false);
  expect(passes(deal(), f({ search: "ak redline" }))).toBe(true);
  expect(passes(deal(), f({ search: "awp" }))).toBe(false);
  expect(passes(deal({ name: "Souvenir AWP | Dragon Lore (Factory New)" }))).toBe(false);
  expect(passes(deal({ name: "StatTrak™ AK-47 | Redline (Field-Tested)" }), f({ hideStatTrak: true }))).toBe(false);
});

test("sorts by ROI by default", () => {
  const list = selectSnipes(
    [deal({ id: "a", priceUsd: 90 }), deal({ id: "b", priceUsd: 70 })],
    f(),
    { now: NOW },
  );
  expect(list.map((d) => d.id)).toEqual(["b", "a"]);
});

test("Steam is off by default and nets out its 15% fee when picked", () => {
  const d = deal({ refs: { youpin: ref(), steam: { priceUsd: 130, updatedAt: NOW } } });
  expect(evaluateDeal(d, f()).refMarket).toBe("youpin");
  const e = evaluateDeal(d, f({ sellMarkets: ["youpin", "steam"] }));
  expect(e.refMarket).toBe("steam");
  // 130 / 1.15 - 80 ≈ 33.04
  expect(e.profitUsd).toBeCloseTo(130 / 1.15 - 80);
});

test("version 6 filters keep their choices and get only the markets added since", () => {
  const m = migrateFilters({ version: 6, buyMarkets: ["csfloat"], sellMarkets: ["youpin"], maxRefAgeMin: 60 });
  expect(m.buyMarkets).toContain("skinvault");
  expect(m.buyMarkets).toContain("csmoney");
  expect(m.buyMarkets).not.toContain("skinport");
  expect(m.sellMarkets).toEqual(["youpin"]);
  expect(m.maxRefAgeMin).toBe(240);
});

test("version 7 filters keep their markets and the 2 h price age becomes 4 h", () => {
  const saved = { version: 7, buyMarkets: ["csfloat"], sellMarkets: ["youpin"], maxRefAgeMin: 120 };
  expect(migrateFilters(saved)).toEqual({ ...saved, maxRefAgeMin: 240, version: 8 });
  expect(migrateFilters({ ...saved, maxRefAgeMin: 30 }).maxRefAgeMin).toBe(30);
});

test("sells where the price is new enough when the best one is too old", () => {
  const d = deal({ refs: { youpin: ref({ priceUsd: 130, updatedAt: NOW - 5 * 3600_000 }), buff163: ref({ priceUsd: 120 }) } });
  expect(selectSnipes([d], f(), { now: NOW })[0].refMarket).toBe("buff163");
});

test("a lowest ask found days ago shows while it is still being read", () => {
  const d = deal({ itemLevel: true, seenAt: NOW - 50 * 3600_000, readAt: NOW - 3600_000 });
  expect(passes(d)).toBe(true);
  expect(passes({ ...d, readAt: undefined })).toBe(false);
});
