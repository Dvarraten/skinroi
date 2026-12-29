import vercel from '../../vercel.json';
import { SITE_LINKS } from './siteLinks';

test('every linked page has a rewrite, so no link leads nowhere', () => {
  const sources = vercel.rewrites.map((r) => r.source);
  SITE_LINKS.flatMap((g) => g.links).forEach(({ href }) => expect(sources).toContain(href));
});
