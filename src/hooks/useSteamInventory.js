// The signed-in user's public Steam inventory (GET
// /api/inventory/state?steamInventory=1, cached 10 min on the server), for
// Import inventory and Update inventory. The demo gets its example rows.
import { useCallback, useEffect, useState } from 'react';
import { buildDemoInventory } from '../utils/inventoryImport';

const BASE = process.env.REACT_APP_STEAM_SYNC_URL || '';

export function useSteamInventory(demo) {
  const [state, setState] = useState(() => (demo
    ? { loading: false, error: null, rows: buildDemoInventory(), complete: true }
    : { loading: true, error: null, rows: [], complete: false }));

  const load = useCallback(async (fresh = false) => {
    if (demo) return;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const res = await fetch(`${BASE}/api/inventory/state?steamInventory=1${fresh ? '&fresh=1' : ''}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `Steam answered ${res.status}`);
      // `complete` is false when the inventory was too big to read whole;
      // older cached answers have none and were read the same way.
      setState({ loading: false, error: null, rows: data.items || [], complete: data.complete !== false });
    } catch (e) {
      setState({ loading: false, error: e.message, rows: [], complete: false });
    }
  }, [demo]);

  useEffect(() => { load(); }, [load]);
  return { ...state, reload: () => load(true) };
}
