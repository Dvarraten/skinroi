import { buildDemoPortfolio, buildDemoSellPrices } from './demoPortfolio';
import { categoryOf, shortName, forumRows, inventoryTree, titleOptions, forumBody, TITLE_MAX } from './forumPost';

// Steam drops characters outside the Basic Multilingual Plane (most emoji).
const bmpOnly = (s) => [...s].every((ch) => ch.codePointAt(0) <= 0xffff);

test('sorts items into knives, gloves and skins', () => {
  expect(categoryOf('★ Karambit | Doppler (Factory New)')).toBe('knives');
  expect(categoryOf('★ Sport Gloves | Vice (Field-Tested)')).toBe('gloves');
  expect(categoryOf('★ Hand Wraps | Slaughter (Minimal Wear)')).toBe('gloves');
  expect(categoryOf('AK-47 | Redline (Field-Tested)')).toBe('skins');
  expect(shortName('★ StatTrak™ Karambit | Doppler (Factory New)')).toBe('ST™ Karambit | Doppler (FN)');
});

test('builds a tree, titles and body from held items only', () => {
  const items = buildDemoPortfolio();
  const rows = forumRows(items, buildDemoSellPrices().prices);
  expect(rows).toHaveLength(items.filter((i) => !i.sold).length);
  const tree = inventoryTree(rows, { floats: true, prices: true });
  expect(tree.split('\n')[0]).toBe('inventory/');
  expect(tree).toMatch(/├── ★ KNIVES \(1\)\n│ {3}└── Karambit \| Doppler \(FN\) · 0\.0123/);
  expect(tree).toMatch(/└── ⚡ SKINS \(6\)/);
  expect(tree).not.toMatch(/Redline/); // sold
  const titles = titleOptions(rows);
  expect(titles.length).toBeGreaterThan(2);
  titles.forEach((t) => { expect(t.length).toBeLessThanOrEqual(TITLE_MAX); expect(bmpOnly(t)).toBe(true); });
  const body = forumBody(rows, { floats: true, prices: true, tradeUrl: 'https://steamcommunity.com/tradeoffer/new/?partner=1' });
  expect(bmpOnly(body)).toBe(true);
  expect(body).toMatch(/\[code\][\s\S]*\[\/code\]/);
  expect(body).toMatch(/\[url=https:\/\/steamcommunity\.com\/tradeoffer\/new\/\?partner=1\]/);
});
