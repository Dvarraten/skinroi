import { mainScript, watchForNewVersion } from './newVersion';

const page = (hash) => `<script defer="defer" src="/static/js/runtime.1.js"></script><script defer="defer" src="/static/js/main.${hash}.js"></script>`;
const comeBack = async () => {
  document.dispatchEvent(new Event('visibilitychange'));
  await new Promise((r) => setTimeout(r, 0));
};

test('reads the main script from the page', () => {
  expect(mainScript(page('ab12'))).toBe('/static/js/main.ab12.js');
  expect(mainScript('<html></html>')).toBeNull();
});

test('says so when a new version is out, not before 10 min and not when offline', async () => {
  let time = 0;
  const onNew = jest.fn();
  global.fetch = jest.fn(async () => ({ ok: true, text: async () => page('old1') }));
  const stop = watchForNewVersion(onNew, { now: () => time, running: '/static/js/main.old1.js' });
  await comeBack();
  expect(global.fetch).not.toHaveBeenCalled();
  time += 11 * 60_000;
  await comeBack();
  expect(onNew).not.toHaveBeenCalled();
  global.fetch.mockRejectedValueOnce(new Error('offline'));
  time += 11 * 60_000;
  await comeBack();
  expect(onNew).not.toHaveBeenCalled();
  global.fetch.mockResolvedValue({ ok: true, text: async () => page('new2') });
  time += 11 * 60_000;
  await comeBack();
  expect(onNew).toHaveBeenCalledTimes(1);
  stop();
  time += 11 * 60_000;
  await comeBack();
  expect(onNew).toHaveBeenCalledTimes(1);
});
