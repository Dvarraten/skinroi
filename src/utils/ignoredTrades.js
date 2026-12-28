// "Ignore trades under" on the Settings page: takes items worth less than the
// user's limit off Trades, item by item or by what the whole Steam trade is
// worth. They are only hidden here, so a lower limit brings them back.
//
// `prices` is { [name]: Buff163's lowest price in USD, or null when it has none };
// a name that is missing hasn't been looked up yet. Without a price nothing is ignored.
import { groupSwaps } from './swaps';

const KEEP = 'keep';
const SKIP = 'skip';
const WAIT = 'wait'; // a price is on its way

// Sent items the portfolio still holds: ignoring those would leave them there
// as unsold, whatever they are worth today. Items with another asset id are
// other copies; ones added by hand have none and count by name.
function heldItems(items) {
  const ids = new Set();
  const names = new Set();
  for (const it of items) {
    if (!it || it.sold || it.isTransaction) continue;
    if (it.assetid != null) ids.add(String(it.assetid));
    else names.add(it.itemName);
  }
  return (e) => e.type === 'outgoing' && (ids.has(String(e.assetid)) || names.has(e.marketHashName));
}

// Item by item. A swap is one card, so it goes whole or not at all.
function judgeItems(group, minUsd, prices) {
  const each = group.map((e) => {
    const usd = prices[e.marketHashName];
    if (usd === undefined) return WAIT;
    return usd > 0 && usd < minUsd ? SKIP : KEEP;
  });
  return [KEEP, WAIT].find((v) => each.includes(v)) || SKIP;
}

// The whole trade: the side that is worth the most counts.
function judgeTrade(group, minUsd, prices) {
  // Some of it is already added or dismissed: the rest isn't the whole value.
  if (group.some((e) => e.tradeItems > group.length)) return KEEP;
  const worth = { incoming: 0, outgoing: 0 };
  for (const e of group) worth[e.type] += prices[e.marketHashName] || 0;
  if (Math.round(Math.max(worth.incoming, worth.outgoing) * 100) >= Math.round(minUsd * 100)) return KEEP;
  if (group.some((e) => prices[e.marketHashName] === undefined)) return WAIT;
  return group.every((e) => prices[e.marketHashName] > 0) ? SKIP : KEEP;
}

// Every entry with the group it is judged with.
function groupsOf(pending, by) {
  const groups = new Map(pending.map((e) => [e, [e]]));
  const join = (group) => group.forEach((e) => groups.set(e, group));
  if (by === 'trade') {
    const trades = new Map();
    for (const e of pending) if (e.tradeid) trades.set(e.tradeid, [...(trades.get(e.tradeid) || []), e]);
    trades.forEach(join);
  } else {
    const side = (type) => pending.filter((e) => e.type === type);
    groupSwaps(side('incoming'), side('outgoing')).swaps.forEach((s) => join([...s.received, ...s.given]));
  }
  return groups;
}

// Returns { kept, ignored, settled }, in the order of `pending`. `settled` is
// `kept` without the ones whose price is still on its way: nothing may be added
// to the portfolio automatically before that is known. `by`: 'item' or 'trade'.
export function splitIgnored(pending, items, { minUsd, by = 'item', prices = {} }) {
  if (!(minUsd > 0) || !pending.length) return { kept: pending, ignored: [], settled: pending };
  const isHeld = heldItems(items);
  const judge = by === 'trade' ? judgeTrade : judgeItems;
  const verdicts = new Map();
  for (const group of new Set(groupsOf(pending, by).values())) {
    const verdict = group.some(isHeld) ? KEEP : judge(group, minUsd, prices);
    group.forEach((e) => verdicts.set(e, verdict));
  }
  return {
    kept: pending.filter((e) => verdicts.get(e) !== SKIP),
    ignored: pending.filter((e) => verdicts.get(e) === SKIP),
    settled: pending.filter((e) => verdicts.get(e) === KEEP),
  };
}

// What the user typed as a limit → dollars, or null for no limit.
export function parseLimit(text) {
  const n = Math.round(parseFloat(String(text).replace(',', '.')) * 100) / 100;
  return n > 0 && n <= 1e6 ? n : null;
}
