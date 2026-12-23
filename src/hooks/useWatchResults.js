// How the CSFloat watch's alerts turned out (/api/snipes?watch=1&results=days).
// The whole period is read once; after that only today's, every 5 min while the
// tab is visible, which is as often as the program sends them.
import { useCallback, useEffect, useState } from "react";

const URL = `${process.env.REACT_APP_STEAM_SYNC_URL || ""}/api/snipes?watch=1&results=`;
const POLL_MS = 5 * 60 * 1000;

async function read(days) {
  const res = await fetch(`${URL}${days}`, { credentials: "include" });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data.results || [];
}

export function useWatchResults(days) {
  const [results, setResults] = useState(null);
  const [error, setError] = useState(null);

  const load = useCallback(async (n) => {
    try {
      const next = await read(n);
      setResults((old) => {
        const byId = new Map((old || []).map((r) => [r.id, r]));
        for (const r of next) byId.set(r.id, r);
        return [...byId.values()].sort((a, b) => b.foundAt - a.foundAt);
      });
      setError(null);
    } catch (e) {
      setError(e.message || String(e));
    }
  }, []);

  useEffect(() => { load(days); }, [load, days]);
  useEffect(() => {
    const id = setInterval(() => { if (document.visibilityState === "visible") load(1); }, POLL_MS);
    return () => clearInterval(id);
  }, [load]);

  return { results, error, load: () => load(days) };
}
