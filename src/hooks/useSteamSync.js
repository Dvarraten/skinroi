import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { buildDemoTrades } from '../utils/demoTrades';
import { createDismissQueue } from '../utils/dismissQueue';

// Frontend adapter for the extension-based sync.
//
// Since the browser extension is the sole source of trade data, this hook
// only reads state (pending items, extension connection info) and dismisses
// items the user resolves. There is no client-triggered "sync now" — the
// extension pushes whenever it detects changes.
//
// Demo mode: the pending list is a set of example trades (utils/demoTrades)
// that only lives in React state. Nothing is fetched and dismissing an item
// never reaches the server.

const BASE = process.env.REACT_APP_STEAM_SYNC_URL || '';
// Only while the tab is visible; a hidden tab refreshes when it's shown again.
const FRONTEND_POLL_MS = 60 * 1000;

// How long a locally-dismissed item stays in the client-side tombstone map.
// Long enough that any in-flight state poll can't race and revive it, and
// long enough that a lost dismiss retry has time to complete without the
// item briefly flickering back. A legitimate re-trade of the same assetid
// (rare, and only for outgoing→incoming reversals) waits this out.
const DISMISS_TOMBSTONE_MS = 5 * 60 * 1000;

const EMPTY_STATE = {
  lastSyncOk: null,
  lastError: null,
  pending: [],
  extension: null,
};

function tombstoneKey(assetid, type) {
  return `${type || '*'}:${assetid}`;
}

const demoState = () => ({ ...EMPTY_STATE, pending: buildDemoTrades() });

export function useSteamSync({ demo = false } = {}) {
  const [state, setState] = useState(() => (demo ? demoState() : EMPTY_STATE));
  const pendingRef = useRef(state.pending);
  pendingRef.current = state.pending;
  const [reachable, setReachable] = useState(null);
  const aliveRef = useRef(true);
  // Map of tombstoneKey → expiryTimestamp. Any pending item whose
  // "type:assetid" matches a live tombstone is filtered out of poll
  // responses. Prevents the "I marked it sold, it reappeared" race:
  // an in-flight state poll can arrive after the dismiss request was
  // sent but before Redis has finished writing the removal.
  const dismissedRef = useRef(new Map());

  const filterDismissed = useCallback((pending) => {
    if (!Array.isArray(pending) || pending.length === 0) return pending || [];
    const now = Date.now();
    const tomb = dismissedRef.current;
    // Prune expired tombstones lazily.
    for (const [k, expiry] of tomb) {
      if (expiry < now) tomb.delete(k);
    }
    if (tomb.size === 0) return pending;
    return pending.filter((p) => {
      const specific = tombstoneKey(p.assetid, p.type);
      const anyType = tombstoneKey(p.assetid, null);
      return !tomb.has(specific) && !tomb.has(anyType);
    });
  }, []);

  const fetchState = useCallback(async () => {
    if (demo) return null;
    try {
      const res = await fetch(`${BASE}/api/inventory/state`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (!aliveRef.current) return null;
      const merged = { ...data };
      if (Array.isArray(data.pending)) {
        merged.pending = filterDismissed(data.pending);
      }
      setState((prev) => ({ ...prev, ...merged }));
      setReachable(true);
      return data;
    } catch {
      if (!aliveRef.current) return null;
      setReachable(false);
      return null;
    }
  }, [filterDismissed, demo]);

  // Takes the entries off the list on this side; the server isn't told.
  const hide = useCallback((assetidOrIds, type) => {
    const assetids = Array.isArray(assetidOrIds) ? assetidOrIds : [assetidOrIds];
    const ids = new Set(assetids.map(String));
    // Optimistic UI update AND client-side tombstone so a concurrent state
    // poll can't revive the item before the server has finished writing.
    const expiry = Date.now() + DISMISS_TOMBSTONE_MS;
    for (const assetid of ids) {
      dismissedRef.current.set(tombstoneKey(assetid, type), expiry);
    }
    setState((prev) => ({
      ...prev,
      pending: prev.pending.filter(
        (p) => !(ids.has(String(p.assetid)) && (!type || p.type === type))
      ),
    }));
    return ids;
  }, []);

  // One request to the server; only the queue below calls it.
  const post = useCallback(async (items) => {
    let attempt = 0;
    const maxAttempts = 3;
    while (attempt < maxAttempts) {
      attempt += 1;
      try {
        const res = await fetch(`${BASE}/api/inventory/dismiss`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ items }),
          // Still goes out when the tab is closing (see waitingRef).
          keepalive: true,
        });
        if (res.ok) return;
        // 4xx (except 429) means retrying won't help.
        if (res.status !== 429 && res.status < 500) {
          fetchState();
          return;
        }
      } catch {
        // network hiccup — fall through to retry
      }
      if (attempt < maxAttempts) {
        const backoff = 300 * attempt;
        await new Promise((r) => setTimeout(r, backoff));
      }
    }
    // All retries failed — refetch to reconcile state with the server.
    fetchState();
  }, [fetchState]);

  const queue = useMemo(() => createDismissQueue(post), [post]);
  // Tells the server to drop the entries for good.
  const send = useCallback((ids, type) => {
    if (!demo) queue.add([...ids].map((assetid) => ({ assetid, type: type || null })));
  }, [queue, demo]);

  const dismiss = useCallback((assetidOrIds, type) => send(hide(assetidOrIds, type), type), [hide, send]);

  // Dismiss that can be undone: the entries leave the list at once, but the
  // server hears about it first when `commit` is called (Undo is gone) or the
  // tab closes. `undo` puts them back. Whichever is called first counts.
  const waitingRef = useRef(new Set());
  const dismissWithUndo = useCallback((assetidOrIds, type) => {
    const wanted = new Set([assetidOrIds].flat().map(String));
    const entries = pendingRef.current.filter((p) => wanted.has(String(p.assetid)) && (!type || p.type === type));
    const ids = hide(assetidOrIds, type);
    const commit = () => {
      if (waitingRef.current.delete(commit)) send(ids, type);
    };
    const undo = () => {
      if (!waitingRef.current.delete(commit)) return false;
      for (const id of ids) dismissedRef.current.delete(tombstoneKey(id, type));
      setState((prev) => {
        const have = new Set(prev.pending.map((p) => tombstoneKey(p.assetid, p.type)));
        const back = entries.filter((p) => !have.has(tombstoneKey(p.assetid, p.type)));
        return { ...prev, pending: [...back, ...prev.pending] };
      });
      return true;
    };
    waitingRef.current.add(commit);
    return { commit, undo };
  }, [hide, send]);

  useEffect(() => {
    const flush = () => {
      for (const commit of [...waitingRef.current]) commit();
      queue.flush();
    };
    window.addEventListener('pagehide', flush);
    return () => window.removeEventListener('pagehide', flush);
  }, [queue]);

  useEffect(() => {
    aliveRef.current = true;
    // Entering or leaving the demo starts from a clean list either way.
    dismissedRef.current = new Map();
    setState(demo ? demoState() : EMPTY_STATE);
    setReachable(null);
    if (demo) return () => { aliveRef.current = false; };
    fetchState();
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') fetchState();
    }, FRONTEND_POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') fetchState();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      aliveRef.current = false;
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [fetchState, demo]);

  return {
    pending: state.pending,
    pendingCount: state.pending.length,
    // Handle Items reads these two lists.
    incoming: state.pending.filter((p) => p.type === 'incoming'),
    outgoing: state.pending.filter((p) => p.type === 'outgoing'),
    lastSyncOk: state.lastSyncOk,
    lastError: state.lastError,
    extension: state.extension,
    reachable,
    dismiss,
    dismissWithUndo,
    refreshState: fetchState,
  };
}
