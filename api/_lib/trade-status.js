// What became of the items in the user's latest trades, for the extension
// popup's "Recent trades" list: still waiting on the Trades page, added to the
// portfolio (cost, trade hold, rough value), sold (profit) or skipped.
//
// Served from POST /api/extension/trades with { status: [{ type, assetid,
// name?, detectedAt? }] } (Bearer secret). The Hobby plan allows 12
// functions, so this is a body shape on the existing route, not a new file.
// Reads three keys (state, portfolio, sell prices) once per popup open.

import { sellPriceTarget } from './doppler-phase.js';
import { BLUE_TABLE } from '../../src/shared/blueTable.js';
import { patternPercent } from '../../src/shared/patternPercent.js';

export const MAX_STATUS_KEYS = 40;
const DAY = 24 * 60 * 60 * 1000;
const TRADE_HOLD_MS = 7 * DAY;
// CSFloat's seller fee (src/utils/platformFees.js); the value estimate uses
// the stored CSFloat sell price, which the site hides after 50 h.
const CSFLOAT_FEE = 0.02;
const CSFLOAT_PRICE_MAX_AGE_MS = 50 * 60 * 60 * 1000;
const SUMMARY_DAYS = 7;

const round2 = (n) => Math.round(n * 100) / 100;
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const timeOf = (v) => {
  const t = typeof v === 'number' ? v : new Date(v || NaN).getTime();
  return Number.isFinite(t) && t > 0 ? t : null;
};

function normaliseKey(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const type = raw.type === 'incoming' || raw.type === 'outgoing' ? raw.type : null;
  const assetid = typeof raw.assetid === 'string' || typeof raw.assetid === 'number' ? String(raw.assetid).trim() : '';
  if (!type || !assetid || assetid.length > 32) return null;
  const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 300) : '';
  return { type, assetid, name, detectedAt: timeOf(raw.detectedAt) };
}

// "Fade 96.4%" / "Blue 43.2%", or undefined (left out of the JSON).
const patternText = (name, seed) => patternPercent(name, seed, BLUE_TABLE)?.text;

// Rough value of a held item: its stored CSFloat price after the fee.
function valueOf(item, sellPrices, now) {
  const entry = sellPrices?.prices?.[sellPriceTarget(item).key]?.csfloat;
  const price = num(entry?.priceUsd);
  if (price == null || !(now - (entry.at || 0) < CSFLOAT_PRICE_MAX_AGE_MS)) return null;
  return round2(price * (1 - CSFLOAT_FEE));
}

function soldFields(item) {
  return {
    status: 'sold',
    pattern: patternText(item.itemName, item.paintSeed),
    cost: num(item.purchasePrice),
    salePrice: num(item.salePrice),
    profit: num(item.profit) != null ? round2(item.profit) : null,
    profitPercent: num(item.profitPercent) != null ? Math.round(item.profitPercent * 10) / 10 : null,
    platform: item.soldPlatform || item.platform || null,
    auto: item.soldVia === 'csfloat-auto' || undefined,
    swap: item.swap || undefined,
    at: num(item.soldAt),
  };
}

function heldFields(item, sellPrices, now, detectedAt) {
  const cost = num(item.purchasePrice);
  const value = valueOf(item, sellPrices, now);
  const received = num(item.acquiredAt) ?? detectedAt;
  const holdEndsAt = received ? received + TRADE_HOLD_MS : null;
  return {
    status: 'added',
    pattern: patternText(item.itemName, item.paintSeed),
    cost,
    value,
    unrealized: value != null && cost != null ? round2(value - cost) : null,
    platform: item.platform || null,
    auto: item.addedVia === 'csfloat-auto' || undefined,
    // Received in a swap (src/utils/swaps.js).
    swap: item.addedVia === 'swap' || item.swapCash != null || undefined,
    holdEndsAt: holdEndsAt && holdEndsAt > now ? holdEndsAt : null,
  };
}

// Pure: { results: [{ key, status, ... }], summary }. `items` is the portfolio
// array, `state` the pending state, `sellPrices` the stored sell-price map.
export function tradeStatuses({ keys, state, items, sellPrices, now = Date.now() }) {
  const list = (Array.isArray(keys) ? keys : []).slice(0, MAX_STATUS_KEYS).map(normaliseKey).filter(Boolean);
  const portfolio = (Array.isArray(items) ? items : []).filter((it) => it && !it.isTransaction);
  const pending = new Map((state?.pending || []).map((p) => [`${p.type}:${p.assetid}`, p]));
  const dismissed = new Set(state?.dismissedAssetIds || []);
  const byAssetid = new Map();
  for (const it of portfolio) if (it.assetid) byAssetid.set(String(it.assetid), it);

  // Sold items without an asset id can stand for an outgoing trade by name;
  // each one is used once, closest sale after the trade first.
  const claimed = new Set();
  const results = [];
  for (const k of list) {
    const key = `${k.type}:${k.assetid}`;
    const waiting = pending.get(key);
    if (waiting) {
      const holdEndsAt = k.type === 'incoming' ? (timeOf(waiting.detectedAt) || 0) + TRADE_HOLD_MS : 0;
      results.push({ key, status: 'waiting', pattern: patternText(waiting.marketHashName, waiting.paintSeed), holdEndsAt: holdEndsAt > now ? holdEndsAt : null });
      continue;
    }
    const item = byAssetid.get(k.assetid);
    if (item) {
      claimed.add(item);
      if (item.sold) results.push({ key, ...soldFields(item) });
      else if (k.type === 'incoming') results.push({ key, ...heldFields(item, sellPrices, now, k.detectedAt) });
      // Sent away but still unsold in the portfolio: Trades hasn't matched it.
      else results.push({ key, status: 'unsold', pattern: patternText(item.itemName, item.paintSeed), cost: num(item.purchasePrice) });
      continue;
    }
    if (k.type === 'outgoing' && k.name) {
      const after = (k.detectedAt || 0) - 60 * 60 * 1000;
      const match = portfolio
        .filter((it) => it.sold && !it.assetid && !claimed.has(it) && it.itemName === k.name && (num(it.soldAt) || 0) >= after)
        .sort((a, b) => (a.soldAt || 0) - (b.soldAt || 0))[0];
      if (match) {
        claimed.add(match);
        results.push({ key, ...soldFields(match) });
        continue;
      }
    }
    const tomb = dismissed.has(key) || (k.type === 'incoming' && dismissed.has(k.assetid));
    results.push({ key, status: tomb ? 'skipped' : 'untracked' });
  }

  const since = now - SUMMARY_DAYS * DAY;
  let profit = 0;
  let sold = 0;
  for (const it of portfolio) {
    if (!it.sold || !(num(it.soldAt) > since) || num(it.profit) == null) continue;
    if (it.swap && !it.profit) continue; // the cost moved over, nothing was sold
    profit += it.profit;
    sold += 1;
  }
  return {
    results,
    summary: {
      waiting: state?.pending?.length || 0,
      days: SUMMARY_DAYS,
      sold,
      profit: round2(profit),
      holding: portfolio.filter((it) => !it.sold).length,
    },
  };
}
