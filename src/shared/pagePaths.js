// Addresses of the app's pages (utils/routes.js adds titles and lookups). The
// server reads them too: a Steam sign-in may only lead back to one of these.
// Every path here needs a rewrite to /index.html in vercel.json, so opening or
// reloading it works. Home, the start page, is "/" and not in the list.
export const PAGE_PATHS = {
  portfolio: '/portfolio',
  sold: '/sold',
  handleItems: '/trades',
  snipes: '/snipes',
  analytics: '/analytics',
  add: '/add',
  deposit: '/deposit',
  withdrawal: '/withdrawal',
  import: '/import',
  'update-inventory': '/update-inventory',
  about: '/about',
  settings: '/settings',
  connections: '/connections',
  watch: '/csfloat-watch',
  forum: '/forum-post',
  admin: '/statistics',
  recap: '/daily-recap',
  collection: '/collection',
};

const KNOWN = new Set(Object.values(PAGE_PATHS));

// The page's address if it is one of ours, else "/".
export function knownPath(value) {
  const path = typeof value === 'string' ? value.toLowerCase().replace(/\/+$/, '') : '';
  return KNOWN.has(path) ? path : '/';
}
