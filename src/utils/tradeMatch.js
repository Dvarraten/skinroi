// Finds the portfolio item an outgoing Steam trade entry is. Items added
// through Trades or the Steam import carry the Steam `assetid`, which stays
// the same while the item sits in the inventory, so that is an exact match
// and needs no choice from the user. Items added by hand have no assetid:
// for those we fall back to the same name, then to near names.
import { nameMatchScore } from './nameMatch';

const isActive = (it) => it && !it.sold && !it.isTransaction;

// Returns { exact, candidates, sold }. `sold` is the same copy when it is already
// marked sold (e.g. on Update Inventory), so there is nothing left to do. `exact` is the item with the same assetid
// (or null). `candidates` is the fallback list when there is no exact match:
// same-name items first (ones without an assetid before ones with one, oldest
// first), else names at least 90 % alike, each tagged with matchType.
export function matchOutgoing(entry, items = []) {
  const active = items.filter(isActive);
  if (entry?.assetid != null) {
    const exact = active.find((it) => it.assetid != null && String(it.assetid) === String(entry.assetid));
    if (exact) return { exact, candidates: [] };
    const sold = items.find((it) => it?.sold && it.assetid != null && String(it.assetid) === String(entry.assetid));
    if (sold) return { exact: null, candidates: [], sold };
  }

  const name = (entry?.marketHashName || '').toLowerCase();
  const sameName = active
    .filter((it) => (it.itemName || '').toLowerCase() === name)
    .sort((a, b) =>
      (a.assetid != null) - (b.assetid != null)
      || (a.datePurchased || '').localeCompare(b.datePurchased || ''));
  if (sameName.length) {
    return { exact: null, candidates: sameName.map((it) => ({ ...it, matchType: 'name' })) };
  }

  const fuzzy = [];
  for (const it of active) {
    const score = nameMatchScore(entry?.marketHashName || '', it.itemName || '');
    if (score >= 0.9) fuzzy.push({ ...it, matchType: 'fuzzy', matchScore: score });
  }
  fuzzy.sort((a, b) => b.matchScore - a.matchScore);
  return { exact: null, candidates: fuzzy.slice(0, 10) };
}

// Asset ids of waiting entries that were already recorded from this very trade:
// { incoming, outgoing }. Incoming: the portfolio has the item from the same trade.
// Outgoing: that copy was sold or swapped on Trades or by auto-sync after the trade.
// One sold by hand elsewhere keeps its card, which says so.
export function handledTrades(pending = [], items = []) {
  const byAsset = new Map();
  for (const it of items) {
    if (it?.assetid == null) continue;
    const key = String(it.assetid);
    byAsset.set(key, [...(byAsset.get(key) || []), it]);
  }
  const done = { incoming: [], outgoing: [] };
  for (const entry of pending) {
    const copies = byAsset.get(String(entry.assetid)) || [];
    const handled = entry.type === 'incoming'
      ? entry.tradeid && copies.some((it) => String(it.tradeid) === String(entry.tradeid))
      : !copies.some(isActive) && copies.some((it) => (
        ['trades', 'csfloat-auto'].includes(it.soldVia) && it.soldAt >= new Date(entry.detectedAt).getTime()
      ));
    if (handled) done[entry.type]?.push(entry.assetid);
  }
  return done;
}
