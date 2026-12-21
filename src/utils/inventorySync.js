// "Gone from Steam" on the Import inventory page: which held portfolio items
// no longer have a copy in the user's public Steam inventory, so the user can
// mark them sold or remove them.
//
// An item is found when:
//   1. its Steam assetid is in the inventory, or
//   2. an inventory copy no other item has claimed has the same name and, when
//      both know it, the same float (an assetid changes when an item goes in
//      and out of a storage unit, so a lost id alone isn't proof), or
//   3. it has no float and an unclaimed copy has the same name.
// Each inventory copy is claimed by one item at most, so three tracked AK
// Slates and two in Steam leave one missing.
//
// Items bought in the last 8 days are never listed: Steam leaves items under
// trade protection out of the marketable inventory, so they'd look gone.
// Pending items (still on trade hold) are skipped for the same reason.
//
// Items the user dismissed on the page (`syncDismissed`, e.g. ones in a
// storage unit) are returned apart in `dismissed`, not in `missing`.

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

// Returns { missing: [item], dismissed: [item], skipped: number } where
// skipped counts held items not found but too new (or pending) to call gone.
export function planMissing(items = [], rows = [], { now = Date.now() } = {}) {
  const held = items.filter(isHeld);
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
  // Items without a float match any copy with the name.
  open = open.filter((it) => !(!hasFloat(it.floatValue) && take(it, () => true)));

  const missing = [];
  const dismissed = [];
  let skipped = 0;
  for (const it of open) {
    const at = boughtAt(it);
    if (it.pending || (at != null && now - at < RECENT_DAYS * DAY_MS)) skipped++;
    else if (it.syncDismissed) dismissed.push(it);
    else missing.push(it);
  }
  return { missing, dismissed, skipped };
}
