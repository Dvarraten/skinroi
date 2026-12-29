// The public pages, grouped. The app's sidebar (components/siteLinks.js, which gives each its
// icon) and the header of the public pages (api/_lib/skin-pages/render.js) both show this
// list, so a new page is one line here. It needs its rewrite in vercel.json, so add it
// together with the page. headerOnly keeps the sidebar short.
export const SITE_MENUS = [
  { heading: 'Tools', links: [
    { href: '/tools/pattern-checker', label: 'Pattern Checker' },
    { href: '/tools/fee-calculator', label: 'Fee Calculator' },
    { href: '/tools/trade-up-calculator', label: 'Trade Up Calculator' },
  ] },
  { heading: 'Explore', links: [
    { href: '/skins', label: 'Skin Prices' },
    { href: '/markets', label: 'Marketplaces' },
    { href: '/cases', label: 'Cases' },
    { href: '/collections', label: 'Collections' },
    { href: '/stickers', label: 'Stickers' },
    { href: '/charms', label: 'Charms', headerOnly: true },
    { href: '/agents', label: 'Agents', headerOnly: true },
    { href: '/patterns', label: 'Patterns' },
    { href: '/best', label: 'Cheapest Skins' },
    { href: '/loadouts', label: 'Loadouts' },
    { href: '/armory', label: 'Armory' },
  ] },
];
