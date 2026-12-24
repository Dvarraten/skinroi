import { NO_MARKS, dealKey, pruneMarks, withMark } from './snipeMarks';

test('marks are per deal and price', () => {
  const deal = { id: 'csfloat:1', priceUsd: 10 };
  const marks = withMark(NO_MARKS, 'hidden', dealKey(deal), true, 100);
  expect(marks.hidden[dealKey(deal)]).toBe(100);
  expect(marks.hidden[dealKey({ ...deal, priceUsd: 9.5 })]).toBeUndefined();
  expect(withMark(marks, 'hidden', dealKey(deal), false)).toEqual(NO_MARKS);
});

test('old and broken marks are dropped', () => {
  const day = 24 * 60 * 60 * 1000;
  expect(pruneMarks({ opened: { a: 0, b: 2 * day }, hidden: null }, 3 * day)).toEqual({ opened: { b: 2 * day }, hidden: {} });
  expect(pruneMarks(null)).toEqual(NO_MARKS);
});
