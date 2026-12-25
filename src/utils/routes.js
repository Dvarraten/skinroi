// Addresses of the app's pages. `null` is Portfolio (Holding tab), 'sold' its
// Sold tab. Every path here needs a rewrite to /index.html in vercel.json, so
// opening or reloading it works.
export const PAGE_PATHS = {
  sold: '/sold',
  handleItems: '/trades',
  snipes: '/snipes',
  analytics: '/analytics',
  add: '/add',
  import: '/import',
  'update-inventory': '/update-inventory',
  about: '/about',
  settings: '/settings',
  connections: '/connections',
  watch: '/csfloat-watch',
  forum: '/forum-post',
  admin: '/statistics',
  collection: '/collection',
};

const PATH_PAGES = Object.fromEntries(Object.entries(PAGE_PATHS).map(([page, path]) => [path, page]));

export const pathFor = (page) => PAGE_PATHS[page] || '/';

// The page an address opens. The extension popup's older ?page=trades links
// still work; unknown addresses open Portfolio.
export function pageFromLocation({ pathname = '/', search = '' } = {}) {
  const path = pathname.replace(/\/+$/, '').toLowerCase() || '/';
  if (PATH_PAGES[path]) return PATH_PAGES[path];
  return new URLSearchParams(search).get('page') === 'trades' ? 'handleItems' : null;
}

const TITLES = {
  sold: 'Sold',
  handleItems: 'Trades',
  snipes: 'Snipes',
  analytics: 'Analytics',
  add: 'Add',
  import: 'Import inventory',
  'update-inventory': 'Update inventory',
  about: 'About',
  settings: 'Settings',
  connections: 'Marketplace connections',
  watch: 'CSFloat watch',
  forum: 'Forum post',
  admin: 'Site statistics',
  collection: 'Public collection',
};

// A public collection, /u/{name}: its own page outside the app (index.js).
export const publicCollectionName = (pathname) => /^\/u\/([^/]+)\/?$/.exec(pathname || '')?.[1].toLowerCase() || null;

// Browser tab title: "(3) Snipes · SkinROI", the number being trades that wait.
export function pageTitle(page, waiting = 0) {
  const name = `${TITLES[page] || 'Portfolio'} · SkinROI`;
  return waiting > 0 ? `(${waiting > 99 ? '99+' : waiting}) ${name}` : name;
}
