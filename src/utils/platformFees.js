// Seller fees: the cut a marketplace takes when an item SELLS there. Buying
// is fee-free on all of these, so fees only apply to sales.
//
// Checked 2026-11-30 (sources in the PR that last changed them):
//   Buff163    1.5%  cut from 2.5% in April 2026 (BUFF fee-cut notice, buff.163.com/news/87397)
//   CSFloat    2%    flat per sale (csgoskins.gg, steamdb.com/markets/csfloat, Jul 2026)
//   YouPin     1%    (steamdb.com/markets/youpin, verified Jul 2026)
//   CS.MONEY   5%    Market mode, 3% when listed above $1000 (cs.money FAQ)
//   DMarket    2%    usual CS2 rate; low-price / illiquid items can be up to 10% (DMarket fee guide)
//   Skins.com  0%    (csgoskins.gg)
//   SkinSwap   0%    instant sell: the price you get is already what you receive
//   Steam      15%   of what the buyer pays (5% Steam + 10% CS2), so the seller
//                    gets price / 1.15, a 13.04% cut. Steam funds can't be cashed out.
//   Skinport   8%    6% on public listings from $1000 (skinport.com/faq/sales-fee and
//                    /blog/lower-fees-for-everybody, Dec 2026). The 2% for private sales is not modelled
//   Market.CSGO 5%   (csmarketcap.com fee comparison, 2026)
//   Waxpeer    6%    (csdb.gg; other guides say 2-3%, so set your own in Settings)
//   White.market 5%  (csdb.gg)
//   Buff.market 1%   default picked by the owner (2026-12-22); not Buff163
//   LIS-SKINS  1%    default picked by the owner (2026-12-22)
//   CS.Deals   2%    (csdb.gg fee tracker, steamanalyst.com, Dec 2026)
//   SkinBaron  15%   2% from EUR 999 up (csdb.gg fee tracker, pricempire.com, Dec 2026)
// Compare markets (CSMarketAPI) shows more markets; those without a fee here
// show no after-fee price unless the user sets one in Settings.
// Withdrawal / cash-out fees are separate and not counted here.
const FEES = {
  buff163: 0.015,
  csfloat: 0.02,
  youpin: 0.01,
  csmoney: 0.05,
  dmarket: 0.02,
  skins: 0,
  skinswap: 0,
  steam: 1 - 1 / 1.15,
  tradeit: 0,
  skinport: 0.08,
  marketcsgo: 0.05,
  waxpeer: 0.06,
  whitemarket: 0.05,
  buffmarket: 0.01,
  lisskins: 0.01,
  csdeals: 0.02,
  skinbaron: 0.15,
  facebook: 0,
};

// The user's own fees from Settings (fractions, { youpin: 0.005 }). Set by
// useSettingsState on every render, so it always matches the saved settings.
let overrides = {};
export const setFeeOverrides = (pctByPlatform) => {
  const next = {};
  for (const [k, v] of Object.entries(pctByPlatform || {})) {
    const n = parseFloat(v);
    if (Number.isFinite(n) && n >= 0 && n <= 100) next[k] = n / 100;
  }
  overrides = next;
};

// Whether we know this market's seller fee (built in or set in Settings).
// Compare markets only works out an after-fee price for these.
export const hasKnownFee = (platform) => platform in FEES || overrides[platform] != null;

// The standard fee, ignoring the user's own (Settings shows it as a hint).
export const defaultPlatformFee = (platform) => FEES[platform] ?? 0;

// Markets with a lower fee on expensive items: above `over` USD, or at `from` USD
// and above, it is `fee`.
// SkinBaron's limit is EUR 999, here as a round USD amount a bit above it.
const HIGH_TIERS = {
  csmoney: { over: 1000, fee: 0.03 },
  skinbaron: { over: 1200, fee: 0.02 },
  skinport: { from: 1000, fee: 0.06 },
};

// Returns the decimal fee fraction for a sale on `platform` (0.02 = 2%).
// Pass customFee (0–100 percentage) to override for the "other" platform,
// and salePrice (USD) where a platform's fee depends on the price.
export const getPlatformFee = (platform, customFee, salePrice) => {
  if (platform === 'other') {
    return customFee != null ? parseFloat(customFee) / 100 || 0 : 0;
  }
  if (overrides[platform] != null) return overrides[platform];
  const tier = HIGH_TIERS[platform];
  const price = Number(salePrice);
  if (tier && (price > tier.over || price >= tier.from)) return tier.fee;
  return FEES[platform] ?? 0;
};

// "2%", "1.5%", "0%": the fee as shown next to a platform when selling.
export const formatPlatformFee = (platform) => {
  const pct = Math.round(getPlatformFee(platform) * 1000) / 10;
  return `${pct}%`;
};
