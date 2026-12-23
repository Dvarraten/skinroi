import { buildDemoPortfolio, buildDemoSellPrices } from './demoPortfolio';
import {
  categoryOf, shortName, itemLabel, titleLabel, forumGroups, inventoryTree, titleOptions, stickerText, textEm,
  heldCounts, countChanges, cleanTradeUrl,
  forumBody, parseRareRules, roundTotal, DEFAULT_ICONS, itemsFromInventory, withInventoryDetails,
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
  expect(titleOptions(groups).slice(0, 2)).toEqual([
    '🔥 Karambit RUBY + Karambit Doppler P1 💎 $2.7K INV',
    '🚨 [H] Karambit RUBY ❤️ [W] OFFERS 🚨',
  ]);
});

test('builds titles and body from the demo portfolio', () => {
  const groups = forumGroups(buildDemoPortfolio(), buildDemoSellPrices().prices);
  const titles = titleOptions(groups);
  expect(titles).toHaveLength(6);
  expect(titles[0]).toMatch(/^🔥 .+ 💎 \$[\d.]+K INV$/);
  titles.forEach((t) => expect(t.length).toBeLessThanOrEqual(70));
  const body = forumBody(groups, { floats: true, prices: true, monospace: true, tradeUrl: 'https://steamcommunity.com/tradeoffer/new/?partner=1' });
  expect(body).toMatch(/\[code\][\s\S]*└── SKINS \(6\)[\s\S]*\[\/code\]/);
  expect(body).toMatch(/\[url=https:\/\/steamcommunity\.com\/tradeoffer\/new\/\?partner=1\]/);
});

test('parses emoticon rules and rounds totals', () => {
  expect(parseRareRules('Emerald = :emeraldgem:\nbad line\n Ruby=:redgem: ')).toEqual([
    { match: 'emerald', icon: ':emeraldgem:' }, { match: 'ruby', icon: ':redgem:' },
  ]);
  expect(roundTotal(20049)).toBe('$20K');
  expect(roundTotal(8449)).toBe('$8.4K');
  expect(roundTotal(9990)).toBe('$10K');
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

test('names the stickers and keeps stickered copies on their own line', () => {
  const kato = { name: 'Hellraisers (Holo) | Katowice 2015' };
  expect(stickerText([kato, kato, kato, kato])).toBe('4x Hellraisers (Holo) Katowice 2015');
  expect(stickerText([{ name: 'Crown (Foil)' }, kato, kato])).toBe('2x Hellraisers (Holo) Katowice 2015 + Crown (Foil)');
  expect(stickerText([{ name: 'Sticker' }, { stickerId: 5 }])).toBe('2 stickers');
  expect(stickerText(undefined)).toBe('');
  const ak = (extra) => item('AK-47 | Redline (Field-Tested)', extra);
  const tree = inventoryTree(forumGroups([ak(), ak(), ak({ stickers: [kato, kato, kato, kato], floatValue: 0.21, paintSeed: 77 })], null), { floats: true });
  expect(tree).toContain('2x AK-47 | Redline (FT)\n');
  expect(tree).toContain('AK-47 | Redline (FT) (4x Hellraisers (Holo) Katowice 2015) · 0.2100');
  expect(tree).not.toMatch(/seed/i);
});

test('opens and closes the post with the trade link', () => {
  const url = 'https://steamcommunity.com/tradeoffer/new/?partner=123&token=Ab_c-1';
  const groups = forumGroups([item('AK-47 | Redline (Field-Tested)')], null);
  const lines = forumBody(groups, { tradeUrl: ` ${url} ` }).split('\n');
  expect(lines[0]).toContain(`[url=${url}]`);
  expect(lines[lines.length - 1]).toBe(lines[0]);
  expect(cleanTradeUrl('https://steamcommunity.com.evil.test/tradeoffer/new/?partner=1')).toBe('');
  expect(forumBody(groups, { tradeUrl: 'nope' })).not.toContain('[url=');
});

test('follows the inventory: sold copies leave, changes are counted', () => {
  const rows = [
    { assetid: '1', name: 'AK-47 | Redline (Field-Tested)', tradable: true },
    { assetid: '2', name: 'AK-47 | Redline (Field-Tested)', tradable: true },
  ];
  const before = heldCounts(itemsFromInventory(rows, []));
  const after = heldCounts(itemsFromInventory(
    [...rows, { assetid: '3', name: 'AWP | Asiimov (Field-Tested)', tradable: true }],
    [item(rows[0].name, { assetid: '1', sold: true })]
  ));
  expect(countChanges(before, after)).toEqual({ added: 1, removed: 1 });
  expect(countChanges(before, before)).toEqual({ added: 0, removed: 0 });
});

test('keeps every row inside the forum column', () => {
  const st = (name, n = 1) => Array(n).fill({ name });
  const items = [
    item('AK-47 | Inheritance (Well-Worn)', { floatValue: 0.4443, stickers: [...st('FURIA (Holo) | Copenhagen 2024', 4), ...st('FalleN | Austin 2025')] }),
    item('AK-47 | Redline (Field-Tested)', { floatValue: 0.1595, stickers: st('HellRaisers (Holo) | Katowice 2015', 4), keychains: [{ name: 'Charm | Hot Sauce' }] }),
    item('AWP | Asiimov (Battle-Scarred)', { floatValue: 0.9979, stickers: st('Qikert (Holo) | Stockholm 2021', 4) }),
    item('Five-SeveN | Berries And Cherries (Factory New)', {
      floatValue: 0.0411, pending: true, stickers: [...st('Approaching Site (Foil)'), ...st("Romanov's Fire (Foil)"), ...st('Tornado Chaos (Foil)'), ...st('Natus Vincere (Holo) | Stockholm 2021', 2)],
    }),
  ];
  const groups = forumGroups(items, null);
  const text = (row) => row.replace(/^[\s│]*[├└]── /, '');
  const below = inventoryTree(groups, { floats: true });
  const short = inventoryTree(groups, { floats: true, longRows: 'short' });
  [below, short].forEach((tree) => tree.split('\n').forEach((row) => expect(textEm(text(row))).toBeLessThanOrEqual(34.5)));

  // A row that fits is left alone in both.
  [below, short].forEach((tree) => expect(tree).toContain('AWP | Asiimov (BS) (4x Qikert (Holo) Stockholm 2021) · 0.9979'));
  expect(below).toMatch(/├── AK-47 \| Redline \(FT\) · 0\.1595\n.*│.*└── 4x HellRaisers \(Holo\) Katowice 2015 · Hot Sauce charm\n/);
  // Nothing is left out below the item.
  ['Approaching Site (Foil)', "Romanov's Fire (Foil)", 'Tornado Chaos (Foil)', '2x Natus Vincere (Holo) Stockholm 2021', 'on hold'].forEach((t) => expect(below).toContain(t));
  expect(short.split('\n')).toHaveLength(2 + items.length);
  expect(short).toContain('AK-47 | Inheritance (WW) (4x FURIA Holo CPH 24 + 1 more) · 0.4443');
  expect(short).toMatch(/Five-SeveN .*(more|stickers)\)/);
});
