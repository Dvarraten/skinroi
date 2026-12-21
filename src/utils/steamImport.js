// Has this portfolio been filled from the Steam inventory import? The Add
// page shows a red "Import your inventory" notice until it has.
//
// Imports since 2026-12-21 carry addedVia 'steam-import'. Older imports are
// known by a Steam assetid with no trade time (items from a trade carry
// `acquiredAt` or another `addedVia`; manual adds have no assetid).
export function hasImportedInventory(items) {
  return (items || []).some((it) =>
    it && !it.isTransaction && (
      it.addedVia === 'steam-import'
      || (it.assetid && !it.addedVia && typeof it.acquiredAt !== 'number')
    ));
}
