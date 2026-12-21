// Steam items waiting to be imported, for the red dot on "Import inventory"
// in the menu: copies in the public Steam inventory that are neither in the
// portfolio nor dismissed (countUnhandled). Reads the inventory once per page
// load and account (the server caches it 10 min), only once the portfolio has
// loaded; the count then follows imports and Dismiss without another request.
// null while unknown (loading, private inventory, Steam error): no dot.
import { useEffect, useMemo, useRef, useState } from 'react';
import { buildDemoInventory, countUnhandled } from '../utils/inventoryImport';

const BASE = process.env.REACT_APP_STEAM_SYNC_URL || '';

export function useImportBadge({ steamId, demo = false, enabled, items, dismissed }) {
  const [rows, setRows] = useState(() => (demo ? buildDemoInventory() : null));
  const loadedFor = useRef(null);

  useEffect(() => {
    if (demo) { setRows(buildDemoInventory()); return; }
    if (!steamId) { loadedFor.current = null; setRows(null); return; }
    if (!enabled || loadedFor.current === steamId) return;
    loadedFor.current = steamId;
    (async () => {
      try {
        const res = await fetch(`${BASE}/api/inventory/state?steamInventory=1`);
        const data = await res.json().catch(() => ({}));
        // Signed out or switched account meanwhile: drop the answer.
        if (loadedFor.current === steamId && res.ok && Array.isArray(data.items)) setRows(data.items);
      } catch { /* no dot */ }
    })();
  }, [demo, steamId, enabled]);

  return useMemo(() => (rows ? countUnhandled(rows, items, dismissed) : null), [rows, items, dismissed]);
}
