// The demo's guided tour (components/DemoGuide.jsx): what each step says, which
// page it belongs to, and which part of that page it points at.

// Set for the browser tab once the tour is finished or closed.
export const GUIDE_DONE_KEY = 'skinroi-demo-guide-done';

const nav = (page) => `[data-nav-target="${page || 'portfolio'}"]`;

// page:   null is Portfolio; a step without one can show on any page
// target: what the box points at on that page
// open:   a tab to switch to first
// act:    the step is done by clicking the target, so it has no Next button
// dim:    the rest of the screen is darkened, for a click in the menu
// go:     what it says while the visitor is on another page
export const GUIDE_STEPS = [
  {
    id: 'import', act: true, dim: true, target: '[data-guide="import"]', to: 'import',
    title: 'Start with Import Inventory',
    text: 'It reads the skins you already have on Steam, so you don\'t type them in one by one. Click it to try with example skins.',
  },
  {
    id: 'add', act: true, page: 'import', target: '[data-guide="import-add"]',
    title: 'Import your whole inventory',
    text: 'All your skins are picked, and the prices are filled in for this demo. Click a skin to leave it out, or add them all to your portfolio.',
  },
  {
    id: 'portfolio', page: null, target: '.item-card',
    title: 'Your skins are now in Portfolio',
    text: 'Each card shows what you paid, what the skin sells for today and your profit after fees.',
    go: { title: 'Your skins are added', text: 'Click Portfolio to see them.' },
  },
  {
    id: 'incoming', page: 'handleItems', target: '.trade-card', open: '[data-guide="trades-incoming"]',
    title: 'Trades come in by themselves',
    text: 'The browser extension finds skins you get in Steam trades. CSFloat prices are filled in, for other trades you type the price. Click Add and the skin is in Portfolio.',
  },
  {
    id: 'outgoing', page: 'handleItems', target: '.trade-card', open: '[data-guide="trades-outgoing"]',
    title: 'Sold skins work the same way',
    text: 'Skins you trade away are under Outgoing, matched to the one you bought. Check the price, click Mark sold and the profit is worked out after fees.',
  },
  {
    id: 'snipes', page: 'snipes', target: '.snipe-row',
    title: 'Snipes finds skins to buy',
    text: 'Skins listed for less than they sell for on another market, with the profit after fees.',
  },
  {
    id: 'analytics', page: 'analytics', target: 'main section',
    title: 'Analytics shows how it\'s going',
    text: 'Your profit over time, your best sales and what your inventory is worth.',
  },
  {
    id: 'end', target: '[data-guide="sign-in"]',
    title: 'That\'s SkinROI',
    text: 'Keep trying things in the demo, or sign in with Steam to start with your own skins.',
  },
];

const at = (id) => GUIDE_STEPS.findIndex((s) => s.id === id);
const AFTER_IMPORT = at('portfolio');

// Portfolio's Sold tab has an address of its own but is still Portfolio.
const pageOf = (route) => (route === 'sold' ? null : route || null);

export const onStepPage = (step, route) => step.page === undefined || step.page === pageOf(route);

// The visitor clicks around as they like: adding the skins finishes the import
// steps, and opening a later step's page moves the tour there.
export function guideStepFor(index, { route, imported }) {
  if (imported && index < AFTER_IMPORT) return AFTER_IMPORT;
  if (onStepPage(GUIDE_STEPS[index], route) && GUIDE_STEPS[index].page !== undefined) return index;
  if (GUIDE_STEPS[index].id === 'end') return index;
  const later = GUIDE_STEPS.findIndex((s, i) => i > index && s.page !== undefined && s.page === pageOf(route));
  return later > index && (imported || later < AFTER_IMPORT) ? later : index;
}

const NAMES = { import: 'Import Inventory', handleItems: 'Trades', snipes: 'Snipes', analytics: 'Analytics' };
const nameOf = (page) => NAMES[page] || 'Portfolio';

// What the box shows right now: the step itself, or the way back to its page.
export function guideView(step, route) {
  if (onStepPage(step, route)) return { ...step, away: false };
  const name = nameOf(step.page);
  return {
    id: step.id,
    away: true,
    act: true,
    dim: true,
    to: step.page,
    target: step.page === 'import' ? '[data-guide="import"]' : nav(step.page),
    title: step.go?.title || `Next: ${name}`,
    text: step.go?.text || `Click ${name} to go on with the tour.`,
  };
}

export const openLabel = (page) => `Open ${nameOf(page)}`;

const GAP = 12;
const EDGE = 12;
const clamp = (v, min, max) => Math.max(min, Math.min(v, Math.max(min, max)));

// Where the box goes: beside the target where there is room, else under or over
// it, else in the bottom right corner. `rect` and `box` in px.
export function placeGuide(rect, box, view) {
  const right = view.width - box.width - EDGE;
  const bottom = view.height - box.height - EDGE;
  if (rect) {
    const top = clamp(rect.top, EDGE, bottom);
    const left = clamp(rect.left + rect.width / 2 - box.width / 2, EDGE, right);
    if (rect.right + GAP <= right) return { left: rect.right + GAP, top };
    if (rect.bottom + GAP <= bottom) return { left, top: rect.bottom + GAP };
    if (rect.top - GAP - box.height >= EDGE) return { left, top: rect.top - GAP - box.height };
    if (rect.left - GAP - box.width >= EDGE) return { left: rect.left - GAP - box.width, top };
  }
  return { left: Math.max(EDGE, right), top: Math.max(EDGE, bottom - (view.dock || 0)) };
}
