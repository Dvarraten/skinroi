// Example deals for the logged-out Snipes preview. They show the moment the
// page opens, so the first look is never an empty list or a spinner, and stay
// until the server's delayed demo feed (GET /api/snipes?demo=1) has real deals.
// Prices are made up but realistic; the page does the fee and ROI math on
// them like on real deals.
import { demoImage } from './demoImages';

const MIN = 60 * 1000;

// [name, buy market, buy price USD, float, minutes ago, YouPin ask, Buff163 ask, CSFloat lowest, paint seed]
const DEALS = [
  ['★ Butterfly Knife | Doppler (Factory New)', 'csfloat', 1342.0, 0.0071, 17, 1489.5, 1462.0, 1455.0],
  ['AK-47 | Asiimov (Field-Tested)', 'dmarket', 41.2, 0.2533, 19, 46.9, 45.8, 47.5],
  ['★ Specialist Gloves | Fade (Field-Tested)', 'csfloat', 489.0, 0.2911, 21, 541.0, 535.5, 552.0],
  ['M4A1-S | Printstream (Minimal Wear)', 'csfloat', 152.4, 0.0815, 23, 168.9, 166.2, 171.0],
  ['AWP | Hyper Beast (Field-Tested)', 'dmarket', 27.9, 0.2304, 24, 31.4, 30.9, 31.8],
  ['AK-47 | Redline (Field-Tested)', 'csfloat', 31.0, 0.2712, 26, 35.2, 34.6, 35.8],
  ['★ Skeleton Knife | Case Hardened (Field-Tested)', 'csfloat', 612.0, 0.2196, 28, 668.0, 659.0, 681.0, 494],
  ['M4A4 | Neo-Noir (Field-Tested)', 'dmarket', 14.3, 0.2689, 31, 15.9, 15.7, 16.2],
  ['Desert Eagle | Code Red (Field-Tested)', 'csfloat', 21.6, 0.3012, 33, 23.9, 23.4, 24.1],
  ['AK-47 | Fuel Injector (Field-Tested)', 'csfloat', 38.5, 0.2401, 36, 42.6, 41.9, 43.0],
  ['USP-S | Neo-Noir (Field-Tested)', 'dmarket', 11.2, 0.2245, 38, 12.5, 12.3, 12.7],
  ['M4A1-S | Player Two (Field-Tested)', 'csfloat', 19.8, 0.1987, 41, 22.1, 21.6, 22.4],
];

// Busy YouPin / Buff163 market: lots of buy orders close to the lowest ask,
// so the liquidity score clears the page's 75 minimum.
const askRef = (priceUsd, i, now) => ({
  priceUsd,
  askUsd: priceUsd,
  bidUsd: Math.round(priceUsd * 0.965 * 100) / 100,
  bidCount: 140 + i * 23,
  count: 260 + i * 31,
  change7d: 2.4 - (i % 5),
  updatedAt: now - (4 + (i % 6)) * MIN,
});

export function buildDemoSnipes(now = Date.now()) {
  const deals = DEALS.map(([name, market, priceUsd, float, minutesAgo, youpin, buff, csfloat, paintSeed], i) => ({
    id: `demo-${i + 1}`,
    name,
    market,
    priceUsd,
    float,
    ...(paintSeed != null ? { paintSeed } : {}),
    image: demoImage(name),
    seenAt: now - minutesAgo * MIN,
    refs: {
      youpin: askRef(youpin, i, now),
      buff163: askRef(buff, i + 2, now),
      csfloat: { priceUsd: csfloat, sales: 60 + i * 7, steamVolume: 70 + i * 11, updatedAt: now - 9 * MIN },
      // Steam usually asks a good deal more than the other markets.
      steam: { priceUsd: Math.round(youpin * (1.24 + (i % 4) * 0.04) * 100) / 100, volume: 70 + i * 11, updatedAt: now - 9 * MIN },
      ...extraRefs(youpin, i, now),
    },
    example: true,
  }));
  return [...deals, ...extraMarketDeals(now)];
}

// Skinport, Waxpeer, Market.CSGO and White.market (CSMarketAPI on the real
// page): asks a little above YouPin, as they usually are.
function extraRefs(youpin, i, now) {
  const ref = (k) => {
    const p = Math.round(youpin * k * 100) / 100;
    return { priceUsd: p, askUsd: p, count: 20 + ((i * 7) % 40), updatedAt: now - (6 + (i % 5)) * MIN };
  };
  return { skinport: ref(1.04 + (i % 3) * 0.01), waxpeer: ref(1.02), marketcsgo: ref(1.0 + (i % 4) * 0.012), whitemarket: ref(1.03) };
}

// Item deals bought at the lowest ask on one of those markets.
// [name, market, ask USD, minutes ago, YouPin ask, Buff163 ask, CSFloat lowest]
const EXTRA_DEALS = [
  ['AK-47 | Slate (Field-Tested)', 'skinport', 4.02, 14, 4.48, 4.41, 4.61],
  ['USP-S | Kill Confirmed (Minimal Wear)', 'marketcsgo', 53.4, 22, 59.8, 58.7, 58.9],
  ['AWP | Asiimov (Field-Tested)', 'waxpeer', 106.9, 29, 118.4, 116.9, 121.9],
];

function extraMarketDeals(now) {
  return EXTRA_DEALS.map(([name, market, priceUsd, minutesAgo, youpin, buff, csfloat], j) => {
    const i = DEALS.length + j;
    return {
      id: `demo-${i + 1}`,
      name,
      market,
      itemLevel: true,
      priceUsd,
      float: null,
      image: demoImage(name),
      seenAt: now - minutesAgo * MIN,
      refs: {
        youpin: askRef(youpin, i, now),
        buff163: askRef(buff, i + 2, now),
        csfloat: { priceUsd: csfloat, sales: 80, steamVolume: 120, updatedAt: now - 9 * MIN },
        ...extraRefs(youpin, i, now),
        [market]: { priceUsd, askUsd: priceUsd, count: 18, updatedAt: now - 5 * MIN },
      },
      example: true,
    };
  });
}

// A made-up price trend for an example deal, in the shape of GET /api/snipes?trend=1. It
// ends at the prices on the row and is the same every time the deal is opened.
export function buildDemoTrend({ name, markets, pricesUsd, days }, now = Date.now()) {
  const step = (days > 30 ? 24 : 6) * 60 * MIN;
  const count = Math.round((days * 24 * 60 * MIN) / step);
  let seed = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32 - 0.5; };
  const times = Array.from({ length: count + 1 }, (_, i) => now - (count - i) * step);
  // Both markets follow the same ups and downs; the deal is the buy price's last dip.
  let drift = 0;
  const shared = times.map(() => { drift = drift * 0.97 + random() * 0.02; return drift; }).reverse();
  const level = pricesUsd[1] * 0.985;
  const series = {};
  markets.forEach((id, m) => {
    let own = 0;
    series[id] = times.map((_, i) => {
      own = own * 0.8 + random() * 0.012;
      if (i === count) return Math.round(pricesUsd[m] * 100);
      const usual = m === 0 ? level * 0.97 : level * 1.01;
      return Math.round(usual * (1 + shared[i] - shared[count] + own) * 100);
    });
  });
  return { name, days, times, series };
}
