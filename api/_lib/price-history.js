// Saves every item's price once a day, so the site can show price history later.
// A day that was missed can't be fetched afterwards.
//
//   GET /api/items?savePrices=1   Vercel crons (vercel.json), `Bearer $CRON_SECRET`
//
// Two of the public skin pages' sources (skin-pages/prices.js), but every item they list, not only skins with a page. The crons
// run a few times a day: the first that gets an answer saves that market's day, the
// others only ask for a market that is still missing.
//
//   skinroi:pricehist:{market}:{group}:{year}   hash: "MM-DD" → brotli, base64, of
//                                               { [name, or name|phase]: [cents, listings] }
//   skinroi:pricehist:saved                     hash: "{YYYY-MM-DD}|{market}" → items saved,
//                                               "bytes" → size of everything saved
//
// It lives in the backup database: a full free database refuses writes, and the main
// one holds the portfolios. Without a backup database the main one is used, so no
// days are lost, with a much lower limit. Nothing here is read when a
// day is saved, except which markets are done.
import { brotliCompressSync, brotliDecompressSync } from 'node:zlib';
import { backupClient, isCron } from './backup.js';
import { getRedis } from './redis.js';
import { reportError } from './sentry.js';

const SAVED = 'skinroi:pricehist:saved';
// A free database holds 256 MB. The main one gets far less, since filling it would stop
// the site from saving portfolios.
export const MAX_BYTES = 200e6;
export const MAX_BYTES_MAIN = 60e6;
// Not the pages' other markets: every market more fills the free database sooner.
const HISTORY_MARKETS = ['skinport', 'whitemarket'];
const WARN_AT = 0.7; // of the limit: reported every day from here on
const MIN_ITEMS = 500; // fewer means a broken answer, which must not count as the day's prices

const historyKey = (market, group, year) => `skinroi:pricehist:${market}:${group}:${year}`;
const EVERY_NAME = { has: (name) => typeof name === 'string' && name.length > 0 && name.length < 200 };

// A Doppler phase can follow the wear: "Glock-18 | Gamma Doppler (Factory New)|Emerald".
const WEAR = /\((?:Factory New|Minimal Wear|Field-Tested|Well-Worn|Battle-Scarred)\)(?:\|[^|]+)?$/;
const KINDS = {
  Sticker: 'stickers',
  'Sticker Slab': 'sticker-slabs',
  Charm: 'charms',
  Patch: 'patches',
  'Sealed Graffiti': 'graffiti',
  'Music Kit': 'music-kits',
};

// Which key an item is saved under: its weapon ("ak-47", as in the /skins addresses),
// its kind ("stickers") or "other" (cases, capsules, agents). Read from the name, not
// from catalog.js, so a new skin is in the right place before the catalog has it.
export function groupOf(name) {
  const [kind] = name.replace(/^★ /, '').replace(/^(?:StatTrak™|Souvenir) /, '').split(' | ');
  if (name.startsWith('★') || (name.includes(' | ') && WEAR.test(name))) {
    return kind.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  }
  return (name.includes(' | ') && Object.hasOwn(KINDS, kind) && KINDS[kind]) || 'other';
}

const pack = (prices) => brotliCompressSync(JSON.stringify(prices)).toString('base64');
const unpack = (text) => JSON.parse(brotliDecompressSync(Buffer.from(text, 'base64')).toString());

const historyDb = () => backupClient() || getRedis();

// One group's prices on one market and day ("YYYY-MM-DD"); null when not saved.
export async function readDay(market, group, day, db = historyDb()) {
  const text = await db.hget(historyKey(market, group, day.slice(0, 4)), day.slice(5));
  return text ? unpack(text) : null;
}

async function saveMarket(db, market, day, rows) {
  const names = Object.keys(rows);
  if (names.length < MIN_ITEMS) throw new Error(`only ${names.length} prices in the answer`);
  const groups = new Map();
  for (const name of names) {
    const group = groupOf(name);
    if (!groups.has(group)) groups.set(group, {});
    groups.get(group)[name] = rows[name].slice(0, 2);
  }
  // All or nothing, so a day marked as saved is complete.
  const tx = db.multi();
  let bytes = 0;
  for (const [group, prices] of groups) {
    const text = pack(prices);
    bytes += text.length;
    tx.hset(historyKey(market, group, day.slice(0, 4)), { [day.slice(5)]: text });
  }
  tx.hset(SAVED, { [`${day}|${market}`]: names.length });
  tx.hincrby(SAVED, 'bytes', bytes);
  await tx.exec();
  return { items: names.length, bytes };
}

export async function savePrices(now = new Date(), db = historyDb(), limit = db === getRedis() ? MAX_BYTES_MAIN : MAX_BYTES) {
  const { SOURCES } = await import('./skin-pages/prices.js'); // brings half a megabyte of skins
  const day = now.toISOString().slice(0, 10);
  const markets = HISTORY_MARKETS;
  const before = (await db.hmget(SAVED, 'bytes', ...markets.map((m) => `${day}|${m}`))) || {};
  const used = Number(before.bytes) || 0;
  if (used > limit) throw new Error('price history is full, days are being lost: move it to a bigger database');

  const result = {};
  await Promise.all(markets.map(async (market) => {
    if (before[`${day}|${market}`]) {
      result[market] = 'already saved';
      return;
    }
    try {
      result[market] = await saveMarket(db, market, day, await SOURCES[market](EVERY_NAME));
    } catch (err) {
      console.error(`[price-history] ${market} not saved:`, err?.message);
      await reportError(err, { where: `price-history ${market}` });
      result[market] = 'failed';
    }
  }));
  if (used > limit * WARN_AT && Object.values(result).some((r) => r.items)) {
    const text = `price history has used ${Math.round((used / limit) * 100)}% of its space, then days are lost`;
    console.error(`[price-history] ${text}`);
    await reportError(new Error(text), { where: 'price-history space' });
  }
  return { ok: !Object.values(result).includes('failed'), day, usedBytes: used, markets: result };
}

export async function handleSavePrices(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!isCron(req)) return res.status(401).json({ error: 'unauthorized' });
  const result = await savePrices();
  console.log('[price-history]', JSON.stringify(result));
  return res.status(result.ok ? 200 : 502).json(result);
}
