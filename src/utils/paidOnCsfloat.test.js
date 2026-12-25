import { csfloatPaid } from './paidOnCsfloat';

const g = (key, name, floatValue) => ({ key, name, floatValue });

test('fills in the price by name and float, the latest purchase first', () => {
  const paid = csfloatPaid(
    [g('a', 'AK', 0.25), g('b', 'AK', 0.3), g('c', 'AWP', 0.25), g('d', 'AK', null)],
    [{ name: 'AK', floatValue: 0.25, price: 10, at: 1 }, { name: 'AK', floatValue: 0.2500000001, price: 12, at: 2 }],
  );
  expect([...paid]).toEqual([['a', { price: 12, at: 2 }]]);
});
