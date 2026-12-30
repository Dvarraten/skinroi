// Public price pages, made to be found on Google. vercel.json sends these here:
//
//   /skins               all weapons      /api/items?skinPage=all
//   /skins/ak-47         one weapon       /api/items?skinPage=ak-47
//   /skins/ak-47-redline one skin         /api/items?skinPage=ak-47-redline
//   /skins/ak-47-redline/field-tested     …?skinPage=ak-47-redline/field-tested
//   /armory              the Armory   /api/items?skinPage=armory
//   /portfolio-tracker   the tracker  /api/items?skinPage=portfolio-tracker
//   /markets, /markets/{market}        markets, market/{market}
//   /tools/fee-calculator              fee-calculator
//   /finishes/fade       one finish       /api/items?skinPage=finish/fade
//   /best, /best/{list}  price lists      /api/items?skinPage=best, best/{list}
//   /loadouts(/{colour}) loadouts         /api/items?skinPage=loadouts, loadouts/{colour}
//   /cases, /cases/{case}              /api/items?skinPage=cases, case/{case}
//   /collections, /collections/{name}  … collections, collection/{name}
//   /stickers, /stickers/{set}         … stickers, stickers/{set}
//   /charms, /agents                   … charms, agents
//   /sitemap.xml         all of them      /api/items?skinSitemap=1
//
// Vercel's CDN keeps every page for 12 h, so a crawler that reads all of them
// costs one short function call per page and nothing in Redis (see prices.js).
import { appBaseUrl } from '../auth.js';
import { armoryPage } from './armory.js';
import { findItemPage } from './item-index.js';
import { itemPage } from './items.js';
import { feeCalculatorPage, marketPage, marketsPage } from './markets.js';
import { marketBySlug } from './markets-data.js';
import { bestPage, listBySlug, listPageFor, listPaths, loadoutBySlug, loadoutPage, loadoutsPage } from './lists.js';
import { trackerPage } from './portfolio.js';
import { handleSkinPrices, isPreview, loadAllPrices, loadSkinPrices } from './prices.js';
import { finishPage, missingPage, sitemap, skinPage, startPage, versionPage, weaponPage } from './render.js';
import { finishBySlug, skinBySlug, versionBySlug, weaponBySlug } from './skins.js';

const PAGE_S = 12 * 3600;
const NO_PRICES_S = 300;
const finishOfSlug = (slug) => (slug.startsWith('finish/') ? finishBySlug(slug.slice(7)) : null);

// Pages without prices: they only change with a deploy.
function fixedPage(slug) {
  if (slug === 'portfolio-tracker') return trackerPage;
  if (slug === 'markets') return marketsPage;
  if (slug === 'fee-calculator') return feeCalculatorPage;
  const market = slug.startsWith('market/') && marketBySlug(slug.slice(7));
  return market ? (base) => marketPage(market, base) : null;
}

// The page for /best… and /loadouts…, or null.
function listsPageOf(slug) {
  if (slug === 'best') return bestPage;
  if (slug === 'loadouts') return loadoutsPage;
  const [kind, name, ...rest] = slug.split('/');
  if (rest.length) return null;
  const entry = kind === 'best' ? listBySlug(name) : null;
  if (entry) return (prices, base) => listPageFor(entry, prices, base);
  const loadout = kind === 'loadouts' ? loadoutBySlug(name) : null;
  return loadout ? (prices, base) => loadoutPage(loadout, prices, base) : null;
}

function render(slug, prices, base) {
  const lists = listsPageOf(slug);
  if (lists) return lists(prices, base);
  if (slug === 'all') return startPage(prices, base);
  if (slug === 'armory') return armoryPage(prices, base);
  const finish = finishOfSlug(slug);
  if (finish) return finishPage(finish, prices, base);
  const weapon = weaponBySlug(slug);
  if (weapon) return weaponPage(weapon, prices, base);
  const version = versionBySlug(slug);
  if (version) return versionPage(version, prices, base);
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
    const [listed, items] = await Promise.all([loadSkinPrices(), loadSkinPrices('items')]);
    res.setHeader('Cache-Control', `public, max-age=0, s-maxage=${listed ? 86400 : NO_PRICES_S}`);
    return res.status(200).send(sitemap(base, listed, items, listPaths(listed)));
  }

  const slug = String(req.query.skinPage).toLowerCase();
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  const fixed = fixedPage(slug);
  if (fixed) {
    res.setHeader('Cache-Control', `public, max-age=0, s-maxage=${PAGE_S}, stale-while-revalidate=86400`);
    return res.status(200).send(fixed(base));
  }
  const item = findItemPage(slug);
  if (!item && slug !== 'all' && slug !== 'armory' && !finishOfSlug(slug) && !listsPageOf(slug) && !weaponBySlug(slug) && !skinBySlug(slug) && !versionBySlug(slug)) {
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=3600');
    return res.status(404).send(missingPage(base));
  }
  // Stickers, charms and agents are all in the second answer.
  const own = item && ['stickers', 'set', 'charms', 'agents'].includes(item.kind);
  const prices = await (item ? (own ? loadSkinPrices('items') : loadAllPrices()) : loadSkinPrices());
  // A preview's prices come in while it is being looked at.
  res.setHeader('Cache-Control', isPreview() ? 'no-store' : `public, max-age=0, s-maxage=${prices ? PAGE_S : NO_PRICES_S}, stale-while-revalidate=86400`);
  return res.status(200).send(item ? itemPage(item, prices, base) : render(slug, prices, base));
}
