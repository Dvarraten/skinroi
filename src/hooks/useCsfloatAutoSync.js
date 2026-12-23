// Resolves CSFloat trades in Handle Items automatically: purchases are added
// to the portfolio at the CSFloat price and sales close the exact matching
// item. See planCsfloatAutoSync for the matching rules; anything it can't
// match with certainty stays in Handle Items.
import { useEffect, useRef } from 'react';
import { planCsfloatAutoSync, addPayloadFor } from '../utils/csfloatAutoSync';
import { logRecent } from '../utils/recentActivity';

export function useCsfloatAutoSync({ enabled, pending, items, addItemDirect, sellItemDirect, dismiss }) {
  const handledRef = useRef(new Set());

  useEffect(() => {
    // Wait for the portfolio to load: an add before that would be overwritten
    // by the load, and the pending entry would already be dismissed.
    if (!enabled) return;
    const { adds, sells } = planCsfloatAutoSync(pending, items, handledRef.current);
    if (adds.length === 0 && sells.length === 0) return;

    const added = [];
    const log = [];
    for (const entry of adds) {
      handledRef.current.add(`incoming:${entry.assetid}`);
      const payload = { ...addPayloadFor(entry), addedVia: 'csfloat-auto' };
      if (addItemDirect(payload) != null) {
        added.push(entry.assetid);
        log.push({
          key: `auto-in-${entry.assetid}`, kind: 'added', auto: true, name: entry.marketHashName,
          iconUrl: payload.iconUrl, price: entry.csfloatPrice, count: 1, platform: 'csfloat', floatValue: entry.floatValue, paintIndex: entry.paintIndex, paintSeed: entry.paintSeed,
        });
      }
    }
    const sold = [];
    for (const { entry, itemId } of sells) {
      handledRef.current.add(`outgoing:${entry.assetid}`);
      if (sellItemDirect(itemId, entry.csfloatPrice, 'csfloat', undefined, 'csfloat-auto')) {
        sold.push(entry.assetid);
        log.push({
          key: `auto-out-${entry.assetid}`, kind: 'sold', auto: true, name: entry.marketHashName,
          iconUrl: addPayloadFor(entry).iconUrl, price: entry.csfloatPrice, count: 1, platform: 'csfloat',
          floatValue: entry.floatValue, paintIndex: entry.paintIndex, paintSeed: entry.paintSeed, itemId,
        });
      }
    }
    // Shown in Trades' Recent activity with an "added automatically" mark.
    if (log.length) logRecent(log);
    if (added.length) dismiss(added, 'incoming');
    if (sold.length) dismiss(sold, 'outgoing');
  }, [enabled, pending, items, addItemDirect, sellItemDirect, dismiss]);
}
