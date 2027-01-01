// What the sidebar links to, in the app (components/Sidebar.jsx) and on the public pages
// (api/_lib/skin-pages/sidebar.js). Each side gives the links their icons.

export const APP_HEADING = 'Track your profit';

// Opens the landing page (with the demo) also for someone who has used the demo or
// guest mode, who would otherwise come straight to the app (App.js). Signed in it is Home.
export const LANDING_LINK = '/?landing=1&utm_source=skin-page';

// "Sign in with Steam" on the public pages: lands on Import Inventory (api/auth/steam.js).
export const SIGN_IN_LINK = '/api/auth/steam?next=/import&src=skin-page';

// The app's main pages. page is its name in shared/pagePaths.js, null = Portfolio. Home has no
// link of its own: the logo opens it.
export const APP_MENU = [
  { page: null, path: '/portfolio', label: 'Portfolio' },
  { page: 'handleItems', path: '/trades', label: 'Trades' },
  { page: 'snipes', path: '/snipes', label: 'Snipes' },
  { page: 'analytics', path: '/analytics', label: 'Analytics' },
];

// The public pages, grouped. A new page is one line here, an icon on each side and its
// rewrite in vercel.json, so add it together with the page.
export const SITE_MENUS = [
  { heading: 'Tools', links: [
    { href: '/tools/pattern-checker', label: 'Pattern Checker' },
    { href: '/tools/trade-up-calculator', label: 'Trade Up Calculator' },
  ] },
  { heading: 'Explore', links: [
    { href: '/skins', label: 'Skin Prices' },
    { href: '/markets', label: 'Marketplaces' },
    { href: '/cases', label: 'Cases' },
    { href: '/collections', label: 'Collections' },
    { href: '/stickers', label: 'Stickers' },
    { href: '/charms', label: 'Charms' },
    { href: '/agents', label: 'Agents' },
    { href: '/patterns', label: 'Patterns' },
    { href: '/best', label: 'Cheapest Skins' },
    { href: '/loadouts', label: 'Loadouts' },
    { href: '/armory', label: 'Armory' },
  ] },
];
