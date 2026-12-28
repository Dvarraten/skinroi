// "Ignore trades under" on the Settings page: takes items worth less than the
// user's limit off Trades. They are only hidden here, so a lower limit brings
// them back. An item without a known price is never ignored.
import { groupSwaps } from './swaps';

const isUnder = (entry, minUsd, prices) => {
  const usd = entry.csfloatPrice ?? prices?.[entry.marketHashName];
  return usd > 0 && usd < minUsd;
};

// Sent items the portfolio still holds: ignoring those would leave them there
// as unsold, whatever they are worth today. Items with another asset id are
// other copies; ones added by hand have none and count by name.
function heldItems(items) {
  const ids = new Set();
  const names = new Set();
  for (const it of items) {
    if (!it || it.sold || it.isTransaction) continue;
    if (it.assetid != null) ids.add(String(it.assetid));
    else names.add(it.itemName);
  }
  return (entry) => ids.has(String(entry.assetid)) || names.has(entry.marketHashName);
}

// Returns { kept, ignored }, both in the order of `pending`. A swap is ignored
// only when everything in it is, so no half of one is left on Trades.
export function splitIgnored(pending, items, minUsd, prices) {
  if (!(minUsd > 0) || !pending.length) return { kept: pending, ignored: [] };
  const isHeld = heldItems(items);
  const skip = new Set(pending.filter((e) => isUnder(e, minUsd, prices) && !(e.type === 'outgoing' && isHeld(e))));
  const { swaps } = groupSwaps(pending.filter((e) => e.type === 'incoming'), pending.filter((e) => e.type === 'outgoing'));
  for (const { received, given } of swaps) {
    const all = [...received, ...given];
    if (!all.every((e) => skip.has(e))) all.forEach((e) => skip.delete(e));
  }
  if (!skip.size) return { kept: pending, ignored: [] };
  return { kept: pending.filter((e) => !skip.has(e)), ignored: pending.filter((e) => skip.has(e)) };
}

// What the user typed as a limit → dollars, or null for no limit.
export function parseLimit(text) {
  const n = Math.round(parseFloat(String(text).replace(',', '.')) * 100) / 100;
  return n > 0 && n <= 1e6 ? n : null;
}
