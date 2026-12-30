import { MARKET_INFO } from '../../../src/shared/csmMarkets.js';

export { MARKET_INFO };

// Saved prices name a market by its place here: only ever add at the end.
export const CODES = Object.keys(MARKET_INFO);
// Where you list an item and wait for a buyer: asked for every time. The others
// are mostly trade sites and shops, asked for less often (sweep.js).
export const MAIN_CODES = CODES.slice(0, 12);
