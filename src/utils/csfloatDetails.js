// Fills in float, paint seed, Doppler phase and stickers on portfolio items
// bought on CSFloat that were added without them, from the user's CSFloat
// trade history (`csfloatBought` in GET /api/inventory/state?csfloatDetails=1).
//
// Items auto-added from a CSFloat trade used to miss these: the add happened
// as soon as the trade had a price, before the extension's inspect call had
// run, and the Steam inventory backfill can't see the item while it is
// trade protected. CSFloat's own trade record has them.
//
// An item is matched to a trade by its Steam trade offer (`tradeid`, stored
// on items added since) and name. Older items without one are only matched
// when it is certain: exactly one unfilled CSFloat item has that name and
// price, and exactly one CSFloat buy of that name and price has a float no
// portfolio item already carries. A Doppler that has its float but no phase, or
// a Fade / Case Hardened / Heat Treated without its seed, is matched by name and
// exact float. Fields an item has are never overwritten.
import { patchFrom, lacksPhase } from './inventoryDetails';
import { lacksPattern } from '../shared/patternPercent';

const lacksFloat = (it) =>
  it && !it.isTransaction && it.itemName && it.platform === 'csfloat' && typeof it.floatValue !== 'number';

const lacksOnlyVariant = (it) =>
  it && !it.isTransaction && it.itemName && typeof it.floatValue === 'number'
  && (lacksPhase(it) || lacksPattern(it.itemName, it.paintSeed));

const samePrice = (a, b) => Number.isFinite(Number(a)) && Math.abs(Number(a) - Number(b)) < 0.005;
const nameKey = (name) => String(name).toLowerCase();

// Returns Map(itemId → patch) with only the fields to add.
export function planCsfloatDetails(items = [], bought = []) {
  const patches = new Map();
  if (!Array.isArray(items) || !Array.isArray(bought) || bought.length === 0) return patches;

  for (const it of items) {
    if (!lacksOnlyVariant(it)) continue;
    const hits = bought.filter((t) => t?.name && nameKey(t.name) === nameKey(it.itemName) && Math.abs(t.floatValue - it.floatValue) < 1e-7);
    const patch = hits.length === 1 ? patchFrom(it, hits[0]) : null;
    if (patch) patches.set(it.id, patch);
  }

  // A trade whose float is already on a portfolio item of that name belongs
  // to that item.
  const takenFloats = new Set(
    items
      .filter((it) => it && typeof it.floatValue === 'number' && it.itemName)
      .map((it) => `${nameKey(it.itemName)}|${it.floatValue}`)
  );
  const free = bought.filter((t) => t?.name && !takenFloats.has(`${nameKey(t.name)}|${t.floatValue}`));
  const used = new Set();

  const rest = [];
  for (const it of items) {
    if (!lacksFloat(it)) continue;
    if (it.tradeid == null) { rest.push(it); continue; }
    const hits = free.filter(
      (t) => !used.has(t) && String(t.offerId) === String(it.tradeid) && nameKey(t.name) === nameKey(it.itemName)
    );
    // Several copies of one name in one offer: the price tells them apart.
    const pick = hits.length === 1 ? hits : hits.filter((t) => samePrice(t.price, it.purchasePrice));
    if (pick.length !== 1) continue;
    used.add(pick[0]);
    const patch = patchFrom(it, pick[0]);
    if (patch) patches.set(it.id, patch);
  }

  for (const it of rest) {
    const twins = rest.filter((o) => nameKey(o.itemName) === nameKey(it.itemName) && samePrice(o.purchasePrice, it.purchasePrice));
    const hits = free.filter(
      (t) => !used.has(t) && nameKey(t.name) === nameKey(it.itemName) && samePrice(t.price, it.purchasePrice)
    );
    if (twins.length !== 1 || hits.length !== 1) continue;
    used.add(hits[0]);
    const patch = patchFrom(it, hits[0]);
    if (patch) patches.set(it.id, patch);
  }
  return patches;
}

export const needsCsfloatDetails = (items) => Array.isArray(items) && items.some((it) => lacksFloat(it) || lacksOnlyVariant(it));
