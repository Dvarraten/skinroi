import { PAGE_PATHS, pageFromLocation, pageTitle, pathFor } from './routes';
import vercel from '../../vercel.json';

test('every page has an address that leads back to it', () => {
  for (const page of ['home', null, ...Object.keys(PAGE_PATHS).filter((p) => p !== 'portfolio')]) {
    expect(pageFromLocation({ pathname: pathFor(page), search: '' })).toBe(page);
  }
  expect(pageFromLocation({ pathname: '/Trades/' })).toBe('handleItems');
  expect(pathFor('home')).toBe('/');
  expect(pathFor(null)).toBe('/portfolio');
  expect(pageFromLocation({ pathname: '/nope' })).toBe('home');
});

test('the extension popup\'s ?page= links still work', () => {
  expect(pageFromLocation({ pathname: '/', search: '?page=trades' })).toBe('handleItems');
  expect(pageFromLocation({ pathname: '/', search: '?page=portfolio' })).toBe(null);
});

test('vercel.json serves the app on every address', () => {
  const served = vercel.rewrites.filter((r) => r.destination === '/index.html').map((r) => r.source);
  expect(served).toEqual(expect.arrayContaining(Object.values(PAGE_PATHS)));
});

test('tab title counts waiting trades', () => {
  expect(pageTitle('home')).toBe('Home · SkinROI');
  expect(pageTitle(null)).toBe('Portfolio · SkinROI');
  expect(pageTitle('snipes', 3)).toBe('(3) Snipes · SkinROI');
  expect(pageTitle('handleItems', 140)).toBe('(99+) Trades · SkinROI');
});
