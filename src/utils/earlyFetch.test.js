import { earlyFetch, markSignedIn, startEarly, wasSignedIn } from './earlyFetch';

const answer = (name, ok = true) => ({ ok, name });
beforeEach(() => { global.fetch = jest.fn(); });
afterEach(() => { delete global.fetch; });

test('an early answer is used once, then fetched as usual', async () => {
  fetch.mockResolvedValueOnce(answer('early')).mockResolvedValueOnce(answer('later'));
  startEarly(['/a']);
  expect((await earlyFetch('/a')).name).toBe('early');
  expect((await earlyFetch('/a')).name).toBe('later');
  expect(fetch).toHaveBeenCalledTimes(2);
});

test('a failed or old early answer is asked for again', async () => {
  fetch.mockResolvedValueOnce(answer('error', false)).mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(answer('old')).mockResolvedValue(answer('fresh'));
  startEarly(['/a', '/b']);
  startEarly(['/c'], 1000);
  expect((await earlyFetch('/a')).name).toBe('fresh');
  expect((await earlyFetch('/b')).name).toBe('fresh');
  expect((await earlyFetch('/c', undefined, 60_000)).name).toBe('fresh');
});

test('the signed-in mark is gone after signing out', () => {
  markSignedIn(true);
  expect(wasSignedIn()).toBe(true);
  markSignedIn(false);
  expect(wasSignedIn()).toBe(false);
});
