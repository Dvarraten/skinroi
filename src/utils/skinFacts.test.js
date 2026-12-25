import fs from 'fs';
import path from 'path';
import { RARITIES, skinFacts, skinName } from './skinFacts';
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
