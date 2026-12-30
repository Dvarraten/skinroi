// Fills in float, paint seed, Doppler phase and stickers on portfolio items
// that lack them, from the user's Steam inventory (the same request
// as "Import from Steam", cached 10 min on the server). Runs once after the
// portfolio has loaded, and at most every 6 h per account (30 min while a skin
// from the last 8 days has no float, so a new trade gets it the same day), and
// only when some unsold item is missing details. A private inventory or a Steam error is
// ignored: the cards simply stay as they are. See utils/inventoryDetails.js
// for the matching rules.
import { useEffect, useRef } from 'react';
import { planDetailBackfill, applyDetailPatches, needsDetails } from '../utils/inventoryDetails';
import { hasWear } from '../shared/skinFacts';

const BASE = process.env.REACT_APP_STEAM_SYNC_URL || '';
const MIN_GAP_MS = 6 * 60 * 60 * 1000;
const NEW_GAP_MS = 30 * 60 * 1000;
const NEW_MS = 8 * 24 * 60 * 60 * 1000;
const stampKey = (steamId) => `skinroi-inv-details-${steamId}`;

function readStamp(steamId) {
  try { return Number(localStorage.getItem(stampKey(steamId))) || 0; } catch { return 0; }
}
function writeStamp(steamId) {
  try { localStorage.setItem(stampKey(steamId), String(Date.now())); } catch { /* private window */ }
}

export function useInventoryDetails({ steamId, enabled, items, setItems }) {
  const ranFor = useRef(null);

  useEffect(() => {
    if (!steamId) ranFor.current = null;
    if (!enabled || !steamId || ranFor.current === steamId) return;
    ranFor.current = steamId;
    if (!items.some(needsDetails)) return;
    const waiting = items.some((it) => needsDetails(it) && it.floatValue == null
      && Date.now() - it.acquiredAt < NEW_MS && hasWear(it.itemName));
    if (Date.now() - readStamp(steamId) < (waiting ? NEW_GAP_MS : MIN_GAP_MS)) return;

    (async () => {
      try {
        const res = await fetch(`${BASE}/api/inventory/state?steamInventory=1`);
        if (!res.ok) return;
        const data = await res.json();
        writeStamp(steamId);
        // Signed out or switched account meanwhile: drop the answer.
        if (ranFor.current !== steamId || !Array.isArray(data?.items)) return;
        const rows = [...data.items, ...(data.held || [])];
        // Plan against the latest items, so nothing changed meanwhile is lost.
        setItems((prev) => applyDetailPatches(prev, planDetailBackfill(prev, rows)));
      } catch {
        // Network or Steam trouble: try again next time.
      }
    })();
  }, [enabled, steamId, items, setItems]);
}
