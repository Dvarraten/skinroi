// Public price pages, made to be found on Google. vercel.json sends these here:
//
//   /skins               all weapons      /api/items?skinPage=all
//   /skins/ak-47         one weapon       /api/items?skinPage=ak-47
//   /skins/ak-47-redline one skin         /api/items?skinPage=ak-47-redline
//   /armory              the Armory   /api/items?skinPage=armory
//   /markets, /markets/{market}        markets, market/{market}
//   /tools/fee-calculator              fee-calculator
//   /finishes/fade       one finish       /api/items?skinPage=finish/fade
//   /sitemap.xml         all of them      /api/items?skinSitemap=1
//
// Vercel's CDN keeps every page for 12 h, so a crawler that reads all of them
// costs one short function call per page and nothing in Redis (see prices.js).
import { appBaseUrl } from '../auth.js';
import { armoryPage } from './armory.js';
import { feeCalculatorPage, marketPage, marketsPage } from './markets.js';
import { marketBySlug } from './markets-data.js';
import { handleSkinPrices, loadSkinPrices } from './prices.js';
import { finishPage, missingPage, sitemap, skinPage, startPage, weaponPage } from './render.js';
import { finishBySlug, skinBySlug, weaponBySlug } from './skins.js';

const PAGE_S = 12 * 3600;
const NO_PRICES_S = 300;
const finishOfSlug = (slug) => (slug.startsWith('finish/') ? finishBySlug(slug.slice(7)) : null);

// Pages without prices: they only change with a deploy.
function fixedPage(slug) {
  if (slug === 'markets') return marketsPage;
  if (slug === 'fee-calculator') return feeCalculatorPage;
  const market = slug.startsWith('market/') && marketBySlug(slug.slice(7));
  return market ? (base) => marketPage(market, base) : null;
}

function render(slug, prices, base) {
  if (slug === 'all') return startPage(prices, base);
  if (slug === 'armory') return armoryPage(prices, base);
  const finish = finishOfSlug(slug);
  if (finish) return finishPage(finish, prices, base);
  const weapon = weaponBySlug(slug);
  if (weapon) return weaponPage(weapon, prices, base);
  return skinPage(skinBySlug(slug), prices, base);
}

export async function handleSkinPages(req, res) {
  if (req.query.skinPrices) return handleSkinPrices(req, res);
  if (!['GET', 'HEAD'].includes(req.method)) {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).json({ error: 'method not allowed' });
  }
  const base = appBaseUrl();
  if (req.query.skinSitemap) {
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    const listed = await loadSkinPrices();
    res.setHeader('Cache-Control', `public, max-age=0, s-maxage=${listed ? 86400 : NO_PRICES_S}`);
    return res.status(200).send(sitemap(base, listed));
  }

  const slug = String(req.query.skinPage).toLowerCase();
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  const fixed = fixedPage(slug);
  if (fixed) {
    res.setHeader('Cache-Control', `public, max-age=0, s-maxage=${PAGE_S}, stale-while-revalidate=86400`);
    return res.status(200).send(fixed(base));
  }
  if (slug !== 'all' && slug !== 'armory' && !finishOfSlug(slug) && !weaponBySlug(slug) && !skinBySlug(slug)) {
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=3600');
    return res.status(404).send(missingPage(base));
  }
  const prices = await loadSkinPrices();
  res.setHeader('Cache-Control', `public, max-age=0, s-maxage=${prices ? PAGE_S : NO_PRICES_S}, stale-while-revalidate=86400`);
  return res.status(200).send(render(slug, prices, base));
}
