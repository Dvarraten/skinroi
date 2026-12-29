// Example Steam trades for demo mode, so visitors can try the Trades page with
// every price already filled in: add three bought skins, then mark the same
// three sold with a profit. Same shape as the pending list from
// /api/inventory/state. Demo trades only live in React state (useSteamSync
// never sends a demo dismiss to the server).
import { demoIconPath } from './demoImages';
import { demoApplied } from './demoPortfolio';
import { PAINT_INDEX_PHASES } from '../shared/dopplerPhase';
import { defaultPlatformFee } from './platformFees';
import { sellPricesFor } from './sellPrices';
import { groupSwaps } from './swaps';

const MIN = 60 * 1000;
const DAY = 24 * 60 * MIN;

const TITAN_HOLO = [76, 'Titan (Holo) | Katowice 2014'];

// Bought and sold on CSFloat. The buy is more than 7 days old, or the skin
// would still be on trade hold when it is sold.
// `profit` is what is left after CSFloat's fee, in percent of the cost.
const DEALS = [
  { id: 'demo-1', name: '★ Butterfly Knife | Doppler (Factory New)', paintIndex: 415, float: 0.0118, seed: 152, cost: 8215, profit: 3, boughtDays: 8, soldMin: 6 },
  { id: 'demo-2', name: 'AK-47 | Vulcan (Factory New)', float: 0.0342, seed: 661, cost: 570, profit: 10, boughtDays: 9, soldMin: 24 },
  { id: 'demo-3', name: 'Glock-18 | Fade (Factory New)', float: 0.0087, seed: 341, cost: 60000, profit: 10, boughtDays: 10, soldMin: 55, stickers: Array(4).fill(TITAN_HOLO) },
];

const salePrice = ({ cost, profit }) => (
  Math.round((cost * (1 + profit / 100)) / (1 - defaultPlatformFee('csfloat')) * 100) / 100
);

// One trade with a skin each way, on the Swaps tab. The gloves are on the
// Import page with the same asset id. `demoValue` fills in the card's value.
const SWAP = [
  { id: 'demo-12', type: 'outgoing', name: '★ Sport Gloves | Vice (Field-Tested)', float: 0.2245, seed: 611 },
  { id: 'demo-13', type: 'incoming', name: '★ Skeleton Knife | Case Hardened (Field-Tested)', float: 0.2196, seed: 661, demoValue: 1290 },
];

// Buff163's lowest price, made up, for "Ignore trades under".
export const DEMO_TRADE_PRICES = {
  '★ Butterfly Knife | Doppler (Factory New)': null,
  'AK-47 | Vulcan (Factory New)': 552,
  'Glock-18 | Fade (Factory New)': 1540,
  '★ Sport Gloves | Vice (Field-Tested)': 905,
  '★ Skeleton Knife | Case Hardened (Field-Tested)': 1210,
};

const entryOf = ({ id, name, float, seed, paintIndex, stickers }, { type, at, tradeid }) => ({
  assetid: id,
  type,
  marketHashName: name,
  iconUrl: demoIconPath(name, PAINT_INDEX_PHASES[paintIndex]),
  detectedAt: new Date(at).toISOString(),
  tradeid,
  floatValue: float,
  paintSeed: seed,
  ...(paintIndex != null ? { paintIndex } : {}),
  ...(stickers ? { stickers: stickers.map(([stickerId, label], slot) => ({ stickerId, name: label, slot })) } : {}),
  demo: true,
});

export function buildDemoTrades(now = Date.now()) {
  return [
    ...DEALS.map((d) => ({
      ...entryOf(d, { type: 'incoming', at: now - d.boughtDays * DAY, tradeid: `${d.id}-bought` }),
      csfloatPrice: d.cost,
    })),
    ...DEALS.map((d) => ({
      ...entryOf(d, { type: 'outgoing', at: now - d.soldMin * MIN, tradeid: `${d.id}-sold` }),
      csfloatPrice: salePrice(d),
    })),
    ...SWAP.map((s) => ({
      ...entryOf(s, { type: s.type, at: now - 210 * MIN, tradeid: 'demo-swap' }),
      ...(s.type === 'outgoing' ? demoApplied(s.name) : {}),
      ...(s.demoValue ? { demoValue: s.demoValue } : {}),
    })),
  ];
}

const isDeal = (e) => DEALS.some((d) => d.id === e.assetid);

// A bought skin can't be sold before it is in the portfolio, so its sale stays
// away until the visitor has added it (and goes again if that is undone).
export function demoTradesToShow(pending, items) {
  const held = new Set(items.filter((i) => !i.sold).map((i) => i.assetid));
  return pending.filter((e) => e.type !== 'outgoing' || !isDeal(e) || held.has(e.assetid));
}

// What Portfolio's sell form starts on in the demo: the market that pays the
// most, or for a skin without a price there, what its trade sells for.
export function demoListing(item, prices) {
  const [best] = sellPricesFor(prices, item, Date.now()).rows
    .filter((r) => r.state === 'ok')
    .sort((a, b) => b.net - a.net);
  if (best) return { platform: best.id, price: best.priceUsd };
  const deal = DEALS.find((d) => d.id === item.assetid);
  return deal ? { platform: 'csfloat', price: salePrice(deal) } : null;
}

// What the tour waits for on Trades: 'add', then 'sell', then null.
export function demoTradesLeft(shown) {
  const { incoming, outgoing } = groupSwaps(
    shown.filter((e) => e.type === 'incoming'), shown.filter((e) => e.type === 'outgoing'),
  );
  return incoming.length ? 'add' : outgoing.length ? 'sell' : null;
}
