import { patternKind, patternPercent, lacksPattern } from '../shared/patternPercent';
import { BLUE_TABLE } from '../shared/blueTable';
import { needsDetails } from './inventoryDetails';
import { planCsfloatDetails } from './csfloatDetails';
import { forumBody, forumGroups } from './forumPost';

test('knows which skins have a fade or blue percentage', () => {
  expect(patternKind('★ StatTrak™ Karambit | Fade (Factory New)')).toBe('fade');
  expect(patternKind('Galil AR | Amber Fade (Field-Tested)')).toBe('fade');
  expect(patternKind('Five-SeveN | Heat Treated (Minimal Wear)')).toBe('blue');
  expect(patternKind('★ Karambit | Marble Fade (Factory New)')).toBe(null);
  expect(patternKind('M4A4 | Faded Zebra (Field-Tested)')).toBe(null);
  expect(patternKind('★ Specialist Gloves | Fade (Field-Tested)')).toBe(null);
  expect(patternKind(undefined)).toBe(null);
});

// Expected values come from csgo-fade-percentage-calculator 2.0.0.
test.each([
  ['★ Karambit | Fade (Factory New)', 0, 95.1],
  ['★ Karambit | Fade (Factory New)', 412, 100],
  ['★ Karambit | Fade (Factory New)', 1000, 98.6],
  ['★ Butterfly Knife | Fade (Factory New)', 0, 84.9],
  ['★ Butterfly Knife | Fade (Factory New)', 412, 80],
  ['★ Butterfly Knife | Fade (Factory New)', 1000, 81.4],
  ['AWP | Fade (Factory New)', 0, 95.1],
  ['AWP | Fade (Factory New)', 412, 100],
  ['AWP | Fade (Factory New)', 1000, 98.6],
  ['MP7 | Fade (Factory New)', 0, 88.4],
  ['MP7 | Fade (Factory New)', 412, 86.2],
  ['MP7 | Fade (Factory New)', 1000, 83.7],
  ['M4A1-S | Fade (Factory New)', 0, 88.3],
  ['M4A1-S | Fade (Factory New)', 412, 86.8],
  ['M4A1-S | Fade (Factory New)', 1000, 83.8],
  ['Glock-18 | Fade (Factory New)', 0, 84.9],
  ['Glock-18 | Fade (Factory New)', 412, 80],
  ['Glock-18 | Fade (Factory New)', 1000, 81.4],
  ['P2000 | Amber Fade (Factory New)', 0, 84.9],
  ['P2000 | Amber Fade (Factory New)', 412, 80],
  ['P2000 | Amber Fade (Factory New)', 1000, 81.4],
  ['SSG 08 | Acid Fade (Factory New)', 0, 86.6],
  ['SSG 08 | Acid Fade (Factory New)', 412, 82.9],
  ['SSG 08 | Acid Fade (Factory New)', 1000, 82.3],
])('fade of %s #%i is %f', (name, seed, percent) => {
  expect(patternPercent(name, seed).percent).toBeCloseTo(percent, 5);
});

test('blue comes from the table, with the other side in the detail', () => {
  const p = patternPercent('★ StatTrak™ Karambit | Case Hardened (Field-Tested)', 387, BLUE_TABLE);
  expect(p.text).toBe('Blue 97.7%');
  expect(p.detail).toMatch(/^Playside 97\.7%, backside [\d.]+% blue$/);
  expect(patternPercent('Desert Eagle | Heat Treated (Factory New)', 490, BLUE_TABLE).text).toBe('Blue 76.9%');
  // Every row holds two characters for each of the 1001 seeds.
  for (const finish of Object.values(BLUE_TABLE)) {
    for (const sides of Object.values(finish)) {
      for (const row of Object.values(sides)) expect(row).toHaveLength(2002);
    }
  }
});

test('no percentage without a seed, table or matching skin', () => {
  expect(patternPercent('★ Karambit | Fade (Factory New)', null)).toBe(null);
  expect(patternPercent('★ Karambit | Fade (Factory New)', 1001)).toBe(null);
  expect(patternPercent('AK-47 | Case Hardened (Field-Tested)', 661)).toBe(null);
  expect(patternPercent('AK-47 | Redline (Field-Tested)', 661, BLUE_TABLE)).toBe(null);
  expect(lacksPattern('★ Karambit | Fade (Factory New)', undefined)).toBe(true);
  expect(lacksPattern('AK-47 | Redline (Field-Tested)', undefined)).toBe(false);
});

test('a Fade with a float but no seed gets its seed filled in', () => {
  const item = { id: 1, itemName: '★ Karambit | Fade (Factory New)', floatValue: 0.012345678, sold: false };
  expect(needsDetails(item)).toBe(true);
  expect(needsDetails({ ...item, paintSeed: 412 })).toBe(false);
  const bought = [{ name: item.itemName, floatValue: 0.012345678, paintSeed: 412 }];
  expect(planCsfloatDetails([item], bought).get(1)).toEqual({ paintSeed: 412 });
});

test('the forum post lists the percentages, best first', () => {
  const fade = (paintSeed) => ({ itemName: 'Glock-18 | Fade (Factory New)', purchasePrice: 100, paintSeed, sold: false });
  const body = forumBody(forumGroups([fade(0), fade(943)], null), { floats: false });
  expect(body).toMatch(/2x Glock-18 \| Fade \(FN\) · Fade [\d.]+% \/ [\d.]+%/);
  const [, a, b] = body.match(/Fade ([\d.]+)% \/ ([\d.]+)%/);
  expect(Number(a)).toBeGreaterThan(Number(b));
});
