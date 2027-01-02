// The app's sidebar on the public pages, so a click on Tools or Explore doesn't lose it.
// It must look like components/Sidebar.jsx: same links (shared/siteMenus.js), sizes and
// colours. The pages are the same file for everybody (the CDN keeps them), so what
// depends on the visitor (theme, account, the owner's pages) is filled in by page.js.
import { APP_HEADING, APP_MENU, SIGN_IN_LINK, SITE_MENUS } from '../../../src/shared/siteMenus.js';
import { ARMORY } from './armory-data.js';
import { COLORS } from './colors.js';
import { ICONS, STEAM } from './icons.js';
import { CASES, COLLECTIONS } from './items-data.js';
import { GROUPS } from './skins.js';

const NEWEST = 8;
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const cap = (word) => word[0].toUpperCase() + word.slice(1);
// "SMGs and heavy" → "smgs-and-heavy": the id of a page's section.
export const anchor = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-');

const LOGO = '<svg viewBox="0 0 48 48" width="26" height="26" aria-hidden="true"><mask id="s"><rect width="48" height="48" fill="white"/><path d="M32.5 15.5H21.25a5.25 5.25 0 0 0 0 10.5h5.5a5.25 5.25 0 0 1 0 10.5H15.5" fill="none" stroke="black" stroke-width="4.6" stroke-linecap="round"/></mask><rect x="3" y="3" width="42" height="42" rx="11" fill="currentColor" mask="url(#s)"/></svg>';
const icon = (name, size = 16) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;

// The buttons under the open page's link: [address, label]. An address with a # is a
// section of that page. A long list (cases, collections) shows the newest.
export const SUB_MENUS = {
  '/skins': [...GROUPS.map((g) => [`/skins#${anchor(g)}`, g.replace('heavy', 'Heavy')]), ['/skins#finishes', 'Finishes']],
  '/cases': CASES.slice(0, NEWEST).map((c) => [`/cases/${c.slug}`, c.title]),
  '/collections': COLLECTIONS.slice(0, NEWEST).map((c) => [`/collections/${c.slug}`, c.title.replace(/ Collection$/, '')]),
  '/patterns': [['/patterns#fade', 'Fade Skins'], ['/patterns#blue', 'Blue Gem Skins']],
  '/best': [['/best#knives', 'Knives'], ['/best#gloves', 'Gloves'], ['/best#weapon-skins', 'Weapon Skins']],
  '/loadouts': ['cheap', ...COLORS].map((c) => [`/loadouts/${c}`, c === 'cheap' ? 'Cheapest' : cap(c)]),
  '/armory': ARMORY.map((r) => [`/armory#${r.slug}`, r.title.replace(/^The /, '')]),
};
// Pages whose address doesn't start with their section's.
const PARENTS = { '/finishes': '/skins' };

// The link in the menu a page belongs under: "/skins/ak-47" → "/skins".
export function sectionOf(path) {
  const first = `/${path.split('/')[1]}`;
  return first === '/tools' ? path : PARENTS[first] || first;
}

function subMenu(section, path, sub, name) {
  const items = SUB_MENUS[section];
  if (!items) return '';
  // An open page that isn't among them (an older case) gets a button of its own.
  const all = path === section || items.some(([href]) => href === sub) ? items : [[path, name], ...items];
  return `<ul>${all.map(([href, label]) => `<li><a href="${esc(href)}"${href === path ? ' aria-current="page"' : href === sub ? ' aria-current="true"' : ''}>${esc(label)}</a></li>`).join('')}</ul>`;
}

const link = (href, label, attrs = '') => `<a href="${href}"${attrs}>${icon(href)}<span>${label}</span></a>`;
// Without an account these open the landing page, so they are nothing for Google.
const appLinks = () => APP_MENU.map(({ path, label }) => link(path, label, ' rel="nofollow"')).join('');

// The account menu: the app's (components/Sidebar.jsx) without what needs the server.
const ACCOUNT_MENU = [['/settings', 'Settings'], ['/connections', 'Marketplace Connections'], ['/collection', 'Public Collection']];

// `sub` is the button to mark when the page has no button of its own (a skin marks its
// weapon group), `name` what to call the page if it needs one.
export function sidebar({ path, sub = path, name = '' }) {
  const section = sectionOf(path);
  // On phones #menu opens from the top bar's button (popover: no script needed).
  return `<aside class="side">
<a class="logo" href="/" aria-label="SkinROI home">${LOGO}<span>skin<b>roi</b></span></a>
<div id="menu" popover>
<nav class="app" aria-label="Main"><p>${APP_HEADING}</p>${appLinks()}</nav>
<nav aria-label="Tools and pages">${SITE_MENUS.map(({ heading, links }) => `<p>${heading}</p>${links.map(({ href, label }) => (href === section
    ? `${link(href, label, ` class="open" aria-current="${href === path ? 'page' : 'true'}"`)}${subMenu(section, path, sub, name)}`
    : link(href, label))).join('')}`).join('')}</nav>
</div>
<div class="tools"><button type="button" class="menu-button" popovertarget="menu" aria-label="Tools and pages">${icon('menu')}</button><button type="button" data-theme-button aria-label="Switch between light and dark"><span class="on-dark">${icon('sun')}</span><span class="on-light">${icon('moon')}</span></button><a class="member" href="/about" rel="nofollow" aria-label="About SkinROI">${icon('about')}</a></div>
<a class="button guest" href="${esc(SIGN_IN_LINK)}" rel="nofollow">${STEAM}<span>Sign in<span class="wide"> with Steam</span></span></a>
<button type="button" class="account member" popovertarget="account" aria-label="Account"><i>${icon('user', 14)}</i><span data-account>Account</span></button>
<div id="account" class="member" popover>${ACCOUNT_MENU.map(([href, label]) => link(href, label, ' rel="nofollow"')).join('')}<button type="button" data-sign-out>${icon('sign-out')}<span>Sign out</span></button></div>
</aside>`;
}

export const tabBar = () => `<nav class="tabbar" aria-label="App">${appLinks()}</nav>`;
