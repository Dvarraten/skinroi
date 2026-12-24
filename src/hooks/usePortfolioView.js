// Search, filter and sort state for Portfolio's item list on one tab
// ('active' | 'sold'). The sort is saved per tab in localStorage so it
// survives reloads. The search and filters are kept until the site is
// reloaded, so they are still there on coming back from another page.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { NO_FILTERS, filterChoices, filterItems } from '../utils/portfolioFilter';
import { bestNet } from '../utils/portfolioValue';

const soldTime = (it) =>
  it.soldAt ?? (it.dateSold ? new Date(it.dateSold).getTime() : 0);

// When the item was acquired: the trade time from the extension when known,
// else the id (a Date.now() timestamp from when it was added).
const acquiredTime = (it) => it.acquiredAt ?? it.id;

// value → [number to sort on (null goes last), 1 for ascending / -1 for descending]
const SORT_KEYS = {
  'price-high': [(it) => it.purchasePrice, -1],
  'price-low': [(it) => it.purchasePrice, 1],
  'profit-high': [(it) => it.profitPercent, -1],
  'profit-low': [(it) => it.profitPercent, 1],
  'profit-dollar-high': [(it) => it.profit, -1],
  'profit-dollar-low': [(it) => it.profit, 1],
  'delivery-late': [(it) => it.expectedDelivery, -1],
  'delivery-soon': [(it) => it.expectedDelivery, 1],
};

// Sorted copy of the list. 'gain-high' / 'gain-low' is the profit if sold now
// (best fresh sell price after fees over cost).
export function sortItems(items, sortBy, { sold = false, prices = null, now = Date.now() } = {}) {
  const time = sold ? soldTime : acquiredTime;
  let [key, dir] = SORT_KEYS[sortBy] || [time, sortBy === 'oldest' ? 1 : -1];
  if (sortBy === 'gain-high' || sortBy === 'gain-low') {
    dir = sortBy === 'gain-high' ? -1 : 1;
    key = (it) => {
      const net = bestNet(prices, it, now);
      return net == null ? null : net - it.purchasePrice;
    };
  }
  return items
    .map((item) => ({ item, k: key(item) ?? null }))
    .sort((a, b) => (
      (a.k == null) - (b.k == null)
      || (a.k == null ? 0 : (a.k - b.k) * dir)
      || (b.item.id - a.item.id) * (sortBy === 'oldest' ? -1 : 1)
    ))
    .map((r) => r.item);
}

const sortKey = (tab) => `skinroi-sort-${tab}`;
const loadSort = (tab) => {
  try { return localStorage.getItem(sortKey(tab)) || 'newest'; } catch { return 'newest'; }
};

// Per tab: { search, filters }.
const remembered = {};
const recall = (tab) => remembered[tab] || { search: '', filters: NO_FILTERS };

export function usePortfolioView(items, activeTab, sellPrices = null) {
  const sold = activeTab === 'sold';
  const [views, setViews] = useState(() => ({ active: recall('active'), sold: recall('sold') }));
  const { search, filters } = views[activeTab];
  const [sorts, setSorts] = useState(() => ({ active: loadSort('active'), sold: loadSort('sold') }));
  const sortBy = sorts[activeTab];

  useEffect(() => { Object.assign(remembered, views); }, [views]);

  const setView = useCallback((patch) => {
    setViews((all) => ({ ...all, [activeTab]: { ...all[activeTab], ...patch } }));
  }, [activeTab]);
  const setSearchTerm = useCallback((value) => setView({ search: value }), [setView]);
  const setFilters = useCallback((value) => setView({ filters: value }), [setView]);
  const setSortBy = useCallback((value) => {
    setSorts((all) => ({ ...all, [activeTab]: value }));
    try { localStorage.setItem(sortKey(activeTab), value); } catch { /* private mode */ }
  }, [activeTab]);

  const tabItems = useMemo(() => items.filter((item) => !!item.sold === sold), [items, sold]);
  const choices = useMemo(() => filterChoices(tabItems), [tabItems]);
  const prices = sold ? null : sellPrices?.prices;
  const sortedItems = useMemo(
    () => sortItems(filterItems(tabItems, { search, filters }), sortBy, { sold, prices }),
    [tabItems, search, filters, sortBy, sold, prices],
  );

  return { searchTerm: search, setSearchTerm, filters, setFilters, choices, sortBy, setSortBy, sortedItems };
}
