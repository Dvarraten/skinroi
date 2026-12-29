// The public trade up calculator. vercel.json sends its page here:
//
//   /tools/trade-up-calculator   /api/items?tradeUp=page
//
// and public/trade-up/trade-up.js reads
//
//   /api/items?tradeUp=data      the skins and today's lowest prices
//   /api/items?tradeUp=images    a picture per skin
//
// The prices are the skin pages' own, read through the CDN, so none of this
// reaches Redis.
import { appBaseUrl } from '../auth.js';
import { loadSkinPrices } from '../skin-pages/prices.js';
import { tradeUpData, tradeUpImages } from './data.js';
import { tradeUpPage } from './render.js';

const PRICES_S = 6 * 3600;
const NO_PRICES_S = 300;
const IMAGES_S = 86400;
const forPrices = (prices) => `public, max-age=0, s-maxage=${prices ? PRICES_S : NO_PRICES_S}${prices ? ', stale-while-revalidate=86400' : ''}`;

export async function handleTradeUp(req, res) {
  if (!['GET', 'HEAD'].includes(req.method)) {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).json({ error: 'method not allowed' });
  }
  const what = String(req.query.tradeUp);
  if (!['page', 'data', 'images'].includes(what)) return res.status(404).json({ error: 'not found' });
  // Other parameters would each get their own copy in the CDN's cache. The page
  // takes them, since shared links come with all sorts of tracking ones.
  if (what !== 'page' && Object.keys(req.query).length > 1) return res.status(400).json({ error: 'unknown parameter' });

  if (what === 'images') {
    res.setHeader('Cache-Control', `public, max-age=0, s-maxage=${IMAGES_S}`);
    return res.json(tradeUpImages());
  }
  const prices = await loadSkinPrices();
  res.setHeader('Cache-Control', forPrices(prices));
  if (what === 'data') return res.json(tradeUpData(prices));
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  return res.status(200).send(tradeUpPage(prices, appBaseUrl()));
}
