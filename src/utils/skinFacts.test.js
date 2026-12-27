import fs from 'fs';
import path from 'path';
import { floatColor, floatStep, RARITIES, skinFacts, skinName } from './skinFacts';
import { RARITY_COLORS } from '../themes/themes';

const table = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'public/skins.json'), 'utf8'));

test('one row for every wear, StatTrak™, Souvenir and Doppler phase', () => {
  expect(skinName('StatTrak™ AK-47 | Redline (Field-Tested)')).toBe('AK-47 | Redline');
  expect(skinName('Souvenir AWP | Dragon Lore (Factory New)')).toBe('AWP | Dragon Lore');
  expect(skinName('★ StatTrak™ Karambit | Doppler Phase 2 (Factory New)')).toBe('★ Karambit | Doppler');
});

test('rarity and float range from skins.json', () => {
  expect(skinFacts(table, 'AK-47 | Redline (Field-Tested)')).toEqual({ tier: 4, rarity: 'Classified', minFloat: 0.1, maxFloat: 0.7 });
  expect(skinFacts(table, '★ Karambit | Doppler Phase 2 (Factory New)').rarity).toBe('Rare Special Item');
  expect(skinFacts(table, 'Not a skin')).toBeNull();
  expect(skinFacts(null, 'AK-47 | Redline (Field-Tested)')).toBeNull();
});

test('every tier in the file has a name and a colour', () => {
  expect(RARITY_COLORS).toHaveLength(RARITIES.length);
  expect(Object.values(table).every(([tier]) => RARITIES[tier])).toBe(true);
});

test('a float is graded within its own wear, 0.03 a step in Field-Tested', () => {
  expect([0.15, 0.1799, 0.18, 0.2099, 0.21, 0.3799].map((v) => floatStep(v).step)).toEqual([0, 0, 1, 1, 2, 7]);
  expect(floatStep(0.069)).toEqual({ band: 'FN', step: 7 });
  expect(floatStep(0.07)).toEqual({ band: 'MW', step: 0 });
  expect(floatStep(1)).toEqual({ band: 'BS', step: 7 });
  expect(floatColor(0, 'green', 'amber', 'red')).toBe('color-mix(in oklab, amber 0%, green)');
  expect(floatColor(7, 'green', 'amber', 'red')).toBe('color-mix(in oklab, red 100%, amber)');
});
