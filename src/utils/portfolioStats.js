// Headline figures for Portfolio and Analytics, from the item list.
export function portfolioStats(items) {
  const held = items.filter((i) => !i.sold);
  const sold = items.filter((i) => i.sold);
  return {
    totalActive: held.reduce((sum, i) => sum + i.purchasePrice, 0),
    totalActiveCount: held.length,
    totalPending: held.filter((i) => i.pending).length,
    totalSold: sold.reduce((sum, i) => sum + i.purchasePrice + i.profit, 0),
    totalSoldCount: sold.length,
    totalProfit: sold.reduce((sum, i) => sum + i.profit, 0),
    totalInvested: items.reduce((sum, i) => sum + i.purchasePrice, 0),
  };
}

// The flow figures for one period (Overview on Portfolio): what was sold in
// it (by sale date) and what was bought in it (by purchase date). `sinceMs`
// null means all time, which gives the same numbers as portfolioStats.
// Return is the profit over what the items sold in the period cost.
export function periodStats(items, sinceMs = null) {
  const inPeriod = (date) => sinceMs == null || (date != null && new Date(date).getTime() >= sinceMs);
  const sold = items.filter((i) => i.sold && inPeriod(i.dateSold || i.datePurchased));
  const bought = items.filter((i) => inPeriod(i.datePurchased));
  const profit = sold.reduce((sum, i) => sum + i.profit, 0);
  const soldCost = sold.reduce((sum, i) => sum + i.purchasePrice, 0);
  return {
    profit,
    soldFor: soldCost + profit,
    soldCount: sold.length,
    invested: bought.reduce((sum, i) => sum + i.purchasePrice, 0),
    boughtCount: bought.length,
    roi: soldCost > 0 ? (profit / soldCost) * 100 : 0,
  };
}
