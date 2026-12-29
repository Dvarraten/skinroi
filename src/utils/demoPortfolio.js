// Example portfolio for demo mode (logged-out visitors trying the app).
// Built fresh on every call with dates relative to today so the charts and
// "Recent sales" always look current. Demo items only ever live in React
// state: useItems never saves them to localStorage or /api/items.
import { getPlatformFee } from './platformFees';
import { demoImage } from './demoImages';
import { valueSeries } from './portfolioValue';

const DAY = 24 * 60 * 60 * 1000;

// [name, buy USD, buy platform, days ago bought, float, sale USD, sell platform, days ago sold, paint seed]
const ACTIVE = [
  ['★ Karambit | Doppler (Factory New)', 812.4, 'buff163', 4, 0.0123],
  ['AWP | Asiimov (Field-Tested)', 104.9, 'csfloat', 9, 0.2861],
  ['M4A1-S | Printstream (Minimal Wear)', 168.25, 'youpin', 12, 0.0942],
  ['AK-47 | Vulcan (Minimal Wear)', 231.0, 'csfloat', 16, 0.1107],
  ['Desert Eagle | Blaze (Factory New)', 412.75, 'buff163', 21, 0.0281],
  ['USP-S | Kill Confirmed (Minimal Wear)', 61.3, 'dmarket', 27, 0.0874],
  ['★ Sport Gloves | Vice (Field-Tested)', 1188.0, 'youpin', 33, 0.2245],
  ['AK-47 | Slate (Field-Tested)', 4.12, 'csfloat', 2, 0.2511],
];

const SOLD = [
  ['AK-47 | Redline (Field-Tested)', 31.8, 'csfloat', 58, 0.2398, 38.9, 'csfloat', 41],
  ['AWP | Neo-Noir (Field-Tested)', 42.1, 'buff163', 55, 0.1829, 49.5, 'csfloat', 37],
  ['Glock-18 | Fade (Factory New)', 1420.0, 'youpin', 52, 0.0144, 1585.0, 'csfloat', 30, 943],
  ['M4A1-S | Hyper Beast (Field-Tested)', 18.4, 'dmarket', 48, 0.2077, 17.1, 'buff163', 26],
  ['AK-47 | Bloodsport (Minimal Wear)', 92.6, 'buff163', 40, 0.1032, 109.0, 'youpin', 19],
  ['Desert Eagle | Printstream (Field-Tested)', 58.9, 'csfloat', 35, 0.1856, 66.2, 'csfloat', 14],
  ['AWP | Chromatic Aberration (Field-Tested)', 14.75, 'youpin', 29, 0.1934, 17.9, 'csfloat', 9],
  ['StatTrak™ AK-47 | Redline (Field-Tested)', 88.0, 'csfloat', 24, 0.2214, 84.5, 'buff163', 6],
  ['USP-S | Printstream (Minimal Wear)', 121.5, 'buff163', 18, 0.0811, 139.0, 'csfloat', 3],
  ['★ Butterfly Knife | Fade (Factory New)', 2310.0, 'youpin', 15, 0.0098, 2549.0, 'csfloat', 1, 18],
];

// Stickers / charms on some demo items, so cards show the sticker row.
// [def_index, name, wear] for stickers, [def_index, name] for charms; ids are
// the real game ids, so public/stickers/ has their images.
const sticker = ([stickerId, name, wear = 0], slot) => ({ stickerId, name, slot, ...(wear ? { wear } : {}) });
const DEMO_APPLIED = {
  'AWP | Asiimov (Field-Tested)': {
    stickers: [[6812, 'ZywOo (Gold) | Paris 2023'], [6620, 'Vitality | Paris 2023'], [6620, 'Vitality | Paris 2023', 0.31]],
  },
  'AK-47 | Vulcan (Minimal Wear)': {
    stickers: [[5293, 'FaZe Clan (Holo) | Antwerp 2022'], [5293, 'FaZe Clan (Holo) | Antwerp 2022'], [5293, 'FaZe Clan (Holo) | Antwerp 2022'], [5131, 's1mple (Gold) | Stockholm 2021']],
    keychains: [[7, 'Hot Howl']],
  },
  'AK-47 | Slate (Field-Tested)': { keychains: [[4, "Lil' Sandy"]] },
};

export function demoApplied(itemName) {
  const a = DEMO_APPLIED[itemName];
  if (!a) return {};
  return {
    ...(a.stickers ? { stickers: a.stickers.map(sticker) } : {}),
    ...(a.keychains ? { keychains: a.keychains.map(([stickerId, name], slot) => ({ stickerId, name, slot })) } : {}),
  };
}

const isoDay = (ms) => new Date(ms).toISOString().split('T')[0];

// `held: false` leaves out the held items: the demo starts with an empty
// Holding tab, and those skins wait on the Import Inventory page instead
// (buildDemoInventory). Tests and the forum post use the full portfolio.
export function buildDemoPortfolio(now = Date.now(), { held = true } = {}) {
  let id = 1;
  const active = ACTIVE.map(([itemName, purchasePrice, platform, boughtAgo, floatValue]) => {
    const acquiredAt = now - boughtAgo * DAY;
    return {
      id: id++,
      itemName,
      purchasePrice,
      notes: '',
      datePurchased: isoDay(acquiredAt),
      acquiredAt,
      sold: false,
      salePrice: null,
      platform,
      profit: null,
      profitPercent: null,
      pending: false,
      expectedDelivery: null,
      iconUrl: demoImage(itemName),
      floatValue,
      ...demoApplied(itemName),
      demo: true,
    };
  });

  // One item still on trade hold, so the hold badge shows up too.
  active[7] = { ...active[7], pending: true, expectedDelivery: now + 5 * DAY };

  const sold = SOLD.map(([itemName, purchasePrice, platform, boughtAgo, floatValue, salePrice, soldPlatform, soldAgo, paintSeed]) => {
    const acquiredAt = now - boughtAgo * DAY;
    const soldAt = now - soldAgo * DAY;
    const profit = salePrice * (1 - getPlatformFee(soldPlatform, undefined, salePrice)) - purchasePrice;
    return {
      id: id++,
      itemName,
      purchasePrice,
      notes: '',
      datePurchased: isoDay(acquiredAt),
      acquiredAt,
      sold: true,
      salePrice,
      soldPlatform,
      profit,
      profitPercent: (profit / purchasePrice) * 100,
      dateSold: isoDay(soldAt),
      soldAt,
      platform,
      pending: false,
      expectedDelivery: null,
      iconUrl: demoImage(itemName),
      floatValue,
      ...(paintSeed != null ? { paintSeed } : {}),
      demo: true,
    };
  });

  return held ? [...active, ...sold] : sold;
}

// YouPin / CSFloat sell prices for the demo's held items, in the shape
// GET /api/items?sellPrices=1 returns, so Portfolio shows the price column
// and the "pays more" dot like it does for signed-in users.
// [YouPin lowest, CSFloat lowest] in USD, per held item. Rubys and emeralds
// have their own price ("name|phase", as sellPriceTarget keys them).
const SELL_PRICES = {
  '★ Karambit | Doppler (Factory New)': [868.0, 879.5],
  'AWP | Asiimov (Field-Tested)': [118.4, 121.9],
  'M4A1-S | Printstream (Minimal Wear)': [176.9, 174.2],
  'AK-47 | Vulcan (Minimal Wear)': [244.6, 249.0],
  'Desert Eagle | Blaze (Factory New)': [431.2, 438.0],
  'USP-S | Kill Confirmed (Minimal Wear)': [59.8, 58.9],
  '★ Sport Gloves | Vice (Field-Tested)': [1259.0, 1241.0],
  // From the incoming trades. The Glock-18 there has none on purpose: a market
  // price is for the skin alone, far under what its four stickers make it worth.
  'AK-47 | Vulcan (Factory New)': [628.0, 639.8],
  'AK-47 | Slate (Field-Tested)': [4.48, 4.61],
  '★ Butterfly Knife | Doppler (Factory New)': [2165.0, 2198.0],
  '★ Specialist Gloves | Fade (Field-Tested)': [535.5, 541.0],
  'AK-47 | Asiimov (Field-Tested)': [45.8, 46.9],
  'AK-47 | Fuel Injector (Field-Tested)': [41.9, 42.6],
  'AWP | Hyper Beast (Field-Tested)': [30.9, 31.4],
  'M4A1-S | Player Two (Field-Tested)': [21.6, 22.1],
  'M4A4 | Neo-Noir (Field-Tested)': [15.7, 15.9],
  'Desert Eagle | Code Red (Field-Tested)': [23.4, 23.9],
  'USP-S | Neo-Noir (Field-Tested)': [12.3, 12.5],
  '★ Karambit | Doppler (Factory New)|Ruby': [4610.0, 4695.0],
  '★ Butterfly Knife | Gamma Doppler (Factory New)|Emerald': [6390.0, 6480.0],
  '★ M9 Bayonet | Doppler (Factory New)|Ruby': [3120.0, 3185.0],
  'Glock-18 | Gamma Doppler (Factory New)|Emerald': [1240.0, 1275.0],
  '★ Butterfly Knife | Doppler (Factory New)|Ruby': [8540.0, 8634.0],
  '★ Karambit | Gamma Doppler (Factory New)|Emerald': [5260.0, 5340.0],
};

export function buildDemoSellPrices(now = Date.now()) {
  const prices = {};
  for (const [name, [youpin, csfloat]] of Object.entries(SELL_PRICES)) {
    prices[name] = {
      youpin: { priceUsd: youpin, at: now - 12 * 60 * 1000 },
      csfloat: { priceUsd: csfloat, at: now - 5 * 60 * 60 * 1000 },
    };
  }
  // compareMarkets: the demo offers Compare markets too (buildDemoMarketRows).
  return { prices, status: {}, compareMarkets: true, demo: true };
}

// Made-up Compare markets rows for a demo item, spread around its demo
// YouPin / CSFloat prices so the list looks like a real market.
const DEMO_MARKETS = [
  ['csfloat', 'CSFloat', 1, 0.6], ['youpin', 'Youpin', 0, 1], ['buff163', 'Buff163', 0, 0.99],
  ['skinport', 'Skinport', 1, 1.04], ['steam', 'Steam', 1, 1.21], ['marketcsgo', 'Market.CSGO', 1, 0.98],
  ['waxpeer', 'Waxpeer', 1, 1.01], ['dmarket', 'DMarket', 1, 1.03], ['csmoney', 'CS.MONEY', 1, 1.09],
  ['whitemarket', 'White.market', 1, 1.02], ['lisskins', 'LIS-SKINS', 0, 0.97], ['buffmarket', 'Buff.market', 1, 1.0],
];

export function buildDemoMarketRows(name, phase = null, now = Date.now()) {
  const pair = SELL_PRICES[phase ? `${name}|${phase}` : name] || SELL_PRICES[name];
  if (!pair) return [];
  const [youpin, csfloat] = pair;
  return DEMO_MARKETS.map(([market, label, base, k], i) => {
    const ask = Math.round((base ? csfloat : youpin) * (market === 'csfloat' || market === 'youpin' ? 1 : k) * 100) / 100;
    return {
      market, label,
      askUsd: market === 'lisskins' ? null : ask, // one market with nothing listed
      listings: market === 'lisskins' ? 0 : Math.max(1, Math.round((ask < 50 ? 400 : 40) * k * (12 - i) / 6)),
      at: now - ((i * 3) % 14) * 60 * 1000,
      available: true,
    };
  }).sort((a, b) => (a.askUsd ?? Infinity) - (b.askUsd ?? Infinity));
}

// Made-up daily market value snapshots for the demo's Analytics "Portfolio
// value" chart: the demo's holding cost each day, nudged a few percent up
// and down so the line looks like a real market. Built from the items so it
// follows what the user adds or sells in the demo.
export function buildDemoValueHistory(items, now = Date.now()) {
  return valueSeries(items, [], { now })
    .filter((r) => r.cost > 0)
    .map((r, i) => {
      const drift = 1.03 + 0.025 * Math.sin(i / 5) + 0.012 * Math.sin(i * 1.7);
      return { d: r.d, cost: r.cost, market: Math.round(r.cost * drift * 100) / 100 };
    });
}
