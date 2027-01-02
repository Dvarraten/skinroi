import { subMenu } from './subMenus';

const menu = (route, more = {}) => subMenu(route, { tab: null, hasSwaps: false, setTab: () => {}, openPage: () => {}, ...more });
const current = (items) => items.filter((i) => i.current).map((i) => i.label);

test('the open tab is marked, the first one until another is picked', () => {
  expect(current(menu(null))).toEqual(['Holding']);
  expect(current(menu('sold'))).toEqual(['Sold']);
  expect(current(menu('handleItems'))).toEqual(['Incoming']);
  expect(current(menu('watch', { tab: 'daily' }))).toEqual(['Daily']);
  expect(current(menu('admin'))).toEqual(['Overview']);
});

test('Swaps is only there when there is one, and pages without tabs have no buttons', () => {
  expect(menu('handleItems').map((i) => i.label)).toEqual(['Incoming', 'Outgoing']);
  expect(menu('handleItems', { hasSwaps: true })).toHaveLength(3);
  expect(menu('snipes')).toEqual([]);
});
