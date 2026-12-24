// Changing an item after it was saved: its purchase or sale details, and
// taking a sale back. Plain functions on one item.
import { getPlatformFee } from './platformFees';

// A picked date (YYYY-MM-DD) as a time that day, for the Date sort.
function noonOf(day) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, 12).getTime();
}

// The share the market took when the item sold (0.02), worked out from what
// was saved, so an own fee typed at the sale is kept.
export function soldFee(item) {
  const price = Number(item.salePrice);
  if (!(price > 0)) return getPlatformFee(item.soldPlatform);
  const fee = 1 - (Number(item.purchasePrice) + Number(item.profit)) / price;
  return Math.min(1, Math.max(0, Math.round(fee * 1e6) / 1e6));
}

// The item with `patch` applied. Fields left out of the patch stay as they
// are; `fee` is a share (0.02). A sold item's profit follows from the new figures.
export function applyItemEdit(item, patch) {
  const next = { ...item };
  for (const key of ['purchasePrice', 'platform', 'notes']) {
    if (patch[key] !== undefined) next[key] = patch[key];
  }
  if (patch.datePurchased && patch.datePurchased !== item.datePurchased) {
    next.datePurchased = patch.datePurchased;
    next.acquiredAt = noonOf(patch.datePurchased);
  }
  if (!item.sold) return next;

  if (patch.salePrice !== undefined) next.salePrice = patch.salePrice;
  if (patch.soldPlatform !== undefined) next.soldPlatform = patch.soldPlatform;
  if (patch.dateSold && patch.dateSold !== item.dateSold) {
    next.dateSold = patch.dateSold;
    next.soldAt = noonOf(patch.dateSold);
  }
  const moved = patch.salePrice !== undefined || patch.fee !== undefined;
  const net = moved
    ? next.salePrice * (1 - (patch.fee ?? soldFee(item)))
    : Number(item.purchasePrice) + Number(item.profit);
  next.profit = net - next.purchasePrice;
  next.profitPercent = next.purchasePrice > 0 ? (next.profit / next.purchasePrice) * 100 : 0;
  return next;
}

// A sold item as it was before the sale: back among the holdings.
export function unsellItem(item) {
  const { soldPlatform, dateSold, soldAt, soldVia, swap, ...rest } = item;
  return { ...rest, sold: false, salePrice: null, profit: null, profitPercent: null };
}
