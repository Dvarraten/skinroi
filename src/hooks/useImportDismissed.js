// Steam items the user dismissed on Import inventory (cases, storage-unit
// tools, things they don't want to track), by assetid. Kept per account in
// this browser (localStorage, sessionStorage in the demo), not portfolio data.
// Shared with Update inventory so its "Import N new" count leaves them out.
import { useCallback, useEffect, useState } from "react";

const EVENT = "skinroi-import-dismissed";
const MAX = 5000;

const keyFor = (steamId) => `skinroi-import-dismissed-${steamId || "guest"}`;

function store(demo) {
  try { return demo ? sessionStorage : localStorage; } catch { return null; }
}

function load(demo, steamId) {
  try {
    const ids = JSON.parse(store(demo)?.getItem(keyFor(steamId)) || "[]");
    return new Set(Array.isArray(ids) ? ids.map(String) : []);
  } catch { return new Set(); }
}

export function useImportDismissed(steamId, demo = false) {
  const [dismissed, setDismissed] = useState(() => load(demo, steamId));

  useEffect(() => {
    setDismissed(load(demo, steamId));
    const sync = () => setDismissed(load(demo, steamId));
    window.addEventListener(EVENT, sync);
    return () => window.removeEventListener(EVENT, sync);
  }, [demo, steamId]);

  // on = true adds the asset ids, false takes them out again.
  const setIds = useCallback((ids, on) => {
    const next = load(demo, steamId);
    for (const id of ids) { if (on) next.add(String(id)); else next.delete(String(id)); }
    try { store(demo)?.setItem(keyFor(steamId), JSON.stringify([...next].slice(-MAX))); } catch { /* full or blocked */ }
    setDismissed(next);
    window.dispatchEvent(new Event(EVENT));
  }, [demo, steamId]);

  return { dismissed, setDismissed: setIds };
}
