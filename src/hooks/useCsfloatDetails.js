// Fills in float, paint seed, phase and stickers on CSFloat buys in the
// portfolio that lack them, from the user's CSFloat trade history (cached
// 5 min on the server, so this costs no extra CSFloat call). Runs once per
// account and page load, and only when such an item exists. See
// utils/csfloatDetails.js for the matching rules.
import { useEffect, useRef } from 'react';
import { planCsfloatDetails, needsCsfloatDetails } from '../utils/csfloatDetails';
import { applyDetailPatches } from '../utils/inventoryDetails';

const BASE = process.env.REACT_APP_STEAM_SYNC_URL || '';

export function useCsfloatDetails({ steamId, enabled, items, setItems }) {
  const ranFor = useRef(null);

  useEffect(() => {
    if (!steamId) ranFor.current = null;
    if (!enabled || !steamId || ranFor.current === steamId) return;
    if (!needsCsfloatDetails(items)) return;
    ranFor.current = steamId;

    (async () => {
      try {
        const res = await fetch(`${BASE}/api/inventory/state?csfloatDetails=1`);
        if (!res.ok) return;
        const data = await res.json();
        if (ranFor.current !== steamId || !Array.isArray(data?.csfloatBought)) return;
        const bought = data.csfloatBought;
        setItems((prev) => applyDetailPatches(prev, planCsfloatDetails(prev, bought)));
      } catch {
        // Try again on the next page load.
      }
    })();
  }, [enabled, steamId, items, setItems]);
}
