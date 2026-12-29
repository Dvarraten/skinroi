// The signed-in user's public Steam inventory (GET
// /api/inventory/state?steamInventory=1, cached 10 min on the server), for
// Import Inventory and Update Inventory. The demo gets its example rows.
import { useCallback, useEffect, useState } from 'react';
import { useConnectExtension } from '../components/ConnectExtension';
import { buildDemoInventory } from '../utils/inventoryImport';

const BASE = process.env.REACT_APP_STEAM_SYNC_URL || '';

// The server's sentence, ending in a full stop. Only a private inventory (or
// an answer we can't place) gets the "has to be public" hint: a rate limit
// has nothing to do with privacy.
function errorText(data, status) {
  const text = String(data.error || `Steam answered ${status}`).replace(/\.*$/, '.');
  if (data.code === 'private' || /public/i.test(text) || data.code === 'rate_limited') return text;
  return `${text} Set Inventory to Public in Steam, under Edit profile, Privacy settings.`;
}

// `held`: items on trade hold, from the extension (only Import lists them).
// `complete`: every page was read. `total`: items Steam says there are.
// `fetchedAt` / `source`: when and by whom ('extension' = the copy the
// extension last sent, which can be days old when Steam refuses the server).
const EMPTY = { rows: [], held: [], complete: false, total: null, fetchedAt: null, source: null, code: null };

// A newly connected extension sends the inventory within seconds: until it has,
// keep asking this often, at most this long.
const FIRST_READ_RETRY_MS = 4000;
const FIRST_READ_MAX_MS = 40 * 1000;

export function useSteamInventory(demo) {
  const { connectedAt } = useConnectExtension();
  const [state, setState] = useState(() => (demo
    ? { ...EMPTY, loading: false, error: null, rows: buildDemoInventory(), complete: true }
    : { ...EMPTY, loading: true, error: null }));

  const load = useCallback(async (fresh = false) => {
    if (demo) return;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const res = await fetch(`${BASE}/api/inventory/state?steamInventory=1${fresh ? '&fresh=1' : ''}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw Object.assign(new Error(errorText(data, res.status)), { code: data.code });
      setState({
        loading: false,
        error: null,
        rows: data.items || [],
        held: data.held || [],
        complete: data.complete !== false,
        total: data.total ?? null,
        fetchedAt: data.fetchedAt ?? null,
        source: data.source ?? null,
        code: null,
      });
    } catch (e) {
      setState({ ...EMPTY, loading: false, error: e.message, code: e.code || null });
    }
  }, [demo]);

  useEffect(() => { load(); }, [load]);

  // Steam refused the server, or the copy is from before the extension was connected here.
  const outdated = ['rate_limited', 'steam_error'].includes(state.code)
    || (state.source === 'extension' && state.fetchedAt < connectedAt);
  const waiting = !!connectedAt && !state.loading && outdated && Date.now() - connectedAt < FIRST_READ_MAX_MS;
  useEffect(() => {
    if (!waiting) return undefined;
    const id = setTimeout(() => load(true), FIRST_READ_RETRY_MS);
    return () => clearTimeout(id);
  }, [waiting, load]);

  return { ...state, loading: state.loading || waiting, reload: () => load(true) };
}
