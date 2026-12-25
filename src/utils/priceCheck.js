// Catches mistyped prices (a missing decimal point, yuan typed as dollars)
// when Add or Mark sold is clicked. Nothing is stopped: the page asks once.
import { sellPricesFor } from './sellPrices';
import { displayPhase } from '../shared/dopplerPhase';

const TIMES = 3;    // this many times too high or too low
const MIN_GAP = 3;  // and at least this many dollars off

const median = (list) => {
  const s = [...list].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};

// What the skin usually costs, from what the page already knows: today's
// lowest listing, else what the user paid for the same skin before. null when
// neither is known.
export function knownPrice(item, { items = [], prices = null, now = Date.now() } = {}) {
  const asks = sellPricesFor(prices, item, now).rows.filter((r) => r.state === 'ok' && !r.anyPhase).map((r) => r.priceUsd);
  if (asks.length) return { usd: Math.min(...asks), from: 'market' };
  const phase = displayPhase(item);
  const paid = items
    .filter((i) => i.itemName === item.itemName && i.purchasePrice > 0 && displayPhase(i) === phase)
    .map((i) => i.purchasePrice);
  return paid.length ? { usd: median(paid), from: 'history' } : null;
}

// The same, and when the page knows nothing: YouPin's lowest listing if the
// server already has it (signed-in users only; it never fetches one for this).
// Answers at once when it can, else with a promise.
export function priceReference(item, { items, prices, online = false }) {
  const known = knownPrice(item, { items, prices });
  if (known || !online) return known;
  return fetch(`/api/items?sellPrices=1&ref=${encodeURIComponent(item.itemName)}`)
    .then((r) => (r.ok ? r.json() : null))
    .then((json) => (json?.usd > 0 ? { usd: json.usd, from: 'market' } : null))
    .catch(() => null);
}

const money = (v) => `$${v.toLocaleString('en-US', { minimumFractionDigits: v < 100 ? 2 : 0, maximumFractionDigits: v < 100 ? 2 : 0 })}`;

// The question to ask about a price, or null when it looks right.
export function priceQuestion(price, ref) {
  if (!ref || !(ref.usd > 0) || !(price > 0) || Math.abs(price - ref.usd) < MIN_GAP) return null;
  const ratio = price / ref.usd;
  if (ratio < TIMES && ratio > 1 / TIMES) return null;
  const why = {
    market: `The lowest listing is about ${money(ref.usd)}.`,
    history: `You usually pay about ${money(ref.usd)}.`,
    cost: `You paid ${money(ref.usd)} for it.`,
  }[ref.from];
  return `Is ${money(price)} right? ${why}`;
}
