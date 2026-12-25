// The markets the user buys and sells on, most used first, out of `known`.
// A sale counts double: it is the one with a fee.
export function usedMarkets(items, known) {
  const uses = new Map();
  const count = (market, n) => { if (known.includes(market)) uses.set(market, (uses.get(market) || 0) + n); };
  for (const it of items) {
    if (it.isTransaction) continue;
    count(it.platform, 1);
    if (it.sold) count(it.soldPlatform, 2);
  }
  return [...uses].sort((a, b) => b[1] - a[1]).map(([market]) => market);
}
