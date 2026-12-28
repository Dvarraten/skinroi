import { createDismissQueue } from './dismissQueue';

const tick = () => new Promise((r) => setTimeout(r, 0));

test('both sides of a swap go in one request', async () => {
  const post = jest.fn(async () => {});
  const q = createDismissQueue(post);
  q.add([{ assetid: '1', type: 'incoming' }]);
  q.add([{ assetid: '2', type: 'outgoing' }]);
  await tick();
  expect(post.mock.calls).toEqual([[[{ assetid: '1', type: 'incoming' }, { assetid: '2', type: 'outgoing' }]]]);
});

test('waits for the request that is out', async () => {
  const done = [];
  const post = jest.fn(() => new Promise((r) => { done.push(r); }));
  const q = createDismissQueue(post);
  q.add(['a']);
  await tick();
  q.add(['b']);
  q.add(['c']);
  await tick();
  expect(post).toHaveBeenCalledTimes(1);
  done[0]();
  await tick();
  expect(post.mock.calls[1]).toEqual([['b', 'c']]);
});

test('flush sends at once, and only once', async () => {
  const post = jest.fn(async () => {});
  const q = createDismissQueue(post);
  q.add(['a']);
  q.flush();
  expect(post).toHaveBeenCalledTimes(1);
  await tick();
  expect(post).toHaveBeenCalledTimes(1);
});
