import { heldByValue } from './collection';
import { publicCollectionName } from './routes';
import { collectionNameError, toCollectionName } from '../shared/collectionName';
import vercel from '../../vercel.json';

test('held items, most valuable first', () => {
  const items = [
    { id: 1, itemName: 'a', purchasePrice: 5 },
    { id: 2, itemName: 'b', purchasePrice: 50 },
    { id: 3, itemName: 'c', purchasePrice: 500, sold: true },
    { id: 4, isTransaction: true, purchasePrice: 900 },
  ];
  expect(heldByValue(items, null).map((i) => i.id)).toEqual([2, 1]);
});

test('typed names become addresses', () => {
  expect(toCollectionName('Åke_s Knives!')).toBe('ake-s-knives-');
  expect(collectionNameError('ake-s-knives')).toBe(null);
  expect(collectionNameError('a--b')).toMatch(/dashes/);
  expect(collectionNameError('support')).toMatch(/reserved/);
});

test('/u/{name} is served and recognised', () => {
  expect(publicCollectionName('/u/Ludde/')).toBe('ludde');
  expect(publicCollectionName('/u/')).toBe(null);
  expect(publicCollectionName('/trades')).toBe(null);
  expect(vercel.rewrites).toContainEqual({ source: '/u/:name', destination: '/index.html' });
});
