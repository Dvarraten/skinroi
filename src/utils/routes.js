// Which page an address opens, and the tab titles. 'home' is the start page, `null` is
// Portfolio (Holding tab) and 'sold' its Sold tab. The addresses are in shared/pagePaths.js.
import { PAGE_PATHS } from '../shared/pagePaths';

export { PAGE_PATHS };

const PATH_PAGES = Object.fromEntries(Object.entries(PAGE_PATHS).map(([page, path]) => [path, page === 'portfolio' ? null : page]));

export const pathFor = (page) => (page === 'home' ? '/' : PAGE_PATHS[page || 'portfolio'] || '/');

// The page an address opens. The extension popup's older ?page=trades links
// still work; unknown addresses open Home.
export function pageFromLocation({ pathname = '/', search = '' } = {}) {
  const path = pathname.replace(/\/+$/, '').toLowerCase() || '/';
  if (path in PATH_PAGES) return PATH_PAGES[path];
  const asked = new URLSearchParams(search).get('page');
  return asked === 'trades' ? 'handleItems' : asked === 'portfolio' ? null : 'home';
}

const TITLES = {
  home: 'Home',
  sold: 'Sold',
  handleItems: 'Trades',
  snipes: 'Snipes',
  analytics: 'Analytics',
  add: 'Add',
  deposit: 'Deposit',
  withdrawal: 'Withdrawal',
  import: 'Import Inventory',
  'update-inventory': 'Update Inventory',
  about: 'About',
  settings: 'Settings',
  connections: 'Marketplace Connections',
  watch: 'CSFloat Watch',
  forum: 'Forum Post',
  admin: 'Site Statistics',
  recap: 'Daily Recap',
  collection: 'Public Collection',
};

// A public collection, /u/{name}: its own page outside the app (index.js).
export const publicCollectionName = (pathname) => /^\/u\/([^/]+)\/?$/.exec(pathname || '')?.[1].toLowerCase() || null;

// The landing page's title, which Google shows; the same as in public/index.html.
export const LANDING_TITLE = 'SkinROI: CS2 skin portfolio and profit tracker';

// Browser tab title: "(3) Snipes · SkinROI", the number being trades that wait.
export function pageTitle(page, waiting = 0) {
  const name = `${TITLES[page] || 'Portfolio'} · SkinROI`;
  return waiting > 0 ? `(${waiting > 99 ? '99+' : waiting}) ${name}` : name;
}
