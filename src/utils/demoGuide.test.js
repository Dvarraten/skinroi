import { GUIDE_STEPS, guideStepFor, guideView, placeGuide } from './demoGuide';

const at = (id) => GUIDE_STEPS.findIndex((s) => s.id === id);
const step = (id, route, imported, trades = 'add') => GUIDE_STEPS[guideStepFor(at(id), { route, imported, trades })].id;

describe('guideStepFor', () => {
  test('follows the import from the menu click to Portfolio', () => {
    expect(step('import', null, false)).toBe('import');
    expect(step('import', 'import', false)).toBe('add');
    expect(step('add', 'import', true)).toBe('portfolio');
    expect(step('portfolio', null, true)).toBe('portfolio');
  });

  test('waits for the import when another page is opened first', () => {
    expect(step('import', 'snipes', false)).toBe('import');
    expect(step('add', 'handleItems', false)).toBe('add');
  });

  test('on Trades: add the skins, then sell them, then the profit', () => {
    expect(step('incoming', 'handleItems', true, 'add')).toBe('incoming');
    expect(step('incoming', 'handleItems', true, 'sell')).toBe('outgoing');
    expect(step('outgoing', 'handleItems', true, null)).toBe('sold');
    // Leaving Trades half way doesn't move the tour by itself.
    expect(step('incoming', null, true, 'sell')).toBe('incoming');
  });

  test('moves on when a later page is opened, never back', () => {
    expect(step('portfolio', 'handleItems', true)).toBe('incoming');
    expect(step('outgoing', 'handleItems', true)).toBe('outgoing');
    expect(step('incoming', 'analytics', true)).toBe('analytics');
    expect(step('analytics', 'snipes', true)).toBe('analytics');
    expect(step('end', 'handleItems', true)).toBe('end');
  });
});

describe('guideView', () => {
  test('points at the menu while the visitor is on another page', () => {
    const portfolio = GUIDE_STEPS[at('portfolio')];
    expect(guideView(portfolio, 'import')).toMatchObject({ away: true, title: 'Your skins are added', target: '[data-nav-target="portfolio"]' });
    expect(guideView(portfolio, 'sold').away).toBe(false);
    expect(guideView(GUIDE_STEPS[at('snipes')], null)).toMatchObject({ away: true, title: 'Next: Snipes', to: 'snipes' });
  });
});

test('the step after a page is explained marks the menu button of the next one', () => {
  const steps = GUIDE_STEPS.filter((s) => s.to && s.id !== 'import');
  expect(steps.map((s) => [s.id, s.target, s.act])).toEqual(steps.map((s) => [s.id, `[data-nav-target="${s.to}"]`, true]));
  expect(steps.map((s) => GUIDE_STEPS[guideStepFor(at(s.id), { route: s.to, imported: true, trades: 'add' })].page)).toEqual(steps.map((s) => s.to));
});

describe('placeGuide', () => {
  const box = { width: 320, height: 160 };
  const view = { width: 1440, height: 900 };
  const rect = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height });

  test('beside, under, over, else in the corner', () => {
    expect(placeGuide(rect(10, 200, 180, 36), box, view)).toEqual({ left: 202, top: 200 });
    expect(placeGuide(rect(220, 200, 1200, 70), box, view)).toEqual({ left: 660, top: 282 });
    expect(placeGuide(rect(1200, 840, 220, 36), box, view)).toEqual({ left: 1108, top: 668 });
    expect(placeGuide(rect(0, 0, 1440, 900), box, view)).toEqual({ left: 1108, top: 728 });
    expect(placeGuide(null, box, { ...view, dock: 72 })).toEqual({ left: 1108, top: 656 });
  });

  test('under the target when asked to, so the card beside it stays free', () => {
    expect(placeGuide(rect(220, 200, 280, 200), box, view, { side: 'below' })).toEqual({ left: 200, top: 412 });
    expect(placeGuide(rect(220, 400, 280, 80), box, view, { side: 'above' })).toEqual({ left: 200, top: 228 });
  });

  test('stays on a phone screen', () => {
    const p = placeGuide(rect(0, 780, 90, 56), { width: 320, height: 160 }, { width: 390, height: 784 });
    expect(p).toEqual({ left: 12, top: 608 });
  });
});
