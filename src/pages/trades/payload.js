// A received trade entry as the portfolio item it becomes (addItemDirect).
// Entries still under trade protection go in as on hold until it ends; App
// promotes them by itself once expectedDelivery has passed.
import { tradeHoldEndsAt, tradeHoldStatus } from '../../utils/tradeHold';
import { STEAM_IMG_BASE, detectedMs } from './cardParts';

export const entryIcon = (entry) => (entry.iconUrl ? `${STEAM_IMG_BASE}${entry.iconUrl}/96fx96f` : null);

export function incomingPayload(entry, { purchasePrice, platform, notes = '', swapCash = null, addedVia = 'trades' }) {
  const hold = tradeHoldStatus(entry.detectedAt);
  return {
    itemName: entry.marketHashName,
    purchasePrice,
    acquiredAt: detectedMs(entry) || null,
    addedVia,
    platform,
    pending: hold.onHold,
    expectedDelivery: hold.onHold ? tradeHoldEndsAt(entry.detectedAt) : null,
    notes,
    iconUrl: entryIcon(entry),
    floatValue: entry.floatValue,
    paintSeed: entry.paintSeed,
    paintIndex: entry.paintIndex,
    defIndex: entry.defIndex,
    stickers: entry.stickers,
    keychains: entry.keychains,
    assetid: entry.assetid,
    tradeid: entry.tradeid,
    swapCash,
  };
}
