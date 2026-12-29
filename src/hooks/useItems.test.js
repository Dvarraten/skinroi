import { act, renderHook, waitFor } from '@testing-library/react';
import { useItems } from './useItems';

const json = (body, status = 200) => Promise.resolve({ ok: status < 400, status, json: async () => body });
const ITEM = { id: 1, itemName: 'AK-47 | Slate (Field-Tested)', purchasePrice: 5 };
let answer;
const saves = () => fetch.mock.calls.filter(([, init]) => init?.method === 'POST');

beforeEach(() => {
  jest.useFakeTimers();
  localStorage.clear();
  global.fetch = jest.fn((url, init) => (init?.method === 'POST' ? json({ ok: true, version: 5 }) : answer()));
});
afterEach(() => { jest.useRealTimers(); delete global.fetch; });

const load = async () => {
  const view = renderHook(() => useItems('76561198000000001'));
  await waitFor(() => expect(view.result.current.itemsLoading).toBe(false));
  return view;
};
const later = () => act(async () => { jest.advanceTimersByTime(3000); });

test('a loaded portfolio is not saved back until something changes', async () => {
  answer = () => json({ items: [ITEM], version: 4 });
  const { result } = await load();
  await later();
  expect(saves()).toHaveLength(0);
  act(() => result.current.setItems((prev) => [{ ...ITEM, id: 2 }, ...prev]));
  await later();
  expect(saves()).toHaveLength(1);
  expect(JSON.parse(saves()[0][1].body)).toMatchObject({ baseVersion: 4, items: [{ id: 2 }, { id: 1 }] });
});

test('a list the server filled in is saved once', async () => {
  answer = () => json({ items: [ITEM], version: 4, changed: true });
  await load();
  await later();
  expect(saves()).toHaveLength(1);
});

test('an error answer never overwrites the stored portfolio', async () => {
  answer = () => json({ error: 'SkinROI database unavailable' }, 500);
  const { result } = await load();
  await later();
  expect(result.current.portfolioReady).toBe(false);
  expect(saves()).toHaveLength(0);
});

test("this browser's items move to a new account", async () => {
  localStorage.setItem('cs2-trading-items', JSON.stringify([ITEM]));
  answer = () => json({ items: [], firstLogin: true });
  await load();
  await later();
  expect(JSON.parse(saves()[0][1].body).items).toEqual([ITEM]);
});

test('leaving the page warns while a change is not saved yet', async () => {
  answer = () => json({ items: [ITEM], version: 4 });
  const { result } = await load();
  const leave = () => {
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  };
  expect(leave()).toBe(false);
  act(() => result.current.setItems([]));
  expect(leave()).toBe(true);
  await later();
  expect(leave()).toBe(false);
});
