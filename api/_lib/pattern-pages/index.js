// Public pattern pages, made to be found on Google. vercel.json sends these here:
//
//   /tools/pattern-checker     /api/items?patternPage=checker
//   /patterns                  /api/items?patternPage=all
//   /patterns/ak-47-case-hardened      /api/items?patternPage=ak-47-case-hardened
//
// The list is sorted by the skins' prices, which come through the CDN (skin-pages/prices.js).
// The others hold no prices and only change with a deploy, so the CDN keeps them a day.
import { appBaseUrl } from '../auth.js';
import { isPreview, loadSkinPrices } from '../skin-pages/prices.js';
import { missingPage } from '../skin-pages/render.js';
import { patternSkinBySlug } from './pages.js';
import { checkerPage, patternIndex, patternPage } from './render.js';

export async function handlePatternPages(req, res) {
  if (!['GET', 'HEAD'].includes(req.method)) {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).json({ error: 'method not allowed' });
  }
  const base = appBaseUrl();
  const slug = String(req.query.patternPage).toLowerCase();
  const skin = patternSkinBySlug(slug);
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  if (!skin && slug !== 'all' && slug !== 'checker') {
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=3600');
    return res.status(404).send(missingPage(base));
  }
  if (slug === 'all') {
    const prices = await loadSkinPrices();
    res.setHeader('Cache-Control', isPreview() ? 'no-store' : `public, max-age=0, s-maxage=${prices ? 12 * 3600 : 300}, stale-while-revalidate=86400`);
    return res.status(200).send(patternIndex(base, prices));
  }
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=86400, stale-while-revalidate=86400');
  if (skin) return res.status(200).send(patternPage(skin, base));
  return res.status(200).send(checkerPage(base));
}
