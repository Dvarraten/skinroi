// Which held items the public collection editor lists, and in what order: the
// most valuable first (sell price after fees, cost without a fresh price). The
// public page keeps the order but never shows a value.
import { bestNet } from "./portfolioValue";

export const DEFAULT_PICKS = 12;

export const collectionUrl = (name) => `${window.location.host}/u/${name}`;

export function heldByValue(items, prices, now = Date.now()) {
  return (items || [])
    .filter((i) => !i.sold && !i.isTransaction && i.itemName)
    .map((item) => ({ item, value: bestNet(prices, item, now) ?? (Number(item.purchasePrice) || 0) }))
    .sort((a, b) => b.value - a.value)
    .map(({ item }) => item);
}
