// Exchange rates against USD, cached per warm instance. Same source as the
// frontend's useExchangeRate hook so the numbers line up with the rest of the app.

import { fetchJson } from './normalize.js';

const TTL_MS = 60 * 60 * 1000;
// Snapshots 2026-11-02, used only when the rate source can't be reached.
const FALLBACK = { CNY: 6.66, EUR: 0.86 };

let cache = { rates: null, at: 0 };

// Units of each currency per 1 USD, e.g. { CNY: 7.1, EUR: 0.86 }.
async function ratesPerUsd() {
  if (cache.rates && Date.now() - cache.at < TTL_MS) return cache.rates;
  try {
    // Free keyless tier with full precision (the old /v4 URL rounded to 6.66).
    const data = await fetchJson('https://open.er-api.com/v6/latest/USD');
    const rates = data?.result === 'success' ? data.rates : null;
    if (rates?.CNY > 0) {
      cache = { rates, at: Date.now() };
      return rates;
    }
  } catch (e) {
    console.warn('[snipes] fx fetch failed:', e.message);
  }
  return cache.rates || FALLBACK;
}

export async function getCnyPerUsd() {
  return (await ratesPerUsd()).CNY || FALLBACK.CNY;
}

export async function getUsdPerEur() {
  return 1 / ((await ratesPerUsd()).EUR || FALLBACK.EUR);
}
