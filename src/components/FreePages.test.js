import { MARKET_LOGOS } from './FreePages';
import { MARKET_INFO } from '../../api/_lib/csm/markets';

const fs = require('fs');
const path = require('path');

test('the landing page shows every market the prices come from, each with a logo', () => {
  expect([...MARKET_LOGOS].sort()).toEqual(Object.values(MARKET_INFO).map((m) => m.id).sort());
  const missing = MARKET_LOGOS.filter((id) => !fs.existsSync(path.join(__dirname, '../../public/skin-pages', `${id}.webp`)));
  expect(missing).toEqual([]);
});
