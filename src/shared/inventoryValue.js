// The inventory value page (/tools/inventory-value): reads the inventory JSON a
// visitor copied from Steam and prices it. Runs in their browser (a copy of
// this file, see scripts/copy-pattern-lib.js), so what they paste stays there.
import { sellPriceTarget } from './dopplerPhase.js';

const listOf = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);

// One page of https://steamcommunity.com/inventory/{id}/730/2 as text.
// { items: [{ assetid, name, icon, marketable }], next } or { problem }.
// `next` is the asset id to continue from when Steam has more pages.
export function parseInventory(text) {
  const body = String(text || '').trim();
  if (!body) return { problem: 'empty' };
  let data;
  try { data = JSON.parse(body); } catch { return { problem: 'broken' }; }
  if (data === null || data?.success === false || data?.success === 0) return { problem: 'private' };
  if (data && !data.assets && data.total_inventory_count === 0) return { problem: 'none' };
  if (!Array.isArray(data?.assets) || !Array.isArray(data?.descriptions)) return { problem: 'other' };
  const described = new Map(listOf(data.descriptions).map((d) => [`${d.classid}_${d.instanceid}`, d]));
  const items = [];
  for (const a of listOf(data.assets)) {
    const d = described.get(`${a.classid}_${a.instanceid}`);
    if (!d || typeof d.market_hash_name !== 'string') continue;
    items.push({
      assetid: String(a.assetid),
      name: d.market_hash_name,
      icon: /^[\w-]+$/.test(d.icon_url || '') ? d.icon_url : null,
      marketable: Boolean(d.marketable),
    });
  }
  return { items, next: data.more_items && /^\d+$/.test(data.last_assetid) ? data.last_assetid : null };
}

// Steam ID (64-bit) from what a visitor types: the number itself or a
// /profiles/ link. A /id/name link holds no number.
export const steamIdIn = (text) => String(text || '').match(/(?<!\d)7656119\d{10}(?!\d)/)?.[0] ?? null;

export const inventoryUrl = (steamId, after) => `https://steamcommunity.com/inventory/${steamId}/730/2?l=english&count=2000${after ? `&start_assetid=${after}` : ''}`;

// Same-name items as one row, priced at the cheapest market.
// `feed` is GET /api/items?skinPrices=all: { markets, fees, prices: { name: [cents per market, 0 = none] } }.
// `icons` is DOPPLER_ICON_PAINT_INDEX, which tells a Doppler's phase from its picture.
export function valueInventory(items, feed, icons = {}) {
  const rows = new Map();
  let skipped = 0;
  for (const item of items) {
    // Medals, coins and other things that can't be sold.
    if (!item.marketable) { skipped += 1; continue; }
    const { key, phase } = sellPriceTarget({ itemName: item.name, paintIndex: icons[item.icon] });
    const row = rows.get(key);
    if (row) row.count += 1;
    else rows.set(key, { key, name: item.name, phase, icon: item.icon, count: 1 });
  }
  let total = 0;
  let net = 0;
  let priced = 0;
  let unpriced = 0;
  const list = [...rows.values()].map((row) => {
    let cents = 0;
    let market = null;
    (Object.hasOwn(feed.prices, row.key) ? feed.prices[row.key] : []).forEach((price, i) => {
      if (price > 0 && (!cents || price < cents)) { cents = price; market = feed.markets[i]; }
    });
    if (!cents) { unpriced += row.count; return { ...row, cents: null, market }; }
    priced += row.count;
    total += cents * row.count;
    net += Math.round(cents * (1 - (feed.fees[market] || 0))) * row.count;
    return { ...row, cents, market };
  });
  const worth = (r) => (r.cents === null ? -1 : r.cents * r.count);
  list.sort((a, b) => worth(b) - worth(a) || a.key.localeCompare(b.key));
  return { rows: list, total, net, priced, unpriced, skipped };
}
