// The buttons under the open page's link in the sidebar, the same as the tabs on the page.
// The public pages have theirs in api/_lib/skin-pages/sidebar.js.
export const TRADE_TABS = [
  { value: 'incoming', label: 'Incoming' },
  { value: 'outgoing', label: 'Outgoing' },
  { value: 'swaps', label: 'Swaps' },
];
export const WATCH_TABS = [
  { value: 'alerts', label: 'Alerts' },
  { value: 'results', label: 'Results' },
  { value: 'daily', label: 'Daily' },
  { value: 'undercut', label: 'Undercut' },
];
export const STATS_TABS = [
  { value: 'overview', label: 'Overview' },
  { value: 'visitors', label: 'Visitors' },
  { value: 'accounts', label: 'Accounts' },
  { value: 'daily', label: 'Daily' },
];

// [{ label, current, onOpen }] for a page, or [] when it has none. `tab` is the page's
// open tab (null = its first); Portfolio's tabs are pages of their own.
export function subMenu(route, { tab, hasSwaps, setTab, openPage }) {
  if (!route || route === 'sold') {
    return [
      { label: 'Holding', current: !route, onOpen: () => openPage(null) },
      { label: 'Sold', current: route === 'sold', onOpen: () => openPage('sold') },
    ];
  }
  const tabs = {
    handleItems: TRADE_TABS.filter((t) => t.value !== 'swaps' || hasSwaps || tab === 'swaps'),
    watch: WATCH_TABS,
    admin: STATS_TABS,
  }[route] || [];
  return tabs.map(({ value, label }, i) => ({
    label, current: tab ? tab === value : i === 0, onOpen: () => setTab(value),
  }));
}
