import { reloadForNewVersion } from './lazyPage';

test('a missing page file reloads the site, but not over and over', () => {
  sessionStorage.clear();
  const reload = jest.fn();
  const gone = new Error('ChunkLoadError');
  reloadForNewVersion(gone, 100_000, reload);
  expect(reload).toHaveBeenCalledTimes(1);
  expect(() => reloadForNewVersion(gone, 110_000, reload)).toThrow(gone);
  reloadForNewVersion(gone, 200_000, reload);
  expect(reload).toHaveBeenCalledTimes(2);
});
