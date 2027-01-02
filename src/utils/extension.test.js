import { canInstallExtension, connectsItself, extensionMissingHere, extensionStore, extensionVersionHere } from './extension';

afterEach(() => { delete document.documentElement.dataset.skinroiExtension; });

test('the version the extension leaves on the page says it is installed', () => {
  expect(extensionVersionHere()).toBe(null);
  expect(extensionMissingHere()).toBe(true);
  document.documentElement.dataset.skinroiExtension = '0.8.2';
  expect(extensionVersionHere()).toBe('0.8.2');
  expect(extensionMissingHere()).toBe(false);
});

test('phones and tablets are never asked to install it', () => {
  const can = (userAgent, maxTouchPoints = 0) => canInstallExtension({ userAgent, maxTouchPoints });
  expect(can('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140', 10)).toBe(true);
  expect(can('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')).toBe(true);
  expect(can('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe(false);
  expect(can('Mozilla/5.0 (Linux; Android 15) Mobile')).toBe(false);
  expect(can('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)')).toBe(false);
});

test('each browser gets its own store', () => {
  const store = (userAgent) => extensionStore({ userAgent }).browser;
  expect(store('Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:146.0) Gecko/20100101 Firefox/146.0')).toBe('Firefox');
  expect(store('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140 Safari/537.36 Edg/140')).toBe('Chrome');
});

test('only newer extensions take the code from the page', () => {
  const which = ['0.9.6', '0.8.12', '0.9.7', '0.9.10', '0.10.0', '1.0', null].filter((v) => connectsItself(v));
  expect(which).toEqual(['0.9.7', '0.9.10', '0.10.0', '1.0']);
});
