// Tells the owner, on any page, that CSFloat rate limited the listing watch
// (worker/, npm run watch): a toast the first time it is noticed and a dot on
// "CSFloat watch" until that page has been opened. One small request when the
// site opens, then every 5 minutes while the tab is visible.
import { useCallback, useEffect, useRef, useState } from "react";

const URL = `${process.env.REACT_APP_STEAM_SYNC_URL || ""}/api/snipes?watch=1&limits=1`;
const POLL_MS = 5 * 60 * 1000;
const SEEN_KEY = "skinroi-watch-limit-seen";

const readSeen = () => {
  try { return Number(localStorage.getItem(SEEN_KEY)) || 0; } catch { return 0; }
};

export function useWatchLimits(enabled, onNew) {
  const [newest, setNewest] = useState(0);
  const [seen, setSeen] = useState(readSeen);
  const told = useRef(0);
  const onNewRef = useRef(onNew);
  useEffect(() => { onNewRef.current = onNew; });

  const markSeen = useCallback((at) => {
    told.current = Math.max(told.current, at);
    setSeen((old) => Math.max(old, at));
    try { localStorage.setItem(SEEN_KEY, String(Math.max(readSeen(), at))); } catch { /* private mode */ }
  }, []);

  useEffect(() => {
    if (!enabled) return undefined;
    let last = 0;
    const load = async () => {
      if (document.visibilityState !== "visible" || Date.now() - last < POLL_MS - 1000) return;
      last = Date.now();
      try {
        const res = await fetch(URL, { credentials: "include" });
        if (!res.ok) return;
        const at = (await res.json()).limits?.[0]?.at || 0;
        setNewest(at);
        if (at > Math.max(readSeen(), told.current)) {
          told.current = at;
          onNewRef.current();
        }
      } catch {
        // Offline: the next round tries again.
      }
    };
    load();
    const id = setInterval(load, POLL_MS);
    document.addEventListener("visibilitychange", load);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", load); };
  }, [enabled]);

  return { unseen: enabled && newest > seen, markSeen };
}
