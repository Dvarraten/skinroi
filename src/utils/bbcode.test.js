import { parseBBCode } from './bbcode';

test('nested tags, links and emoticons', () => {
  expect(parseBBCode('[h2]➤ [url=https://x.y/?a=1]OFFER[/url][/h2]\n:gem: Knife')).toEqual([
    { tag: 'h2', children: ['➤ ', { tag: 'url', value: 'https://x.y/?a=1', children: ['OFFER'] }] },
    '\n', { emoticon: 'gem' }, ' Knife',
  ]);
});

test('list items close each other', () => {
  expect(parseBBCode('[list][*] A[*] B[/list]end')).toEqual([
    { tag: 'list', children: [{ tag: '*', children: [' A'] }, { tag: '*', children: [' B'] }] }, 'end',
  ]);
});

test('code keeps everything as text', () => {
  expect(parseBBCode('[code]:gem: [b]x[/code]')).toEqual([{ tag: 'code', children: [':gem: [b]x'] }]);
});
