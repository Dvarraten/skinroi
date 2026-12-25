// What a skin in the Steam inventory cost, from the user's CSFloat purchases
// (`csfloatBought`, GET /api/inventory/state?csfloatDetails=1). Only on the same
// name and float: a name alone can be another copy bought elsewhere.
const FLOAT_GAP = 1e-6;

// Map(group key → { price, at }) for Import's groups (groupInventory).
export function csfloatPaid(groups, bought = []) {
  const byName = new Map();
  for (const t of bought) {
    if (t?.price > 0 && typeof t.floatValue === 'number') byName.set(t.name, [...(byName.get(t.name) || []), t]);
  }
  const paid = new Map();
  for (const g of groups) {
    if (g.floatValue == null) continue;
    const hits = (byName.get(g.name) || []).filter((t) => Math.abs(t.floatValue - g.floatValue) < FLOAT_GAP);
    if (!hits.length) continue;
    // Bought, sold and bought back: the last purchase is the one held now.
    const last = hits.reduce((a, b) => ((b.at || 0) > (a.at || 0) ? b : a));
    paid.set(g.key, { price: last.price, at: last.at ?? null });
  }
  return paid;
}
