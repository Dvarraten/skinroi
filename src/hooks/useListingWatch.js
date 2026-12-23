// The owner's CSFloat listing watch (pages/WatchPage.jsx): alerts, status and
// settings from /api/snipes?watch=1. Polls every 30 s while the tab is
// visible; ?since= keeps the alerts from being sent again when nothing changed.
import { useCallback, useEffect, useRef, useState } from "react";

const URL = `${process.env.REACT_APP_STEAM_SYNC_URL || ""}/api/snipes?watch=1`;
const POLL_MS = 30 * 1000;

async function request(url, options) {
  const res = await fetch(url, { credentials: "include", ...options });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

export function useListingWatch() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const since = useRef(0);

  const load = useCallback(async () => {
    try {
      const next = await request(`${URL}${since.current ? `&since=${since.current}` : ""}`);
      since.current = next.updatedAt || 0;
      setData((old) => (next.unchanged ? { ...old, settings: next.settings } : next));
      setError(null);
    } catch (e) {
      setError(e.message || String(e));
    }
  }, []);

  const saveSettings = useCallback(async (settings) => {
    const saved = await request(URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ settings }),
    });
    setData((old) => ({ ...old, settings: saved.settings }));
    return saved.settings;
  }, []);

  useEffect(() => {
    load();
    const tick = () => { if (document.visibilityState === "visible") load(); };
    const id = setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", tick);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", tick); };
  }, [load]);

  return { data, error, load, saveSettings };
}
