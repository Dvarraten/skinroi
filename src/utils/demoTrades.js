// Example Steam trades for demo mode, so visitors can try the Trades page:
// add an incoming item to the portfolio, or match an outgoing one to an item
// they hold and mark it sold. Same shape as the pending list from
// /api/inventory/state. Demo trades only live in React state (useSteamSync
// never sends a demo dismiss to the server).
import { demoIconPath } from './demoImages';
import { demoApplied } from './demoPortfolio';
import { PAINT_INDEX_PHASES } from '../shared/dopplerPhase';

const MIN = 60 * 1000;

// [type, name, minutes ago, float, paint seed, CSFloat price (USD) or null,
//  stickers as [def_index, name, wear?] (real ids, so their images load), paint index of a Ruby / Emerald]
const TRADES = [
  ['incoming', '★ M9 Bayonet | Lore (Field-Tested)', 18, 0.2214, 412, 498.6, []],
  ['incoming', 'M4A4 | The Emperor (Field-Tested)', 42, 0.1873, 77, null,
    [[3512, 'Natus Vincere | Katowice 2019'], [3512, 'Natus Vincere | Katowice 2019'], [37, 'Crown (Foil)', 0.18], [75, 'Titan | Katowice 2014']]],
  ['incoming', 'AWP | Atheris (Field-Tested)', 95, null, null, null, []],
  ['incoming', 'AWP | Atheris (Field-Tested)', 95, null, null, null, []],
  ['incoming', 'AK-47 | Neon Rider (Minimal Wear)', 260, 0.0912, 655, 62.4, []],
  // These match items in the demo portfolio, so "Tracked match" finds them.
  ['outgoing', 'AWP | Asiimov (Field-Tested)', 25, 0.2861, 318, 121.9, []],
  ['outgoing', 'AK-47 | Vulcan (Minimal Wear)', 130, 0.1107, 902, null, []],
  ['outgoing', 'USP-S | Kill Confirmed (Minimal Wear)', 300, 0.0874, 140, null, []],
  // At the end so the asset ids above (demo-6 … demo-8, used by the demo
  // inventory) stay the same; the page sorts by time. demo-11 is the Ruby
  // Karambit on the Import page.
  ['incoming', '★ Butterfly Knife | Doppler (Factory New)', 6, 0.0118, 152, 7420, [], 415],
  ['incoming', '★ Karambit | Gamma Doppler (Factory New)', 70, 0.0263, 888, null, [], 568],
  ['outgoing', '★ Karambit | Doppler (Factory New)', 12, 0.0091, 264, 4695, [], 415],
  // A swap: both have the same trade id (SWAP).
  ['outgoing', '★ Sport Gloves | Vice (Field-Tested)', 210, 0.2245, 611, null, []],
  ['incoming', '★ Skeleton Knife | Case Hardened (Field-Tested)', 210, 0.2196, 661, null, []],
];
const SWAP = [12, 13];
// Both came in one trade.
const PAIR = [3, 4];

// Buff163's lowest price, made up, for "Ignore trades under".
export const DEMO_TRADE_PRICES = {
  '★ M9 Bayonet | Lore (Field-Tested)': 471,
  'M4A4 | The Emperor (Field-Tested)': 14.2,
  'AWP | Atheris (Field-Tested)': 3.1,
  'AK-47 | Neon Rider (Minimal Wear)': 58.3,
  'AWP | Asiimov (Field-Tested)': 116,
  'AK-47 | Vulcan (Minimal Wear)': 338,
  'USP-S | Kill Confirmed (Minimal Wear)': 61.5,
  '★ Butterfly Knife | Doppler (Factory New)': null,
  '★ Karambit | Gamma Doppler (Factory New)': null,
  '★ Karambit | Doppler (Factory New)': null,
  '★ Sport Gloves | Vice (Field-Tested)': 905,
  '★ Skeleton Knife | Case Hardened (Field-Tested)': 212,
};

export function buildDemoTrades(now = Date.now()) {
  return TRADES.map(([type, marketHashName, minutesAgo, floatValue, paintSeed, csfloatPrice, stickers, paintIndex], i) => ({
    assetid: `demo-${i + 1}`,
    type,
    marketHashName,
    iconUrl: demoIconPath(marketHashName, PAINT_INDEX_PHASES[paintIndex]),
    detectedAt: new Date(now - minutesAgo * MIN).toISOString(),
    tradeid: SWAP.includes(i + 1) ? 'demo-swap' : PAIR.includes(i + 1) ? 'demo-pair' : `demo-trade-${i + 1}`,
    ...(PAIR.includes(i + 1) ? { tradeItems: PAIR.length } : {}),
    ...(floatValue != null ? { floatValue } : {}),
    ...(paintSeed != null ? { paintSeed } : {}),
    ...(paintIndex != null ? { paintIndex } : {}),
    ...(csfloatPrice != null ? { csfloatPrice } : {}),
    ...(stickers.length ? { stickers: stickers.map(([stickerId, name, wear], slot) => ({ stickerId, name, slot, ...(wear ? { wear } : {}) })) } : {}),
    // Outgoing ones carry the same stickers as the held demo item they match.
    ...(type === 'outgoing' ? demoApplied(marketHashName) : {}),
    demo: true,
  }));
}
