// Delayed snipes for the logged-out demo (GET /api/snipes?demo=1).
// By the time a deal shows up here it may be gone, which is the point:
// visitors see what the page finds, signed-in users get it in real time.
import { DEMO_SNIPE_FILTERS, selectSnipes } from '../../../src/utils/snipes.js';
import { loadCatalogueDeals } from './catalogue.js';

export const DEMO_DELAY_MS = 15 * 60 * 1000;
const DEMO_MAX_DEALS = 100;
// The preview never scans. When nobody has for this long, the deal list is as old, so the
// sweep's own deals are read too.
const LIST_OLD_MS = 30 * 60 * 1000;

// Deals first seen at least DEMO_DELAY_MS ago that the demo's filters show, best ROI first,
// without buy links. Any other deal would take a place and never be seen.
export function demoDeals(deals, now = Date.now()) {
  const old = (Array.isArray(deals) ? deals : [])
    .filter((d) => d && typeof d.seenAt === 'number' && now - d.seenAt >= DEMO_DELAY_MS);
  const byId = new Map(old.map((d) => [d.id, d]));
  return selectSnipes([...byId.values()], DEMO_SNIPE_FILTERS, { now })
    .slice(0, DEMO_MAX_DEALS)
    .map(({ id }) => {
      const { url, listingId, ...rest } = byId.get(id); // eslint-disable-line no-unused-vars
      return rest;
    });
}

// `list` is the stored { deals, meta }.
export async function demoSource({ deals, meta }, now = Date.now()) {
  if (now - (meta?.updatedAt || 0) < LIST_OLD_MS) return deals;
  return [...deals, ...(await loadCatalogueDeals(now))];
}
