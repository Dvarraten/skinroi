import { steamSized, CARD_IMAGE_SIZE } from './itemImages';

const BASE = 'https://community.akamai.steamstatic.com/economy/image/i0CoZ81Ui0m-9KwlBY1L_18';

test('every Steam picture is asked for in the same 4:3 size', () => {
  expect(steamSized(BASE)).toBe(`${BASE}/${CARD_IMAGE_SIZE}`);
  expect(steamSized(`${BASE}/96fx96f`)).toBe(`${BASE}/${CARD_IMAGE_SIZE}`);
  expect(steamSized(`${BASE}/256fx256f/`)).toBe(`${BASE}/${CARD_IMAGE_SIZE}`);
  expect(steamSized(`${BASE}/360x360`)).toBe(`${BASE}/${CARD_IMAGE_SIZE}`);
});

test('other pictures are left alone', () => {
  expect(steamSized('https://cdn.steamstatic.com/apps/730/icons/econ/x.png')).toBe('https://cdn.steamstatic.com/apps/730/icons/econ/x.png');
  expect(steamSized(null)).toBe(null);
});
