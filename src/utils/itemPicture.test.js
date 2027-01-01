import { finishOf, ownRow, pictureTarget, placeSides } from './itemPicture';
import { decodeInspectLink, encodeInspectItem } from '../shared/inspectLink';

const AK = 'AK-47 | Redline (Field-Tested)';
const FINISHES = [
  [7, 282, 'AK-47 | Redline'],
  [507, 415, '★ Karambit | Doppler'],
  [507, 418, '★ Karambit | Doppler'],
];
const item = (extra = {}) => ({ id: 1, itemName: AK, floatValue: 0.21, paintSeed: 387, ...extra });
const ask = (saved, rows = []) => pictureTarget(saved, { rows: async () => rows, finishes: async () => FINISHES });

test('the float, the pattern and StatTrak go to the 3D view', async () => {
  const { inspect, note } = await ask(item({ itemName: `StatTrak™ ${AK}` }));
  const seen = decodeInspectLink(inspect);
  expect([seen.defIndex, seen.paintIndex, seen.seed, seen.statTrak]).toEqual([7, 282, 387, true]);
  expect(seen.float).toBeCloseTo(0.21, 6);
  expect(note).toMatch(/shows 0/);
  expect((await ask(item())).note).toBe('');
});

test('stickers and charms by id go along, and their places are said to be standard', async () => {
  const plain = (await ask(item())).inspect;
  const { inspect, note } = await ask(item({ stickers: [{ stickerId: 5293, slot: 2, wear: 0.5 }], keychains: [{ stickerId: 7 }] }));
  // Field 12: slot 2, id 5293, wear 0.5. Field 20: slot 0, id 7.
  expect(inspect).toContain('620A080210AD291D0000003F');
  expect(inspect).toContain('A2010408001007');
  expect(inspect.length).toBeGreaterThan(plain.length);
  expect(note).toMatch(/standard places/);
});

test("Steam's own data on the copy wins when it has stickers", async () => {
  const own = encodeInspectItem({ defIndex: 7, paintIndex: 282, seed: 387, float: 0.21 });
  const stickers = [{ stickerId: 1, slot: 0 }];
  const row = { assetid: '9', name: AK, floatValue: 0.21, inspect: own };
  expect(await ask(item({ stickers }), [row])).toMatchObject({ inspect: own, note: '' });
  // Sold, or from the demo: not looked up.
  expect((await ask(item({ stickers, sold: true }), [row])).inspect).not.toBe(own);
  expect((await ask(item({ stickers, demo: true }), [row])).inspect).not.toBe(own);
});

test('a missing float is taken from Steam, and without one there is no picture', async () => {
  const bare = { id: 1, itemName: AK, assetid: '9' };
  expect((await ask(bare, [{ assetid: '9', name: AK, floatValue: 0.3, paintSeed: 4 }])).item.floatValue).toBe(0.3);
  expect(await ask(bare)).toEqual({ problem: 'float' });
});

test('a Doppler needs its phase, and an unknown skin has no picture', async () => {
  const knife = item({ itemName: '★ Karambit | Doppler (Factory New)', floatValue: 0.01 });
  expect(await ask(knife)).toEqual({ problem: 'phase' });
  expect(finishOf({ ...knife, paintIndex: 418 }, FINISHES)[1]).toBe(418);
  expect(finishOf({ ...knife, itemName: '★ Karambit | Doppler Ruby (Factory New)' }, FINISHES)[1]).toBe(415);
  expect(await ask(item({ itemName: 'AK-47 | Nothing (Field-Tested)' }))).toEqual({ problem: 'skin' });
});

test('a copy is found by its asset id, else by its float, never by name alone', () => {
  const rows = [{ assetid: '1', name: AK, floatValue: 0.3 }, { assetid: '2', name: AK, floatValue: 0.21 }];
  expect(ownRow(item({ assetid: '1' }), rows).assetid).toBe('1');
  expect(ownRow(item(), rows).assetid).toBe('2');
  expect(ownRow(item({ floatValue: 0.5 }), rows)).toBe(null);
});

test('guns go above each other and knives side by side, inside the stage', () => {
  const stage = { x: 0, y: 0, w: 1760, h: 780 };
  const [a, b] = placeSides([{ width: 1600, height: 500 }, { width: 1600, height: 500 }], stage);
  expect([a.x === b.x, b.y > a.y + a.h]).toEqual([true, true]);
  const [c, d] = placeSides([{ width: 300, height: 1600 }, { width: 300, height: 1600 }], stage);
  expect([c.y === d.y, d.x > c.x + c.w, c.h <= 780.01]).toEqual([true, true, true]);
});
