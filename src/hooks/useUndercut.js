// The owner's CSFloat listings and which of them give undercut alerts
// (/api/snipes?watch=1&undercut=1). Read every minute while the tab is visible.
import { useCallback, useEffect, useRef, useState } from "react";

const URL = `${process.env.REACT_APP_STEAM_SYNC_URL || ""}/api/snipes?watch=1`;
const POLL_MS = 60 * 1000;

async function request(url, options) {
  const res = await fetch(url, { credentials: "include", ...options });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

export function useUndercut() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  // Saves go one after the other, so the last click wins. An answer read while
  // one is under way has the old picks.
  const saving = useRef(Promise.resolve());
  const saves = useRef(0);

  const load = useCallback(async () => {
    const before = saves.current;
    try {
      const next = await request(`${URL}&undercut=1`);
      setData((old) => (old && before !== saves.current ? { ...next, picks: old.picks } : next));
      setError(null);
    } catch (e) {
      setError(e.message || String(e));
    }
  }, []);

  const savePicks = useCallback((picks) => {
    saves.current += 1;
    setData((old) => ({ ...old, picks }));
    const run = saving.current.then(() => request(URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ undercut: picks }),
    }));
    saving.current = run.catch(() => {}).then(() => { saves.current += 1; });
    return run;
  }, []);

  useEffect(() => {
    load();
    const tick = () => { if (document.visibilityState === "visible") load(); };
    const id = setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", tick); };
  }, [load]);

  return { data, error, load, savePicks };
}
