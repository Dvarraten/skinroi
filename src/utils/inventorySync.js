// "Gone from Steam" on the Import Inventory page: which held portfolio items
// no longer have a copy in the user's public Steam inventory, so the user can
// mark them sold or remove them.
//
// An item is found when:
//   1. its Steam assetid is in the inventory, or
//   2. an inventory copy no other item has claimed has the same name and, when
//      both know it, the same float (an assetid changes when an item goes in
//      and out of a storage unit, so a lost id alone isn't proof), or
//   3. an unclaimed copy has the same name (closest float first). Floats are
//      a tie-breaker, not proof: a typed float has 4 decimals, and an item
//      from a trade changes assetid when its trade protection ends.
// Each inventory copy is claimed by one item at most, so three tracked AK
// Slates and two in Steam leave one missing.
//
// Items bought in the last 8 days are never listed: Steam leaves items under
// trade protection out of the marketable inventory, so they'd look gone.
// Pending items (still on trade hold) are skipped for the same reason.
// `now` is when the inventory was read, so with an older copy the items bought
// or released from protection since then are skipped too.
//
// Items marked as in a storage unit (`inStorage`, or `syncDismissed` from
// before 2026-12-25) are returned apart in `stored`, not in `missing`.

const DAY_MS = 24 * 60 * 60 * 1000;
export const RECENT_DAYS = 8;

const isHeld = (it) => it && !it.sold && !it.isTransaction && it.itemName;

// When the item came in: trade time if known, else the purchase date.
function boughtAt(it) {
  if (typeof it.acquiredAt === 'number') return it.acquiredAt;
  const t = it.datePurchased ? Date.parse(it.datePurchased) : NaN;
  return Number.isFinite(t) ? t : null;
}

const sameFloat = (a, b) => Math.abs(a - b) < 1e-6;

// Returns { missing, stored: [item], skipped: number } where
// skipped counts held items not found but too new (or pending) to call gone.
export function planMissing(items = [], rows = [], { now = Date.now(), held: locked = [] } = {}) {
  const inStorage = (it) => !!(it.inStorage || it.syncDismissed);
  // Stored items come first out of the comparison, so they never claim a copy
  // that belongs to one still in the inventory.
  const stored = items.filter((it) => isHeld(it) && inStorage(it));
  const held = items.filter((it) => isHeld(it) && !inStorage(it));
  const byAsset = new Set(rows.map((r) => String(r.assetid)));
  const claimed = new Set();
  let open = [];
  for (const it of held) {
    if (it.assetid != null && byAsset.has(String(it.assetid))) claimed.add(String(it.assetid));
    else open.push(it);
  }

  const free = new Map(); // name → unclaimed inventory rows
  for (const r of rows) {
    if (claimed.has(String(r.assetid))) continue;
    const list = free.get(r.name);
    if (list) list.push(r); else free.set(r.name, [r]);
  }
  const take = (it, test) => {
    const list = free.get(it.itemName);
    const i = list ? list.findIndex(test) : -1;
    if (i < 0) return false;
    list.splice(i, 1);
    return true;
  };

  // Same name + same float first, so a float match isn't taken by a guess.
  const hasFloat = (x) => typeof x === 'number' && Number.isFinite(x);
  open = open.filter((it) => !(hasFloat(it.floatValue) && take(it, (r) => hasFloat(r.floatValue) && sameFloat(r.floatValue, it.floatValue))));
  // Items still on trade hold (`held`, from the extension) are there, not gone:
  // the 8 days count from the purchase, which can be before the delivery.
  let skipped = 0;
  const lockedLeft = [...locked];
  const takeLocked = (test) => {
    const i = lockedLeft.findIndex(test);
    if (i < 0) return false;
    lockedLeft.splice(i, 1);
    skipped++;
    return true;
  };
  open = open.filter((it) => !takeLocked((r) => (it.assetid != null && String(r.assetid) === String(it.assetid))
    || (r.name === it.itemName && hasFloat(it.floatValue) && hasFloat(r.floatValue) && sameFloat(r.floatValue, it.floatValue))));
  // Then any copy with the name. Pairs with the closest floats go first, so
  // when Steam has fewer copies than the portfolio, the one whose float isn't
  // there is the one left over. Items without a float take what remains.
  const dist = (it, r) => (hasFloat(it.floatValue) && hasFloat(r.floatValue)
    ? Math.abs(r.floatValue - it.floatValue) : Infinity);
  const pairs = [];
  for (const it of open) {
    if (!hasFloat(it.floatValue)) continue;
    for (const r of free.get(it.itemName) || []) pairs.push({ it, r, d: dist(it, r) });
  }
  pairs.sort((a, b) => a.d - b.d);
  const found = new Set();
  const used = new Set();
  for (const { it, r } of pairs) {
    if (found.has(it) || used.has(r)) continue;
    found.add(it);
    used.add(r);
  }
  for (const [name, list] of free) free.set(name, list.filter((r) => !used.has(r)));
  open = open.filter((it) => !found.has(it) && !take(it, () => true));

  // Without floats to compare, only an item that came locked is matched by name.
  open = open.filter((it) => !((it.tradeid || it.importedOnHold)
    && takeLocked((r) => r.name === it.itemName && !(hasFloat(it.floatValue) && hasFloat(r.floatValue)))));

  const missing = [];
  for (const it of open) {
    const at = boughtAt(it);
    if (it.pending || (at != null && now - at < RECENT_DAYS * DAY_MS)) skipped++;
    else missing.push(it);
  }
  return { missing, stored, skipped };
}
