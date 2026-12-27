// Public collection: skinroi.com/u/{name}, a page anyone can open with the
// held items its owner picked. Off until the owner publishes it.
//
//   GET  /api/items?collection=1        the owner's own settings, or null
//   POST /api/items?collection=1        { name, picks, showProfile, enabled }
//   GET  /api/items?publicCollection=x  what visitors see, no session needed
//   GET  /api/items?collectionPreview=x title and picture for Discord and other
//                                       apps that preview links (vercel.json sends
//                                       their bots here instead of to the site)
//
//   skinroi:pub:{steamId}       { name, picks, showProfile, enabled }
//   skinroi:pub-name:{name}     steamId; kept while the page is off, so nobody
//                               else can take over an address that was shared
//   skinroi:pub-page:{name}     the finished answer (5 min), so a visit doesn't
//                               read the whole portfolio
//
// publicItem lists every field that may leave: never prices, dates, markets,
// notes, asset ids or the Steam ID.
import { appBaseUrl, getSessionSteamId } from './auth.js';
import { withPortfolioPhase } from './doppler-phase.js';
import { getProfile } from './profile.js';
import { rateLimit } from './rate-limit.js';
import { getRedis } from './redis.js';
import { MAX_COLLECTION_ITEMS, collectionNameError } from '../../src/shared/collectionName.js';

const PAGE_TTL = 300;
const ownKey = (steamId) => `skinroi:pub:${steamId}`;
const nameKey = (name) => `skinroi:pub-name:${name}`;
const pageKey = (name) => `skinroi:pub-page:${name}`;

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const text = (v, max) => (typeof v === 'string' && v ? v.slice(0, max) : undefined);

// Only Steam's own pictures: a stored item can hold any address, and a visitor's
// browser would fetch it.
const STEAM_IMAGE = /^https:\/\/[a-z0-9.-]+\.steamstatic\.com\//;
const steamImage = (v) => (typeof v === 'string' && v.length < 1000 && (STEAM_IMAGE.test(v) || /^[\w-]+$/.test(v)) ? v : undefined);

const publicSticker = (s) => ({
  stickerId: num(Number(s?.stickerId)) || undefined,
  name: text(s?.name, 120),
  image: steamImage(s?.image),
  wear: num(s?.wear),
  slot: num(s?.slot),
});

const list = (v) => (Array.isArray(v) && v.length ? v.slice(0, 6).map(publicSticker) : undefined);

export function publicItem(item) {
  const it = withPortfolioPhase(item);
  return {
    itemName: text(it.itemName, 200),
    iconUrl: steamImage(it.iconUrl),
    floatValue: num(it.floatValue),
    paintSeed: num(it.paintSeed),
    paintIndex: num(it.paintIndex),
    stickers: list(it.stickers),
    keychains: list(it.keychains),
  };
}

// The picked items in the picked order, without those sold or removed since.
export function pickedItems(items, picks) {
  const held = new Map((Array.isArray(items) ? items : [])
    .filter((i) => i && !i.sold && !i.isTransaction && i.itemName)
    .map((i) => [String(i.id), i]));
  return picks.map((id) => held.get(id)).filter(Boolean).map(publicItem);
}

function cleanPicks(raw) {
  if (!Array.isArray(raw)) return [];
  const ids = raw.filter((id) => ['string', 'number'].includes(typeof id)).map(String).filter((id) => id.length <= 40);
  return [...new Set(ids)].slice(0, MAX_COLLECTION_ITEMS);
}

export async function handleCollection(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const steamId = await getSessionSteamId(req);
  if (!steamId) return res.status(401).json({ error: 'not authenticated' });
  const redis = getRedis();

  if (req.method === 'GET') return res.json({ collection: await redis.get(ownKey(steamId)) });
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'method not allowed' });
  }
  if (!rateLimit(req, res, 'collection-save', { limit: 20 })) return undefined;

  const next = {
    name: req.body?.name,
    picks: cleanPicks(req.body?.picks),
    showProfile: req.body?.showProfile === true,
    enabled: req.body?.enabled === true,
  };
  const problem = collectionNameError(next.name);
  if (problem) return res.status(400).json({ error: problem });
  if (next.enabled && !next.picks.length) return res.status(400).json({ error: 'Pick at least one item' });

  const before = await redis.get(ownKey(steamId));
  if (before?.name !== next.name) {
    const claimed = await redis.set(nameKey(next.name), steamId, { nx: true });
    if (!claimed && String(await redis.get(nameKey(next.name))) !== steamId) {
      return res.status(409).json({ error: 'That name is taken' });
    }
  }
  await redis.set(ownKey(steamId), next);
  // The old address stops working and the saved answers are made again.
  const stale = [pageKey(next.name)];
  if (before?.name && before.name !== next.name) stale.push(nameKey(before.name), pageKey(before.name));
  await redis.del(...stale);
  return res.json({ ok: true, collection: next });
}

// What visitors get for a name, null when there is no such page or it is off.
async function readPage(name) {
  if (collectionNameError(name)) return null;
  const redis = getRedis();
  const ready = await redis.get(pageKey(name));
  if (ready) return ready;

  const owner = await redis.get(nameKey(name));
  if (!owner) return null;
  const steamId = String(owner);
  const [collection, items] = await redis.mget(ownKey(steamId), `skinroi:items:${steamId}`);
  if (!collection?.enabled || collection.name !== name) return null;

  const profile = collection.showProfile ? await getProfile(steamId).catch(() => null) : null;
  const page = {
    name,
    owner: profile?.personaName ? { name: profile.personaName, avatarUrl: steamImage(profile.avatarUrl) || null } : null,
    items: pickedItems(items, collection.picks || []),
  };
  await redis.set(pageKey(name), page, { ex: PAGE_TTL });
  return page;
}

export async function handlePublicCollection(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'method not allowed' });
  }
  const name = req.query.publicCollection;
  // Other parameters would each get their own copy in the CDN's cache.
  if (Object.keys(req.query).length > 1) return res.status(400).json({ error: 'unknown parameter' });
  if (!rateLimit(req, res, 'public-collection', { limit: 40 })) return undefined;
  // Short, so a page that is taken down is gone within a minute.
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60');
  const page = await readPage(name);
  return page ? res.json(page) : res.status(404).json({ error: 'not found' });
}

// ── Link preview ────────────────────────────────────────────────────────────

const escapeHtml = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const PREVIEW_NAMES = 3;

// An item's Steam picture in a size that fills the preview.
function previewImage(iconUrl) {
  const url = iconUrl.startsWith('https://') ? iconUrl : `https://community.akamai.steamstatic.com/economy/image/${iconUrl}`;
  return /\/economy\/image\//.test(url) ? `${url.replace(/\/\d+fx\d+f$/, '')}/512fx384f` : url;
}

// Title, text and picture of a page: the first picked skin that has a picture.
export function previewOf(page) {
  if (!page) return { title: 'SkinROI', text: 'This collection is not public.', image: null };
  const names = page.items.map((i) => i.itemName);
  const more = names.length - PREVIEW_NAMES;
  const count = `${names.length} ${names.length === 1 ? 'skin' : 'skins'}`;
  const shown = page.items.find((i) => i.iconUrl);
  return {
    title: `${page.owner?.name || page.name}'s CS2 collection`,
    text: names.length ? `${count}: ${names.slice(0, PREVIEW_NAMES).join(', ')}${more > 0 ? ` and ${more} more` : ''}` : 'Nothing on show right now',
    image: shown ? previewImage(shown.iconUrl) : page.owner?.avatarUrl || null,
  };
}

export async function handleCollectionPreview(req, res) {
  const name = String(req.query.collectionPreview).toLowerCase();
  if (!rateLimit(req, res, 'public-collection', { limit: 40 })) return undefined;
  const page = await readPage(name);
  const { title, text, image } = previewOf(page);
  const meta = [
    ['og:site_name', 'SkinROI'],
    ['og:type', 'website'],
    ['og:title', title],
    ['og:description', text],
    ...(page ? [['og:url', `${appBaseUrl()}/u/${name}`]] : []),
    ...(image ? [['og:image', image]] : []),
    ['twitter:card', image ? 'summary_large_image' : 'summary'],
  ];
  // Never kept by the CDN: the same address gives people the site itself.
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  return res.status(page ? 200 : 404).send(`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>${escapeHtml(title)}</title>
<meta name="robots" content="noindex">
<meta name="description" content="${escapeHtml(text)}">
${meta.map(([k, v]) => `<meta ${k.startsWith('og:') ? 'property' : 'name'}="${k}" content="${escapeHtml(v)}">`).join('\n')}
</head>
<body><p>${escapeHtml(title)}</p></body>
</html>
`);
}
