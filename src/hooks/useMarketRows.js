// One item's lowest listing on every market CSMarketAPI covers, for the sell
// prices hover card on Portfolio (same request as Compare markets). Each
// lookup costs CSMarketAPI credits, so answers are kept 30 min in memory here
// (the server keeps them 30 min too) and only asked for while a card is open.
import { useEffect, useState } from "react";
import { sellPriceTarget } from "../shared/dopplerPhase";
import { buildDemoMarketRows } from "../utils/demoPortfolio";

const BASE = process.env.REACT_APP_STEAM_SYNC_URL || "";
const KEEP_MS = 30 * 60 * 1000;
const cache = new Map(); // "name|phase" -> { at, rows } or { promise }

function load(name, phase) {
  const key = `${name}|${phase || ""}`;
  const hit = cache.get(key);
  if (hit?.promise) return hit.promise;
  if (hit && Date.now() - hit.at < KEEP_MS) return Promise.resolve(hit.rows);
  const q = new URLSearchParams({ marketPrices: "1", name });
  if (phase) q.set("phase", phase);
  const promise = fetch(`${BASE}/api/items?${q}`, { credentials: "include" })
    .then(async (r) => {
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `HTTP ${r.status}`);
      cache.set(key, { at: Date.now(), rows: data.rows || [] });
      return data.rows || [];
    })
    .catch((e) => { cache.delete(key); throw e; });
  cache.set(key, { promise });
  return promise;
}

// -> { loading, error, rows } ; rows as /api/items?marketPrices=1 gives them.
export function useMarketRows(item, { enabled = true, demo = false } = {}) {
  const { name, phase } = sellPriceTarget(item);
  const [state, setState] = useState({ loading: enabled, error: null, rows: [] });
  useEffect(() => {
    if (!enabled) { setState({ loading: false, error: null, rows: [] }); return undefined; }
    if (demo) { setState({ loading: false, error: null, rows: buildDemoMarketRows(name, phase) }); return undefined; }
    let alive = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    load(name, phase)
      .then((rows) => alive && setState({ loading: false, error: null, rows }))
      .catch((e) => alive && setState({ loading: false, error: e.message, rows: [] }));
    return () => { alive = false; };
  }, [enabled, demo, name, phase]);
  return state;
}
