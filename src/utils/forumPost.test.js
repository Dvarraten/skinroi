import { buildDemoPortfolio, buildDemoSellPrices } from './demoPortfolio';
import {
  categoryOf, shortName, itemLabel, titleLabel, forumGroups, inventoryTree, titleOptions, mainTitle,
  forumBody, parseRareRules, roundTotal, TITLE_MAX, DEFAULT_ICONS, itemsFromInventory, withInventoryDetails,
} from './forumPost';

const item = (itemName, extra = {}) => ({ itemName, purchasePrice: 100, sold: false, ...extra });

test('sorts items into knives, gloves and skins', () => {
  expect(categoryOf('★ Karambit | Doppler (Factory New)')).toBe('knives');
  expect(categoryOf('★ Sport Gloves | Vice (Field-Tested)')).toBe('gloves');
  expect(categoryOf('★ Hand Wraps | Slaughter (Minimal Wear)')).toBe('gloves');
  expect(categoryOf('AK-47 | Redline (Field-Tested)')).toBe('skins');
  expect(shortName('★ StatTrak™ Karambit | Doppler (Factory New)')).toBe('ST™ Karambit | Doppler (FN)');
});

test('shows Doppler phases from the name or the paint index', () => {
  const emerald = item('★ Butterfly Knife | Gamma Doppler (Factory New)', { paintIndex: 568 });
  expect(itemLabel(emerald)).toBe('Butterfly Knife | Gamma Doppler Emerald (FN)');
  expect(titleLabel(emerald)).toBe('Butterfly EMERALD');
  expect(titleLabel(item('★ Karambit | Doppler Phase 2 (Factory New)'))).toBe('Karambit Doppler P2');
  expect(titleLabel(item('★ Sport Gloves | Vice (Field-Tested)'))).toBe('Sport Gloves Vice');
});

test('groups copies, keeps phases apart and leaves out cheap items', () => {
  const items = [
    item('AK-47 | Slate (Field-Tested)', { purchasePrice: 6, floatValue: 0.3 }),
    item('AK-47 | Slate (Field-Tested)', { purchasePrice: 6, floatValue: 0.2 }),
    item('★ Karambit | Doppler (Factory New)', { paintIndex: 415, purchasePrice: 2000 }),
    item('★ Karambit | Doppler (Factory New)', { paintIndex: 418, purchasePrice: 700 }),
    item('P250 | Sand Dune (Field-Tested)', { purchasePrice: 0.1 }),
    item('AWP | Dragon Lore (Factory New)', { sold: true }),
  ];
  const groups = forumGroups(items, null, { minPrice: 5 });
  expect(groups.map((g) => [g.label, g.count])).toEqual([
    ['Karambit | Doppler Ruby (FN)', 1],
    ['Karambit | Doppler Phase 1 (FN)', 1],
    ['AK-47 | Slate (FT)', 2],
  ]);
  const tree = inventoryTree(groups, { floats: true, icons: { ...DEFAULT_ICONS, rare: 'Ruby = :redgem:' } });
  expect(tree).toContain(':redgem: Karambit | Doppler Ruby (FN)');
  expect(tree).toContain('🔪 Karambit | Doppler Phase 1 (FN)');
  expect(tree).toContain('2x AK-47 | Slate (FT) · 0.2000 / 0.3000');
  expect(tree).toContain(' '); // indent survives Steam's space squashing
  expect(mainTitle(groups)).toBe('🔥 $2,700 inv - Karambit RUBY, Karambit Doppler P1, 2x AK-47 Slate 🔥');
});

test('builds titles and body from the demo portfolio', () => {
  const groups = forumGroups(buildDemoPortfolio(), buildDemoSellPrices().prices);
  const titles = titleOptions(groups);
  expect(titles[0]).toMatch(/^🔥 \$\d[\d,]* inv - Sport Gloves Vice, Karambit Doppler, /);
  titles.forEach((t) => expect(t.length).toBeLessThanOrEqual(TITLE_MAX));
  const body = forumBody(groups, { floats: true, prices: true, monospace: true, tradeUrl: 'https://steamcommunity.com/tradeoffer/new/?partner=1' });
  expect(body).toMatch(/\[code\][\s\S]*└── SKINS \(6\)[\s\S]*\[\/code\]/);
  expect(body).toMatch(/\[url=https:\/\/steamcommunity\.com\/tradeoffer\/new\/\?partner=1\]/);
});

test('parses emoticon rules and rounds totals', () => {
  expect(parseRareRules('Emerald = :emeraldgem:\nbad line\n Ruby=:redgem: ')).toEqual([
    { match: 'emerald', icon: ':emeraldgem:' }, { match: 'ruby', icon: ':redgem:' },
  ]);
  expect(roundTotal(20049)).toBe('$20,000');
  expect(roundTotal(950.4)).toBe('$950');
});

test('uses the Steam inventory for phases, floats and trade holds', () => {
  const rows = [
    { assetid: '1', name: '★ Butterfly Knife | Gamma Doppler (Factory New)', paintIndex: 568, floatValue: 0.008, tradable: true },
    { assetid: '2', name: 'AK-47 | Slate (Field-Tested)', floatValue: 0.25, tradable: false },
  ];
  const portfolio = [item('★ Butterfly Knife | Gamma Doppler (Factory New)', { purchasePrice: 9000 })];
  const inv = itemsFromInventory(rows, portfolio);
  expect(inv[0]).toMatchObject({ itemName: rows[0].name, paintIndex: 568, purchasePrice: 9000, pending: false });
  expect(inv[1].pending).toBe(true);
  const enriched = withInventoryDetails(portfolio, rows);
  expect(itemLabel(enriched[0])).toBe('Butterfly Knife | Gamma Doppler Emerald (FN)');
  expect(forumBody(forumGroups(inv, null), {})).toMatch(/1 KNIFE ✦ 1 SKIN ✦/);
  expect(forumBody(forumGroups([...inv, { ...inv[1], id: 'x' }], null), {})).toMatch(/2 SKINS/);
});
