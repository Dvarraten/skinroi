import { onboardingKey, setupNotice, snoozeNotice } from './setupNotice';

const ID = '1';
const paired = { connected: true };
const unpaired = { connected: false };
const at = (over) => setupNotice({ route: 'analytics', steamId: ID, demo: false, loading: false, extension: unpaired, tradesWaiting: 0, ...over });

beforeEach(() => localStorage.clear());

test('guests are asked to sign in on the tracking pages only, never in the demo', () => {
  ['home', null, 'sold', 'analytics'].forEach((route) => expect(at({ route, steamId: undefined, extension: null })).toBe('sign-in'));
  expect(at({ route: 'handleItems', steamId: undefined })).toBe(null);
  expect(at({ route: 'handleItems', steamId: undefined, tradesWaiting: 1 })).toBe('sign-in');
  expect(at({ route: 'about', steamId: undefined })).toBe(null);
  expect(at({ steamId: undefined, demo: true })).toBe(null);
  expect(at({ steamId: undefined, loading: true })).toBe(null);
});

test('the extension is suggested once the server says that it is not connected', () => {
  expect(at({})).toBe('extension');
  expect(at({ extension: null })).toBe(null);
  expect(at({ extension: paired })).toBe(null);
});

test('not where the page already asks for it', () => {
  expect(at({ route: null })).toBe(null);
  expect(at({ route: 'home' })).toBe(null);
  localStorage.setItem(onboardingKey(ID), '1');
  expect(at({ route: null })).toBe('extension');
  expect(at({ route: 'handleItems' })).toBe(null);
  expect(at({ route: 'handleItems', tradesWaiting: 2 })).toBe('extension');
});

test('closing it hides it for a week, for that account', () => {
  snoozeNotice('extension', ID);
  expect(at({})).toBe(null);
  expect(at({ steamId: '2' })).toBe('extension');
  localStorage.setItem(`skinroi-notice-extension-${ID}`, String(Date.now() - 8 * 24 * 60 * 60 * 1000));
  expect(at({})).toBe('extension');
});
