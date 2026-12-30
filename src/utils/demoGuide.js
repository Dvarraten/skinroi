// The demo's guided tour (components/DemoGuide.jsx): what each step says, which
// page it belongs to, and which button it marks.

// Set for the browser tab once the tour is finished or closed.
export const GUIDE_DONE_KEY = 'skinroi-demo-guide-done';

const nav = (page) => `[data-nav-target="${page || 'portfolio'}"]`;
const BOX_BUTTON = '[data-guide="box-button"]';

// page:   null is Portfolio; a step without one can show on any page
// target: the button to press, which is marked and moves a little
// about:  what the box explains and stands beside, when that isn't the button itself
// own:    the button is in the box itself
// open:   a tab to switch to first
// act:    the step is done by clicking the target, so it has no Next button
// to:     the page the target opens; the box has a button for it when the target is off screen
// side:   where the box goes first: 'below' keeps the card beside the target free, 'above'
//         keeps clear of the toasts at the bottom of a phone
// phoneAbout: a smaller part where `about` fills a phone's screen
// dim:    the rest of the screen is darkened, for a click in the menu
// go:     what it says while the visitor is on another page
export const GUIDE_STEPS = [
  {
    id: 'import', act: true, dim: true, target: '[data-guide="import"]', to: 'import',
    title: 'Start with Import Inventory',
    text: 'It adds the skins you already have on Steam. Click it to try with example skins.',
  },
  {
    id: 'add', act: true, page: 'import', target: '[data-guide="import-add"]',
    title: 'Import your whole inventory',
    text: 'Everything is picked and priced for this demo. Click a skin to leave it out, or add them all.',
  },
  {
    id: 'portfolio', act: true, page: null, target: nav('handleItems'), to: 'handleItems', about: '.item-card',
    title: 'Your skins are now in Portfolio',
    text: 'See what you paid, today\'s price and your profit after fees. Click Trades to go on.',
    go: { title: 'Your skins are added', text: 'Click Portfolio to see them.' },
  },
  {
    id: 'incoming', act: true, side: 'below', page: 'handleItems', target: '[data-guide="trade-add"]', about: '.trade-card', open: '[data-guide="trades-incoming"]',
    title: 'Trades come in by themselves',
    text: 'The browser extension finds the skins you get, and fills in what you paid on CSFloat. Click Add on all three.',
  },
  {
    id: 'outgoing', act: true, side: 'below', page: 'handleItems', target: '[data-guide="trade-sell"]', about: '.trade-card', open: '[data-guide="trades-outgoing"]',
    title: 'Now sell them',
    text: 'Skins you trade away are under Outgoing. Click Mark sold on all three to see your profit after fees.',
  },
  {
    id: 'sold', act: true, page: 'handleItems', target: nav('snipes'), to: 'snipes', about: '[data-guide="recent"]', phoneAbout: '[data-guide="recent"] li', side: 'above',
    title: 'There is your profit',
    text: 'Every sale shows what you made after fees. It is counted in Portfolio and Analytics too. Click Snipes to go on.',
  },
  {
    id: 'snipes', act: true, page: 'snipes', target: nav('analytics'), to: 'analytics', about: '.snipe-row',
    title: 'Snipes finds skins to buy',
    text: 'Skins listed for less than they sell for on another market, with the profit after fees. Click Analytics to go on.',
  },
  {
    id: 'analytics', own: true, page: 'analytics', target: BOX_BUTTON, about: 'main section',
    title: 'Analytics shows how it\'s going',
    text: 'Your profit over time, your best sales and what your inventory is worth.',
  },
  {
    id: 'end', own: true, target: BOX_BUTTON,
    title: 'That\'s SkinROI',
    text: 'Keep exploring, or start with your own skins.',
  },
];

const at = (id) => GUIDE_STEPS.findIndex((s) => s.id === id);
const AFTER_IMPORT = at('portfolio');

// Portfolio's Sold tab has an address of its own but is still Portfolio.
const pageOf = (route) => (route === 'sold' ? null : route || null);

export const onStepPage = (step, route) => step.page === undefined || step.page === pageOf(route);

// The visitor clicks around as they like: adding the skins finishes the import
// steps, and opening a later step's page moves the tour there. On Trades,
// `trades` is what is left to do ('add', 'sell' or null, demoTradesLeft).
export function guideStepFor(index, { route, imported, trades = null }) {
  const now = stepForPage(index, { route, imported });
  if (GUIDE_STEPS[now].page !== 'handleItems' || !onStepPage(GUIDE_STEPS[now], route)) return now;
  if (trades === null) return at('sold');
  return trades === 'sell' ? at('outgoing') : now;
}

function stepForPage(index, { route, imported }) {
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
export function placeGuide(rect, box, view, { side = null } = {}) {
  const right = view.width - box.width - EDGE;
  const bottom = view.height - box.height - EDGE;
  if (rect) {
    const top = clamp(rect.top, EDGE, bottom);
    const left = clamp(rect.left + rect.width / 2 - box.width / 2, EDGE, right);
    const above = { left, top: rect.top - GAP - box.height };
    if (side === 'above' && above.top >= EDGE) return above;
    if (side !== 'below' && rect.right + GAP <= right) return { left: rect.right + GAP, top };
    if (rect.bottom + GAP <= bottom) return { left, top: rect.bottom + GAP };
    if (above.top >= EDGE) return above;
    if (rect.left - GAP - box.width >= EDGE) return { left: rect.left - GAP - box.width, top };
  }
  return { left: Math.max(EDGE, right), top: Math.max(EDGE, bottom - (view.dock || 0)) };
}
